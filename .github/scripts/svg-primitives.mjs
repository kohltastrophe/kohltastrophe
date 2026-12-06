/** Shared layout constants, SVG style/shape builders, text measurement/wrapping, and XML/URL/slug helpers. */

export const DEFAULT_LOGIN = "kohltastrophe";
export const DEFAULT_REPO_LIMIT = 8;
export const RAW_GITHUB_URL = "https://raw.githubusercontent.com";

// Canonical 844px float-free centered bento grid (4px H margin -> 8px seams, 1px V margin + 6px GitHub strut -> 8px seams)
export const CARD_PAD = 4;
export const CARD_PAD_Y = 1;
export const SEAM_GAP = CARD_PAD * 2;
export const GRID_WIDTH = 844;
export const HERO_SLOT_W = GRID_WIDTH;
export const HERO_BODY_X = CARD_PAD;
export const HERO_BODY_Y = CARD_PAD_Y;
export const HERO_BODY_W = HERO_SLOT_W - CARD_PAD * 2;
export const HERO_BODY_H = 168;
export const HERO_HEIGHT = HERO_BODY_H + CARD_PAD_Y * 2;
export const HERO_RADIUS = 28;
export const HERO_BTN_BODY_H = 40;
export const HERO_BTN_SLOT_W = HERO_BTN_BODY_H + CARD_PAD * 2;
export const HERO_BTN_PAD_Y = CARD_PAD_Y;
export const HERO_BTN_HEIGHT = HERO_BTN_BODY_H + HERO_BTN_PAD_Y * 2;
export const HERO_BTN_RADIUS = HERO_BTN_BODY_H / 2;
export const HERO_BTN_SLOTS = Object.freeze([HERO_BTN_SLOT_W, HERO_BTN_SLOT_W, HERO_BTN_SLOT_W]);
export const REPO_COL_SLOT_W = GRID_WIDTH / 2;
export const REPO_HALF_GUTTER = CARD_PAD;
export const REPO_CARD_BODY_W = REPO_COL_SLOT_W - REPO_HALF_GUTTER * 2;
export const REPO_BODY_Y = CARD_PAD_Y;
export const REPO_BODY_H = 88;
export const REPO_HEIGHT = REPO_BODY_H + CARD_PAD_Y * 2;
export const REPO_RADIUS = 20;

export const PROFILE_COPY = Object.freeze({
	title: "Hi, I'm Kohl",
	headline: "Systems & Developer Tooling",
	bio: "I create libraries and developer tooling with minimal overhead and clean ergonomics.",
});

export const DISCORD_ICON_PATH =
	"M20.317 4.37a19.8 19.8 0 0 0-4.885-1.515a.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.3 18.3 0 0 0-5.487 0a13 13 0 0 0-.617-1.25a.08.08 0 0 0-.079-.037A19.7 19.7 0 0 0 3.677 4.37a.1.1 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.08.08 0 0 0 .031.057a19.9 19.9 0 0 0 5.993 3.03a.08.08 0 0 0 .084-.028a14 14 0 0 0 1.226-1.994a.076.076 0 0 0-.041-.106a13 13 0 0 1-1.872-.892a.077.077 0 0 1-.008-.128a10 10 0 0 0 .372-.292a.07.07 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.07.07 0 0 1 .078.01q.181.149.373.292a.077.077 0 0 1-.006.127a12.3 12.3 0 0 1-1.873.892a.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.08.08 0 0 0 .084.028a19.8 19.8 0 0 0 6.002-3.03a.08.08 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.03M8.02 15.33c-1.182 0-2.157-1.085-2.157-2.419c0-1.333.956-2.419 2.157-2.419c1.21 0 2.176 1.096 2.157 2.42c0 1.333-.956 2.418-2.157 2.418m7.975 0c-1.183 0-2.157-1.085-2.157-2.419c0-1.333.955-2.419 2.157-2.419c1.21 0 2.176 1.096 2.157 2.42c0 1.333-.946 2.418-2.157 2.418";
export const EMAIL_ICON_PATH =
	"M4.2 4h15.6a2.4 2.4 0 0 1 2.35 1.91l-9.4 5.87a1.42 1.42 0 0 1-1.5 0L1.85 5.91A2.4 2.4 0 0 1 4.2 4ZM1.8 7.85l8.9 5.55a2.45 2.45 0 0 0 2.6 0l8.9-5.55v9.75a2.4 2.4 0 0 1-2.4 2.4H4.2a2.4 2.4 0 0 1-2.4-2.4V7.85Z";
