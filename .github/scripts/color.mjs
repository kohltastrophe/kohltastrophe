/** OKLCH/Oklab color math, M3E surface tokens, and kohl.gg spectrum repo themes.
 * Canonical defaults mirror https://kohl.gg/theme/tokens.json (m3e-1.5.0). */
import { clamp } from "./svg-primitives.mjs";

export const KOHL_THEME_TOKENS_URL = "https://kohl.gg/theme/tokens.json";

export const HERO_PALETTE = Object.freeze({
	light: Object.freeze({
		bg: "#ebeff7", blobA: "#d5e1ff", blobB: "#cbede8", blobC: "#e3dcf6",
		chipBg: "#e3e7f1", chipText: "#4a5266", chipDot: "#2563eb",
		title: "#0c0e14", body: "#4a5266",
		webBg: "#e3ecff", webFg: "#173c8a",
		discordBg: "#e8eaff", discordFg: "#2b3185",
		emailBg: "#ddf4ee", emailFg: "#0e4d41",
	}),
	dark: Object.freeze({
		bg: "#111319", blobA: "#1e2a4a", blobB: "#102e34", blobC: "#261c3d",
		chipBg: "#171a22", chipText: "#e9eaee", chipDot: "#60a5fa",
		title: "#e9eaee", body: "#969ba6",
		webBg: "#172440", webFg: "#b7d0ff",
		discordBg: "#1d2144", discordFg: "#c6cbff",
		emailBg: "#112829", emailFg: "#9ce8d6",
	}),
});

export const M3E_SURFACE = Object.freeze({
	light: Object.freeze({ bg: "#ebeff7", fg: "#0c0e14", sub: "#4a5266", chipBg: "#e3e7f1", chipFg: "#4a5266" }),
	dark: Object.freeze({ bg: "#111319", fg: "#e9eaee", sub: "#969ba6", chipBg: "#171a22", chipFg: "#e9eaee" }),
});

export const SPECTRUM_RAINBOW = Object.freeze({ l: 0.8, c: 0.2 });
export const SPECTRUM_RAINBOW_LIGHT = Object.freeze({ l: 0.76, c: 0.22 });
export const SPECTRUM_SHAPES = Object.freeze(["cookie9", "softBurst", "clover4", "flower", "gem", "arch", "puffyDiamond", "sunny"]);
const SPECTRUM_LANGUAGE_OKLCH = Object.freeze({
	JavaScript: [0.82, 0.16, 95], TypeScript: [0.76, 0.14, 245], Luau: [0.76, 0.15, 265],
	Python: [0.78, 0.14, 150], Rust: [0.76, 0.15, 40], Go: [0.78, 0.14, 210],
});

const toSrgb = (x) => {
	const v = clamp(Number.isFinite(x) ? x : 0, 0, 1);
	return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
};
const toLinear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const inGamut = (rgb) => rgb.every((v) => v >= -1e-5 && v <= 1 + 1e-5);
const rgbToHex = (rgb) =>
	`#${rgb.map((v) => Math.round(toSrgb(v) * 255).toString(16).padStart(2, "0")).join("")}`;

function oklabToLinearRgb(L, a, b) {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
}

