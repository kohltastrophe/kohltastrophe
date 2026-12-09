/** Orphan `badges` branch publisher, README sync committer, and `<!-- REPOS:START/END -->` updater. */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

export const BOT_NAME = "github-actions[bot]";
export const BOT_EMAIL = "41898282+github-actions[bot]@users.noreply.github.com";
export const README_SYNC_MESSAGE = "chore(readme): sync top repositories";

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

const isSafeRootFile = (name) =>
	typeof name === "string" && name.length > 0 && !/[\\/]/.test(name) && name !== "." && name !== "..";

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
	const name = tryGit(["config", "user.name"]).stdout.trim() || BOT_NAME;
	const email = tryGit(["config", "user.email"]).stdout.trim() || BOT_EMAIL;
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

/** Returns updated README text with the `<!-- REPOS:START -->` .. `<!-- REPOS:END -->` block replaced. */
export function replaceReadmeReposBlock(src, blockContent, label = "README.md") {
	const START = "<!-- REPOS:START -->";
	const END = "<!-- REPOS:END -->";
	const startIdx = src.indexOf(START);
	const endIdx = src.indexOf(END);
	if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
		throw new Error(`Could not locate ${START} ... ${END} markers in ${label}`);
	}
	const next = `${src.slice(0, startIdx + START.length)}\n${blockContent}\n${src.slice(endIdx)}`;
	return { changed: next !== src, content: next };
}

/** Replaces the `<!-- REPOS:START -->` .. `<!-- REPOS:END -->` block in README.md when changed. */
export function updateReadmeReposBlock(readmePath, blockContent, { dryRun = false } = {}) {
	const src = readFileSync(readmePath, "utf-8");
	const { changed, content } = replaceReadmeReposBlock(src, blockContent, readmePath);
	if (!changed) return { changed: false, content: src };
	if (!dryRun) writeFileSync(readmePath, content, "utf-8");
	return { changed: true, content };
}

/**
 * Updates `README.md` between `<!-- REPOS:START/END -->` on `branch`, amending the tip commit
 * when it is already a bot sync commit (or dropping it when README matches its parent) so
 * repeated top-repo syncs do not accumulate commit noise.
 */
export function syncReadmeToBranch(
	blockContent,
	branch,
	push,
	repoDir,
	{
		readmeFile = "README.md",
		commitMessage = README_SYNC_MESSAGE,
		authorName = BOT_NAME,
		authorEmail = BOT_EMAIL,
	} = {},
) {
	if (!isValidBranchName(branch)) throw new Error(`Invalid git branch name: '${branch}'`);
	if (!isSafeRootFile(readmeFile)) throw new Error(`Invalid root file name: '${readmeFile}'`);
	const git = (args, opts) => runGit(args, repoDir, opts);
	const tryGit = (args) => git(args, { check: false });
	const localRef = `refs/heads/${branch}`;
	const remoteRef = `refs/remotes/origin/${branch}`;
	const idEnv = {
		...process.env,
		GIT_AUTHOR_NAME: authorName, GIT_AUTHOR_EMAIL: authorEmail,
		GIT_COMMITTER_NAME: authorName, GIT_COMMITTER_EMAIL: authorEmail,
	};

	const resolveBase = () => {
		if (!push) {
			const sha = tryGit(["rev-parse", "--verify", localRef]).stdout.trim();
			if (!sha) throw new Error(`Branch '${branch}' does not exist locally`);
			return sha;
		}
		git(["fetch", "--depth=2", "origin", `+${localRef}:${remoteRef}`]);
		const sha = tryGit(["rev-parse", "--verify", remoteRef]).stdout.trim();
		if (!sha) throw new Error(`Remote branch '${branch}' could not be resolved`);
		return sha;
	};

	const findAmendParent = (commitSha) => {
		const parents = git(["rev-list", "--parents", "-n", "1", commitSha]).stdout.trim().split(/\s+/);
		if (parents.length !== 2) return "";
		const parentSha = parents[1];
		if (tryGit(["cat-file", "-t", parentSha]).stdout.trim() !== "commit") return "";
		const meta = git(["show", "-s", "--format=%an%x00%ae%x00%B", commitSha]).stdout.split("\0");
		if (meta[0] !== authorName || meta[1] !== authorEmail || meta[2].trim() !== commitMessage.trim()) {
			return "";
		}
		const changedFiles = git(["diff-tree", "--no-commit-id", "--name-only", "-r", parentSha, commitSha])
			.stdout.split("\n").filter(Boolean);
		return changedFiles.every((file) => file === readmeFile) ? parentSha : "";
	};

	let lastPushStderr = "";
	for (let attempt = 0; attempt < 3; attempt++) {
		const baseSha = resolveBase();
		const currentReadme = git(["cat-file", "blob", `${baseSha}:${readmeFile}`]).stdout;
		const { changed, content } = replaceReadmeReposBlock(currentReadme, blockContent, `${branch}:${readmeFile}`);
		if (!changed) return { updated: false, pushed: false, action: "noop", commitSha: baseSha };

		const blobSha = git(["hash-object", "-w", "--stdin"], { inputText: content }).stdout.trim();
		const baseTreeLines = git(["ls-tree", `${baseSha}^{tree}`]).stdout.split("\n").filter(Boolean);
		let replaced = false;
		const nextTreeLines = baseTreeLines.map((line) => {
			const tab = line.indexOf("\t");
			if (tab === -1 || line.slice(tab + 1) !== readmeFile) return line;
			replaced = true;
			const mode = line.slice(0, line.indexOf(" "));
			return `${mode} blob ${blobSha}\t${readmeFile}`;
		});
		if (!replaced) nextTreeLines.push(`100644 blob ${blobSha}\t${readmeFile}`);
		const newTreeSha = git(["mktree"], { inputText: `${nextTreeLines.join("\n")}\n` }).stdout.trim();

		const amendParentSha = findAmendParent(baseSha);
		let targetSha;
		let action;
		if (amendParentSha) {
			const parentTreeSha = git(["rev-parse", `${amendParentSha}^{tree}`]).stdout.trim();
			if (newTreeSha === parentTreeSha) {
				targetSha = amendParentSha;
				action = "dropped";
			} else {
				targetSha = git(["commit-tree", newTreeSha, "-p", amendParentSha, "-m", commitMessage], { env: idEnv })
					.stdout.trim();
				action = "amended";
			}
		} else {
			targetSha = git(["commit-tree", newTreeSha, "-p", baseSha, "-m", commitMessage], { env: idEnv })
				.stdout.trim();
			action = "created";
		}

		if (!push) {
			git(["update-ref", localRef, targetSha, baseSha]);
			return { updated: true, pushed: false, action, commitSha: targetSha };
		}

		const pushRes = tryGit([
			"push",
			`--force-with-lease=${localRef}:${baseSha}`,
			"origin",
			`${targetSha}:${localRef}`,
		]);
		if (pushRes.ok) {
			tryGit(["update-ref", remoteRef, targetSha]);
			return { updated: true, pushed: true, action, commitSha: targetSha };
		}
		lastPushStderr = pushRes.stderr.trim();
	}
	throw new Error(`Failed to sync '${readmeFile}' to '${branch}' after retries${lastPushStderr ? `: ${lastPushStderr}` : ""}`);
}