export const CREATOR_STORE_ICON_PATH =
	"M3.3 0l-1.7 6.4l4.4 1.2l.5-2l7.8 2.1l1.2-4.4zM9 9.9l-7.8-2.1l-1.2 4.4l12.2 3.3l1.8-6.5l-4.4-1.2z";
export const NPM_ICON_PATH = "M0 0h12v12h-6v-9H3v9H0V0z";
export const STAT_ICON_PATHS = Object.freeze({
	stars: "M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z",
	forks: "M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z",
});
export const FONT_STACK = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif";

// biome-ignore lint/suspicious/noControlCharactersInRegex: strips XML 1.0 illegal control characters
const INVALID_XML_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g;
const XML_ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };

export const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
export const safeCount = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0);
const slugify = (raw) => String(raw || "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
export const repoSlug = (repo) => slugify(repo?.name);
export const canonicalRepoKey = (r) => String(typeof r === "string" ? r : r?.nameWithOwner || "").trim().toLowerCase();
export const escapeXml = (text) =>
	String(text ?? "").toWellFormed().replace(INVALID_XML_CHARS_RE, "").replace(/[&<>"']/g, (ch) => XML_ENTITIES[ch]);

/** Assigns collision-free slugs for a repo list (disambiguating duplicate repo names by owner). */
export function resolveUniqueRepoSlugs(repos) {
	const counts = new Map();
	const valid = (repos || []).map((repo) => ({ repo, base: repoSlug(repo) })).filter(({ base }) => base);
	for (const { base } of valid) counts.set(base, (counts.get(base) || 0) + 1);
	const used = new Set(valid.filter(({ base }) => counts.get(base) === 1).map(({ base }) => base));
	return valid.map(({ repo, base }) => {
		if (counts.get(base) === 1) return { repo, slug: base };
		const owner = slugify(String(repo?.nameWithOwner || "").split("/")[0]);
		const candidate = owner ? `${owner}-${base}` : base;
		let slug = candidate;
		for (let n = 2; used.has(slug); n++) slug = `${candidate}-${n}`;
		used.add(slug);
		return { repo, slug };
	});
}

/** Sanitizes a URL to http/https only. */
export function sanitizeHttpUrl(raw) {
	const trimmed = String(raw || "").trim();
	if (!trimmed || !URL.canParse(trimmed)) return "";
	const parsed = new URL(trimmed);
	return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
}

/** Formats star/fork counts compactly (0-999 exact, 1.2k at 1000+, 1m at 999500+). */
export function formatCount(value) {
	const n = safeCount(value);
	const fmt = (v, unit) => `${(Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, "")}${unit}`;
	if (n < 1000) return String(n);
	if (n < 10_000) return fmt(n / 1000, "k");
	return n < 999_500 ? `${Math.round(n / 1000)}k` : fmt(n / 1_000_000, "m");
}

/** Builds a scoped SVG `<style>` block with shared font, fade keyframe, and reduced-motion rule. */
export function buildSvgStyle({ rules, keyframes, reducedMotionSelectors }) {
	const selectors = reducedMotionSelectors ?? rules.map((r) => r.match(/^\.[a-z0-9-]+/)?.[0]).filter(Boolean);
	return [
		"  <style>",
		`    .font { font-family: ${FONT_STACK}; -webkit-font-smoothing: antialiased; }`,
		...rules.map((r) => `    ${r}`),
		"    @keyframes m3e-fade { from { opacity: 0; } to { opacity: 1; } }",
		...keyframes.map((k) => `    ${k}`),
		`    @media (prefers-reduced-motion: reduce) { ${selectors.join(", ")} { animation: none; opacity: 1; transform: none; } }`,
		"  </style>",
	].join("\n");
}

// Blended cross-platform sans-serif ASCII (0x20-0x7E) advance widths in em units (50% Noto Sans, 30% Inter, 20% Liberation Sans)
const ASCII_EM_WIDTHS = [
	0.27, 0.276, 0.415, 0.624, 0.59, 0.888, 0.693, 0.241, 0.326, 0.326, 0.504, 0.601, 0.276, 0.366, 0.276, 0.35,
	0.586, 0.519, 0.58, 0.583, 0.591, 0.575, 0.583, 0.567, 0.583, 0.583, 0.276, 0.28, 0.601, 0.601, 0.601, 0.482,
	0.942, 0.66, 0.655, 0.68, 0.726, 0.592, 0.559, 0.743, 0.738, 0.306, 0.408, 0.644, 0.543, 0.891, 0.75, 0.775,
	0.627, 0.775, 0.648, 0.6, 0.594, 0.733, 0.64, 0.949, 0.631, 0.62, 0.597, 0.329, 0.35, 0.329, 0.521, 0.47,
	0.304, 0.56, 0.602, 0.511, 0.602, 0.568, 0.339, 0.603, 0.598, 0.246, 0.246, 0.532, 0.246, 0.897, 0.597, 0.594,
	0.602, 0.602, 0.386, 0.498, 0.334, 0.598, 0.523, 0.783, 0.528, 0.524, 0.501, 0.385, 0.427, 0.385, 0.601,
];
const TABULAR_EM = { ".": 0.29, k: 0.56, K: 0.56, m: 0.84, M: 0.84 };

/** Estimates rendered width of sans-serif text for pill sizing, chip placement, and line wrapping. */
export function estimateTextWidth(text, fontSize = 14, boldOrWeight = false) {
	let units = 0;
	for (const ch of String(text || "")) {
		const code = ch.charCodeAt(0);
		units += code >= 32 && code <= 126 ? ASCII_EM_WIDTHS[code - 32] : ch === "…" ? 0.83 : 0.56;
	}
	const weight = typeof boldOrWeight === "number" ? boldOrWeight : boldOrWeight ? 700 : 400;
	return units * fontSize * (weight <= 400 ? 1 : weight <= 500 ? 1.015 : weight <= 600 ? 1.06 : 1.075);
}

/** Estimates rendered width of tabular-nums count labels. */
export function estimateTabularWidth(text, fontSize = 11) {
	let units = 0;
	for (const ch of String(text || "")) {
		units += ch >= "0" && ch <= "9" ? 0.59 : Object.hasOwn(TABULAR_EM, ch) ? TABULAR_EM[ch] : 0.55;
	}
	return units * fontSize;
}

/** Truncates text cleanly with an ellipsis so it fits within `maxWidth`. */
export function truncateText(text, fontSize, maxWidth, bold = false, wordBreak = false) {
	const clean = String(text || "").trim();
	if (!clean || estimateTextWidth(clean, fontSize, bold) <= maxWidth) return clean;
	let chars = Array.from(clean);
	while (chars.length > 1) {
		const tail = wordBreak ? chars.join("") : "";
		const lastSpace = wordBreak ? tail.lastIndexOf(" ") : -1;
		chars = lastSpace > 12 ? Array.from(tail.slice(0, lastSpace)) : chars.slice(0, -1);
		const candidate = `${chars.join("").trimEnd()}…`;
		if (estimateTextWidth(candidate, fontSize, bold) <= maxWidth) return candidate;
	}
	return `${chars[0] || ""}…`;
}

/** Word-wraps text into at most `maxLines` lines fitting `maxWidth`. */
export function wrapText(text, fontSize, maxWidth, maxLines = 2, bold = false) {
	const words = String(text || "").trim().split(/\s+/).filter(Boolean);
	if (!words.length || maxLines <= 0) return [];
	if (maxLines === 1) return [truncateText(words.join(" "), fontSize, maxWidth, bold, true)];
	const lines = [];
	let current = words[0];
	for (let i = 1; i < words.length; i++) {
		const candidate = `${current} ${words[i]}`;
		if (estimateTextWidth(candidate, fontSize, bold) <= maxWidth) {
			current = candidate;
		} else {
			lines.push(truncateText(current, fontSize, maxWidth, bold, true));
			if (lines.length >= maxLines - 1) return [...lines, truncateText(words.slice(i).join(" "), fontSize, maxWidth, bold, true)];
			current = words[i];
		}
	}
	return [...lines, truncateText(current, fontSize, maxWidth, bold, true)];
}

const f2 = (n) => n.toFixed(2);
const num2 = (n) => Number(n.toFixed(2));
const closedCubic = (x0, y0, segs) =>
	`M ${f2(x0)} ${f2(y0)} ${segs.map((c) => `C ${c.map(f2).join(" ")}`).join(" ")} Z`;

/** Builds an SVG path for a rectangle with independent corner radii. */
export function buildAsymmetricRectPath(x, y, w, h, { tl = 0, tr = 0, br = 0, bl = 0 } = {}) {
	const fin = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
	const [fx, fy, fw, fh] = [x, y, w, h].map(fin);
	const maxR = Math.max(0, Math.min(fw / 2, fh / 2));
	const [rTL, rTR, rBR, rBL] = [tl, tr, br, bl].map((r) => clamp(fin(r), 0, maxR));
	const [x1, y1] = [fx + fw, fy + fh];
	const arc = (r, ax, ay) => (r ? `A ${num2(r)} ${num2(r)} 0 0 1 ${num2(ax)} ${num2(ay)}` : "");
	return [
		`M ${num2(fx + rTL)} ${num2(fy)}`,
		`H ${num2(x1 - rTR)}`, arc(rTR, x1, fy + rTR),
		`V ${num2(y1 - rBR)}`, arc(rBR, x1 - rBR, y1),
		`H ${num2(fx + rBL)}`, arc(rBL, fx, y1 - rBL),
		`V ${num2(fy + rTL)}`, arc(rTL, fx + rTL, fy), "Z",
	].filter(Boolean).join(" ");
}
export const buildUniformRectPath = (x, y, w, h, r) =>
	buildAsymmetricRectPath(x, y, w, h, { tl: r, tr: r, br: r, bl: r });

/** Builds a smooth closed Material 3 Expressive lobed shape (clover, sunny, cookie). */
export function buildLobedShape(cx, cy, r, lobes = 8, amplitude = 0.08, rotation = 0) {
	const [count, step] = [lobes * 2, Math.PI / lobes];
	const [handle, rBase] = [(4 / 3) * Math.tan(step / 4), r / (1 + amplitude)];
	const pts = Array.from({ length: count }, (_, i) => {
		const theta = rotation + i * step;
		const rad = rBase * (1 + (i % 2 === 0 ? amplitude : -amplitude));
		return [cx + rad * Math.cos(theta), cy + rad * Math.sin(theta), -rad * Math.sin(theta) * handle, rad * Math.cos(theta) * handle];
	});
	return closedCubic(pts[0][0], pts[0][1], pts.map(([x, y, tx, ty], i) => {
		const [nx, ny, ntx, nty] = pts[(i + 1) % count];
		return [x + tx, y + ty, nx - ntx, ny - nty, nx, ny];
	}));
}

const GEM_VERTS = [[-0.56, -0.92], [0.56, -0.92], [0.98, -0.28], [0.64, 0.72], [0, 1.02], [-0.64, 0.72], [-0.98, -0.28]];
const LOBED_SHAPE_SPECS = Object.freeze({
	clover: [4, 0.14, Math.PI / 4], flower: [8, 0.115, 0], softBurst: [10, 0.14, 0], cookie: [9, 0.105, -Math.PI / 2],
});

/** Builds a Material 3 Expressive shape path inside radius `r` centered at `(cx, cy)`. */
export function buildMaterialShape(shape, cx, cy, r) {
	if (shape === "arch") {
		const br = r * 0.34;
		return buildAsymmetricRectPath(cx - r, cy - r, r * 2, r * 2, { tl: r, tr: r, br, bl: br });
	}
	if (shape === "gem") {
		const verts = GEM_VERTS.map(([vx, vy]) => [cx + vx * r, cy + vy * r]);
		const lerp = (a, b) => [a[0] + (b[0] - a[0]) * 0.22, a[1] + (b[1] - a[1]) * 0.22];
		return `${verts.flatMap((curr, i) => {
			const start = lerp(curr, verts[(i - 1 + verts.length) % verts.length]);
			const end = lerp(curr, verts[(i + 1) % verts.length]);
			return [`${i ? "L" : "M"} ${f2(start[0])} ${f2(start[1])}`, `Q ${f2(curr[0])} ${f2(curr[1])} ${f2(end[0])} ${f2(end[1])}`];
		}).join(" ")} Z`;
	}
	if (shape === "puffyDiamond") {
		const k = r * 0.22;
		const quads = [[k, -r, r, -k, r, 0], [r, k, k, r, 0, r], [-k, r, -r, k, -r, 0], [-r, -k, -k, -r, 0, -r]];
		return closedCubic(cx, cy - r, quads.map(([x1, y1, x2, y2, x, y]) => [cx + x1, cy + y1, cx + x2, cy + y2, cx + x, cy + y]));
	}
	const key = typeof shape === "string" ? shape.replace(/[49]$/, "") : "";
	const [lobes, amplitude, rotation] = Object.hasOwn(LOBED_SHAPE_SPECS, key) ? LOBED_SHAPE_SPECS[key] : [12, 0.1, 0];
	return buildLobedShape(cx, cy, r, lobes, amplitude, rotation);
}

/** Builds a smooth closed Catmull-Rom organic blob path around an ellipse. */
export function buildOrganicBlob(cx, cy, rx, ry, radii, rotation = 0) {
	const count = radii.length;
	const pts = radii.map((scale, i) => {
		const a = rotation + (i / count) * Math.PI * 2;
		return [cx + rx * scale * Math.cos(a), cy + ry * scale * Math.sin(a)];
	});
	const at = (i) => pts[(i + count) % count];
	return closedCubic(pts[0][0], pts[0][1], pts.map((p1, i) => {
		const [p0, p2, p3] = [at(i - 1), at(i + 1), at(i + 2)];
		return [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]];
	}));
}