function hexToOklab(hex) {
	const n = Number.parseInt(String(hex || "").replace(/^#/, ""), 16) || 0;
	const [r, g, b] = [16, 8, 0].map((shift) => toLinear(((n >> shift) & 0xff) / 255));
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
}

/** Converts an OKLCH color (L in 0..1, C >= 0, H in degrees) into a gamut-mapped sRGB hex string. */
export function oklchToHex(L, C, H) {
	const l = clamp(Number.isFinite(L) ? L : 0, 0, 1);
	const c = Math.max(0, Number.isFinite(C) ? C : 0);
	const rad = ((Number.isFinite(H) ? H : 0) * Math.PI) / 180;
	const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
	let rgb = oklabToLinearRgb(l, c * cos, c * sin);
	if (!inGamut(rgb)) {
		let [lo, hi] = [0, c];
		for (let i = 0; i < 18; i++) {
			const mid = (lo + hi) / 2;
			if (inGamut(oklabToLinearRgb(l, mid * cos, mid * sin))) lo = mid;
			else hi = mid;
		}
		rgb = oklabToLinearRgb(l, lo * cos, lo * sin);
	}
	return rgbToHex(rgb);
}

/** Perceptually blends two sRGB hex colors in Oklab (`weightA` in 0..1). */
export function mixOklab(hexA, hexB, weightA) {
	const [a, b] = [hexToOklab(hexA), hexToOklab(hexB)];
	const w = clamp(Number.isFinite(weightA) ? weightA : 0, 0, 1);
	return rgbToHex(oklabToLinearRgb(...a.map((v, i) => v * w + b[i] * (1 - w))));
}

/** Computes Kohl's signature kohl.gg spectrum hue angle for item `index` of `total`. */
export function spectrumHue(index = 0, total = SPECTRUM_SHAPES.length) {
	const idx = Number.isFinite(Number(index)) ? Math.trunc(Number(index)) : 0;
	const rawTotal = Number(total);
	const count = Number.isFinite(rawTotal) && rawTotal >= 1 ? Math.trunc(rawTotal) : SPECTRUM_SHAPES.length;
	return Math.round((((((idx % count) + count) % count) * 360) / count) * 10) / 10;
}

function buildTone(surface, accent, tint, [bgA, subA, subW, chipA, chipW, medW, starW, starsFgW, forkW, forkFgW, forkIconA, forkIconW]) {
	const bg = mixOklab(accent, bgA, 0.1);
	return Object.freeze({
		...surface, bg, accent,
		sub: mixOklab(tint, subA, subW), chipBg: mixOklab(accent, chipA, 0.15), chipFg: mixOklab(tint, surface.fg, chipW),
		medallionBg: mixOklab(accent, bg, medW), starsBg: mixOklab(accent, bg, starW),
		starsFg: starsFgW ? mixOklab(tint, surface.fg, starsFgW) : tint, starsIcon: accent,
		forksBg: mixOklab(accent, bg, forkW), forksFg: mixOklab(tint, surface.fg, forkFgW),
		forksIcon: mixOklab(accent, forkIconA ?? surface.fg, forkIconW),
	});
}

/** Builds a light + dark colored tonal M3E repo card theme from a single OKLCH spectrum hue angle. */
export function buildSpectrumRepoTheme(hueDeg, { shape = "cookie9" } = {}) {
	const hue = Number.isFinite(Number(hueDeg)) ? Number(hueDeg) : 0;
	const darkAccent = oklchToHex(SPECTRUM_RAINBOW.l, SPECTRUM_RAINBOW.c, hue);
	const lightAccent = oklchToHex(SPECTRUM_RAINBOW_LIGHT.l, SPECTRUM_RAINBOW_LIGHT.c, hue);
	const lightIcon = oklchToHex(0.54, 0.19, hue);
	const lightFg = oklchToHex(0.36, 0.14, hue);
	return Object.freeze({
		hue, shape,
		light: Object.freeze({
			...buildTone(M3E_SURFACE.light, lightAccent, lightFg,
				["#ebeff7", "#4a5266", 0.18, "#e3e7f1", 0.35, 0.2, 0.16, 0, 0.1, 0.85, lightFg, 0.72]),
			starsIcon: lightIcon,
		}),
		dark: buildTone(M3E_SURFACE.dark, darkAccent, darkAccent,
			["#111319", "#969ba6", 0.16, "#171a22", 0.24, 0.21, 0.17, 0.72, 0.12, 0.58, null, 0.86]),
	});
}

export const REPO_THEMES = Object.freeze(
	SPECTRUM_SHAPES.map((shape, i) => buildSpectrumRepoTheme(spectrumHue(i, SPECTRUM_SHAPES.length), { shape })),
);

/** Resolves the spectrum theme and M3E shape for a card at `index` of `total`. */
export function resolveRepoTheme(index = 0, total = SPECTRUM_SHAPES.length) {
	const idx = Number.isFinite(Number(index)) ? Math.trunc(Number(index)) : 0;
	const n = SPECTRUM_SHAPES.length;
	const shapeIdx = ((idx % n) + n) % n;
	return total === REPO_THEMES.length
		? REPO_THEMES[shapeIdx]
		: buildSpectrumRepoTheme(spectrumHue(idx, total), { shape: SPECTRUM_SHAPES[shapeIdx] });
}

/** Normalizes a repository primary language dot color in OKLCH so light & dark modes pass >= 3:1 contrast. */
export function resolveLanguageColor(repo, fallback, mode = "dark") {
	const langName = String(repo?.primaryLanguage?.name || "").trim();
	if (Object.hasOwn(SPECTRUM_LANGUAGE_OKLCH, langName)) {
		const [L, C, H] = SPECTRUM_LANGUAGE_OKLCH[langName];
		return oklchToHex(mode === "dark" ? L : clamp(L - 0.24, 0.46, 0.56), C, H);
	}
	const raw = String(repo?.primaryLanguage?.color || "").trim();
	if (!/^#[0-9a-fA-F]{6}$/.test(raw)) return fallback;
	const [L, a, b] = hexToOklab(raw);
	const C = Math.hypot(a, b);
	const H = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
	const [lLo, lHi, cLo] = mode === "dark" ? [0.74, 0.84, 0.1] : [0.42, 0.55, 0.09];
	return oklchToHex(clamp(L, lLo, lHi), C < 0.02 ? 0 : clamp(C, cLo, 0.16), H);
}
