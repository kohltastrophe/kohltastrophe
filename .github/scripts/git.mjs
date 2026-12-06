/** Orphan `badges` branch publisher and README `<!-- REPOS:START/END -->` updater. */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

function runGit(args, repoDir, { check = true, inputText, env = process.env } = {}) {
	try {
		const stdout = execFileSync("git", args, {
			cwd: repoDir, encoding: "utf-8", input: inputText, env,
			stdio: [inputText !== undefined ? "pipe" : "ignore", "pipe", "pipe"],
		});
		return { ok: true, stdout };
	} catch (err) {
		const stderr = String(err?.stderr || err?.message || "");
		if (!check) return { ok: false, stdout: String(err?.stdout || ""), stderr };
		throw new Error(`git ${args.join(" ")} failed: ${stderr.trim()}`);
	}
}

const isValidBranchName = (branch) =>
	typeof branch === "string"
	&& /^[A-Za-z0-9._/-]+$/.test(branch)
	&& !/(^[-/.]|[/.]$|\/\.|\.lock(\/|$)|\.\.|\/\/)/.test(branch);

/** Publishes generated files onto an orphan branch while preserving sibling files (e.g., sponsors.svg). */
export function publishToBranch(filePaths, branch, push, repoDir, { managedPrefixes = ["hero-", "repo-"] } = {}) {
	if (!isValidBranchName(branch)) throw new Error(`Invalid git branch name: '${branch}'`);
	const git = (args, opts) => runGit(args, repoDir, opts);
	const tryGit = (args) => git(args, { check: false });
	const ref = `refs/heads/${branch}`;
	const syncRef = () =>
		tryGit(["fetch", "--depth=1", "origin", `+${ref}:${ref}`]).ok
			? tryGit(["rev-parse", ref]).stdout.trim()
			: "";

	let remoteSha = push ? syncRef() : "";
	const name = tryGit(["config", "user.name"]).stdout.trim() || "github-actions[bot]";
	const email = tryGit(["config", "user.email"]).stdout.trim()
		|| "41898282+github-actions[bot]@users.noreply.github.com";
	const idEnv = {
		...process.env,
		GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email,
		GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email,
	};
	const hashedBlobs = new Map(
		filePaths.map((fp) => [basename(fp), git(["hash-object", "-w", "--", fp]).stdout.trim()]),
	);
	const prefixes = Array.isArray(managedPrefixes) ? managedPrefixes.filter(Boolean) : [];

	const buildTree = () => {
		const entries = new Map();
		const oldTreeSha = tryGit(["rev-parse", "--verify", `${ref}^{tree}`]).stdout.trim();
		if (oldTreeSha) {
			for (const line of git(["ls-tree", oldTreeSha]).stdout.split("\n")) {
				const tab = line.indexOf("\t");
				if (tab === -1) continue;
				const entryName = line.slice(tab + 1);
				const isStale = entryName.endsWith(".svg")
					&& prefixes.some((p) => entryName.startsWith(p))
					&& !hashedBlobs.has(entryName);
				if (!isStale) entries.set(entryName, line);
			}
		}
		for (const [blobName, sha] of hashedBlobs) entries.set(blobName, `100644 blob ${sha}\t${blobName}`);
		const lines = [...entries.keys()].sort().map((k) => entries.get(k));
		const treeSha = git(["mktree"], { inputText: lines.length ? `${lines.join("\n")}\n` : "" }).stdout.trim();
		return { treeSha, unchanged: oldTreeSha === treeSha };
	};

	let lastPushStderr = "";
	for (let attempt = 0; attempt < 3; attempt++) {
		const { treeSha, unchanged } = buildTree();
		let commitSha = tryGit(["rev-parse", "--verify", ref]).stdout.trim();
		let updated = false;
		if (!unchanged || !commitSha) {
			commitSha = git(["commit-tree", treeSha, "-m", "chore(badges): update profile SVGs"], { env: idEnv }).stdout.trim();
			git(["update-ref", ref, commitSha]);
			updated = true;
		}
		if (!push) return updated ? { updated: true, pushed: false, commitSha } : { updated: false, pushed: false };
		if (unchanged && remoteSha && commitSha === remoteSha) return { updated: false, pushed: false };
		const pushRes = tryGit(["push", `--force-with-lease=${ref}:${remoteSha}`, "origin", `${ref}:${ref}`]);
		if (pushRes.ok) return { updated, pushed: true, commitSha };
		lastPushStderr = pushRes.stderr.trim();
		remoteSha = syncRef();
	}
	throw new Error(`Failed to push '${branch}' after retries${lastPushStderr ? `: ${lastPushStderr}` : ""}`);
}

/** Replaces the `<!-- REPOS:START -->` .. `<!-- REPOS:END -->` block in README.md when changed. */
export function updateReadmeReposBlock(readmePath, blockContent, { dryRun = false } = {}) {
	const START = "<!-- REPOS:START -->";
	const END = "<!-- REPOS:END -->";
	const src = readFileSync(readmePath, "utf-8");
	const startIdx = src.indexOf(START);
	const endIdx = src.indexOf(END);
	if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
		throw new Error(`Could not locate ${START} ... ${END} markers in ${readmePath}`);
	}
	const next = `${src.slice(0, startIdx + START.length)}\n${blockContent}\n${src.slice(endIdx)}`;
	if (next === src) return { changed: false, content: src };
	if (!dryRun) writeFileSync(readmePath, next, "utf-8");
	return { changed: true, content: next };
}
