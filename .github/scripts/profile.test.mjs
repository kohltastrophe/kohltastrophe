import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	buildSpectrumRepoTheme,
	HERO_PALETTE,
	M3E_SURFACE,
	mixOklab,
	oklchToHex,
	REPO_THEMES,
	resolveLanguageColor,
	resolveRepoTheme,
	SPECTRUM_RAINBOW,
	spectrumHue,
} from "./color.mjs";
import {
	BOT_EMAIL,
	BOT_NAME,
	publishToBranch,
	README_SYNC_MESSAGE,
	syncReadmeToBranch,
	updateReadmeReposBlock,
} from "./git.mjs";
import {
	buildDemoRepos,
	deriveDarkLogoPath,
	fetchLogoDataUri,
	fetchTopRepos,
	loadProfileConfig,
	populateRepoLogos,
	resolveLogoRef,
	resolveRepoLogos,
	selectTopRepositories,
} from "./github.mjs";
import { main } from "./profile.mjs";
import {
	buildAsymmetricRectPath,
	buildMaterialShape,
	buildOrganicBlob,
	CARD_PAD,
	escapeXml,
	estimateTextWidth,
	formatCount,
	GRID_WIDTH,
	HERO_BODY_H,
	HERO_BODY_W,
	HERO_BODY_X,
	HERO_BODY_Y,
	HERO_BTN_BODY_H,
	HERO_BTN_HEIGHT,
	HERO_BTN_PAD_Y,
	HERO_BTN_RADIUS,
	HERO_BTN_SLOTS,
	HERO_HEIGHT,
	HERO_RADIUS,
	HERO_SLOT_W,
	REPO_BODY_H,
	REPO_BODY_Y,
	REPO_CARD_BODY_W,
	REPO_COL_SLOT_W,
	REPO_HALF_GUTTER,
	REPO_HEIGHT,
	REPO_RADIUS,
	repoSlug,
	sanitizeHttpUrl,
	SEAM_GAP,
	truncateText,
	wrapText,
} from "./svg-primitives.mjs";
import {
	renderHeroAssets,
	renderLinkBadgeAssets,
	renderLinkDiscordAssets,
	renderRepoCardSvg,
	renderTopRepoAssets,
	renderTopReposReadmeBlock,
} from "./svg-render.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const tempDirs = [];
function makeTempDir() {
	const d = mkdtempSync(join(tmpdir(), "profile-test-"));
	tempDirs.push(d);
	return d;
}

