#!/usr/bin/env node
/** Zero-dependency node24 CLI for Kohl's Material 3 Expressive GitHub profile dashboard. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { publishToBranch, syncReadmeToBranch, updateReadmeReposBlock } from "./git.mjs";
import * as gh from "./github.mjs";
import { DEFAULT_LOGIN } from "./svg-primitives.mjs";
import * as svg from "./svg-render.mjs";

const CLI_OPTIONS = {
	login: { type: "string" }, config: { type: "string" }, branch: { type: "string" },
	"readme-branch": { type: "string" }, output: { type: "string", short: "o" },
	"working-directory": { type: "string", short: "C" },
	...Object.fromEntries(
		["push", "dry-run", "demo", "no-logos", "write-link-badges", "write-discord-badge", "update-readme"]
			.map((flag) => [flag, { type: "boolean" }]),
	),
};

function writeAssetMap(dir, assets) {
	mkdirSync(dir, { recursive: true });
	return Object.entries(assets).map(([name, content]) => {
		const filePath = join(dir, name);
		writeFileSync(filePath, content, "utf-8");
		return filePath;
	});
}

export async function main(argv = process.argv.slice(2)) {
	const { values } = parseArgs({ args: argv, allowPositionals: false, strict: true, options: CLI_OPTIONS });
	const workDir = resolve(values["working-directory"] || process.cwd());
	const login = values.login || DEFAULT_LOGIN;
	const dryRun = Boolean(values["dry-run"]);
	const dryTag = dryRun ? " (dry-run)" : "";
	const config = gh.loadProfileConfig(resolve(workDir, values.config || gh.DEFAULT_CONFIG_PATH));

	if (values["write-link-badges"] || values["write-discord-badge"]) {
		const imgDir = join(workDir, ".github", "img");
		const badges = svg.renderLinkBadgeAssets();
		if (!dryRun) writeAssetMap(imgDir, badges);
		process.stdout.write(`${dryRun ? "Would write" : "Wrote"} ${Object.keys(badges).length} link badge SVGs to ${imgDir}${dryTag}\n`);
	}

	const rawRepos = values.demo
		? gh.selectTopRepositories(gh.buildDemoRepos(), { limit: config.limit, exclude: config.exclude, login })
		: await gh.fetchTopRepos(login, gh.resolveToken(), { config });
	const repos = values["no-logos"]
		? rawRepos.map((repo) => ({ ...repo, logos: { light: "", dark: "" }, override: gh.lookupRepoOverride(repo, config.repos) }))
		: await gh.populateRepoLogos(rawRepos, config.repos, { workDir });

	const heroAssets = svg.renderHeroAssets();
	const repoAssets = svg.renderTopRepoAssets(repos);
	const tmpDir = values.output ? resolve(workDir, values.output) : mkdtempSync(join(tmpdir(), "profile-svgs-"));

	try {
		const repositories = repos.map(({ logos, override, ...rest }) => ({ ...rest, hasLogo: Boolean(logos?.light || logos?.dark) }));
		const writtenPaths = writeAssetMap(tmpDir, {
			...heroAssets, ...repoAssets,
			"top-repos.json": `${JSON.stringify({ login, limit: config.limit, repositories }, null, 2)}\n`,
		});

		const readmeBlock = values["update-readme"] || values["readme-branch"]
			? svg.renderTopReposReadmeBlock(repos, { owner: login, repoName: login, branch: values.branch || "badges" })
			: "";
		if (values["update-readme"]) {
			const { changed } = updateReadmeReposBlock(join(workDir, "README.md"), readmeBlock, { dryRun });
			process.stdout.write(`README.md top repositories block: changed=${changed}${dryTag}\n`);
		}

		const logoCount = repos.filter((r) => r.logos?.light || r.logos?.dark).length;
		process.stdout.write(
			`Generated ${Object.keys(heroAssets).length} hero + ${Object.keys(repoAssets).length} repo SVGs for top ${repos.length} repo(s) (${logoCount} with embedded logo) in ${tmpDir}${dryTag}\n`,
		);

		if (values.branch && !dryRun) {
			const { updated, pushed } = publishToBranch(writtenPaths, values.branch, Boolean(values.push), workDir);
			process.stdout.write(`Branch '${values.branch}': updated=${updated}, pushed=${pushed}\n`);
		}

		if (values["readme-branch"] && !dryRun) {
			const { updated, pushed, action } = syncReadmeToBranch(
				readmeBlock, values["readme-branch"], Boolean(values.push), workDir,
			);
			process.stdout.write(
				`Branch '${values["readme-branch"]}' README: action=${action}, updated=${updated}, pushed=${pushed}\n`,
			);
		}
	} finally {
		if (!values.output) rmSync(tmpDir, { recursive: true, force: true });
	}
	return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	main().catch((err) => {
		process.stderr.write(`Error: ${err?.stack || err}\n`);
		process.exitCode = 1;
	});
}
