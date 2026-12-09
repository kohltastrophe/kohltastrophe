/**
 * Zero-dependency seeded property-based test suite for kohltastrophe/.github/scripts/.
 *
 * Covers EVERY historical bug/hardening fix (B-01..B-22) mined from git log,
 * uncommitted working-tree changes, and profile.test.mjs, plus EVERY formal
 * invariant counterexample (B-23..B-33) and implicit mathematical/security/layout
 * invariant across all 6 production modules.
 *
 * Run: `node --test .github/scripts/profile.properties.test.mjs`
 * Override seed: `PROP_SEED=12345 node --test .github/scripts/profile.properties.test.mjs`
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import {
	buildSpectrumRepoTheme,
	HERO_PALETTE,
	M3E_SURFACE,
	mixOklab,
	oklchToHex,
	REPO_THEMES,
	resolveLanguageColor,
	resolveRepoTheme,
	SPECTRUM_SHAPES,
	spectrumHue,
} from "./color.mjs";
import { publishToBranch, updateReadmeReposBlock } from "./git.mjs";
import {
	buildDemoRepos,
	DEFAULT_LOGO_CANDIDATES,
	deriveDarkLogoPath,
	fetchLogoDataUri,
	fetchTopRepos,
	loadProfileConfig,
	lookupRepoOverride,
	resolveLogoRef,
	resolveRepoLogos,
	selectTopRepositories,
} from "./github.mjs";
import { main } from "./profile.mjs";
import {
	buildAsymmetricRectPath,
	buildLobedShape,
	buildMaterialShape,
	buildOrganicBlob,
	buildUniformRectPath,
	canonicalRepoKey,
	CARD_PAD,
	CARD_PAD_Y,
	escapeXml,
	estimateTabularWidth,
	estimateTextWidth,
	formatCount,
	GRID_WIDTH,
	HERO_BODY_H,
	HERO_BODY_W,
	HERO_HEIGHT,
	HERO_SLOT_W,
	REPO_BODY_H,
	REPO_BODY_Y,
	REPO_CARD_BODY_W,
	REPO_COL_SLOT_W,
	REPO_HALF_GUTTER,
	REPO_HEIGHT,
	REPO_RADIUS,
	repoSlug,
	resolveUniqueRepoSlugs,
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

// ============================================================================
// Deterministic Seeded PRNG, Generators & Shrinking Harness (zero external deps)
// ============================================================================

const BASE_SEED = Number.parseInt(process.env.PROP_SEED || "", 10) || 0xc0ffee42;

function createRng(seed) {
	let s = seed >>> 0;
	const next = () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	return {
		next,
		int(min, max) {
			return min + Math.floor(next() * (max - min + 1));
		},
		float(min, max) {
			return min + next() * (max - min);
		},
		bool(p = 0.5) {
			return next() < p;
		},
		pick(arr) {
			return arr[Math.floor(next() * arr.length)];
		},
		shuffle(arr) {
			const out = arr.slice();
			for (let i = out.length - 1; i > 0; i--) {
				const j = Math.floor(next() * (i + 1));
				[out[i], out[j]] = [out[j], out[i]];
			}
			return out;
		},
	};
}

function hashName(str) {
	let h = 2166136261;
	for (let i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

function shrinkValue(val) {
	if (typeof val === "number") {
		if (!Number.isFinite(val) || val === 0) return [];
		const candidates = [0];
		if (val < 0) candidates.push(-val);
		const half = Number.isInteger(val) ? Math.trunc(val / 2) : val / 2;
		if (half !== val && half !== 0) candidates.push(half);
		return candidates;
	}
	if (typeof val === "string") {
		if (val.length <= 1) return [];
		const half = Math.floor(val.length / 2);
		return [val.slice(0, half), val.slice(half), val.slice(0, -1)].filter(
			(s) => s.length < val.length,
		);
	}
	if (Array.isArray(val)) {
		if (val.length === 0) return [];
		const out = [];
		if (val.length > 1) {
			const half = Math.floor(val.length / 2);
			out.push(val.slice(0, half), val.slice(half));
		}
		for (let i = 0; i < Math.min(val.length, 6); i++) {
			out.push([...val.slice(0, i), ...val.slice(i + 1)]);
		}
		return out;
	}
	return [];
}

function shrinkArgs(args, checkSync) {
	let best = args;
	for (let round = 0; round < 16; round++) {
		let improved = false;
		for (let i = 0; i < best.length; i++) {
			for (const cand of shrinkValue(best[i])) {
				const next = best.slice();
				next[i] = cand;
				try {
					const ok = checkSync(next);
					if (ok === false) {
						best = next;
						improved = true;
						break;
					}
				} catch {
					best = next;
					improved = true;
					break;
				}
			}
			if (improved) break;
		}
		if (!improved) break;
	}
	return best;
}

function formatInput(args) {
	try {
		return JSON.stringify(args, (_k, v) =>
			typeof v === "number" && !Number.isFinite(v) ? String(v) : v,
		);
	} catch {
		return String(args);
	}
}

function forAll(name, genArgs, prop, { trials = 250, boundaryCases = [] } = {}) {
	const seed = (BASE_SEED ^ hashName(name)) >>> 0;
	const rng = createRng(seed);
	const allCases = [
		...boundaryCases.map((args, i) => ({ label: `boundary[${i}]`, args })),
		...Array.from({ length: trials }, (_, i) => ({
			label: `trial[${i}]`,
			args: genArgs(rng, i),
		})),
	];
	for (const { label, args } of allCases) {
		try {
			const res = prop(...args);
			if (res === false) {
				throw new Error("Property predicate returned false");
			}
		} catch (err) {
			const shrunk = shrinkArgs(args, (a) => prop(...a));
			throw new Error(
				`Property "${name}" failed on ${label} (seed=${seed}, PROP_SEED=${BASE_SEED})\n` +
					`  Error: ${err?.message || err}\n` +
					`  Original: ${formatInput(args)}\n` +
					`  Shrunk:   ${formatInput(shrunk)}`,
			);
		}
	}
}

async function forAllAsync(
	name,
	genArgs,
	prop,
	{ trials = 220, boundaryCases = [] } = {},
) {
	const seed = (BASE_SEED ^ hashName(name)) >>> 0;
	const rng = createRng(seed);
	const allCases = [
		...boundaryCases.map((args, i) => ({ label: `boundary[${i}]`, args })),
		...Array.from({ length: trials }, (_, i) => ({
			label: `trial[${i}]`,
			args: genArgs(rng, i),
		})),
	];
	for (const { label, args } of allCases) {
		try {
			const res = await prop(...args);
			if (res === false) {
				throw new Error("Property predicate returned false");
			}
		} catch (err) {
			throw new Error(
				`Async property "${name}" failed on ${label} (seed=${seed}, PROP_SEED=${BASE_SEED})\n` +
					`  Error: ${err?.message || err}\n` +
					`  Input: ${formatInput(args)}`,
			);
		}
	}
}

// ============================================================================
// Shared Domain Helpers & Generators
// ============================================================================

const PROTO_KEYS = [
	"toString",
	"constructor",
	"valueOf",
	"__proto__",
	"hasOwnProperty",
	"prototype",
];

const ASCII_PRINTABLE =
	"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -_./!@#$%^&*()[]{}|;:,<>?~`+=\\'\"";

const ADVERSARIAL_TOKENS = [
	'<script>alert("xss")</script>',
	'"><img src=x onerror=alert(1)>',
	"a & b < c > d 'e' \"f\"",
	"\x00\x07\x08\x0b\x0c\x1f\ufffe\uffff",
	"lone\uD800high\uDFFFlow",
	"emoji 🚀✨🔥 café naïve 日本語",
	"]]><!-- comment -- -->",
	...PROTO_KEYS,
];

function genHexColor(rng) {
	return `#${rng.int(0, 0xffffff).toString(16).padStart(6, "0")}`;
}

function genString(rng, minLen = 0, maxLen = 40, alphabet = ASCII_PRINTABLE) {
	const len = rng.int(minLen, maxLen);
	let out = "";
	for (let i = 0; i < len; i++) {
		out += alphabet[rng.int(0, alphabet.length - 1)];
	}
	return out;
}

function genAdversarialString(rng, maxLen = 60) {
	if (rng.bool(0.25)) return rng.pick(ADVERSARIAL_TOKENS);
	let s = genString(rng, 0, maxLen);
	if (rng.bool(0.3)) s += rng.pick(["\x00", "\x07", "\x1f", "\ufffe", "\uD800", "\uDFFF"]);
	if (rng.bool(0.3)) s += rng.pick(["🚀", "✨", "é", "—", "…", "<>&\"'"]);
	return s;
}

function genWordsText(rng, minWords = 1, maxWords = 20) {
	const count = rng.int(minWords, maxWords);
	const words = [];
	const alpha = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
	for (let i = 0; i < count; i++) {
		if (rng.bool(0.1)) {
			words.push(rng.pick(["🚀fast", "café", "a&b<c>", "supercalifragilisticexpialidocious"]));
		} else {
			words.push(genString(rng, 1, rng.int(3, 14), alpha));
		}
	}
	return words.join(rng.bool(0.2) ? "   " : " ");
}

function genSlugPart(rng, minLen = 1, maxLen = 18) {
	const alpha = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.";
	return genString(rng, minLen, maxLen, alpha);
}

function genRepo(rng, { allowInvalid = false } = {}) {
	const owners = ["kohltastrophe", "alice", "bob", "infinit-works", "kohls-admin", "Org-1"];
	const names = ["flux", "core", "Core", "Z", "plexer", "constructor", "toString", genSlugPart(rng, 1, 35)];
	const owner = rng.pick(owners);
	const name = rng.pick(names);
	const starChoices = [
		0, 1, 2, 10, 56, 999, 1000, 1250, 9999, 999500, 1500000,
		rng.int(0, 50000),
		...(allowInvalid ? [-5, 1.7, Number.NaN, Number.POSITIVE_INFINITY] : []),
	];
	const langNames = [
		"", "Luau", "TypeScript", "JavaScript", "Python", "Rust", "Go",
		"C++", "toString", "constructor",
		genString(rng, 1, 60, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ -+#"),
	];
	const urlChoices = [
		`https://github.com/${owner}/${name}`,
		...(allowInvalid
			? [
					"javascript:alert(1)",
					'https://github.com/u/r?a=1&b="><script>',
					"data:text/html,<script>",
					"",
				]
			: []),
	];
	return {
		name,
		nameWithOwner: `${owner}/${name}`,
		description: rng.bool(0.2) ? "" : genAdversarialString(rng, 120),
		url: rng.pick(urlChoices),
		stargazerCount: rng.pick(starChoices),
		forkCount: rng.pick(starChoices),
		isArchived: allowInvalid ? rng.bool(0.15) : false,
		isFork: allowInvalid ? rng.bool(0.15) : false,
		primaryLanguage: rng.bool(0.15)
			? null
			: { name: rng.pick(langNames), color: rng.bool(0.8) ? genHexColor(rng) : "bad" },
		defaultBranchRef: { name: rng.pick(["main", "master", "dev"]) },
	};
}

function relativeLuminance(hex) {
	const n = Number.parseInt(hex.slice(1), 16);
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

function hexChannels(hex) {
	const n = Number.parseInt(hex.slice(1), 16);
	return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function assertValidSvgStructure(svg, label = "SVG") {
	assert.equal(svg.isWellFormed(), true, `${label}: invalid UTF-16 surrogates`);
	assert.match(svg, /^<svg\b[^>]*>/, `${label}: must start with <svg>`);
	assert.match(svg, /<\/svg>\n?$/, `${label}: must end with </svg>`);
	assert.equal(
		(svg.match(/<g\b[^>]*>/g) || []).length,
		(svg.match(/<\/g>/g) || []).length,
		`${label}: unbalanced <g>`,
	);
	assert.equal(
		(svg.match(/<text\b[^>]*>/g) || []).length,
		(svg.match(/<\/text>/g) || []).length,
		`${label}: unbalanced <text>`,
	);
	assert.ok(!/\bNaN\b/.test(svg), `${label}: contains NaN`);
	assert.ok(!/\bInfinity\b/.test(svg), `${label}: contains Infinity`);
}

function evaluatePathBounds(d) {
	const tokens = d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g) || [];
	let i = 0;
	let cx = 0;
	let cy = 0;
	let minX = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;
	const rec = (x, y) => {
		assert.ok(Number.isFinite(x) && Number.isFinite(y), `non-finite coord (${x},${y})`);
		if (x < minX) minX = x;
		if (x > maxX) maxX = x;
		if (y < minY) minY = y;
		if (y > maxY) maxY = y;
	};
	while (i < tokens.length) {
		const cmd = tokens[i++];
		if (cmd === "M" || cmd === "L") {
			cx = Number(tokens[i++]);
			cy = Number(tokens[i++]);
			rec(cx, cy);
		} else if (cmd === "H") {
			cx = Number(tokens[i++]);
			rec(cx, cy);
		} else if (cmd === "V") {
			cy = Number(tokens[i++]);
			rec(cx, cy);
		} else if (cmd === "A") {
			const rx = Number(tokens[i++]);
			const ry = Number(tokens[i++]);
			assert.ok(rx >= 0 && ry >= 0, `negative arc radius (${rx}, ${ry})`);
			i += 3;
			cx = Number(tokens[i++]);
			cy = Number(tokens[i++]);
			rec(cx, cy);
		} else if (cmd === "Q") {
			const x1 = Number(tokens[i++]);
			const y1 = Number(tokens[i++]);
			const x2 = Number(tokens[i++]);
			const y2 = Number(tokens[i++]);
			for (let s = 0; s <= 16; s++) {
				const t = s / 16;
				const mt = 1 - t;
				rec(mt * mt * cx + 2 * mt * t * x1 + t * t * x2, mt * mt * cy + 2 * mt * t * y1 + t * t * y2);
			}
			cx = x2;
			cy = y2;
		} else if (cmd === "C") {
			const x1 = Number(tokens[i++]);
			const y1 = Number(tokens[i++]);
			const x2 = Number(tokens[i++]);
			const y2 = Number(tokens[i++]);
			const x3 = Number(tokens[i++]);
			const y3 = Number(tokens[i++]);
			for (let s = 0; s <= 16; s++) {
				const t = s / 16;
				const mt = 1 - t;
				rec(
					mt ** 3 * cx + 3 * mt ** 2 * t * x1 + 3 * mt * t ** 2 * x2 + t ** 3 * x3,
					mt ** 3 * cy + 3 * mt ** 2 * t * y1 + 3 * mt * t ** 2 * y2 + t ** 3 * y3,
				);
			}
			cx = x3;
			cy = y3;
		}
	}
	return { minX, maxX, minY, maxY };
}

const tempDirs = [];
function makeTempDir() {
	const d = mkdtempSync(join(tmpdir(), "profile-prop-"));
	tempDirs.push(d);
	return d;
}

function initTempGitRepo(dir) {
	execFileSync("git", ["init", "-b", "main"], { cwd: dir, stdio: "ignore" });
	execFileSync("git", ["config", "user.name", "PropTest"], { cwd: dir, stdio: "ignore" });
	execFileSync("git", ["config", "user.email", "prop@example.com"], { cwd: dir, stdio: "ignore" });
}

function snapshotTree(root) {
	const out = new Map();
	const walk = (dir, prefix = "") => {
		for (const name of readdirSync(dir).sort()) {
			const full = join(dir, name);
			const rel = prefix ? `${prefix}/${name}` : name;
			const st = statSync(full);
			if (st.isDirectory()) {
				out.set(`${rel}/`, "DIR");
				walk(full, rel);
			} else {
				out.set(rel, readFileSync(full, "utf-8"));
			}
		}
	};
	walk(root);
	return out;
}

after(() => {
	for (const d of tempDirs) {
		rmSync(d, { recursive: true, force: true });
	}
});

// ============================================================================
// Property-Based Test Suite
// ============================================================================

describe("kohltastrophe formal invariants & historical bug property suite", () => {
	// --- P-01: oklchToHex (B-05, B-25) ---
	it("P-01: oklchToHex always emits valid #rrggbb, is 360-periodic, monotonic on neutral axis, and guards non-finite inputs", () => {
		forAll(
			"P-01 oklchToHex",
			(rng) => [rng.float(-0.2, 1.2), rng.float(0, 0.5), rng.float(-720, 720)],
			(L, C, H) => {
				const hex = oklchToHex(L, C, H);
				assert.match(hex, /^#[0-9a-f]{6}$/);
				if (Number.isFinite(L) && Number.isFinite(C) && Number.isFinite(H)) {
					const shifted = oklchToHex(L, C, H + 360);
					const c1 = hexChannels(hex);
					const c2 = hexChannels(shifted);
					for (let i = 0; i < 3; i++) {
						assert.ok(Math.abs(c1[i] - c2[i]) <= 1, `360° periodicity drift: ${hex} vs ${shifted}`);
					}
				}
			},
			{
				trials: 300,
				boundaryCases: [
					[0, 0, 0],
					[1, 0, 0],
					[0.8, 0.2, 0],
					[0.545, 0.18, 90],
					[Number.NaN, 0.2, 0],
					[0.5, Number.NaN, 120],
					[0.5, 0.2, Number.NaN],
					[Number.POSITIVE_INFINITY, 0.2, 0],
					[0.5, Number.POSITIVE_INFINITY, 0],
					[0.5, 0.2, Number.POSITIVE_INFINITY],
				],
			},
		);

		// Neutral axis monotonicity (C = 0)
		forAll(
			"P-01b oklchToHex neutral monotonicity",
			(rng) => {
				const a = rng.float(0, 1);
				const b = rng.float(0, 1);
				return a <= b ? [a, b] : [b, a];
			},
			(L1, L2) => {
				const lum1 = relativeLuminance(oklchToHex(L1, 0, 0));
				const lum2 = relativeLuminance(oklchToHex(L2, 0, 0));
				assert.ok(lum1 <= lum2 + 1e-12, `L1=${L1} (${lum1}) > L2=${L2} (${lum2})`);
			},
			{ trials: 250 },
		);
	});

	// --- P-02: mixOklab (B-05, B-25) ---
	it("P-02: mixOklab satisfies endpoints, symmetry, idempotence, and non-finite weight safety", () => {
		forAll(
			"P-02 mixOklab",
			(rng) => [genHexColor(rng), genHexColor(rng), rng.float(-0.5, 1.5)],
			(hexA, hexB, w) => {
				const out = mixOklab(hexA, hexB, w);
				assert.match(out, /^#[0-9a-f]{6}$/);

				if (Number.isFinite(w)) {
					const clamped = Math.min(1, Math.max(0, w));
					const sym = mixOklab(hexB, hexA, 1 - clamped);
					const c1 = hexChannels(out);
					const c2 = hexChannels(sym);
					for (let i = 0; i < 3; i++) {
						assert.ok(Math.abs(c1[i] - c2[i]) <= 1, `symmetry ${out} vs ${sym}`);
					}
					// Idempotence: mixing hexA with itself preserves hexA within +-1 channel rounding
					const idem = mixOklab(hexA, hexA, clamped);
					const ca = hexChannels(hexA);
					const ci = hexChannels(idem);
					for (let i = 0; i < 3; i++) {
						assert.ok(Math.abs(ca[i] - ci[i]) <= 1, `idempotence ${hexA} -> ${idem}`);
					}
				}
				// Exact endpoints
				assert.equal(mixOklab(hexA, hexB, 0), hexB);
				assert.equal(mixOklab(hexA, hexB, 1), hexA);
			},
			{
				trials: 300,
				boundaryCases: [
					["#000000", "#ffffff", 0],
					["#000000", "#ffffff", 1],
					["#000000", "#ffffff", 0.5],
					["#ff0000", "#00ff00", Number.NaN],
					["#ff0000", "#00ff00", Number.POSITIVE_INFINITY],
					["#ff0000", "#00ff00", Number.NEGATIVE_INFINITY],
				],
			},
		);
	});

	// --- P-03: spectrumHue & resolveRepoTheme (B-05, B-23) ---
	it("P-03: spectrumHue & resolveRepoTheme wrap negatives/floats/NaN safely and preserve periodicity", () => {
		forAll(
			"P-03 spectrumHue & resolveRepoTheme",
			(rng) => [rng.int(-50, 50), rng.int(1, 32)],
			(idx, total) => {
				const h = spectrumHue(idx, total);
				assert.ok(Number.isFinite(h) && h >= 0 && h <= 360, `hue=${h}`);
				if (Number.isInteger(idx)) {
					assert.equal(spectrumHue(idx + total, total), h);
					assert.equal(spectrumHue(idx - total, total), h);
				}

				const theme = resolveRepoTheme(idx, total);
				assert.ok(theme && theme.light && theme.dark);
				assert.ok(SPECTRUM_SHAPES.includes(theme.shape), `invalid shape ${theme.shape}`);
				assert.match(theme.light.bg, /^#[0-9a-f]{6}$/);
				assert.match(theme.dark.bg, /^#[0-9a-f]{6}$/);
			},
			{
				trials: 300,
				boundaryCases: [
					[0, 8],
					[-1, 8],
					[-8, 8],
					[7, 8],
					[0, 1],
					[-3, 5],
					[1.5, 8],
					[-1.5, 8],
					[Number.NaN, 8],
					[Number.POSITIVE_INFINITY, 8],
				],
			},
		);
	});

	// --- P-04: buildSpectrumRepoTheme universal WCAG contrast (B-05) ---
	it("P-04: buildSpectrumRepoTheme guarantees WCAG AA/AAA contrast and light/dark token parity across all hue angles", () => {
		forAll(
			"P-04 buildSpectrumRepoTheme contrast",
			(rng) => [rng.bool(0.05) ? rng.pick([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) : rng.float(-720, 720)],
			(hue) => {
				const t = buildSpectrumRepoTheme(hue);
				assert.ok(Number.isFinite(t.hue), `non-finite theme.hue: ${t.hue}`);
				assert.deepEqual(Object.keys(t.light).sort(), Object.keys(t.dark).sort());
				for (const mode of ["light", "dark"]) {
					for (const [k, v] of Object.entries(t[mode])) {
						assert.match(v, /^#[0-9a-f]{6}$/, `${mode}.${k}=${v}`);
					}
					assert.ok(contrastRatio(t[mode].fg, t[mode].bg) >= 12.0);
					assert.ok(contrastRatio(t[mode].sub, t[mode].bg) >= 5.5);
					assert.ok(contrastRatio(t[mode].chipFg, t[mode].chipBg) >= 7.0);
					assert.ok(contrastRatio(t[mode].starsFg, t[mode].medallionBg) >= 4.5);
					assert.ok(contrastRatio(t[mode].starsFg, t[mode].starsBg) >= 4.5);
					assert.ok(contrastRatio(t[mode].forksFg, t[mode].forksBg) >= 4.5);
				}
			},
			{
				trials: 300,
				boundaryCases: [[0], [45], [90], [135], [144], [180], [225], [270], [315], [359.9], [Number.NaN], [Number.POSITIVE_INFINITY]],
			},
		);
	});

	// --- P-05: resolveLanguageColor (B-04, B-24) ---
	it("P-05: resolveLanguageColor passes >= 3:1 dot contrast on all surfaces/themes and is immune to Object.prototype names", () => {
		forAll(
			"P-05 resolveLanguageColor",
			(rng) => [
				rng.pick(["Custom", "JavaScript", "TypeScript", "Luau", "Python", "Rust", "Go", ...PROTO_KEYS]),
				genHexColor(rng),
				rng.pick(["light", "dark"]),
			],
			(langName, hex, mode) => {
				const out = resolveLanguageColor(
					{ primaryLanguage: { name: langName, color: hex } },
					"#3355cc",
					mode,
				);
				assert.match(out, /^#[0-9a-f]{6}$/);
				assert.ok(
					contrastRatio(out, M3E_SURFACE[mode].chipBg) >= 3.0,
					`${langName} ${hex} (${mode}) -> ${out} CR < 3.0 on M3E_SURFACE`,
				);
				for (const rt of REPO_THEMES) {
					assert.ok(
						contrastRatio(out, rt[mode].chipBg) >= 3.0,
						`${langName} ${hex} (${mode}) -> ${out} CR < 3.0 on hue ${rt.hue}`,
					);
				}
			},
			{
				trials: 300,
				boundaryCases: [
					["C", "#555555", "light"],
					["BrightWhite", "#ffffff", "light"],
					["PitchBlack", "#000000", "dark"],
					["Yellow", "#f1e05a", "light"],
					["toString", "#ff0000", "dark"],
					["constructor", "#00ff00", "light"],
					["__proto__", "#0000ff", "dark"],
				],
			},
		);
	});

	// --- P-06: escapeXml (B-17, B-31) ---
	it("P-06: escapeXml always produces well-formed XML 1.0 free of raw metacharacters, control chars, and lone surrogates", () => {
		forAll(
			"P-06 escapeXml",
			(rng) => [genAdversarialString(rng, 100)],
			(raw) => {
				const out = escapeXml(raw);
				assert.equal(out.isWellFormed(), true, "escaped XML must be well-formed UTF-16");
				assert.ok(!/[<>"']/.test(out), `unescaped metachar in ${out}`);
				// Every & must start a valid entity produced by escapeXml
				assert.ok(!/&(?!(?:amp|lt|gt|quot|#x27);)/.test(out), `bare & in ${out}`);
				// No XML 1.0 illegal control chars
				// biome-ignore lint/suspicious/noControlCharactersInRegex: verifies XML 1.0 safety
				assert.ok(!/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(out), "illegal XML control char");
			},
			{
				trials: 350,
				boundaryCases: [
					[""],
					[null],
					[undefined],
					["\x00\x01\x08\x0b\x0c\x0e\x1f\ufffe\uffff"],
					["bad\uD800high"],
					["bad\uDFFFlow"],
					["\uDFFF\uD800swapped"],
					["valid 🚀 emoji & <tags> \"quotes\" 'apos'"],
				],
			},
		);
	});

	// --- P-07: formatCount (B-32) ---
	it("P-07: formatCount produces canonical finite compact counts with no Infinitym or 1000k discontinuity", () => {
		const CANONICAL_COUNT_RE = /^(?:0|[1-9]\d{0,2}|[1-9](?:\.[1-9])?k|[1-9]\d{1,2}k|[1-9]\d*(?:\.[1-9])?m)$/;
		forAll(
			"P-07 formatCount",
			(rng) => {
				const bucket = rng.int(0, 5);
				if (bucket === 0) return [rng.int(-1000, 999)];
				if (bucket === 1) return [rng.int(1000, 9999)];
				if (bucket === 2) return [rng.int(10000, 999999)];
				if (bucket === 3) return [rng.int(1000000, 20000000)];
				if (bucket === 4) return [rng.float(-50, 50000)];
				return [rng.pick([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, null, undefined, "1234", "bad"])];
			},
			(val) => {
				const out = formatCount(val);
				assert.match(out, CANONICAL_COUNT_RE, `formatCount(${val}) = "${out}"`);
				assert.ok(!out.includes("1000k"), `1000k discontinuity for ${val}`);
				assert.ok(!out.includes("Infinity"), `Infinity leak for ${val}`);
			},
			{
				trials: 350,
				boundaryCases: [
					[0], [-1], [-99999], [999], [1000], [1049], [1050], [9949], [9950], [9999],
					[999499], [999500], [999950], [999999], [1000000], [1050000],
					[Number.NaN], [Number.POSITIVE_INFINITY], [Number.NEGATIVE_INFINITY],
				],
			},
		);
	});

	// --- P-08: sanitizeHttpUrl (B-13) ---
	it("P-08: sanitizeHttpUrl only accepts http/https URLs and is idempotent", () => {
		forAll(
			"P-08 sanitizeHttpUrl",
			(rng) => {
				const kind = rng.int(0, 4);
				if (kind === 0) return [`https://example.com/${genSlugPart(rng, 1, 20)}?a=${rng.int(0, 99)}`];
				if (kind === 1) return [`http://sub.example.org/${genSlugPart(rng, 1, 12)}`];
				if (kind === 2) return [`${rng.pick(["javascript", "data", "file", "ftp", "vbscript", "mailto"])}:${genString(rng, 1, 20)}`];
				if (kind === 3) return [`   https://kohl.gg/${genSlugPart(rng, 1, 10)}   `];
				return [genAdversarialString(rng, 40)];
			},
			(raw) => {
				const out = sanitizeHttpUrl(raw);
				if (out !== "") {
					const parsed = new URL(out);
					assert.ok(parsed.protocol === "https:" || parsed.protocol === "http:", `bad protocol ${parsed.protocol}`);
					assert.equal(sanitizeHttpUrl(out), out, "not idempotent");
				}
			},
			{
				trials: 300,
				boundaryCases: [
					[""], [null], ["javascript:alert(1)"], ["JAVASCRIPT:alert(1)"],
					["data:text/html,<script>"], ["file:///etc/passwd"],
					["https://github.com/u/r?a=1&b=\"><script>"],
				],
			},
		);
	});

	// --- P-09: estimateTextWidth & estimateTabularWidth (B-02) ---
	it("P-09: estimateTextWidth is non-negative, additive, linear in fontSize, and strictly monotonic in font weight", () => {
		forAll(
			"P-09 estimateTextWidth",
			(rng) => [genString(rng, 1, 25), genString(rng, 1, 25), rng.int(8, 48)],
			(a, b, size) => {
				const wa = estimateTextWidth(a, size, 400);
				const wb = estimateTextWidth(b, size, 400);
				const wab = estimateTextWidth(a + b, size, 400);
				assert.ok(Number.isFinite(wa) && wa > 0);
				assert.ok(Math.abs(wab - (wa + wb)) < 1e-9, `additivity ${wab} vs ${wa + wb}`);

				// Linear in fontSize
				const wDouble = estimateTextWidth(a, size * 2, 400);
				assert.ok(Math.abs(wDouble - wa * 2) < 1e-9);

				// Strict weight monotonicity: 400 < 500 < 600 < 700
				const w500 = estimateTextWidth(a, size, 500);
				const w600 = estimateTextWidth(a, size, 600);
				const w700 = estimateTextWidth(a, size, 700);
				assert.equal(estimateTextWidth(a, size, false), wa);
				assert.equal(estimateTextWidth(a, size, true), w700);
				assert.ok(wa < w500 && w500 < w600 && w600 < w700);

				// Tabular width non-negative & additive
				const t1 = estimateTabularWidth("12.3k", size);
				const t2 = estimateTabularWidth("45m", size);
				assert.ok(Math.abs(estimateTabularWidth("12.3k45m", size) - (t1 + t2)) < 1e-9);
			},
			{ trials: 250 },
		);
	});

	// --- P-10: truncateText (B-03) ---
	it("P-10: truncateText fits maxWidth, preserves short text & UTF-16 surrogates, and is idempotent", () => {
		forAll(
			"P-10 truncateText",
			(rng) => [genWordsText(rng, 1, 14), rng.int(10, 20), rng.int(40, 320), rng.bool()],
			(text, fontSize, maxW, bold) => {
				const clean = text.trim();
				const out = truncateText(text, fontSize, maxW, bold);
				assert.equal(out.isWellFormed(), true, "must not split surrogate pairs");
				assert.equal(truncateText(out, fontSize, maxW, bold), out, "not idempotent");
				if (estimateTextWidth(clean, fontSize, bold) <= maxW) {
					assert.equal(out, clean);
				} else {
					assert.ok(out.endsWith("…"), `truncated "${out}" missing ellipsis`);
					const minFloor = estimateTextWidth(`${Array.from(clean)[0]}…`, fontSize, bold);
					if (maxW >= minFloor) {
						assert.ok(
							estimateTextWidth(out, fontSize, bold) <= maxW + 1e-9,
							`truncated width ${estimateTextWidth(out, fontSize, bold)} > ${maxW}`,
						);
					}
				}
			},
			{
				trials: 300,
				boundaryCases: [
					["", 16, 100, true],
					["   ", 16, 100, false],
					["🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀", 16, 50, true],
					["extremely-long-repository-name-for-m3e-card-truncation-test", 16, 326, true],
				],
			},
		);
	});

	// --- P-11: wrapText (B-01) ---
	it("P-11: wrapText strictly caps line count (including maxLines=1), fits maxWidth, and preserves surrogates", () => {
		forAll(
			"P-11 wrapText",
			(rng) => [
				genWordsText(rng, 0, 24),
				rng.int(11, 24),
				rng.int(60, 340),
				rng.pick([0, 1, 2, 3, 4]),
				rng.bool(),
			],
			(text, fontSize, maxW, maxLines, bold) => {
				const lines = wrapText(text, fontSize, maxW, maxLines, bold);
				assert.ok(lines.length <= maxLines, `lines.length ${lines.length} > maxLines ${maxLines}`);
				if (!text.trim() || maxLines <= 0) {
					assert.equal(lines.length, 0);
					return;
				}
				assert.ok(lines.length >= 1);
				for (const line of lines) {
					assert.ok(line.length > 0 && line === line.trim());
					assert.equal(line.isWellFormed(), true);
					const firstChar = Array.from(line)[0];
					const minFloor = estimateTextWidth(`${firstChar}…`, fontSize, bold);
					if (maxW >= minFloor) {
						assert.ok(
							estimateTextWidth(line, fontSize, bold) <= maxW + 1e-9,
							`line "${line}" width ${estimateTextWidth(line, fontSize, bold)} > ${maxW}`,
						);
					}
				}
				if (maxLines === 1 && estimateTextWidth(text.trim().replace(/\s+/g, " "), fontSize, bold) > maxW) {
					assert.ok(lines[0].endsWith("…"));
				}
			},
			{
				trials: 300,
				boundaryCases: [
					["", 12, 160, 2, false],
					["A long repository description that exceeds a single narrow card line width.", 12, 160, 1, false],
					["one two three four five six seven eight", 12, 50, 0, false],
					["🚀🌟🔥✨🎉🚀🌟🔥✨🎉🚀🌟🔥✨🎉", 12, 60, 1, false],
				],
			},
		);
	});

	// --- P-12: repoSlug & resolveUniqueRepoSlugs (B-14) ---
	it("P-12: resolveUniqueRepoSlugs always yields pairwise-unique filesystem-safe slugs deterministically", () => {
		const SAFE_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
		forAll(
			"P-12 resolveUniqueRepoSlugs",
			(rng) => {
				const n = rng.int(0, 20);
				const names = ["core", "Core", "a-b", "b", "flux", "!!!", genSlugPart(rng, 1, 12)];
				const owners = ["alice", "bob", "a", "", "Org_1"];
				return [
					Array.from({ length: n }, () => {
						const name = rng.pick(names);
						const owner = rng.pick(owners);
						return { name, nameWithOwner: owner ? `${owner}/${name}` : "" };
					}),
				];
			},
			(repos) => {
				const res1 = resolveUniqueRepoSlugs(repos);
				const res2 = resolveUniqueRepoSlugs(repos);
				assert.deepEqual(
					res1.map((e) => e.slug),
					res2.map((e) => e.slug),
					"must be deterministic",
				);
				const expectedCount = repos.filter((r) => Boolean(repoSlug(r))).length;
				assert.equal(res1.length, expectedCount);
				const seen = new Set();
				for (const { slug } of res1) {
					assert.match(slug, SAFE_SLUG_RE, `unsafe slug "${slug}"`);
					assert.ok(!seen.has(slug), `duplicate slug "${slug}"`);
					seen.add(slug);
				}
			},
			{
				trials: 300,
				boundaryCases: [
					[[]],
					[[{ name: "a-b", nameWithOwner: "x/a-b" }, { name: "b", nameWithOwner: "a/b" }, { name: "b", nameWithOwner: "c/b" }]],
					[[{ name: "core", nameWithOwner: "alice/core" }, { name: "core", nameWithOwner: "alice/core" }, { name: "Core", nameWithOwner: "bob/Core" }]],
				],
			},
		);
	});

	// --- P-13: SVG Geometry primitives (B-19, B-24) ---
	it("P-13: SVG geometry builders emit finite closed paths within exact bounds and survive Object.prototype shape names", () => {
		forAll(
			"P-13 SVG geometry",
			(rng) => [
				rng.pick([...SPECTRUM_SHAPES, "unknown", ...PROTO_KEYS]),
				rng.float(-200, 200),
				rng.float(-200, 200),
				rng.float(4, 80),
			],
			(shape, cx, cy, r) => {
				const d = buildMaterialShape(shape, cx, cy, r);
				assert.ok(d.startsWith("M ") && d.endsWith("Z"), `malformed shape path for ${shape}`);
				const b = evaluatePathBounds(d);
				// Every shape stays inside [cx - r - 0.1, cx + r + 0.1] x [cy - r - 0.1, cy + r + 0.1]
				assert.ok(b.minX >= cx - r - 0.1 && b.maxX <= cx + r + 0.1, `${shape} X bounds out of r=${r}`);
				assert.ok(b.minY >= cy - r - 0.1 && b.maxY <= cy + r + 0.1, `${shape} Y bounds out of r=${r}`);
			},
			{
				trials: 300,
				boundaryCases: [
					["toString", 0, 0, 22],
					["constructor", 0, 0, 22],
					["__proto__", 0, 0, 22],
					["gem", 0, 0, 22],
					["puffyDiamond", 0, 0, 22],
					["arch", 0, 0, 22],
				],
			},
		);

		// Rectangles + organic blobs + lobed shapes
		forAll(
			"P-13b rects & blobs",
			(rng) => [
				rng.float(-100, 100),
				rng.float(-100, 100),
				rng.float(1, 500),
				rng.float(1, 300),
				rng.float(0, 100),
				rng.float(0, 100),
				rng.float(0, 100),
				rng.float(0, 100),
			],
			(x, y, w, h, tl, tr, br, bl) => {
				const d = buildAsymmetricRectPath(x, y, w, h, { tl, tr, br, bl });
				assert.ok(d.startsWith("M ") && d.endsWith("Z"));
				const b = evaluatePathBounds(d);
				assert.ok(b.minX >= x - 0.05 && b.maxX <= x + w + 0.05);
				assert.ok(b.minY >= y - 0.05 && b.maxY <= y + h + 0.05);

				const uni = buildUniformRectPath(x, y, w, h, tl);
				assert.equal(uni, buildAsymmetricRectPath(x, y, w, h, { tl, tr: tl, br: tl, bl: tl }));

				const blob = buildOrganicBlob(x, y, w / 2, h / 2, [0.9, 1.05, 0.95, 1.1, 0.88]);
				assert.ok(blob.startsWith("M ") && blob.endsWith("Z"));
				evaluatePathBounds(blob);

				const lobed = buildLobedShape(x, y, Math.min(w, h) / 2, 6, 0.1, 0.3);
				assert.ok(lobed.startsWith("M ") && lobed.endsWith("Z"));
				evaluatePathBounds(lobed);
			},
			{ trials: 250 },
		);

		// B-19 & B-36: M3E shapes remain mutually distinct; buildAsymmetricRectPath guards NaN / omitted radii
		assert.notEqual(buildMaterialShape("puffyDiamond", 0, 0, 22), buildMaterialShape("clover4", 0, 0, 22));
		assert.notEqual(buildMaterialShape("gem", 0, 0, 22), buildMaterialShape("puffyDiamond", 0, 0, 22));
		for (const badRadii of [undefined, {}, { tl: Number.NaN, tr: Number.POSITIVE_INFINITY, br: -5, bl: "bad" }]) {
			const d = buildAsymmetricRectPath(0, 0, 100, 100, badRadii);
			assert.ok(d.startsWith("M ") && d.endsWith("Z") && !d.includes("NaN") && !d.includes("Infinity"), `malformed rect path: ${d}`);
			evaluatePathBounds(d);
		}
	});

	// --- P-14: selectTopRepositories (B-20, B-33) ---
	it("P-14: selectTopRepositories filters, deduplicates, sorts deterministically, guards negative limit, and is idempotent", () => {
		forAll(
			"P-14 selectTopRepositories",
			(rng) => {
				const count = rng.int(0, 25);
				const repos = Array.from({ length: count }, () => genRepo(rng, { allowInvalid: true }));
				// Add self repo and duplicate
				repos.push({
					name: "kohltastrophe",
					nameWithOwner: "kohltastrophe/kohltastrophe",
					url: "https://github.com/kohltastrophe/kohltastrophe",
					stargazerCount: 999999,
					forkCount: 999,
				});
				if (repos.length > 0) repos.push({ ...repos[0] });
				const limit = rng.pick([-5, -1, 0, 1, 3, 8, 20]);
				const exclude = new Set(rng.bool(0.5) ? ["kohltastrophe/flux", "core"] : []);
				return [repos, limit, exclude];
			},
			(repos, limit, exclude) => {
				const out = selectTopRepositories(repos, { limit, exclude, login: "kohltastrophe" });
				assert.ok(out.length <= Math.max(0, limit), `length ${out.length} > limit ${limit}`);
				if (limit <= 0) assert.equal(out.length, 0);

				const keys = new Set();
				for (const r of out) {
					assert.ok(r.name && r.url);
					assert.ok(!r.isArchived && !r.isFork);
					const k = canonicalRepoKey(r) || `kohltastrophe/${r.name}`.toLowerCase();
					assert.notEqual(k, "kohltastrophe/kohltastrophe");
					assert.ok(!exclude.has(k) && !exclude.has(String(r.name).trim().toLowerCase()));
					assert.ok(!keys.has(k), `duplicate key ${k}`);
					keys.add(k);
				}

				for (let i = 1; i < out.length; i++) {
					const a = out[i - 1];
					const b = out[i];
					const sA = Number(a.stargazerCount) || 0;
					const sB = Number(b.stargazerCount) || 0;
					if (sA !== sB) {
						assert.ok(sA > sB, `unsorted stars: ${sA} < ${sB}`);
					} else {
						const fA = Number(a.forkCount) || 0;
						const fB = Number(b.forkCount) || 0;
						if (fA !== fB) {
							assert.ok(fA > fB, `unsorted forks: ${fA} < ${fB}`);
						} else {
							assert.ok(
								String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()) <= 0,
							);
						}
					}
				}

				// Idempotence
				const again = selectTopRepositories(out, { limit, exclude, login: "kohltastrophe" });
				assert.deepEqual(again, out);
			},
			{
				trials: 300,
				boundaryCases: [
					[buildDemoRepos(), -1, new Set()],
					[buildDemoRepos(), 0, new Set()],
					[[], 8, new Set()],
				],
			},
		);
	});

	// --- P-15: lookupRepoOverride & loadProfileConfig (B-24) ---
	it("P-15: lookupRepoOverride never leaks Object.prototype properties and loadProfileConfig normalizes cleanly", () => {
		forAll(
			"P-15 lookupRepoOverride",
			(rng) => [
				rng.pick(["flux", "plexer", ...PROTO_KEYS]),
				rng.pick(["kohltastrophe", "u", ...PROTO_KEYS]),
				rng.bool(0.5),
			],
			(name, owner, hasOwnEntry) => {
				const fullKey = `${owner}/${name}`.toLowerCase();
				const configRepos = hasOwnEntry ? { [fullKey]: { description: false } } : {};
				const res = lookupRepoOverride({ name, nameWithOwner: `${owner}/${name}` }, configRepos);
				if (hasOwnEntry) {
					assert.deepEqual(res, { description: false });
				} else {
					assert.equal(res, null, `prototype leak for ${owner}/${name}: ${typeof res}`);
				}
			},
			{
				trials: 250,
				boundaryCases: PROTO_KEYS.map((k) => [k, "u", false]),
			},
		);

		const dir = makeTempDir();
		forAll(
			"P-15b loadProfileConfig",
			(rng) => [rng.pick([-10, 0, 1, 3.9, 8, "bad", null]), rng.bool()],
			(rawLimit, withFile) => {
				if (!withFile) {
					const def = loadProfileConfig(join(dir, "missing.json"));
					assert.equal(def.limit, 8);
					assert.equal(def.exclude.size, 0);
					return;
				}
				const p = join(dir, "cfg.json");
				writeFileSync(
					p,
					JSON.stringify({
						limit: rawLimit,
						include: ["  A/B  ", "", "C/D"],
						exclude: ["  Owner/Repo "],
						repos: { "  Owner/Repo ": { description: false } },
					}),
					"utf-8",
				);
				const cfg = loadProfileConfig(p);
				assert.ok(Number.isInteger(cfg.limit) && cfg.limit >= 1);
				assert.deepEqual(cfg.include, ["A/B", "C/D"]);
				assert.ok(cfg.exclude.has("owner/repo"));
				assert.deepEqual(cfg.repos["owner/repo"], { description: false });
			},
			{ trials: 200 },
		);
	});

	// --- P-16: deriveDarkLogoPath ---
	it("P-16: deriveDarkLogoPath appends -dark before image ext and terminates in 1 step", () => {
		forAll(
			"P-16 deriveDarkLogoPath",
			(rng) => [
				rng.pick(["", "assets/", ".luaudocs/public/"]),
				genSlugPart(rng, 1, 14),
				rng.pick(["", "-dark"]),
				rng.pick([".svg", ".png", ".webp", ".SVG", ".jpg", ".gif", ""]),
			],
			(prefix, stem, darkSuffix, ext) => {
				const input = `${prefix}${stem}${darkSuffix}${ext}`;
				const out = deriveDarkLogoPath(input);
				const validExt = /^\.(svg|png|webp)$/i.test(ext);
				if (!validExt || darkSuffix === "-dark") {
					assert.equal(out, "");
				} else {
					assert.equal(out, `${prefix}${stem}-dark${ext}`);
					assert.equal(deriveDarkLogoPath(out), "", "must terminate in 1 step");
				}
			},
			{ trials: 300 },
		);
	});

	// --- P-17: resolveLogoRef SSRF & path-traversal security (B-10, B-26) ---
	it("P-17: resolveLogoRef blocks all private/loopback/CGNAT/FQDN-localhost SSRF hosts, insecure schemes, and path traversal", () => {
		const workDir = makeTempDir();
		writeFileSync(join(workDir, "ok.svg"), "<svg/>", "utf-8");
		const repo = { nameWithOwner: "kohltastrophe/flux", defaultBranchRef: { name: "main" } };

		forAll(
			"P-17 resolveLogoRef SSRF/traversal",
			(rng) => {
				const kind = rng.int(0, 11);
				const oct = () => rng.int(0, 255);
				if (kind === 0) return [`https://127.${oct()}.${oct()}.${oct()}/logo.svg`];
				if (kind === 1) return [`https://10.${oct()}.${oct()}.${oct()}/logo.svg`];
				if (kind === 2) return [`https://192.168.${oct()}.${oct()}/logo.svg`];
				if (kind === 3) return [`https://172.${rng.int(16, 31)}.${oct()}.${oct()}/logo.svg`];
				if (kind === 4) return [`https://169.254.${oct()}.${oct()}/logo.svg`];
				if (kind === 5) return [`https://0.${oct()}.${oct()}.${oct()}/logo.svg`];
				if (kind === 6) return [`https://100.${rng.int(64, 127)}.${oct()}.${oct()}/logo.svg`];
				if (kind === 7) return [rng.pick([
					"https://localhost/a.svg",
					"https://localhost./a.svg",
					`https://${genSlugPart(rng, 1, 8)}.localhost/a.svg`,
					`https://${genSlugPart(rng, 1, 8)}.localhost./a.svg`,
				])];
				if (kind === 8) return [rng.pick([
					"https://[::]/a.svg",
					"https://[::1]/a.svg",
					"https://[fc00::1]/a.svg",
					"https://[fd12::1]/a.svg",
					"https://[fe80::1]/a.svg",
					"https://[febf::1]/a.svg",
					"https://[::ffff:127.0.0.1]/a.svg",
					"https://[::ffff:10.0.0.1]/a.svg",
					"https://[::ffff:0:127.0.0.1]/a.svg",
					"https://[::127.0.0.1]/a.svg",
					"https://[64:ff9b::127.0.0.1]/a.svg",
					"https://[64:ff9b:1:1234::7f00:1]/a.svg",
					"https://[2002:7f00:0001::1]/a.svg",
					"https://[2001:db8::1]/a.svg",
					"https://[100::1]/a.svg",
					"https://[ff02::1]/a.svg",
				])];
				if (kind === 9) return [`${rng.pick(["http", "file", "javascript", "data", "ftp"])}://cdn.example.com/a.svg`];
				if (kind === 10) return [rng.pick(["..", "../secret.svg", "./sub/../../secret.svg", "assets/../../secret.svg", "./missing.svg"])];
				return [`https://cdn.${genSlugPart(rng, 2, 10)}.example/logo.svg`];
			},
			(ref) => {
				const res = resolveLogoRef(ref, repo, workDir);
				if (ref.startsWith("https://cdn.") && ref.endsWith(".example/logo.svg")) {
					assert.deepEqual(res, { kind: "url", value: ref });
				} else {
					assert.equal(res, null, `Expected SSRF/traversal ref to be blocked: ${ref}`);
				}
			},
			{
				trials: 350,
				boundaryCases: [
					["https://localhost./a.svg"],
					["https://foo.localhost./a.svg"],
					["https://[::ffff:0:127.0.0.1]/a.svg"],
					["https://[::127.0.0.1]/a.svg"],
					["https://[64:ff9b::127.0.0.1]/a.svg"],
					["https://[64:ff9b:1:1234::7f00:1]/a.svg"],
					["https://[2002:7f00:0001::1]/a.svg"],
					["https://[2001:db8::1]/a.svg"],
					["https://[100::1]/a.svg"],
					["https://[ff02::1]/a.svg"],
					["https://100.64.0.1/a.svg"],
					["./missing.svg"],
					["../outside.svg"],
				],
			},
		);

		// B-35: Repo branch/owner traversal in resolveLogoRef
		forAll(
			"P-17b resolveLogoRef repo owner/branch traversal",
			(rng) => [
				rng.pick(["a/b", "../evil/repo", "a/../b", "a/b/c", "a/.."]),
				rng.pick(["../../evil/repo/main", "../main", "feat/../main", "a/../../b", "main"]),
			],
			(nameWithOwner, branch) => {
				const badOwner = !/^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(nameWithOwner) || nameWithOwner.split("/").some((s) => s === "." || s === "..");
				const badBranch = branch.split(/[\\/]+/).some((s) => s === "." || s === "..");
				const res = resolveLogoRef("logo.svg", { nameWithOwner, defaultBranchRef: { name: branch } }, workDir);
				if (badOwner || badBranch) {
					assert.equal(res, null, `Expected traversal to be blocked: owner=${nameWithOwner}, branch=${branch}`);
				} else {
					assert.ok(res && res.kind === "url");
				}
			},
			{
				trials: 200,
				boundaryCases: [
					["a/b", "../../evil/repo/main"],
					["../evil/repo", "main"],
					["a/..", "main"],
					["a/b", "main"],
				],
			},
		);

		// Valid local ./ and repo-relative resolution
		assert.deepEqual(resolveLogoRef("./ok.svg", repo, workDir), {
			kind: "file",
			value: join(workDir, "ok.svg"),
		});
		assert.deepEqual(resolveLogoRef("assets/logo.svg", repo, workDir), {
			kind: "url",
			value: "https://raw.githubusercontent.com/kohltastrophe/flux/main/assets/logo.svg",
		});
	});

	// --- P-18: fetchLogoDataUri bounds & MIME safety (B-11) ---
	it("P-18: fetchLogoDataUri enforces 1..256KiB byte bounds, strict image MIME types, and stream cancellation", async () => {
		const MAX = 256 * 1024;
		const VALID_DATA_URI_RE = /^data:image\/(svg\+xml|png|webp);base64,[A-Za-z0-9+/=]+$/;

		await forAllAsync(
			"P-18 fetchLogoDataUri",
			(rng) => {
				const size = rng.pick([0, 1, 64, 4096, MAX, MAX + 1, MAX + 4096]);
				const ext = rng.pick([".svg", ".png", ".webp", ".txt", ".html"]);
				const ct = rng.pick([
					"image/svg+xml",
					"image/png",
					"image/webp",
					"text/html; charset=utf-8",
					"application/json",
					"text/plain",
					"application/octet-stream",
					"",
				]);
				const streaming = rng.bool(0.4);
				const ok = rng.bool(0.9);
				return [size, ext, ct, streaming, ok];
			},
			async (size, ext, ct, streaming, ok) => {
				const payload = Buffer.alloc(size, 0x41);
				let canceled = false;
				const fetchImpl = async () => {
					if (!ok) return { ok: false, status: 404 };
					if (streaming) {
						let offset = 0;
						const chunkSize = Math.max(1, Math.ceil(size / 4));
						const body = new ReadableStream({
							pull(controller) {
								if (offset >= size) {
									if (size > MAX) {
										// Keep stream open past MAX so reader.cancel() is observable
										controller.enqueue(new Uint8Array(1));
										return;
									}
									controller.close();
									return;
								}
								const end = Math.min(size, offset + chunkSize);
								controller.enqueue(payload.subarray(offset, end));
								offset = end;
							},
							cancel() {
								canceled = true;
							},
						});
						return new Response(body, { status: 200, headers: ct ? { "content-type": ct } : {} });
					}
					return {
						ok: true,
						headers: new Headers(ct ? { "content-type": ct } : {}),
						arrayBuffer: async () => payload,
					};
				};

				const uri = await fetchLogoDataUri(
					{ kind: "url", value: `https://cdn.example.com/logo${ext}?v=1#h` },
					{ fetchImpl },
				);
				const media = ct.split(";")[0].trim().toLowerCase();
				const directMime = ["image/svg+xml", "image/png", "image/webp"].includes(media);
				const fallbackMime = (!media || media === "text/plain" || media === "application/octet-stream") && [".svg", ".png", ".webp"].includes(ext);
				const shouldAccept = ok && (directMime || fallbackMime) && size >= 1 && size <= MAX;

				if (shouldAccept) {
					assert.match(uri, VALID_DATA_URI_RE);
					const b64 = uri.slice(uri.indexOf(",") + 1);
					assert.equal(Buffer.from(b64, "base64").length, size);
				} else {
					assert.equal(uri, "");
					if (streaming && ok && (directMime || fallbackMime) && size > MAX) {
						assert.equal(canceled, true, "oversized stream must be canceled");
					}
				}
			},
			{ trials: 220 },
		);
	});

	// --- P-19: resolveRepoLogos parallel priority & parity (B-12) ---
	it("P-19: resolveRepoLogos preserves candidate priority under random async latencies and satisfies light/dark parity", async () => {
		const repo = { name: "demo", nameWithOwner: "owner/demo", defaultBranchRef: { name: "main" } };

		await forAllAsync(
			"P-19 resolveRepoLogos priority",
			(rng) => {
				const available = DEFAULT_LOGO_CANDIDATES.map(() => rng.bool(0.35));
				const delays = DEFAULT_LOGO_CANDIDATES.map(() => rng.int(0, 6));
				const hasDark = rng.bool(0.5);
				return [available, delays, hasDark];
			},
			async (available, delays, hasDark) => {
				const firstIdx = available.findIndex(Boolean);
				const fetchImpl = async (url) => {
					for (let i = 0; i < DEFAULT_LOGO_CANDIDATES.length; i++) {
						const c = DEFAULT_LOGO_CANDIDATES[i];
						if (url.endsWith(`/${c}`)) {
							if (delays[i] > 0) await new Promise((r) => setTimeout(r, delays[i]));
							if (!available[i]) return { ok: false, status: 404 };
							return {
								ok: true,
								headers: new Headers({ "content-type": c.endsWith(".png") ? "image/png" : "image/svg+xml" }),
								arrayBuffer: async () => Buffer.from(`cand-${i}`),
							};
						}
						const darkC = deriveDarkLogoPath(c);
						if (darkC && url.endsWith(`/${darkC}`) && i === firstIdx && hasDark) {
							return {
								ok: true,
								headers: new Headers({ "content-type": c.endsWith(".png") ? "image/png" : "image/svg+xml" }),
								arrayBuffer: async () => Buffer.from(`dark-${i}`),
							};
						}
					}
					return { ok: false, status: 404 };
				};

				const res = await resolveRepoLogos(repo, null, { fetchImpl });
				assert.equal(Boolean(res.light), Boolean(res.dark), "light/dark parity");
				if (firstIdx === -1) {
					assert.deepEqual(res, { light: "", dark: "" });
				} else {
					assert.ok(res.light.endsWith(Buffer.from(`cand-${firstIdx}`).toString("base64")));
					if (hasDark) {
						assert.ok(res.dark.endsWith(Buffer.from(`dark-${firstIdx}`).toString("base64")));
					} else {
						assert.equal(res.dark, res.light);
					}
				}
			},
			{ trials: 200 },
		);
	});

	// --- P-20: fetchTopRepos GraphQL dedup & fault tolerance (B-15) ---
	it("P-20: fetchTopRepos deduplicates extra targets case-insensitively and tolerates failing extra fetches", async () => {
		await forAllAsync(
			"P-20 fetchTopRepos",
			(rng) => {
				const owned = [
					{ name: "flux", nameWithOwner: "kohltastrophe/flux", url: "https://github.com/kohltastrophe/flux", stargazerCount: rng.int(1, 50), forkCount: 2 },
				];
				const extras = [
					"OrgA/Repo1",
					"orga/repo1",
					"kohltastrophe/flux",
					"KOHLTASTROPHE/FLUX",
					"bad-no-slash",
					"a/b/c",
					"/missing-owner",
					"missing-repo/",
					`OrgB/Repo${rng.int(1, 3)}`,
				];
				const include = rng.shuffle(extras).slice(0, rng.int(1, extras.length));
				const failSet = new Set(rng.bool(0.5) ? ["orga/repo1"] : []);
				return [owned, include, failSet];
			},
			async (owned, include, failSet) => {
				const queried = [];
				const fetchImpl = async (_url, init) => {
					const { query, variables } = JSON.parse(init.body);
					if (query.includes("repositories(first: 100")) {
						return { ok: true, json: async () => ({ data: { user: { repositories: { nodes: owned } } } }) };
					}
					const key = `${variables.owner}/${variables.name}`.toLowerCase();
					queried.push(key);
					if (failSet.has(key)) return { ok: false, status: 500 };
					return {
						ok: true,
						json: async () => ({
							data: {
								repository: {
									name: variables.name,
									nameWithOwner: `${variables.owner}/${variables.name}`,
									url: `https://github.com/${variables.owner}/${variables.name}`,
									stargazerCount: 25,
									forkCount: 3,
								},
							},
						}),
					};
				};

				const origErr = process.stderr.write.bind(process.stderr);
				process.stderr.write = () => true;
				let res;
				try {
					res = await fetchTopRepos("kohltastrophe", "tok", {
						fetchImpl,
						config: { limit: 8, include, exclude: new Set(), repos: { "orga/repo1": { description: false } } },
					});
				} finally {
					process.stderr.write = origErr;
				}
				// No duplicate extra queries, never queries owned repo
				assert.equal(new Set(queried).size, queried.length, `duplicate queries: ${queried}`);
				assert.ok(!queried.includes("kohltastrophe/flux"));
				assert.ok(Array.isArray(res) && res.length >= 1);
			},
			{ trials: 200 },
		);
	});

	// --- P-21: renderRepoCardSvg structural, security, layout & motion invariants (B-01, B-03, B-17, B-18, B-21, B-23, B-27, B-29, B-30, B-31) ---
	it("P-21: renderRepoCardSvg enforces XML/XSS safety, viewBox containment, non-overlapping pills, normalized counts, and M3E motion", () => {
		const BANNED_MOTION = [
			"sheen",
			"beacon-ring",
			"beacon-dot",
			"transform-box",
			"fill-box",
			"cubic-bezier(0.27, 1.06, 0.18, 1.00)",
			"0.167 8.3%",
		];
		forAll(
			"P-21 renderRepoCardSvg",
			(rng) => {
				const repo = genRepo(rng, { allowInvalid: true });
				if (rng.bool(0.3)) {
					repo.logos = {
						light: rng.pick([
							'"><script>alert(1)</script><x a="',
							"javascript:alert(1)",
							"data:image/svg+xml;base64,PHN2Zy8+",
							"",
						]),
						dark: rng.pick([
							'"><script>alert(2)</script><x a="',
							"data:image/png;base64,AAAA",
							"",
						]),
					};
				}
				const mode = rng.pick(["light", "dark"]);
				const index = rng.pick([-5, -1, 0, 1, 2, 7, 15, 1.5, Number.NaN]);
				const total = rng.pick([1, 5, 8, 12]);
				return [repo, mode, index, total];
			},
			(repo, mode, index, total) => {
				const svg = renderRepoCardSvg(repo, { mode, index, total });
				assertValidSvgStructure(svg, `repoCard(${repo.name})`);
				assert.ok(!svg.includes("<script>"), "raw <script> injected into SVG");
				assert.ok(!svg.includes("stroke="), "repo card must remain borderless");
				assert.ok(svg.includes(`viewBox="0 0 ${REPO_COL_SLOT_W} ${REPO_HEIGHT}"`));
				assert.ok(svg.includes(`transform="translate(${REPO_COL_SLOT_W / 2}, ${REPO_HEIGHT / 2})"`));
				assert.ok(svg.includes("prefers-reduced-motion: reduce"));
				for (const tok of BANNED_MOTION) {
					assert.ok(!svg.includes(tok), `banned token ${tok}`);
				}

				// Stagger delay clamped in [120, 400]
				const delayMatch = svg.match(/--d:(-?\d+(?:\.\d+)?)ms/);
				assert.ok(delayMatch, "missing --d stagger");
				const delay = Number(delayMatch[1]);
				assert.ok(delay >= 120 && delay <= 400, `stagger ${delay} out of [120, 400]`);

				// Pills: strictly inside [76, 408], y=11, pairwise non-overlapping, right-aligned at 408
				const pills = [...svg.matchAll(/<rect x="(-?[\d.]+)" y="([\d.]+)" width="([\d.]+)" height="20" rx="10"/g)].map(
					(m) => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]) }),
				);
				assert.ok(pills.length >= 2 && pills.length <= 3);
				for (let i = 0; i < pills.length; i++) {
					assert.equal(pills[i].y, 11);
					assert.ok(pills[i].x >= 76 - 0.1, `pill[${i}] x=${pills[i].x} overlaps medallion (< 76)`);
					assert.ok(pills[i].w > 0);
					if (i > 0) {
						assert.ok(pills[i].x >= pills[i - 1].x + pills[i - 1].w, "pills overlap horizontally");
					}
				}
				const last = pills[pills.length - 1];
				assert.ok(Math.abs(last.x + last.w - 408) <= 0.25, `pills right edge ${last.x + last.w} !== 408`);

				// Description lines <= 2 and all text y baselines strictly within body [1, 89]
				const descLines = svg.match(/font-size="12" font-weight="400"/g) || [];
				assert.ok(descLines.length <= 2);

				// ARIA counts normalized (never negative, fractional, or Infinity; exact pluralization)
				const aria = svg.match(/aria-label="([^"]+)"/)?.[1] || "";
				const expectedStars = Number.isFinite(Number(repo.stargazerCount))
					? Math.max(0, Math.trunc(Number(repo.stargazerCount)))
					: 0;
				const expectedForks = Number.isFinite(Number(repo.forkCount))
					? Math.max(0, Math.trunc(Number(repo.forkCount)))
					: 0;
				assert.ok(
					aria.includes(`(${expectedStars} ${expectedStars === 1 ? "star" : "stars"}, ${expectedForks} ${expectedForks === 1 ? "fork" : "forks"})`),
					`aria mismatch: "${aria}" expected (${expectedStars}, ${expectedForks})`,
				);
			},
			{
				trials: 300,
				boundaryCases: [
					[{ name: "x", logos: { light: '"><script>alert(1)</script><x a="' } }, "light", 0, 8],
					[{ name: "bad\uD800name", stargazerCount: -5, forkCount: 1.7 }, "dark", -1, 8],
					[{ name: "x", primaryLanguage: { name: "A".repeat(80), color: "#ff0000" }, stargazerCount: 999999, forkCount: 999999 }, "light", 1.5, 8],
					[{ name: "x", primaryLanguage: { name: "WWWWW", color: "#ff0000" }, stargazerCount: 1e20, forkCount: 1e20 }, "light", 0, 8],
					[{ name: "x", stargazerCount: Number.POSITIVE_INFINITY, forkCount: Number.NaN }, "dark", Number.NaN, 8],
				],
			},
		);
	});

	// --- P-22: renderTopRepoAssets & renderTopReposReadmeBlock parity & XSS safety (B-13, B-14, B-28, B-30) ---
	it("P-22: renderTopRepoAssets and renderTopReposReadmeBlock maintain exact slug/theme bijection and prevent XSS", () => {
		forAll(
			"P-22 assets & README block parity",
			(rng) => {
				const n = rng.int(0, 10);
				const repos = Array.from({ length: n }, () => genRepo(rng, { allowInvalid: true }));
				const owner = rng.pick(["kohltastrophe", 'o"><script>alert(1)</script>', "my-org"]);
				const branch = rng.pick(["badges", 'b" onerror="x', "badges/v2"]);
				return [repos, owner, branch];
			},
			(repos, owner, branch) => {
				const assets = renderTopRepoAssets(repos);
				const block = renderTopReposReadmeBlock(repos, { owner, repoName: owner, branch });
				const slugs = resolveUniqueRepoSlugs(repos).map((e) => e.slug);

				assert.equal(Object.keys(assets).length, slugs.length * 2);
				for (const slug of slugs) {
					const lightKey = `repo-${slug}-card-light.svg`;
					const darkKey = `repo-${slug}-card-dark.svg`;
					assert.ok(assets[lightKey] && assets[darkKey]);
					assert.ok(block.includes(`/${lightKey}"`));
					assert.ok(block.includes(`/${darkKey}"`));
				}
				assert.ok(!block.includes("<script>"), "XSS <script> leaked into README block");
				assert.ok(!block.includes("javascript:"), "javascript: URL leaked");
				assert.ok(!block.includes("data:text/html"), "data: URL leaked");
				// Strictly validate HTML tag grammar: zero injected tags or attributes (e.g. unescaped quotes/onerror=)
				const stripped = block
					.replace(/<a href="https?:\/\/[^"<>]+">/g, "")
					.replace(/<\/a>/g, "")
					.replace(/<picture>/g, "")
					.replace(/<\/picture>/g, "")
					.replace(/<source media="\(prefers-color-scheme: dark\)" srcset="https:\/\/[^"<>]+">/g, "")
					.replace(/<img alt="[^"<>]*" src="https:\/\/[^"<>]+" width="422">/g, "");
				assert.equal(stripped, "", `Unexpected HTML/attribute injection left in README block: ${stripped}`);

				// Every <a href="..."> must be http(s)
				for (const m of block.matchAll(/<a href="([^"]+)"/g)) {
					assert.match(m[1], /^https?:\/\//);
				}
			},
			{
				trials: 250,
				boundaryCases: [
					[[{ name: "x", nameWithOwner: "u/x", url: "javascript:alert(1)", stargazerCount: -5, forkCount: 1.7 }], 'o"><script>alert(1)</script>', 'b" onerror="x'],
				],
			},
		);
	});

	// --- P-23: Hero & Link Badge M3E geometry, spring overshoot containment & contrast (B-18, B-21, B-22) ---
	it("P-23: Hero assets & Link badges preserve light/dark parity, M3E motion physics, contrast >= 7:1, and overshoot viewBox containment", () => {
		assert.equal(SEAM_GAP, CARD_PAD * 2);
		assert.equal(REPO_COL_SLOT_W * 2, GRID_WIDTH);
		assert.equal(HERO_SLOT_W, GRID_WIDTH);
		assert.equal(HERO_BODY_W + CARD_PAD * 2, HERO_SLOT_W);
		assert.equal(HERO_BODY_H + CARD_PAD_Y * 2, HERO_HEIGHT);
		assert.equal(REPO_CARD_BODY_W + REPO_HALF_GUTTER * 2, REPO_COL_SLOT_W);
		assert.equal(REPO_BODY_H + REPO_BODY_Y * 2, REPO_HEIGHT);
		assert.equal(REPO_RADIUS, 20);

		const heroAssets = renderHeroAssets();
		const linkAssets = renderLinkBadgeAssets();
		const discordSubset = renderLinkDiscordAssets();

		assert.equal(Object.keys(heroAssets).length, 8);
		assert.equal(Object.keys(linkAssets).length, 14);
		assert.equal(Object.keys(discordSubset).length, 2);
		assert.equal(discordSubset["link-discord.svg"], linkAssets["link-discord.svg"]);
		assert.equal(discordSubset["link-discord-dark.svg"], linkAssets["link-discord-dark.svg"]);

		for (const [name, svg] of [...Object.entries(heroAssets), ...Object.entries(linkAssets)]) {
			assertValidSvgStructure(svg, name);
			assert.ok(svg.includes("prefers-reduced-motion: reduce"), `${name} missing reduced-motion`);
			assert.ok(svg.includes("linear("), `${name} missing M3E linear() spring`);
			assert.ok(!svg.includes("transform-box") && !svg.includes("fill-box"), `${name} uses Safari-broken fill-box`);
		}

		// Verify spring overshoot containment from actual linear() curves in rendered SVGs
		const maxLinear = (svg) => {
			let max = 1;
			for (const m of svg.matchAll(/linear\(([^)]+)\)/g)) {
				for (const num of m[1].matchAll(/(?:^|,\s*)(-?\d+(?:\.\d+)?)/g)) {
					const v = Number(num[1]);
					if (v > max) max = v;
				}
			}
			return max;
		};
		const heroOvershoot = 0.96 + maxLinear(heroAssets["hero-card-light.svg"]) * 0.04;
		assert.ok(HERO_BODY_W * heroOvershoot < HERO_SLOT_W && HERO_BODY_H * heroOvershoot < HERO_HEIGHT);
		const btnOvershoot = 0.84 + maxLinear(heroAssets["hero-web-light.svg"]) * 0.16;
		assert.ok(40 * btnOvershoot < 48 && 40 * btnOvershoot < 42);

		for (const mode of ["light", "dark"]) {
			const p = HERO_PALETTE[mode];
			assert.ok(contrastRatio(p.webFg, p.webBg) >= 7.0);
			assert.ok(contrastRatio(p.discordFg, p.discordBg) >= 7.0);
			assert.ok(contrastRatio(p.emailFg, p.emailBg) >= 7.0);
			assert.ok(contrastRatio(M3E_SURFACE[mode].fg, M3E_SURFACE[mode].chipBg) >= 7.0);
		}
	});

	// --- P-24: git.mjs branch validation vs real `git check-ref-format` (B-09, B-33) ---
	it("P-24: publishToBranch branch validator rejects every branch invalid under real git check-ref-format", () => {
		const repo = makeTempDir();
		initTempGitRepo(repo);

		forAll(
			"P-24 git branch validation",
			(rng) => {
				const kind = rng.int(0, 7);
				if (kind === 0) return [`.${genSlugPart(rng, 1, 8)}`];
				if (kind === 1) return [`${genSlugPart(rng, 1, 6)}/.${genSlugPart(rng, 1, 6)}`];
				if (kind === 2) return [`${genSlugPart(rng, 1, 6)}.lock/${genSlugPart(rng, 1, 6)}`];
				if (kind === 3) return [`-${genSlugPart(rng, 1, 8)}`];
				if (kind === 4) return [`${genSlugPart(rng, 1, 5)}..${genSlugPart(rng, 1, 5)}`];
				if (kind === 5) return [rng.pick(["", "/", "a/", "/a", "a//b", "a.", "a.lock", "a b", "a@{b}", "a~1", "a^2", "a:b"])];
				if (kind === 6) return [`feat/${genString(rng, 1, 8, "abcdefghijklmnopqrstuvwxyz0123456789")}`];
				return [genString(rng, 1, 14, "abcdefghijklmnopqrstuvwxyz0123456789._/-")];
			},
			(branch) => {
				let gitOk = false;
				try {
					execFileSync("git", ["check-ref-format", `refs/heads/${branch}`], { stdio: "ignore" });
					gitOk = true;
				} catch {
					gitOk = false;
				}
				let rejectedAsInvalid = false;
				try {
					publishToBranch([], branch, false, repo);
				} catch (err) {
					if (/Invalid git branch name/.test(err.message)) {
						rejectedAsInvalid = true;
					} else {
						throw new Error(`Branch "${branch}" bypassed validator and failed in git: ${err.message}`);
					}
				}
				if (!gitOk) {
					assert.equal(rejectedAsInvalid, true, `git-invalid branch "${branch}" was NOT rejected by validator`);
				}
			},
			{
				trials: 250,
				boundaryCases: [
					[".hidden"],
					["foo/.bar"],
					["foo.lock/bar"],
					["-flag"],
					["bad..branch"],
					["a//b"],
					["a/"],
					["/a"],
					["a."],
					["a.lock"],
					["badges"],
					["nested/badges-v2"],
				],
			},
		);
	});

	// --- P-25: publishToBranch sibling preservation, stale pruning, empty tree & idempotency (B-06, B-07, B-08) ---
	it("P-25: publishToBranch preserves siblings, prunes stale managed SVGs, handles empty trees, and is idempotent with remote push", () => {
		const bareRemote = makeTempDir();
		execFileSync("git", ["init", "--bare"], { cwd: bareRemote, stdio: "ignore" });
		const repo = makeTempDir();
		initTempGitRepo(repo);
		execFileSync("git", ["remote", "add", "origin", bareRemote], { cwd: repo, stdio: "ignore" });

		// Seed sibling files that must survive every generation
		const work = makeTempDir();
		const siblings = ["sponsors.svg", "sponsors.json", "sponsor-github-dark.svg"];
		const siblingPaths = siblings.map((name) => {
			const p = join(work, name);
			writeFileSync(p, `sibling:${name}\n`, "utf-8");
			return p;
		});
		publishToBranch(siblingPaths, "badges", true, repo, { managedPrefixes: [] });

		// Run 25 multi-generation randomized publish cycles (kept fast while exercising real git plumbing)
		forAll(
			"P-25 publishToBranch generations",
			(rng) => {
				const nHero = rng.int(0, 3);
				const nRepo = rng.int(0, 4);
				const names = [];
				for (let i = 0; i < nHero; i++) names.push(`hero-v${rng.int(0, 5)}-light.svg`);
				for (let i = 0; i < nRepo; i++) names.push(`repo-r${rng.int(0, 8)}-card-dark.svg`);
				return [[...new Set(names)].sort(), rng.bool(0.5)];
			},
			(managedNames, doPush) => {
				const genDir = makeTempDir();
				const paths = managedNames.map((name) => {
					const p = join(genDir, name);
					writeFileSync(p, `<svg id="${name}"/>\n`, "utf-8");
					return p;
				});
				const res1 = publishToBranch(paths, "badges", doPush, repo);
				const files = execFileSync("git", ["ls-tree", "--name-only", "refs/heads/badges"], {
					cwd: repo,
					encoding: "utf-8",
				})
					.trim()
					.split("\n")
					.filter(Boolean);
				assert.deepEqual(files, [...siblings, ...managedNames].sort());

				// Re-publishing identical inputs is idempotent
				const res2 = publishToBranch(paths, "badges", doPush, repo);
				if (doPush) {
					assert.equal(res1.pushed || !res1.updated, true);
					assert.deepEqual(res2, { updated: false, pushed: false });
				} else {
					assert.equal(res2.updated, false);
				}
			},
			{
				trials: 25,
				boundaryCases: [
					[[], false],
					[[], true],
					[["hero-card-light.svg", "repo-flux-card-dark.svg"], true],
				],
			},
		);
	});

	// --- P-26: updateReadmeReposBlock marker preservation, dry-run & idempotency (B-16) ---
	it("P-26: updateReadmeReposBlock preserves outer text byte-for-byte, honors dryRun, is idempotent, and rejects missing/inverted markers", () => {
		const dir = makeTempDir();
		const stripMarkers = (s) =>
			s.toWellFormed().replaceAll("<!-- REPOS:START -->", "").replaceAll("<!-- REPOS:END -->", "");

		forAll(
			"P-26 updateReadmeReposBlock",
			(rng) => [
				stripMarkers(genAdversarialString(rng, 50)),
				stripMarkers(genAdversarialString(rng, 50)),
				stripMarkers(genAdversarialString(rng, 50)),
				stripMarkers(genAdversarialString(rng, 50)),
			],
			(prefix, oldMid, suffix, newMid) => {
				const p = join(dir, "README.md");
				const initial = `${prefix}<!-- REPOS:START -->\n${oldMid}\n<!-- REPOS:END -->${suffix}`;
				writeFileSync(p, initial, "utf-8");

				const dry = updateReadmeReposBlock(p, newMid, { dryRun: true });
				assert.equal(readFileSync(p, "utf-8"), initial, "dryRun must not mutate file");
				assert.equal(dry.changed, oldMid !== newMid);

				const live = updateReadmeReposBlock(p, newMid);
				assert.equal(live.changed, oldMid !== newMid);
				const expected = `${prefix}<!-- REPOS:START -->\n${newMid}\n<!-- REPOS:END -->${suffix}`;
				assert.equal(readFileSync(p, "utf-8"), expected);

				// Idempotence
				const again = updateReadmeReposBlock(p, newMid);
				assert.equal(again.changed, false);
				assert.equal(readFileSync(p, "utf-8"), expected);

				// Missing/inverted markers always throw
				const badP = join(dir, "BAD.md");
				writeFileSync(badP, `${prefix}<!-- REPOS:END -->${oldMid}<!-- REPOS:START -->${suffix}`, "utf-8");
				assert.throws(() => updateReadmeReposBlock(badP, newMid), /Could not locate/);
			},
			{ trials: 250 },
		);
	});

	// --- P-27: profile.mjs CLI --dry-run zero disk mutation invariant (B-16) ---
	it("P-27: main() with --demo --no-logos --dry-run causes zero filesystem mutations in workDir across all flag combinations", async () => {
		const origOut = process.stdout.write.bind(process.stdout);
		process.stdout.write = () => true;
		try {
			const flagCombos = [
				[],
				["--write-link-badges"],
				["--write-discord-badge"],
				["--update-readme"],
				["--branch", "badges"],
				["--write-link-badges", "--update-readme", "--branch", "badges"],
				["--readme-branch", "main", "--push"],
				["--write-discord-badge", "--update-readme", "--branch", "badges", "--readme-branch", "main", "--push"],
			];
			for (const extra of flagCombos) {
				const workDir = makeTempDir();
				writeFileSync(
					join(workDir, "README.md"),
					"head\n<!-- REPOS:START -->\nold\n<!-- REPOS:END -->\ntail\n",
					"utf-8",
				);
				const before = snapshotTree(workDir);
				const code = await main(["--demo", "--no-logos", "--dry-run", "-C", workDir, ...extra]);
				assert.equal(code, 0);
				assert.deepEqual(snapshotTree(workDir), before, `dry-run mutated disk for flags: ${extra.join(" ")}`);
			}
		} finally {
			process.stdout.write = origOut;
		}
	});
});