function relativeLuminance(hex) {
	const n = Number.parseInt(hex.replace(/^#/, ""), 16);
	const [r, g, b] = [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff].map((v) => {
		const s = v / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
	const lA = relativeLuminance(hexA);
	const lB = relativeLuminance(hexB);
	return (Math.max(lA, lB) + 0.05) / (Math.min(lA, lB) + 0.05);
}

function assertValidSvg(svg, label = "SVG") {
	assert.equal(svg.isWellFormed(), true, `${label} has invalid UTF-16 surrogates`);
	assert.match(svg, /^<svg\b[^>]*>/, `${label} must start with <svg>`);
	assert.match(svg, /<\/svg>\n?$/, `${label} must end with </svg>`);
	const openG = (svg.match(/<g\b[^>]*>/g) || []).length;
	const closeG = (svg.match(/<\/g>/g) || []).length;
	assert.equal(openG, closeG, `${label} has unbalanced <g> tags (${openG} vs ${closeG})`);
	const openText = (svg.match(/<text\b[^>]*>/g) || []).length;
	const closeText = (svg.match(/<\/text>/g) || []).length;
	assert.equal(
		openText,
		closeText,
		`${label} has unbalanced <text> tags (${openText} vs ${closeText})`,
	);
}

function createMockFetch(routes) {
	return async (url) => {
		for (const [suffix, body, contentType = "image/svg+xml"] of routes) {
			if (url.endsWith(suffix)) {
				return {
					ok: true,
					headers: new Headers({ "content-type": contentType }),
					arrayBuffer: async () => body,
				};
			}
		}
		return { ok: false, status: 404 };
	};
}

function initTempGitRepo(dir) {
	execFileSync("git", ["init", "-b", "main"], { cwd: dir, stdio: "ignore" });
	execFileSync("git", ["config", "user.name", "Test"], {
		cwd: dir,
		stdio: "ignore",
	});
	execFileSync("git", ["config", "user.email", "test@example.com"], {
		cwd: dir,
		stdio: "ignore",
	});
}

after(() => {
	for (const d of tempDirs) {
		rmSync(d, { recursive: true, force: true });
	}
});

describe("profile Material 3 Expressive Top-8 bento SVG generator", () => {
	it("formats counts, slugs, dark logo paths, URLs, and XML safely", () => {
		assert.equal(formatCount(0), "0");
		assert.equal(formatCount(56), "56");
		assert.equal(formatCount(999), "999");
		assert.equal(formatCount(1000), "1k");
		assert.equal(formatCount(1250), "1.3k");
		assert.equal(formatCount(12400), "12k");
		assert.equal(repoSlug({ name: "kohls-admin" }), "kohls-admin");
		assert.equal(repoSlug({ name: "Z" }), "z");
		assert.equal(
			deriveDarkLogoPath(".luaudocs/public/logo.svg"),
			".luaudocs/public/logo-dark.svg",
		);
		assert.equal(deriveDarkLogoPath("assets/logo-dark.svg"), "");
		assert.equal(
			sanitizeHttpUrl("https://flux.kohl.gg"),
			"https://flux.kohl.gg/",
		);
		assert.equal(sanitizeHttpUrl("javascript:alert(1)"), "");
		assert.equal(
			escapeXml('a < b & "c" \x07'),
			"a &lt; b &amp; &quot;c&quot; ",
		);
	});

	it("sorts repositories descending by stars, forks, name and respects limit/exclusions", () => {
		const mixed = [
			{
				name: "low",
				nameWithOwner: "kohltastrophe/low",
				url: "https://github.com/kohltastrophe/low",
				stargazerCount: 2,
				forkCount: 0,
			},
			{
				name: "kohltastrophe",
				nameWithOwner: "kohltastrophe/kohltastrophe",
				url: "https://github.com/kohltastrophe/kohltastrophe",
				stargazerCount: 99,
				forkCount: 10,
			},
			{
				name: "archived",
				nameWithOwner: "kohltastrophe/archived",
				url: "https://github.com/kohltastrophe/archived",
				stargazerCount: 50,
				forkCount: 5,
				isArchived: true,
			},
			{
				name: "tie-b",
				nameWithOwner: "kohltastrophe/tie-b",
				url: "https://github.com/kohltastrophe/tie-b",
				stargazerCount: 10,
				forkCount: 1,
			},
			{
				name: "tie-a",
				nameWithOwner: "kohltastrophe/tie-a",
				url: "https://github.com/kohltastrophe/tie-a",
				stargazerCount: 10,
				forkCount: 3,
			},
			{
				name: "top",
				nameWithOwner: "kohls-admin/top",
				url: "https://github.com/kohls-admin/top",
				stargazerCount: 56,
				forkCount: 55,
			},
			{
				name: "excluded",
				nameWithOwner: "kohltastrophe/excluded",
				url: "https://github.com/kohltastrophe/excluded",
				stargazerCount: 80,
				forkCount: 0,
			},
		];
		const sorted = selectTopRepositories(mixed, {
			limit: 3,
			exclude: new Set(["kohltastrophe/excluded"]),
		});
		assert.deepEqual(
			sorted.map((r) => r.name),
			["top", "tie-a", "tie-b"],
		);
	});

	it("probes convention logos, loads explicit light/dark logos, and embeds them with unified medallion balance", async () => {
		const svgBytes = Buffer.from(
			'<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>',
		);
		const darkSvgBytes = Buffer.from(
			'<svg viewBox="0 0 10 10"><rect width="8" height="8"/></svg>',
		);
		const fakeFetch = createMockFetch([
			["kohls-admin/main/.luaudocs/public/logo.svg", svgBytes],
			["kohls-admin/main/.luaudocs/public/logo-dark.svg", darkSvgBytes],
			["plexer/main/assets/logo.svg", svgBytes],
		]);

		const demoRepos = buildDemoRepos();
		const byName = (name) => demoRepos.find((r) => r.name === name);
		const repos = [
			byName("kohls-admin"),
			byName("plexer"),
			byName("hyperloglog"), // no logo
		];
		const enriched = await populateRepoLogos(
			repos,
			{ "infinit-works/plexer": { logo: "assets/logo.svg" } },
			{ fetchImpl: fakeFetch },
		);

		assert.ok(enriched[0].logos.light.startsWith("data:image/svg+xml;base64,"));
		assert.ok(enriched[0].logos.dark.startsWith("data:image/svg+xml;base64,"));
		assert.notEqual(enriched[0].logos.light, enriched[0].logos.dark);

		assert.ok(enriched[1].logos.light.startsWith("data:image/svg+xml;base64,"));
		assert.equal(enriched[1].logos.dark, enriched[1].logos.light);

		assert.equal(enriched[2].logos.light, "");
		assert.equal(enriched[2].logos.dark, "");

		const logoCard = renderRepoCardSvg(enriched[0], { mode: "dark", index: 0 });
		assert.ok(logoCard.includes('<image x="-11.0" y="-11.0" width="22" height="22"'));
		assert.ok(logoCard.includes(enriched[0].logos.dark));
		assertValidSvg(logoCard, "logoCard");

		const monogramCard = renderRepoCardSvg(enriched[2], {
			mode: "dark",
			index: 2,
		});
		const theme2 = resolveRepoTheme(2, 8).dark;
		assert.ok(!monogramCard.includes("<image "));
		assert.ok(monogramCard.includes(`fill="${theme2.starsBg}"`));
		assert.ok(monogramCard.includes(`fill="${theme2.starsFg}"`));
		assert.ok(monogramCard.includes(">H</text>"));
	});

	it("enforces unified 8px bento geometry, borderless M3E tonal surfaces, centered repo copy, and integer typography", () => {
		const dir = makeTempDir();
		const cfgPath = join(dir, "profile.json");
		writeFileSync(
			cfgPath,
			JSON.stringify({
				limit: 8,
				include: ["kohls-admin/kohls-admin"],
				exclude: ["kohltastrophe/kohltastrophe"],
				repos: {
					"kohls-admin/kohls-admin": {
						theme: "indigo",
						logo: ".luaudocs/public/logo.svg",
					},
				},
			}),
			"utf-8",
		);
		const cfg = loadProfileConfig(cfgPath);
		assert.equal(cfg.limit, 8);
		assert.deepEqual(cfg.include, ["kohls-admin/kohls-admin"]);
		assert.ok(cfg.exclude.has("kohltastrophe/kohltastrophe"));

		assert.equal(CARD_PAD, 4);
		assert.equal(SEAM_GAP, 8);
		assert.equal(GRID_WIDTH, 844);
		assert.equal(HERO_SLOT_W, 844);
		assert.equal(HERO_BODY_X, 4);
		assert.equal(HERO_BODY_Y, 1);
		assert.equal(HERO_BODY_W, 836);
		assert.equal(HERO_BODY_H, 168);
		assert.equal(HERO_HEIGHT, 170);
		assert.equal(HERO_RADIUS, 28);
		assert.deepEqual(HERO_BTN_SLOTS, [48, 48, 48]);
		assert.equal(
			HERO_BTN_SLOTS.reduce((a, b) => a + b, 0),
			144,
		);
		assert.equal(HERO_BTN_BODY_H, 40);
		assert.equal(HERO_BTN_PAD_Y, 1);
		assert.equal(HERO_BTN_HEIGHT, 42);
		assert.equal(HERO_BTN_RADIUS, 20);
		assert.equal(REPO_COL_SLOT_W, 422);
		assert.equal(REPO_HALF_GUTTER, 4);
		assert.equal(REPO_CARD_BODY_W, 414);
		assert.equal(REPO_BODY_Y, 1);
		assert.equal(REPO_BODY_H, 88);
		assert.equal(REPO_HEIGHT, 90);
		assert.equal(REPO_RADIUS, 20);
		assert.equal(REPO_COL_SLOT_W * 2, GRID_WIDTH);

		const widthOf = (svg) => Number(svg.match(/width="(\d+)"/)?.[1]);
		const heightOf = (svg) => Number(svg.match(/height="(\d+)"/)?.[1]);

		const headers = renderHeroAssets();
		assert.equal(Object.keys(headers).length, 8);
		assert.equal(widthOf(headers["hero-card-light.svg"]), 844);
		assert.equal(heightOf(headers["hero-card-light.svg"]), 170);
		assert.ok(headers["hero-card-light.svg"].includes("A 28 28"));
		assert.ok(!headers["hero-card-light.svg"].includes("A 27.5 27.5"));
		assert.ok(!headers["hero-card-light.svg"].includes("stroke="));
		assert.ok(!headers["hero-card-dark.svg"].includes("A 27.5 27.5"));
		assert.ok(!headers["hero-card-dark.svg"].includes("stroke="));
		// Hero card stays clean without the RGB K mark or halo layers
		for (const file of ["hero-card-light.svg", "hero-card-dark.svg"]) {
			assert.ok(!headers[file].includes('class="k-stage"'));
			assert.ok(!headers[file].includes('id="k-stage-bg"'));
			assert.ok(!headers[file].includes("mix-blend-mode:screen"));
			assert.ok(!headers[file].includes("isolation:isolate"));
			assert.ok(!headers[file].includes('id="k-halo-r"'));
			assert.ok(!headers[file].includes("<polygon "));
		}
		// Hero inline full-pill chip (32dp height, rx=16, 14px Label Large) beside 45px Display Medium title + 2-line 24px/32px Headline Small bio
		const heroChipRect = headers["hero-card-light.svg"].match(
			/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="32" rx="16"/,
		);
		assert.ok(heroChipRect, "Expected hero inline 32dp chip rect");
		assert.ok(
			Number(heroChipRect[1]) >= 280,
			`Expected hero chip inline to the right of title, got x=${heroChipRect[1]}`,
		);
		assert.equal(Number(heroChipRect[2]), 29);
		assert.ok(
			Number(heroChipRect[3]) >= 230 && Number(heroChipRect[3]) <= 238,
			`Expected calibrated hero chip width in [230, 238], got width=${heroChipRect[3]}`,
		);
		assert.ok(headers["hero-card-light.svg"].includes('y="61"'));
		assert.ok(headers["hero-card-light.svg"].includes('font-size="14" font-weight="500"'));
		assert.ok(headers["hero-card-light.svg"].includes('font-size="45" font-weight="700"'));
		const bioMatches =
			headers["hero-card-light.svg"].match(/font-size="24" font-weight="400"/g) || [];
		assert.equal(
			bioMatches.length,
			2,
			`Expected 2 balanced orphan-free Headline Small bio lines, got ${bioMatches.length}`,
		);

		assert.equal(widthOf(headers["hero-web-light.svg"]), 48);
		assert.equal(widthOf(headers["hero-discord-light.svg"]), 48);
		assert.equal(widthOf(headers["hero-email-light.svg"]), 48);
		// Borderless M3E 1.5.0 Small circular tonal icon buttons (40dp circle in 48x48 touch-target slot, strict onContainer contrast)
		const heroBtnSpecs = [
			["hero-web", "webBg", "webFg", "kohl.gg"],
			["hero-discord", "discordBg", "discordFg", "Discord"],
			["hero-email", "emailBg", "emailFg", "Email"],
		];
		for (const mode of ["light", "dark"]) {
			const p = HERO_PALETTE[mode];
			for (const [name, bgKey, fgKey, expectedAria] of heroBtnSpecs) {
				const svg = headers[`${name}-${mode}.svg`];
				assertValidSvg(svg, `${name}-${mode}.svg`);
				assert.equal(widthOf(svg), 48);
				assert.equal(heightOf(svg), 42);
				assert.ok(svg.includes(`aria-label="${expectedAria}"`));
				assert.ok(svg.includes('transform="translate(24, 21)"'));
				assert.ok(svg.includes(`<circle cx="0" cy="0" r="20" fill="${p[bgKey]}" />`));
				assert.ok(!svg.includes("<text"), `Expected icon-only ${name}-${mode}.svg without <text>`);
				assert.ok(!svg.includes('stroke-width="1"'));
				assert.ok(
					contrastRatio(p[fgKey], p[bgKey]) >= 7.0,
					`Expected >=7.0:1 M3E onContainer icon contrast on ${name}-${mode}.svg`,
				);
			}
		}

		const repos = buildDemoRepos();
		assert.equal(repos.length, 8);
		repos.forEach((repo, index) => {
			for (const mode of ["light", "dark"]) {
				const card = renderRepoCardSvg(repo, { mode, index });
				const expectedBg = resolveRepoTheme(index, repos.length)[mode].bg;
				assert.equal(widthOf(card), REPO_COL_SLOT_W);
				assert.equal(heightOf(card), REPO_HEIGHT);
				assert.ok(card.includes("A 20 20"));
				assert.ok(!card.includes("A 19.5 19.5"));
				assert.ok(card.includes(`fill="${expectedBg}"`));
				assert.ok(card.includes('<radialGradient id="card-wash"'));
				assert.ok(card.includes('fill="url(#card-wash)"'));
				assert.ok(!card.includes("stroke="), `Expected borderless ${mode} repo card`);
				assert.ok(card.includes('transform="translate(42, 45)"'));
				assert.ok(card.includes('transform="translate(404, 95)"'));
				assert.ok(card.includes(`>${formatCount(repo.stargazerCount)}</text>`));
				assert.ok(card.includes(`>${formatCount(repo.forkCount)}</text>`));
				assert.ok(!card.includes(" stars</text>"));
				assert.ok(!card.includes(" forks</text>"));
				assertValidSvg(card, `${repo.name}-${mode}`);
			}
		});

		// Concentric 10px top-right corner pills (y=14, rightEdge=408px) across ALL 8 repo cards, including long-title cards
		for (let idx = 0; idx < repos.length; idx++) {
			const card = renderRepoCardSvg(repos[idx], { mode: "dark", index: idx });
			const pillRects = [
				...card.matchAll(
					/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="20" rx="10"/g,
				),
			];
			assert.ok(pillRects.length >= 2, `Expected pills on ${repos[idx].name}`);
			for (const pill of pillRects) {
				assert.equal(
					Number(pill[2]),
					11,
					`Expected ${repos[idx].name} pill top at 11px (10px concentric inset from bodyY=1), got ${pill[2]}`,
				);
			}
			const last = pillRects[pillRects.length - 1];
			const rightEdge = Number(last[1]) + Number(last[3]);
			assert.ok(
				Math.abs(rightEdge - 408) <= 0.2,
				`Expected ${repos[idx].name} right-aligned pills at 408px, got ${rightEdge}`,
			);
		}

		// Vertically centered name + description across 2-line (32/52/68), 1-line (40/60), 0-line (51), and long-title+desc (50/69) on 12px medallion gap (x=76)
		const twoLineCard = renderRepoCardSvg(repos[0], { mode: "dark", index: 0 });
		assert.match(twoLineCard, /<text class="font" x="76" y="32"[^>]*>kohls-admin<\/text>/);
		assert.match(twoLineCard, /<text class="font" x="76" y="52\.0"[^>]*font-size="12"/);
		assert.match(twoLineCard, /<text class="font" x="76" y="68\.0"[^>]*font-size="12"/);

		const oneLineCard = renderRepoCardSvg(repos[4], { mode: "dark", index: 4 }); // luaudocs
		assert.match(oneLineCard, /<text class="font" x="76" y="40"[^>]*>luaudocs<\/text>/);
		assert.match(oneLineCard, /<text class="font" x="76" y="60\.0"[^>]*font-size="12"/);

		const shortNoDescCard = renderRepoCardSvg(
			{ ...repos[4], override: { description: false } },
			{ mode: "dark", index: 4 },
		);
		assert.match(shortNoDescCard, /<text class="font" x="76" y="51"[^>]*>luaudocs<\/text>/);

		const longWithDescCard = renderRepoCardSvg(repos[6], { mode: "dark", index: 6 });
		assert.match(
			longWithDescCard,
			/<text class="font" x="76" y="50"[^>]*>luau-reactivity-benchmark<\/text>/,
		);
		assert.match(longWithDescCard, /<text class="font" x="76" y="69\.0"[^>]*font-size="12"/);

		const noDescCard = renderRepoCardSvg(
			{ ...repos[6], override: { description: false } },
			{ mode: "dark", index: 6 },
		);
		assert.equal(heightOf(noDescCard), REPO_HEIGHT);
		assert.ok(!noDescCard.includes("Reactivity benchmark"));
		assert.match(
			noDescCard,
			/<text class="font" x="76" y="51"[^>]*>luau-reactivity-benchmark<\/text>/,
		);
		assert.match(noDescCard, /<rect x="[\d.]+" y="11" width="[\d.]+" height="20" rx="10"/);
		assertValidSvg(noDescCard, "noDescCard");

		// Strict M3E 1.5.0 type scale font sizes (11/12/14/16/24/45) & standard weights (400/500/600/700) across all generated SVGs
		const allSvgs = [
			...Object.values(headers),
			...Object.values(renderTopRepoAssets(repos)),
		];
		for (const svg of allSvgs) {
			for (const m of svg.matchAll(/font-size="([^"]+)"/g)) {
				assert.ok(
					["11", "12", "14", "16", "24", "45"].includes(m[1]),
					`Unexpected off-scale font-size: ${m[1]}`,
				);
			}
			for (const m of svg.matchAll(/font-weight="([^"]+)"/g)) {
				assert.ok(
					["400", "500", "600", "700"].includes(m[1]),
					`Unexpected font-weight: ${m[1]}`,
				);
			}
		}
	});

	it("enforces cohesive M3E 1.5.0 (Nov 2026) MotionScheme.expressive() physics, clip-safe centered pivots, choreographed staggers, and zero fill-box pivots", () => {
		const headers = renderHeroAssets();
		const repoAssets = renderTopRepoAssets(buildDemoRepos());
		const linkBadges = renderLinkBadgeAssets();
		const bannedTokens = [
			"sheen",
			"beacon-ring",
			"beacon-dot",
			"transform-box",
			"fill-box",
			"cubic-bezier(0.27, 1.06, 0.18, 1.00)",
			"0.167 8.3%",
		];

		for (const [name, svg] of [
			...Object.entries(headers),
			...Object.entries(repoAssets),
			...Object.entries(linkBadges),
		]) {
			for (const token of bannedTokens) {
				assert.ok(
					!svg.includes(token),
					`${name} must not contain banned token '${token}'`,
				);
			}
		}

		// Hero card uses Slow Spatial (650ms) + Slow Effects (300ms) shell, Default Spatial copy, ambient drift, and reduced-motion rule
		const hero = headers["hero-card-light.svg"];
		assert.ok(hero.includes('transform="translate(422, 85)"'));
		assert.ok(hero.includes("cubic-bezier(0.39, 1.29, 0.35, 0.98)"));
		assert.ok(hero.includes("cubic-bezier(0.34, 0.88, 0.34, 1.00)"));
		assert.ok(hero.includes("cubic-bezier(0.38, 1.21, 0.22, 1.00)"));
		assert.ok(hero.includes("cubic-bezier(0.34, 0.80, 0.34, 1.00)"));
		assert.ok(hero.includes("0.144 8.3%"));
		assert.ok(!hero.includes("k-light-on"));
		assert.ok(!hero.includes("k-halo-pulse"));
		assert.ok(!hero.includes("k-lock"));
		assert.ok(!hero.includes("k-float"));
		assert.ok(!hero.includes("k-drift"));
		assert.ok(hero.includes("chip-dot-pulse"));
		assert.ok(hero.includes("drift"));
		assert.ok(hero.includes("prefers-reduced-motion: reduce"));

		// Hero buttons cascade cleanly after hero card (80/120/160ms) with Fast Spatial shell + icon, zero idle loops, and reduced-motion rule
		assert.ok(headers["hero-web-light.svg"].includes("--d:80ms"));
		assert.ok(headers["hero-discord-light.svg"].includes("--d:120ms"));
		assert.ok(headers["hero-email-light.svg"].includes("--d:160ms"));
		for (const name of [
			"hero-web-light.svg",
			"hero-discord-light.svg",
			"hero-email-light.svg",
		]) {
			const svg = headers[name];
			assert.ok(svg.includes('class="icon-in"'));
			assert.ok(!svg.includes("infinite"));
			assert.ok(svg.includes("linear("));
			assert.ok(svg.includes("prefers-reduced-motion: reduce"));
		}

		// Repo cards cascade 120..400ms (+40ms) with centered tile spring, Fast Spatial medallion & pills, harmonized spins, and reduced-motion rule
		const demoRepos = buildDemoRepos();
		demoRepos.forEach((repo, i) => {
			const expectedDelay = 120 + i * 40;
			const svg = repoAssets[`repo-${repoSlug(repo)}-card-light.svg`];
			assert.ok(
				svg.includes(`--d:${expectedDelay}ms`),
				`Expected repo[${i}] stagger --d:${expectedDelay}ms`,
			);
		});
		for (const svg of Object.values(repoAssets)) {
			assert.ok(svg.includes('transform="translate(211, 45)"'));
			assert.ok(svg.includes("cubic-bezier(0.42, 1.67, 0.21, 0.90)"));
			assert.ok(svg.includes("cubic-bezier(0.38, 1.21, 0.22, 1.00)"));
			assert.ok(svg.includes("cubic-bezier(0.31, 0.94, 0.34, 1.00)"));
			assert.ok(svg.includes("0.144 8.3%"));
			assert.ok(svg.includes('class="pills-in"'));
			assert.ok(svg.includes("linear("));
			assert.ok(
				svg.includes("wm-spin-cw") ||
					svg.includes("wm-spin-ccw") ||
					svg.includes("wm-breathe"),
			);
			assert.ok(
				svg.includes("frame-spin-cw") ||
					svg.includes("frame-spin-ccw") ||
					svg.includes("frame-breathe"),
			);
			assert.ok(svg.includes("prefers-reduced-motion: reduce"));
		}

		// Centralized README link badges have clip-safe M3E entrance, zero idle loops, and reduced-motion rule
		for (const [name, svg] of Object.entries(linkBadges)) {
			assert.ok(svg.includes('class="tile"'), `${name} should animate .tile`);
			assert.ok(svg.includes('class="content-in"'), `${name} should animate .content-in`);
			assert.ok(svg.includes("linear("), `${name} should include M3E linear() curve`);
			assert.ok(!svg.includes("infinite"), `${name} must not contain idle loops`);
			assert.ok(
				svg.includes("prefers-reduced-motion: reduce"),
				`${name} must respect prefers-reduced-motion`,
			);
		}
	});

	it("differentiates M3E shapes (puffyDiamond vs clover4, faceted gem) and renders clean repo <picture> strips", () => {
		const pathD = buildAsymmetricRectPath(4, 4, HERO_BODY_W, HERO_BODY_H, {
			tl: 28,
			tr: 28,
			br: 28,
			bl: 28,
		});
		assert.ok(pathD.startsWith("M 32 4"));
		assert.ok(buildOrganicBlob(0, 0, 100, 60, [1, 0.9, 1.1, 0.95]).endsWith("Z"));

		const clover = buildMaterialShape("clover4", 0, 0, 22);
		const diamond = buildMaterialShape("puffyDiamond", 0, 0, 22);
		const gem = buildMaterialShape("gem", 0, 0, 22);
		assert.notEqual(diamond, clover);
		assert.equal((diamond.match(/C /g) || []).length, 4);
		assert.equal((gem.match(/Q /g) || []).length, 7);

		const repos = buildDemoRepos();
		const reposMd = renderTopReposReadmeBlock(repos);
		assert.ok(!reposMd.includes("<p "));
		assert.ok(!reposMd.includes("<br"));
		assert.ok(!reposMd.includes("<table"));
		assert.ok(!reposMd.includes("</a> <a"));
		assert.ok(reposMd.includes(`width="${REPO_COL_SLOT_W}"`));
		assert.ok(reposMd.includes("56 stars, 55 forks"));
		assert.ok(reposMd.includes("16 stars, 1 fork"));

		const tmpDir = makeTempDir();
		const tmpReadme = join(tmpDir, "README.md");
		writeFileSync(
			tmpReadme,
			`<p align="center">\n<!-- REPOS:START -->\n${reposMd}\n<!-- REPOS:END -->\n</p>\n`,
			"utf-8",
		);
		const noOp = updateReadmeReposBlock(tmpReadme, reposMd);
		assert.equal(noOp.changed, false);
	});

	it("fixes wrapText(maxLines=1), bold estimateTextWidth scaling, and explicit repo title truncation", () => {
		// weight scaling monotonicity (400 < 500 < 600 < 700) and calibrated glyph widths
		const w400 = estimateTextWidth("kohls-admin", 16, 400);
		const w500 = estimateTextWidth("kohls-admin", 16, 500);
		const w600 = estimateTextWidth("kohls-admin", 16, 600);
		const w700 = estimateTextWidth("kohls-admin", 16, 700);
		assert.equal(estimateTextWidth("kohls-admin", 16, false), w400);
		assert.equal(estimateTextWidth("kohls-admin", 16, true), w700);
		assert.ok(
			w400 < w500 && w500 < w600 && w600 < w700,
			`Expected strict weight monotonicity (400=${w400}, 500=${w500}, 600=${w600}, 700=${w700})`,
		);
		assert.ok(
			estimateTextWidth("JavaScript", 11, 600) < estimateTextWidth("TypeScript", 11, 600),
			"JavaScript should measure narrower than TypeScript with calibrated glyph widths",
		);
		assert.ok(
			estimateTextWidth("Systems & Developer Tooling", 14, 500) < 198,
			"Hero headline width at weight 500 should stay tightly calibrated",
		);

		// wrapText(..., maxLines=1) strictly caps to 1 line with ellipsis
		const single = wrapText(
			"A long repository description that clearly exceeds a single narrow card line width.",
			12,
			160,
			1,
			false,
		);
		assert.equal(single.length, 1);
		assert.ok(single[0].endsWith("…"));
		assert.ok(estimateTextWidth(single[0], 12, false) <= 160);

		// Long repo title truncates cleanly inside renderRepoCardSvg instead of slicing mid-glyph
		const headerMaxW = REPO_CARD_BODY_W - 16 * 2 - 44 - 12;
		const longName = "extremely-long-repository-name-for-m3e-card-truncation-test";
		const truncated = truncateText(longName, 16, headerMaxW, true);
		assert.ok(truncated.endsWith("…"));
		assert.ok(estimateTextWidth(truncated, 16, true) <= headerMaxW);

		const card = renderRepoCardSvg(
			{
				name: longName,
				description: "Very long description that must wrap to one line when pills are not inline.",
				stargazerCount: 12,
				forkCount: 3,
				primaryLanguage: { name: "Rust", color: "#dea584" },
			},
			{ mode: "light", index: 0 },
		);
		assert.ok(card.includes(`>${escapeXml(truncated)}</text>`));
		assert.ok(!card.includes(`>${escapeXml(longName)}</text>`));
		// Description in non-inline mode must be strictly 1 line
		const descMatches = card.match(/font-size="12" font-weight="400"/g) || [];
		assert.equal(descMatches.length, 1);
	});

	it("normalizes arbitrary fallback language colors in OKLCH to pass >= 3:1 dot contrast in light and dark", () => {
		const rawSamples = [
			["C", "#555555"],
			["Shell", "#89e051"],
			["BrightWhite", "#ffffff"],
			["PitchBlack", "#000000"],
			["Yellow", "#f1e05a"],
			["Java", "#b07219"],
			["C#", "#178600"],
		];
		for (const [name, color] of rawSamples) {
			const repo = { primaryLanguage: { name, color } };
			const lightHex = resolveLanguageColor(repo, "#3355cc", "light");
			const darkHex = resolveLanguageColor(repo, "#88aaff", "dark");
			const lightCr = contrastRatio(lightHex, M3E_SURFACE.light.chipBg);
			const darkCr = contrastRatio(darkHex, M3E_SURFACE.dark.chipBg);
			assert.ok(
				lightCr >= 3.0,
				`${name} (${color}) light dot ${lightHex} contrast ${lightCr.toFixed(2)} < 3.0`,
			);
			assert.ok(
				darkCr >= 3.0,
				`${name} (${color}) dark dot ${darkHex} contrast ${darkCr.toFixed(2)} < 3.0`,
			);
		}
	});

	it("publishes to orphan badges branch while preserving sibling sponsors files and pruning stale hero and repo SVGs", () => {
		const repo = makeTempDir();
		initTempGitRepo(repo);

		const seedDir = makeTempDir();
		const sponsorsSvg = join(seedDir, "sponsors.svg");
		const staleHeroSvg = join(seedDir, "hero-legacy-dark.svg");
		const staleRepoSvg = join(seedDir, "repo-old-card-dark.svg");
		writeFileSync(sponsorsSvg, '<svg id="sponsors"/>\n', "utf-8");
		writeFileSync(staleHeroSvg, '<svg id="stale-hero"/>\n', "utf-8");
		writeFileSync(staleRepoSvg, '<svg id="stale"/>\n', "utf-8");
		publishToBranch(
			[sponsorsSvg, staleHeroSvg, staleRepoSvg],
			"badges",
			false,
			repo,
			{ managedPrefixes: [] },
		);

		const freshHeroSvg = join(seedDir, "hero-card-dark.svg");
		const freshRepoSvg = join(seedDir, "repo-flux-card-dark.svg");
		writeFileSync(freshHeroSvg, '<svg id="hero"/>\n', "utf-8");
		writeFileSync(freshRepoSvg, '<svg id="flux"/>\n', "utf-8");
		const res1 = publishToBranch([freshHeroSvg, freshRepoSvg], "badges", false, repo);
		assert.equal(res1.updated, true);

		const treeList = execFileSync(
			"git",
			["ls-tree", "--name-only", "refs/heads/badges"],
			{ cwd: repo, encoding: "utf-8" },
		)
			.trim()
			.split("\n");
		assert.deepEqual(treeList, [
			"hero-card-dark.svg",
			"repo-flux-card-dark.svg",
			"sponsors.svg",
		]);

		const res2 = publishToBranch([freshHeroSvg, freshRepoSvg], "badges", false, repo);
		assert.equal(res2.updated, false);
	});

	it("derives Top-8 repo themes from kohl.gg OKLCH spectrum hues and Oklab mixes with strong tonal medallion and monogram contrast", () => {
		assert.deepEqual(SPECTRUM_RAINBOW, { l: 0.8, c: 0.2 });
		assert.deepEqual(
			Array.from({ length: 8 }, (_, i) => spectrumHue(i, 8)),
			[0, 45, 90, 135, 180, 225, 270, 315],
		);
		assert.equal(REPO_THEMES.length, 8);
		assert.equal(
			new Set(REPO_THEMES.map((t) => t.dark.accent)).size,
			8,
		);
		assert.equal(
			new Set(REPO_THEMES.map((t) => t.light.bg)).size,
			8,
		);
		assert.equal(
			new Set(REPO_THEMES.map((t) => t.dark.bg)).size,
			8,
		);
		for (const theme of REPO_THEMES) {
			assert.match(theme.dark.accent, /^#[0-9a-f]{6}$/);
			assert.match(theme.light.accent, /^#[0-9a-f]{6}$/);
			assert.match(theme.dark.starsBg, /^#[0-9a-f]{6}$/);
			assert.match(theme.light.starsBg, /^#[0-9a-f]{6}$/);
			assert.match(theme.dark.medallionBg, /^#[0-9a-f]{6}$/);
			assert.match(theme.light.medallionBg, /^#[0-9a-f]{6}$/);
			assert.ok(
				contrastRatio(theme.light.sub, theme.light.bg) >= 5.5,
				`light sub contrast too low for hue ${theme.hue}`,
			);
			assert.ok(
				contrastRatio(theme.dark.sub, theme.dark.bg) >= 5.5,
				`dark sub contrast too low for hue ${theme.hue}`,
			);
			assert.ok(
				contrastRatio(theme.light.chipFg, theme.light.chipBg) >= 7.0,
				`light chip contrast too low for hue ${theme.hue}`,
			);
			assert.ok(
				contrastRatio(theme.dark.chipFg, theme.dark.chipBg) >= 7.0,
				`dark chip contrast too low for hue ${theme.hue}`,
			);
			assert.ok(
				contrastRatio(theme.light.starsFg, theme.light.medallionBg) >= 4.5,
				`light medallion contrast too low for hue ${theme.hue}`,
			);
			assert.ok(
				contrastRatio(theme.dark.starsFg, theme.dark.medallionBg) >= 4.5,
				`dark medallion contrast too low for hue ${theme.hue}`,
			);
			assert.ok(
				contrastRatio(theme.light.starsFg, theme.light.starsBg) >= 4.5,
				`light monogram contrast too low for hue ${theme.hue}`,
			);
			assert.ok(
				contrastRatio(theme.dark.starsFg, theme.dark.starsBg) >= 4.5,
				`dark monogram contrast too low for hue ${theme.hue}`,
			);
		}
		assert.equal(
			oklchToHex(SPECTRUM_RAINBOW.l, SPECTRUM_RAINBOW.c, 0),
			REPO_THEMES[0].dark.accent,
		);
		assert.match(mixOklab("#ff9bba", "#161a24", 0.19), /^#[0-9a-f]{6}$/);

		const customCount = resolveRepoTheme(2, 5);
		assert.equal(customCount.hue, 144);
		assert.equal(
			customCount.dark.accent,
			buildSpectrumRepoTheme(144).dark.accent,
		);
	});

	it("rejects path traversal, missing local ./ refs, insecure schemes, and private/loopback hosts in resolveLogoRef", () => {
		const workDir = makeTempDir();
		const localLogo = join(workDir, "logo.svg");
		writeFileSync(localLogo, "<svg/>", "utf-8");
		const repo = {
			nameWithOwner: "kohltastrophe/flux",
			defaultBranchRef: { name: "main" },
		};

		// Valid local ./ ref inside workDir
		assert.deepEqual(resolveLogoRef("./logo.svg", repo, workDir), {
			kind: "file",
			value: localLogo,
		});
		// Missing local ./ ref must return null (never fall back to RAW_GITHUB_URL)
		assert.equal(resolveLogoRef("./missing.svg", repo, workDir), null);
		// Traversal attempts in local and repo-relative refs
		assert.equal(resolveLogoRef("../outside.svg", repo, workDir), null);
		assert.equal(resolveLogoRef("./sub/../../outside.svg", repo, workDir), null);
		assert.equal(resolveLogoRef("assets/../../secret.svg", repo, workDir), null);
		assert.equal(resolveLogoRef("..", repo, workDir), null);

		// Valid HTTPS URL vs blocked schemes and loopback/private/link-local hosts
		assert.deepEqual(
			resolveLogoRef("https://cdn.example.com/logo.svg", repo, workDir),
			{ kind: "url", value: "https://cdn.example.com/logo.svg" },
		);
		const blockedUrls = [
			"http://cdn.example.com/logo.svg",
			"file:///etc/passwd",
			"javascript:alert(1)",
			"https://localhost/logo.svg",
			"https://api.localhost/logo.svg",
			"https://127.0.0.1/logo.svg",
			"https://10.0.0.5/logo.svg",
			"https://172.16.0.1/logo.svg",
			"https://172.31.255.255/logo.svg",
			"https://192.168.1.10/logo.svg",
			"https://169.254.169.254/latest/meta-data",
			"https://0.0.0.0/logo.svg",
			"https://[::1]/logo.svg",
			"https://[fc00::1]/logo.svg",
			"https://[fd12::1]/logo.svg",
			"https://[fe80::1]/logo.svg",
			"https://[::ffff:127.0.0.1]/logo.svg",
		];
		for (const badUrl of blockedUrls) {
			assert.equal(
				resolveLogoRef(badUrl, repo, workDir),
				null,
				`Expected ${badUrl} to be rejected`,
			);
		}
	});

	it("validates local and remote logo sizes, file types, and MIME headers in fetchLogoDataUri", async () => {
		const dir = makeTempDir();
		const validFile = join(dir, "ok.svg");
		const emptyFile = join(dir, "empty.svg");
		const oversizedFile = join(dir, "huge.svg");
		const nestedDir = join(dir, "folder.svg");
		writeFileSync(validFile, "<svg/>", "utf-8");
		writeFileSync(emptyFile, "", "utf-8");
		writeFileSync(oversizedFile, Buffer.alloc(256 * 1024 + 1, 0x20));
		mkdirSync(nestedDir);

		assert.ok(
			(await fetchLogoDataUri({ kind: "file", value: validFile })).startsWith(
				"data:image/svg+xml;base64,",
			),
		);
		assert.equal(
			await fetchLogoDataUri({ kind: "file", value: join(dir, "nope.svg") }),
			"",
		);
		assert.equal(await fetchLogoDataUri({ kind: "file", value: nestedDir }), "");
		assert.equal(await fetchLogoDataUri({ kind: "file", value: emptyFile }), "");
		assert.equal(
			await fetchLogoDataUri({ kind: "file", value: oversizedFile }),
			"",
		);

		// Soft-404 text/html response must be rejected even on .svg URL
		const soft404Fetch = async () => ({
			ok: true,
			headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
			arrayBuffer: async () => Buffer.from("<html>404</html>"),
		});
		assert.equal(
			await fetchLogoDataUri(
				{ kind: "url", value: "https://cdn.example.com/logo.svg" },
				{ fetchImpl: soft404Fetch },
			),
			"",
		);

		// Generic text/plain falls back to extension (stripping ?query and #hash)
		const textPlainFetch = async () => ({
			ok: true,
			headers: new Headers({ "content-type": "text/plain; charset=utf-8" }),
			arrayBuffer: async () => Buffer.from("<svg/>"),
		});
		assert.ok(
			(
				await fetchLogoDataUri(
					{ kind: "url", value: "https://cdn.example.com/logo.webp?v=1#hash" },
					{ fetchImpl: textPlainFetch },
				)
			).startsWith("data:image/webp;base64,"),
		);

		// Oversized Content-Length rejected before body read
		let bodyRead = false;
		const oversizedHeaderFetch = async () => ({
			ok: true,
			headers: new Headers({
				"content-type": "image/png",
				"content-length": String(256 * 1024 + 10),
			}),
			arrayBuffer: async () => {
				bodyRead = true;
				return Buffer.alloc(256 * 1024 + 10);
			},
		});
		assert.equal(
			await fetchLogoDataUri(
				{ kind: "url", value: "https://cdn.example.com/logo.png" },
				{ fetchImpl: oversizedHeaderFetch },
			),
			"",
		);
		assert.equal(bodyRead, false);

		// Oversized streaming body without Content-Length capped & canceled
		const streamFetch = async () => {
			const body = new ReadableStream({
				start(controller) {
					controller.enqueue(new Uint8Array(150 * 1024));
					controller.enqueue(new Uint8Array(150 * 1024));
					controller.close();
				},
			});
			return new Response(body, {
				status: 200,
				headers: { "content-type": "image/png" },
			});
		};
		assert.equal(
			await fetchLogoDataUri(
				{ kind: "url", value: "https://cdn.example.com/stream.png" },
				{ fetchImpl: streamFetch },
			),
			"",
		);
	});

	it("handles explicit { light, dark } logos, logo: false, stderr warnings, and parallel convention priority in resolveRepoLogos", async () => {
		const repo = {
			name: "demo",
			nameWithOwner: "owner/demo",
			defaultBranchRef: { name: "main" },
		};
		const lightBytes = Buffer.from("<svg id='l'/>");
		const darkBytes = Buffer.from("<svg id='d'/>");

		// logo: false skips all fetches
		let called = false;
		const disabled = await resolveRepoLogos(
			repo,
			{ logo: false },
			{
				fetchImpl: async () => {
					called = true;
					return { ok: false, status: 404 };
				},
			},
		);
		assert.deepEqual(disabled, { light: "", dark: "" });
		assert.equal(called, false);

		// Explicit { light, dark } object
		const explicit = await resolveRepoLogos(
			repo,
			{ logo: { light: "img/l.svg", dark: "img/d.svg" } },
			{
				fetchImpl: createMockFetch([
					["owner/demo/main/img/l.svg", lightBytes],
					["owner/demo/main/img/d.svg", darkBytes],
				]),
			},
		);
		assert.ok(explicit.light.endsWith(lightBytes.toString("base64")));
		assert.ok(explicit.dark.endsWith(darkBytes.toString("base64")));

		// Explicit logo failure logs a warning to stderr
		const warnings = [];
		const origWrite = process.stderr.write.bind(process.stderr);
		process.stderr.write = (chunk) => {
			warnings.push(String(chunk));
			return true;
		};
		try {
			const failed = await resolveRepoLogos(
				repo,
				{ logo: "missing/logo.svg" },
				{ fetchImpl: async () => ({ ok: false, status: 404 }) },
			);
			assert.deepEqual(failed, { light: "", dark: "" });
		} finally {
			process.stderr.write = origWrite;
		}
		assert.equal(warnings.length, 1);
		assert.match(warnings[0], /Warning: failed to load configured logo for owner\/demo/);

		// Parallel convention probing preserves candidate priority even when lower-priority resolves faster
		const firstBytes = Buffer.from("<svg id='first'/>");
		const firstDarkBytes = Buffer.from("<svg id='first-dark'/>");
		const laterBytes = Buffer.from("<svg id='later'/>");
		const priorityFetch = async (url) => {
			if (url.endsWith("owner/demo/main/.luaudocs/public/logo.svg")) {
				await new Promise((r) => setTimeout(r, 20));
				return {
					ok: true,
					headers: new Headers({ "content-type": "image/svg+xml" }),
					arrayBuffer: async () => firstBytes,
				};
			}
			if (url.endsWith("owner/demo/main/.luaudocs/public/logo-dark.svg")) {
				return {
					ok: true,
					headers: new Headers({ "content-type": "image/svg+xml" }),
					arrayBuffer: async () => firstDarkBytes,
				};
			}
			if (url.endsWith("owner/demo/main/logo.svg")) {
				return {
					ok: true,
					headers: new Headers({ "content-type": "image/svg+xml" }),
					arrayBuffer: async () => laterBytes,
				};
			}
			return { ok: false, status: 404 };
		};
		const probed = await resolveRepoLogos(repo, null, {
			fetchImpl: priorityFetch,
		});
		assert.ok(probed.light.endsWith(firstBytes.toString("base64")));
		assert.ok(probed.dark.endsWith(firstDarkBytes.toString("base64")));
	});

	it("sanitizes and XML-escapes repo.url in renderTopReposReadmeBlock", () => {
		const block = renderTopReposReadmeBlock([
			{
				name: "xss",
				nameWithOwner: "owner/xss",
				url: "javascript:alert(1)",
				stargazerCount: 1,
				forkCount: 0,
			},
			{
				name: "attrs",
				nameWithOwner: "owner/attrs",
				url: 'https://github.com/owner/attrs?a=1&b="><script>',
				stargazerCount: 2,
				forkCount: 0,
			},
			{
				name: "unlinked",
				nameWithOwner: "invalid owner/name",
				url: "data:text/html,<script>",
				stargazerCount: 3,
				forkCount: 0,
			},
		]);
		assert.ok(!block.includes("javascript:"));
		assert.ok(!block.includes("data:text/html"));
		assert.ok(!block.includes("<script>"));
		assert.ok(block.includes('href="https://github.com/owner/xss"'));
		assert.ok(
			block.includes(
				'href="https://github.com/owner/attrs?a=1&amp;b=%22%3E%3Cscript%3E"',
			),
		);
		// Third repo has no safe href -> renders bare <picture> without <a>
		assert.equal((block.match(/<a href=/g) || []).length, 2);
		assert.equal((block.match(/<picture>/g) || []).length, 3);
	});

	it("disambiguates colliding repo slugs identically across renderTopRepoAssets and renderTopReposReadmeBlock", () => {
		const repos = [
			{
				name: "core",
				nameWithOwner: "alice/core",
				url: "https://github.com/alice/core",
				stargazerCount: 10,
				forkCount: 1,
			},
			{
				name: "core",
				nameWithOwner: "bob/core",
				url: "https://github.com/bob/core",
				stargazerCount: 9,
				forkCount: 1,
			},
			{
				name: "Core",
				nameWithOwner: "alice/Core",
				url: "https://github.com/alice/Core",
				stargazerCount: 8,
				forkCount: 1,
			},
			{
				name: "unique",
				nameWithOwner: "alice/unique",
				url: "https://github.com/alice/unique",
				stargazerCount: 7,
				forkCount: 0,
			},
		];
		const assets = renderTopRepoAssets(repos);
		const block = renderTopReposReadmeBlock(repos);
		const expectedSlugs = ["alice-core", "bob-core", "alice-core-2", "unique"];
		assert.equal(Object.keys(assets).length, expectedSlugs.length * 2);
		for (const slug of expectedSlugs) {
			assert.ok(assets[`repo-${slug}-card-light.svg`], `missing light ${slug}`);
			assert.ok(assets[`repo-${slug}-card-dark.svg`], `missing dark ${slug}`);
			assert.ok(block.includes(`repo-${slug}-card-light.svg`));
			assert.ok(block.includes(`repo-${slug}-card-dark.svg`));
		}
	});

	it("handles empty trees, branch validation, and push=true against a bare remote in publishToBranch", () => {
		const bareRemote = makeTempDir();
		execFileSync("git", ["init", "--bare"], { cwd: bareRemote, stdio: "ignore" });
		const repo = makeTempDir();
		initTempGitRepo(repo);
		execFileSync("git", ["remote", "add", "origin", bareRemote], {
			cwd: repo,
			stdio: "ignore",
		});

		// Rejects invalid branch names
		assert.throws(
			() => publishToBranch([], "-invalid", false, repo),
			/Invalid git branch name/,
		);
		assert.throws(
			() => publishToBranch([], "bad..branch", false, repo),
			/Invalid git branch name/,
		);

		// Empty tree commit works cleanly (passes "" rather than "\n" to mktree)
		const emptyRes = publishToBranch([], "empty-branch", false, repo);
		assert.equal(emptyRes.updated, true);
		const emptyTreeFiles = execFileSync(
			"git",
			["ls-tree", "--name-only", "refs/heads/empty-branch"],
			{ cwd: repo, encoding: "utf-8" },
		).trim();
		assert.equal(emptyTreeFiles, "");

		// Local-only publish first, then push=true pushes even though local tree is unchanged
		const seedDir = makeTempDir();
		const svgPath = join(seedDir, "repo-flux-card-dark.svg");
		writeFileSync(svgPath, '<svg id="flux"/>\n', "utf-8");

		const localRes = publishToBranch([svgPath], "badges", false, repo);
		assert.equal(localRes.updated, true);
		assert.equal(localRes.pushed, false);

		const pushedRes = publishToBranch([svgPath], "badges", true, repo);
		assert.equal(pushedRes.pushed, true);
		const remoteSha = execFileSync(
			"git",
			["rev-parse", "refs/heads/badges"],
			{ cwd: bareRemote, encoding: "utf-8" },
		).trim();
		assert.equal(remoteSha, pushedRes.commitSha);

		// Re-running push=true when remote already matches is a no-op
		const noOpRes = publishToBranch([svgPath], "badges", true, repo);
		assert.deepEqual(noOpRes, { updated: false, pushed: false });
	});

	it("creates, amends, drops, and guards sync commits in syncReadmeToBranch across shallow clones and concurrent pushes", () => {
		const bareRemote = makeTempDir();
		execFileSync("git", ["init", "--bare", "-b", "main"], { cwd: bareRemote, stdio: "ignore" });

		const humanRepo = makeTempDir();
		execFileSync("git", ["clone", bareRemote, humanRepo], { stdio: "ignore" });
		execFileSync("git", ["config", "user.name", "Kohl"], { cwd: humanRepo, stdio: "ignore" });
		execFileSync("git", ["config", "user.email", "kohl@example.com"], { cwd: humanRepo, stdio: "ignore" });
		mkdirSync(join(humanRepo, ".github"), { recursive: true });
		writeFileSync(join(humanRepo, ".github", "keep.txt"), "keep\n", "utf-8");
		const makeReadme = (header, block) => `${header}\n<!-- REPOS:START -->\n${block}\n<!-- REPOS:END -->\nfooter\n`;
		writeFileSync(join(humanRepo, "README.md"), makeReadme("top", "v1"), "utf-8");
		execFileSync("git", ["add", "."], { cwd: humanRepo, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "feat: initial"], { cwd: humanRepo, stdio: "ignore" });
		execFileSync("git", ["push", "-u", "origin", "main"], { cwd: humanRepo, stdio: "ignore" });
		const u1 = execFileSync("git", ["rev-parse", "HEAD"], { cwd: humanRepo, encoding: "utf-8" }).trim();

		// Shallow depth=1 clone (same as actions/checkout default)
		const ciRepo = makeTempDir();
		execFileSync("git", ["clone", "--depth=1", `file://${bareRemote}`, ciRepo], { stdio: "ignore" });

		// Input validation
		assert.throws(() => syncReadmeToBranch("x", "-bad", false, ciRepo), /Invalid git branch name/);
		assert.throws(() => syncReadmeToBranch("x", "main", false, ciRepo, { readmeFile: "sub/README.md" }), /Invalid root file name/);

		// 1. First sync on top of human commit creates a new bot sync commit
		const c1 = syncReadmeToBranch("v2", "main", true, ciRepo);
		assert.equal(c1.action, "created");
		assert.equal(c1.updated, true);
		assert.equal(c1.pushed, true);
		assert.equal(
			execFileSync("git", ["rev-list", "--count", "main"], { cwd: bareRemote, encoding: "utf-8" }).trim(),
			"2",
		);
		assert.equal(
			execFileSync("git", ["show", "-s", "--format=%an|%ae|%s", "main"], { cwd: bareRemote, encoding: "utf-8" }).trim(),
			`${BOT_NAME}|${BOT_EMAIL}|${README_SYNC_MESSAGE}`,
		);
		assert.equal(
			execFileSync("git", ["cat-file", "blob", "main:.github/keep.txt"], { cwd: bareRemote, encoding: "utf-8" }),
			"keep\n",
		);

		// 2. Identical content is a no-op (does not amend or push)
		const noop = syncReadmeToBranch("v2", "main", true, ciRepo);
		assert.deepEqual(noop, { updated: false, pushed: false, action: "noop", commitSha: c1.commitSha });

		// 3. Subsequent sync amends the existing bot sync commit instead of adding commit noise
		const c2 = syncReadmeToBranch("v3", "main", true, ciRepo);
		assert.equal(c2.action, "amended");
		assert.equal(c2.updated, true);
		assert.equal(c2.pushed, true);
		assert.notEqual(c2.commitSha, c1.commitSha);
		assert.equal(
			execFileSync("git", ["rev-list", "--count", "main"], { cwd: bareRemote, encoding: "utf-8" }).trim(),
			"2",
		);
		assert.equal(
			execFileSync("git", ["rev-parse", "main~1"], { cwd: bareRemote, encoding: "utf-8" }).trim(),
			u1,
		);
		assert.equal(
			execFileSync("git", ["cat-file", "blob", "main:README.md"], { cwd: bareRemote, encoding: "utf-8" }),
			makeReadme("top", "v3"),
		);

		// 4. Reverting back to the parent commit's README drops the redundant sync commit cleanly
		const dropped = syncReadmeToBranch("v1", "main", true, ciRepo);
		assert.equal(dropped.action, "dropped");
		assert.equal(dropped.updated, true);
		assert.equal(dropped.pushed, true);
		assert.equal(dropped.commitSha, u1);
		assert.equal(
			execFileSync("git", ["rev-list", "--count", "main"], { cwd: bareRemote, encoding: "utf-8" }).trim(),
			"1",
		);

		// 5. Concurrent human push (editing README outside markers + adding another file) is never clobbered or amended
		const s1 = syncReadmeToBranch("v2", "main", true, ciRepo);
		assert.equal(s1.action, "created");
		execFileSync("git", ["pull", "--rebase", "origin", "main"], { cwd: humanRepo, stdio: "ignore" });
		writeFileSync(join(humanRepo, "README.md"), makeReadme("top-human", "v2"), "utf-8");
		writeFileSync(join(humanRepo, "notes.txt"), "hi\n", "utf-8");
		execFileSync("git", ["add", "."], { cwd: humanRepo, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", README_SYNC_MESSAGE], { cwd: humanRepo, stdio: "ignore" });
		execFileSync("git", ["push", "origin", "main"], { cwd: humanRepo, stdio: "ignore" });
		const humanTip = execFileSync("git", ["rev-parse", "HEAD"], { cwd: humanRepo, encoding: "utf-8" }).trim();

		const afterHuman = syncReadmeToBranch("v4", "main", true, ciRepo);
		assert.equal(afterHuman.action, "created");
		assert.equal(
			execFileSync("git", ["rev-parse", "main~1"], { cwd: bareRemote, encoding: "utf-8" }).trim(),
			humanTip,
		);
		assert.equal(
			execFileSync("git", ["cat-file", "blob", "main:README.md"], { cwd: bareRemote, encoding: "utf-8" }),
			makeReadme("top-human", "v4"),
		);
		assert.equal(
			execFileSync("git", ["cat-file", "blob", "main:notes.txt"], { cwd: bareRemote, encoding: "utf-8" }),
			"hi\n",
		);

		// 6. Safety guard: a bot commit touching another file alongside README.md is never amended
		execFileSync("git", ["pull", "--rebase", "origin", "main"], { cwd: humanRepo, stdio: "ignore" });
		writeFileSync(join(humanRepo, "README.md"), makeReadme("top-human", "v5"), "utf-8");
		writeFileSync(join(humanRepo, "extra.txt"), "extra\n", "utf-8");
		execFileSync("git", ["add", "."], { cwd: humanRepo, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", README_SYNC_MESSAGE], {
			cwd: humanRepo,
			stdio: "ignore",
			env: {
				...process.env,
				GIT_AUTHOR_NAME: BOT_NAME, GIT_AUTHOR_EMAIL: BOT_EMAIL,
				GIT_COMMITTER_NAME: BOT_NAME, GIT_COMMITTER_EMAIL: BOT_EMAIL,
			},
		});
		execFileSync("git", ["push", "origin", "main"], { cwd: humanRepo, stdio: "ignore" });
		const multiFileBotTip = execFileSync("git", ["rev-parse", "HEAD"], { cwd: humanRepo, encoding: "utf-8" }).trim();

		const afterMultiFile = syncReadmeToBranch("v6", "main", true, ciRepo);
		assert.equal(afterMultiFile.action, "created");
		assert.equal(
			execFileSync("git", ["rev-parse", "main~1"], { cwd: bareRemote, encoding: "utf-8" }).trim(),
			multiFileBotTip,
		);

		// 7. Local-only mode (push=false) creates, amends, and drops on a local branch
		const localRepo = makeTempDir();
		initTempGitRepo(localRepo);
		execFileSync("git", ["checkout", "-b", "main"], { cwd: localRepo, stdio: "ignore" });
		writeFileSync(join(localRepo, "README.md"), makeReadme("local", "l1"), "utf-8");
		execFileSync("git", ["add", "README.md"], { cwd: localRepo, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "feat: local init"], { cwd: localRepo, stdio: "ignore" });
		const localBase = execFileSync("git", ["rev-parse", "main"], { cwd: localRepo, encoding: "utf-8" }).trim();

		const l1 = syncReadmeToBranch("l2", "main", false, localRepo);
		assert.equal(l1.action, "created");
		assert.equal(l1.pushed, false);
		const l2 = syncReadmeToBranch("l3", "main", false, localRepo);
		assert.equal(l2.action, "amended");
		assert.equal(
			execFileSync("git", ["rev-parse", "main~1"], { cwd: localRepo, encoding: "utf-8" }).trim(),
			localBase,
		);
		const l3 = syncReadmeToBranch("l1", "main", false, localRepo);
		assert.equal(l3.action, "dropped");
		assert.equal(l3.commitSha, localBase);
	});

	it("fetches top repos via mocked GraphQL and deduplicates extraTargets case-insensitively", async () => {
		const singleQueries = [];
		const mockFetch = async (_url, init) => {
			const { query, variables } = JSON.parse(init.body);
			if (query.includes("repositories(first: 100")) {
				return {
					ok: true,
					json: async () => ({
						data: {
							user: {
								repositories: {
									nodes: [
										{
											name: "flux",
											nameWithOwner: "kohltastrophe/flux",
											url: "https://github.com/kohltastrophe/flux",
											stargazerCount: 37,
											forkCount: 6,
										},
									],
								},
							},
						},
					}),
				};
			}
			singleQueries.push(`${variables.owner}/${variables.name}`);
			return {
				ok: true,
				json: async () => ({
					data: {
						repository: {
							name: variables.name,
							nameWithOwner: `${variables.owner}/${variables.name}`,
							url: `https://github.com/${variables.owner}/${variables.name}`,
							stargazerCount: 50,
							forkCount: 10,
						},
					},
				}),
			};
		};

		const top = await fetchTopRepos("kohltastrophe", "test-token", {
			fetchImpl: mockFetch,
			config: {
				limit: 8,
				include: [
					"Infinit-Works/Plexer",
					"kohltastrophe/flux",
					"invalid-no-slash",
					"a/b/c",
				],
				exclude: new Set(),
				repos: {
					"infinit-works/plexer": { shape: "puffyDiamond" },
				},
			},
		});
		assert.deepEqual(singleQueries, ["Infinit-Works/Plexer"]);
		assert.deepEqual(
			top.map((r) => r.name),
			["Plexer", "flux"],
		);
	});

	it("performs zero disk mutations during main() --demo --dry-run --write-discord-badge --update-readme", async () => {
		const workDir = makeTempDir();
		const readmePath = join(workDir, "README.md");
		const initialReadme = "before\n<!-- REPOS:START -->\nstale\n<!-- REPOS:END -->\nafter\n";
		writeFileSync(readmePath, initialReadme, "utf-8");

		const code = await main([
			"--demo",
			"--no-logos",
			"--dry-run",
			"--write-discord-badge",
			"--update-readme",
			"-C",
			workDir,
		]);
		assert.equal(code, 0);
		assert.equal(existsSync(join(workDir, ".github", "img")), false);
		assert.equal(readFileSync(readmePath, "utf-8"), initialReadme);
	});

	it("mutates README markers in updateReadmeReposBlock and throws when markers are missing", () => {
		const dir = makeTempDir();
		const readmePath = join(dir, "README.md");
		writeFileSync(
			readmePath,
			"top\n<!-- REPOS:START -->\nold\n<!-- REPOS:END -->\nbottom\n",
			"utf-8",
		);
		const dry = updateReadmeReposBlock(readmePath, "new-block", { dryRun: true });
		assert.equal(dry.changed, true);
		assert.ok(readFileSync(readmePath, "utf-8").includes("\nold\n"));

		const live = updateReadmeReposBlock(readmePath, "new-block");
		assert.equal(live.changed, true);
		assert.equal(
			readFileSync(readmePath, "utf-8"),
			"top\n<!-- REPOS:START -->\nnew-block\n<!-- REPOS:END -->\nbottom\n",
		);

		const badPath = join(dir, "BAD.md");
		writeFileSync(badPath, "no markers here\n", "utf-8");
		assert.throws(
			() => updateReadmeReposBlock(badPath, "x"),
			/Could not locate <!-- REPOS:START --> \.\.\. <!-- REPOS:END -->/,
		);
	});

	it("keeps README.md structure, minimal profile.json, and static link-discord badges valid without coupling to demo star counts", () => {
		const config = loadProfileConfig(join(REPO_ROOT, ".github", "profile.json"));
		assert.equal(config.limit, 8);
		assert.deepEqual(config.include, [
			"kohls-admin/kohls-admin",
			"infinit-works/plexer",
		]);
		assert.equal(config.exclude.size, 0);
		assert.deepEqual(Object.keys(config.repos), [
			"kohltastrophe/luau-reactivity-benchmark",
		]);

		const readme = readFileSync(join(REPO_ROOT, "README.md"), "utf-8");
		assert.ok(readme.includes("<!-- REPOS:START -->"));
		assert.ok(readme.includes("<!-- REPOS:END -->"));
		assert.equal((readme.match(/<p align="center">/g) || []).length, 2);
		assert.ok(!readme.includes('align="left"'));
		assert.ok(!readme.includes("</a> <a"));
		assert.ok(!readme.includes("main/.github/img/hero-"));
		for (const base of [
			"hero-card",
			"hero-web",
			"hero-discord",
			"hero-email",
			"sponsor-github",
			"sponsor-kofi",
			"sponsors",
		]) {
			assert.ok(
				readme.includes(`/badges/${base}-light.svg`),
				`Missing badges/${base}-light.svg in README.md`,
			);
			assert.ok(
				readme.includes(`/badges/${base}-dark.svg`),
				`Missing badges/${base}-dark.svg in README.md`,
			);
		}
		assert.ok(
			readme.includes(`/badges/hero-card-light.svg" width="${HERO_SLOT_W}"`),
			`README hero-card width must match HERO_SLOT_W (${HERO_SLOT_W})`,
		);
		for (const [idx, base] of ["hero-web", "hero-discord", "hero-email"].entries()) {
			assert.ok(
				readme.includes(`/badges/${base}-light.svg" width="${HERO_BTN_SLOTS[idx]}"`),
				`README ${base} width must match HERO_BTN_SLOTS[${idx}] (${HERO_BTN_SLOTS[idx]})`,
			);
		}

		// Star-sorted repos stay in identical order across renderTopRepoAssets and renderTopReposReadmeBlock with monotonic 0..315 OKLCH hues
		const sortedDemo = selectTopRepositories(buildDemoRepos(), { limit: config.limit });
		const demoBlock = renderTopReposReadmeBlock(sortedDemo);
		const demoAssets = renderTopRepoAssets(sortedDemo);
		const blockSlugs = [...demoBlock.matchAll(/repo-([a-z0-9-]+)-card-light\.svg/g)].map(
			(m) => m[1],
		);
		assert.deepEqual(
			blockSlugs,
			sortedDemo.map((r) => repoSlug(r)),
		);
		for (let i = 1; i < sortedDemo.length; i++) {
			assert.ok(
				sortedDemo[i - 1].stargazerCount >= sortedDemo[i].stargazerCount,
				"Top repos must be sorted by stargazerCount descending",
			);
		}
		sortedDemo.forEach((repo, i) => {
			const slug = repoSlug(repo);
			const expectedTheme = resolveRepoTheme(i, sortedDemo.length);
			assert.equal(expectedTheme.hue, i * 45);
			assert.ok(demoAssets[`repo-${slug}-card-dark.svg`].includes(`fill="${expectedTheme.dark.bg}"`));
			assert.ok(demoAssets[`repo-${slug}-card-light.svg`].includes(`fill="${expectedTheme.light.bg}"`));
		});

		// Centralized M3E 1.5.0 Small (40dp) link badges kept in main/.github/img/ for sibling repo READMEs must match generator
		const linkBadges = renderLinkBadgeAssets();
		assert.equal(Object.keys(linkBadges).length, 14);
		assert.equal(Object.keys(renderLinkDiscordAssets()).length, 2);
		for (const mode of ["light", "dark"]) {
			const suffix = mode === "dark" ? "-dark" : "";
			const discordSvg = linkBadges[`link-discord${suffix}.svg`];
			assert.ok(discordSvg.includes('width="40" height="40" viewBox="0 0 40 40"'));
			assert.ok(discordSvg.includes('<circle cx="20" cy="20" r="20"'));
			assert.ok(!discordSvg.includes("<text"), "Discord link button must be icon-only");
			assert.ok(
				contrastRatio(HERO_PALETTE[mode].discordFg, HERO_PALETTE[mode].discordBg) >= 7.0,
			);
			assert.ok(
				contrastRatio(M3E_SURFACE[mode].fg, M3E_SURFACE[mode].chipBg) >= 7.0,
			);
			for (const textOnly of ["docs", "api", "download", "benchmarks"]) {
				const svg = linkBadges[`link-${textOnly}${suffix}.svg`];
				assert.ok(svg.includes('height="40"'), `Expected 40dp height on link-${textOnly}`);
				assert.ok(!svg.includes("<path "), `Text-only link-${textOnly} must not include an icon`);
			}
			for (const [branded, expectedTextX] of [
				["npm", "38"],
				["creator", "39.5"],
			]) {
				const svg = linkBadges[`link-${branded}${suffix}.svg`];
				assert.ok(svg.includes('height="40"'), `Expected 40dp height on link-${branded}`);
				assert.ok(
					svg.includes('transform="translate(16, '),
					`Brand button link-${branded} must use consistent 16px leading icon inset`,
				);
				assert.ok(
					svg.includes(`<text x="${expectedTextX}" y="25"`),
					`Brand button link-${branded} must place label with exact 8px icon gap (x=${expectedTextX})`,
				);
			}
		}
		for (const [name, expectedSvg] of Object.entries(linkBadges)) {
			assertValidSvg(expectedSvg, name);
			assert.ok(!expectedSvg.includes("stroke="), `Expected borderless M3E badge ${name}`);
			assert.equal(
				readFileSync(join(REPO_ROOT, ".github", "img", name), "utf-8"),
				expectedSvg,
			);
		}
	});
});
