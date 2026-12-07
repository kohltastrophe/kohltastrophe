/** Material 3 Expressive SVG renderers for Hero, Top Repositories bento grid, link badges, and README block. */
import { HERO_PALETTE, M3E_SURFACE, resolveLanguageColor, resolveRepoTheme } from "./color.mjs";
import * as P from "./svg-primitives.mjs";

const REPO_PILL_PAD_X = 8.5;
const SAFE_LOGO_URI_RE = /^data:image\/(svg\+xml|png|webp);base64,[A-Za-z0-9+/=]+$/;
const M3E_AMBIENT_SINE = "cubic-bezier(0.45, 0.05, 0.55, 0.95)";

// Canonical M3E 1.5.0 (Nov 2026) MotionScheme.expressive() spring linear() curves & cubic-bezier fallbacks
// Synced with https://kohl.gg/theme/tokens.json
const M3E_SPRING = {
	fast: [350, "cubic-bezier(0.42, 1.67, 0.21, 0.90)", "linear(0, 0.147 6.2%, 0.44 12.5%, 0.726 18.8%, 0.934 25%, 1.05 31.2%, 1.092 37.5%, 1.088 43.8%, 1.063 50%, 1.035 56.2%, 1.012 62.5%, 0.998 68.8%, 0.992 75%, 0.991 81.2%, 0.993 87.5%, 0.996 93.8%, 1)",
		150, "cubic-bezier(0.31, 0.94, 0.34, 1.00)", "linear(0, 0.181 8.3%, 0.456 16.7%, 0.672 25%, 0.813 33.3%, 0.897 41.7%, 0.945 50%, 0.971 58.3%, 0.985 66.7%, 0.992 75%, 0.996 83.3%, 0.998 91.7%, 1)"],
	default: [500, "cubic-bezier(0.38, 1.21, 0.22, 1.00)", "linear(0, 0.134 6.2%, 0.383 12.5%, 0.619 18.8%, 0.796 25%, 0.909 31.2%, 0.973 37.5%, 1.003 43.8%, 1.014 50%, 1.015 56.2%, 1.012 62.5%, 1.008 68.8%, 1.005 75%, 1.002 81.2%, 1.001 87.5%, 1 93.8%, 1)",
		200, "cubic-bezier(0.34, 0.80, 0.34, 1.00)", "linear(0, 0.144 8.3%, 0.385 16.7%, 0.594 25%, 0.745 33.3%, 0.845 41.7%, 0.908 50%, 0.947 58.3%, 0.969 66.7%, 0.983 75%, 0.99 83.3%, 0.995 91.7%, 1)"],
	slow: [650, "cubic-bezier(0.39, 1.29, 0.35, 0.98)", "linear(0, 0.121 6.2%, 0.354 12.5%, 0.583 18.8%, 0.761 25%, 0.883 31.2%, 0.956 37.5%, 0.994 43.8%, 1.011 50%, 1.015 56.2%, 1.014 62.5%, 1.01 68.8%, 1.007 75%, 1.004 81.2%, 1.002 87.5%, 1.001 93.8%, 1)",
		300, "cubic-bezier(0.34, 0.88, 0.34, 1.00)", "linear(0, 0.158 8.3%, 0.413 16.7%, 0.626 25%, 0.774 33.3%, 0.868 41.7%, 0.925 50%, 0.958 58.3%, 0.977 66.7%, 0.987 75%, 0.993 83.3%, 0.996 91.7%, 1)"],
};

function springRule(cls, kf, speed, delay = "") {
	const [sMs, sEase, sLin, eMs, eEase, eLin] = M3E_SPRING[speed];
	const d = delay ? ` ${delay}` : "";
	return `.${cls} { animation: ${kf} ${sMs}ms ${sEase}${d} both, m3e-fade ${eMs}ms ${eEase}${d} both; animation-timing-function: ${sLin}, ${eLin}; }`;
}

const buildM3eStyle = (enters, extraRules = [], extraKeyframes = []) => P.buildSvgStyle({
	rules: [...enters.map(([cls, kf, speed, , delay]) => springRule(cls, kf, speed, delay)), ...extraRules],
	keyframes: [
		...enters.map(([, kf, , from]) => `@keyframes ${kf} { from { transform: ${from}; } to { transform: none; } }`),
		...extraKeyframes,
	],
});

const HERO_CARD_STYLE = buildM3eStyle(
	[["tile", "m3e-hero-scale", "slow", "scale(0.96)"], ["copy-in", "m3e-hero-copy", "default", "translateY(10px)", "80ms"]],
	[
		`.chip-dot { animation: chip-dot-pulse 4s ${M3E_AMBIENT_SINE} infinite alternate; }`,
		...[["drift", 20], ["drift-alt", 24], ["drift-slow", 28]]
			.map(([c, s]) => `.${c} { animation: ${c} ${s}s ${M3E_AMBIENT_SINE} infinite alternate; }`),
	],
	[
		"@keyframes chip-dot-pulse { from { opacity: 0.68; } to { opacity: 1; } }",
		"@keyframes drift { to { transform: translate(10px, -8px) scale(1.04) rotate(3deg); } }",
		"@keyframes drift-alt { to { transform: translate(-9px, 7px) scale(1.04) rotate(-3deg); } }",
		"@keyframes drift-slow { to { transform: translate(7px, 6px) scale(1.03) rotate(2deg); } }",
	],
);

const HERO_BTN_STYLE = buildM3eStyle([
	["tile", "m3e-btn-pop", "fast", "scale(0.84)", "var(--d, 0ms)"],
	["icon-in", "m3e-icon-pop", "fast", "scale(0.8)", "calc(var(--d, 0ms) + 35ms)"],
]);

const REPO_CARD_STYLE = buildM3eStyle(
	[
		["tile", "m3e-card-scale", "default", "scale(0.95)", "var(--d, 0ms)"],
		["medallion-in", "m3e-pop-spatial", "fast", "scale(0.76) rotate(-10deg)", "calc(var(--d, 0ms) + 45ms)"],
		["copy-in", "m3e-copy-move", "default", "translateY(8px)", "calc(var(--d, 0ms) + 70ms)"],
		["pills-in", "m3e-pills-move", "fast", "translateY(5px)", "calc(var(--d, 0ms) + 100ms)"],
	],
	[["wm", 56, 60], ["frame", 48, 52]].flatMap(([p, cw, ccw]) => [
		`.${p}-spin-cw { animation: m3e-spin-cw ${cw}s linear infinite; }`,
		`.${p}-spin-ccw { animation: m3e-spin-ccw ${ccw}s linear infinite; }`,
		`.${p}-breathe { animation: m3e-breathe 10s ${M3E_AMBIENT_SINE} infinite alternate; }`,
	]),
	[
		"@keyframes m3e-spin-cw { to { transform: rotate(360deg); } }",
		"@keyframes m3e-spin-ccw { to { transform: rotate(-360deg); } }",
		"@keyframes m3e-breathe { from { transform: scale(0.97) rotate(-2deg); } to { transform: scale(1.04) rotate(2deg); } }",
	],
);

const LINK_BADGE_STYLE = P.buildSvgStyle({
	rules: [
		`.tile { animation: m3e-fade 150ms ${M3E_SPRING.fast[4]} both; animation-timing-function: ${M3E_SPRING.fast[5]}; }`,
		springRule("content-in", "m3e-link-pop", "fast", "30ms"),
	],
	keyframes: ["@keyframes m3e-link-pop { from { transform: scale(0.88) translateY(3px); } to { transform: none; } }"],
});

const REPO_CARD_PATH = P.buildUniformRectPath(
	P.REPO_HALF_GUTTER, P.REPO_BODY_Y, P.REPO_CARD_BODY_W, P.REPO_BODY_H, P.REPO_RADIUS,
);

function renderClippedCardSvg({ w, h, aria, style, clipId, path, bg, defs = "", tileAttr = "", content }) {
	const [cx, cy] = [w / 2, h / 2];
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${P.escapeXml(aria)}">
${style}
  <defs>
    <clipPath id="${clipId}"><path d="${path}" /></clipPath>${defs}
  </defs>
  <g transform="translate(${cx}, ${cy})">
    <g class="tile"${tileAttr}>
      <g transform="translate(${-cx}, ${-cy})">
        <path d="${path}" fill="${bg}" />
        <g clip-path="url(#${clipId})">
${content}
        </g>
      </g>
    </g>
  </g>
</svg>\n`;
}

function renderLinkBadgeSvg(w, aria, bgEl, inner) {
	return `<svg width="${w}" height="40" viewBox="0 0 ${w} 40" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${P.escapeXml(aria)}">
${LINK_BADGE_STYLE}
  <g class="tile">
    ${bgEl}
    <g transform="translate(${w / 2}, 20)">
      <g class="content-in">
${inner}
      </g>
    </g>
  </g>
</svg>\n`;
}

function resolveRepoDescription(repo) {
	const ov = repo?.override?.description;
	return ov === false || ov === "" ? "" : typeof ov === "string" ? ov : String(repo?.description || "").trim();
}

function renderRepoPills(rawLang, langColor, starsLabel, forksLabel, c, pillY, pillRightX, textX) {
	const [pillGap, pillCy] = [5.5, pillY + 10];
	const statSpecs = [
		["stars", starsLabel, c.starsBg, c.starsFg, c.starsIcon, 0.39, 10.67],
		["forks", forksLabel, c.forksBg, c.forksFg, c.forksIcon, 1.44, 8.64],
	].map(([kind, value, bg, fg, iconColor, bearing, inkW]) => ({
		kind, value, bg, fg, iconColor, bearing, inkW,
		width: Number((REPO_PILL_PAD_X * 2 + inkW + 4.2 + P.estimateTabularWidth(value, 11)).toFixed(1)),
	}));
	const maxLangTextW = Math.max(0, pillRightX - textX - statSpecs[0].width - statSpecs[1].width - pillGap * 2 - REPO_PILL_PAD_X * 2 - 11.2);
	const truncLang = rawLang && maxLangTextW > 0 ? P.truncateText(rawLang, 11, maxLangTextW, 600) : "";
	const langName = truncLang && P.estimateTextWidth(truncLang, 11, 600) <= maxLangTextW ? truncLang : "";
	const pills = langName
		? [{ kind: "lang", label: langName, width: Number((REPO_PILL_PAD_X * 2 + 11.2 + P.estimateTextWidth(langName, 11, 600)).toFixed(1)) }, ...statSpecs]
		: statSpecs;
	const totalPillsW = pills.reduce((sum, p) => sum + p.width, 0) + (pills.length - 1) * pillGap;

	let cursorX = Number((pillRightX - totalPillsW).toFixed(1));
	const markup = pills.map((p) => {
		const x = cursorX;
		cursorX += p.width + pillGap;
		if (p.kind === "lang") {
			return `            <rect x="${x.toFixed(1)}" y="${pillY}" width="${p.width}" height="20" rx="10" fill="${c.chipBg}" />\n`
				+ `            <circle cx="${(x + REPO_PILL_PAD_X + 3.1).toFixed(1)}" cy="${pillCy.toFixed(1)}" r="3.1" fill="${langColor}" />\n`
				+ `            <text class="font" x="${(x + REPO_PILL_PAD_X + 11.2).toFixed(1)}" y="${(pillCy + 3.8).toFixed(1)}" fill="${c.chipFg}" font-size="11" font-weight="600">${P.escapeXml(p.label)}</text>`;
		}
		return `            <rect x="${x.toFixed(1)}" y="${pillY}" width="${p.width}" height="20" rx="10" fill="${p.bg}" />\n`
			+ `            <path transform="translate(${(x + REPO_PILL_PAD_X - p.bearing).toFixed(1)}, ${(pillCy - 5.76).toFixed(1)}) scale(0.72)" fill="${p.iconColor}" d="${P.STAT_ICON_PATHS[p.kind]}" />\n`
			+ `            <text class="font" x="${(x + REPO_PILL_PAD_X + p.inkW + 4.2).toFixed(1)}" y="${(pillCy + 3.8).toFixed(1)}" fill="${p.fg}" font-size="11" font-weight="600" style="font-variant-numeric: tabular-nums;">${P.escapeXml(p.value)}</text>`;
	}).join("\n");
	return { totalPillsW, markup };
}

/** Renders a self-contained half-width M3E 1.5.0 repo card SVG (422 x 90 total, 414 x 88 body). */
export function renderRepoCardSvg(repo, { mode = "light", index = 0, total = P.DEFAULT_REPO_LIMIT } = {}) {
	const themeSpec = resolveRepoTheme(index, total);
	const c = mode === "dark" ? themeSpec.dark : themeSpec.light;
	const rawTitle = String(repo?.name || "").trim();
	const rawLogo = String((mode === "dark" ? repo?.logos?.dark : repo?.logos?.light) || "");
	const logoDataUri = SAFE_LOGO_URI_RE.test(rawLogo) ? rawLogo : "";
	const [starN, forkN] = [P.safeCount(repo?.stargazerCount), P.safeCount(repo?.forkCount)];

	const textX = P.REPO_HALF_GUTTER + 72;
	const headerMaxW = P.REPO_HALF_GUTTER + P.REPO_CARD_BODY_W - 16 - textX;
	const pillInset = P.REPO_RADIUS - 10;
	const pillRightX = P.REPO_HALF_GUTTER + P.REPO_CARD_BODY_W - pillInset;
	const { totalPillsW, markup: pillMarkup } = renderRepoPills(
		String(repo?.primaryLanguage?.name || "").trim(),
		resolveLanguageColor(repo, c.accent, mode),
		P.formatCount(starN), P.formatCount(forkN),
		c, P.REPO_BODY_Y + pillInset, pillRightX, textX,
	);

	const displayTitle = P.truncateText(rawTitle, 16, headerMaxW, true);
	const pillsInline = P.estimateTextWidth(displayTitle, 16, true) + 10 + totalPillsW <= pillRightX - textX;
	const rawDescription = resolveRepoDescription(repo);
	const descLines = rawDescription ? P.wrapText(rawDescription, 12, headerMaxW - 8, pillsInline ? 2 : 1, false) : [];
	const titleY = !descLines.length ? P.REPO_BODY_Y + 50
		: !pillsInline ? P.REPO_BODY_Y + 49
		: descLines.length === 1 ? P.REPO_BODY_Y + 39 : P.REPO_BODY_Y + 31;
	const descStartY = !pillsInline ? P.REPO_BODY_Y + 68 : titleY + 20;

	const staggerMs = P.clamp(120 + (Number.isFinite(Number(index)) ? Number(index) : 0) * 40, 120, 400);
	const isArch = themeSpec.shape === "arch";
	const wmAnim = isArch ? "wm-breathe" : index % 2 === 0 ? "wm-spin-cw" : "wm-spin-ccw";
	const frameAnim = isArch ? "frame-breathe" : index % 2 === 0 ? "frame-spin-ccw" : "frame-spin-cw";
	const [washPeak, washMid] = mode === "dark" ? ["0.15", "0.055"] : ["0.12", "0.045"];
	const medallionContent = logoDataUri
		? `          <image x="-11.0" y="-11.0" width="22" height="22" href="${logoDataUri}" preserveAspectRatio="xMidYMid meet" />`
		: `          <text class="font" x="0" y="5.5" text-anchor="middle" fill="${c.starsFg}" font-size="16" font-weight="700">${P.escapeXml(Array.from(rawTitle)[0]?.toUpperCase() || "R")}</text>`;
	const descMarkup = descLines.map((line, i) =>
		`\n            <text class="font" x="${textX}" y="${(descStartY + i * 16).toFixed(1)}" fill="${c.sub}" font-size="12" font-weight="400">${P.escapeXml(line)}</text>`,
	).join("");

	return renderClippedCardSvg({
		w: P.REPO_COL_SLOT_W, h: P.REPO_HEIGHT, style: REPO_CARD_STYLE,
		aria: `${rawTitle}${rawDescription ? `: ${rawDescription}` : ""} (${starN} ${starN === 1 ? "star" : "stars"}, ${forkN} ${forkN === 1 ? "fork" : "forks"})`,
		clipId: "card-clip", path: REPO_CARD_PATH, bg: c.bg, tileAttr: ` style="--d:${staggerMs}ms"`,
		defs: `\n    <radialGradient id="card-wash" cx="14%" cy="8%" r="74%" fx="14%" fy="8%"><stop offset="0%" stop-color="${c.accent}" stop-opacity="${washPeak}" /><stop offset="48%" stop-color="${c.accent}" stop-opacity="${washMid}" /><stop offset="100%" stop-color="${c.accent}" stop-opacity="0" /></radialGradient>`,
		content: `          <rect x="${P.REPO_HALF_GUTTER}" y="${P.REPO_BODY_Y}" width="${P.REPO_CARD_BODY_W}" height="${P.REPO_BODY_H}" fill="url(#card-wash)" />
          <g transform="translate(${P.REPO_HALF_GUTTER + P.REPO_CARD_BODY_W - 14}, ${P.REPO_BODY_Y + P.REPO_BODY_H + 6})"><path class="${wmAnim}" d="${P.buildMaterialShape(themeSpec.shape, 0, 0, 54)}" fill="${c.accent}" fill-opacity="${mode === "dark" ? "0.1" : "0.09"}" /></g>
          <g transform="translate(${P.REPO_HALF_GUTTER + 38}, ${P.REPO_BODY_Y + P.REPO_BODY_H / 2})">
            <g class="medallion-in">
          <path class="${frameAnim}" d="${P.buildMaterialShape(themeSpec.shape, 0, 0, 22)}" fill="${c.medallionBg}" />
${medallionContent}
            </g>
          </g>
          <g class="copy-in">
            <text class="font" x="${textX}" y="${titleY}" fill="${c.fg}" font-size="16" font-weight="600" letter-spacing="-0.02em">${P.escapeXml(displayTitle)}</text>${descMarkup}
          </g>
          <g class="pills-in">
${pillMarkup}
          </g>`,
	});
}

const HERO_BLOBS = [
	[P.HERO_BODY_X + P.HERO_BODY_W - 24, P.HERO_BODY_Y + 34, "drift", "blobA", "0.52", P.buildOrganicBlob(0, 0, 154, 132, [1.04, 0.86, 1.12, 0.88, 1.08, 0.9], 0.45)],
	[P.HERO_BODY_X + P.HERO_BODY_W - 190, P.HERO_BODY_Y + P.HERO_BODY_H, "drift-alt", "blobB", "0.48", P.buildOrganicBlob(0, 0, 148, 122, [1.08, 0.88, 1.06, 0.9, 1.1, 0.86], 1.35)],
	[P.HERO_BODY_X + 19, P.HERO_BODY_Y + P.HERO_BODY_H - 8, "drift-slow", "blobC", "0.48", P.buildOrganicBlob(0, 0, 122, 94, [1, 0.9, 1.08, 0.88, 1.05, 0.92], 0.7)],
];

/** Renders the M3E 1.5.0 Hero Card (844x170) and 3 circular tonal icon buttons (48x42 slots). */
export function renderHeroAssets() {
	const files = {};
	const bioLines = P.wrapText(P.PROFILE_COPY.bio, 24, P.HERO_BODY_W - 56, 3, 400);
	const chipW = Math.round(40 + P.estimateTextWidth(P.PROFILE_COPY.headline, 14, 500));
	const heroPath = P.buildUniformRectPath(P.HERO_BODY_X, P.HERO_BODY_Y, P.HERO_BODY_W, P.HERO_BODY_H, P.HERO_RADIUS);
	const [contentX, titleY] = [P.HERO_BODY_X + 28, P.HERO_BODY_Y + 60];
	const chipX = contentX + Math.round(P.estimateTextWidth(P.PROFILE_COPY.title, 45, 700) * 0.96) + 16;
	const chipY = titleY - 32;

	for (const mode of ["light", "dark"]) {
		const c = HERO_PALETTE[mode];
		const blobsMarkup = HERO_BLOBS.map(([tx, ty, cls, key, op, d]) =>
			`          <g transform="translate(${tx}, ${ty})"><path class="${cls}" d="${d}" fill="${c[key]}" fill-opacity="${op}" /></g>`,
		).join("\n");
		const bioMarkup = bioLines.map((line, i) =>
			`            <text class="font" x="${contentX}" y="${titleY + 42 + i * 32}" fill="${c.body}" font-size="24" font-weight="400">${P.escapeXml(line)}</text>`,
		).join("\n");

		files[`hero-card-${mode}.svg`] = renderClippedCardSvg({
			w: P.HERO_SLOT_W, h: P.HERO_HEIGHT, style: HERO_CARD_STYLE,
			aria: `${P.PROFILE_COPY.title} — ${P.PROFILE_COPY.headline}. ${P.PROFILE_COPY.bio}`,
			clipId: "hero-clip", path: heroPath, bg: c.bg,
			content: `${blobsMarkup}
          <g class="copy-in">
            <text class="font" x="${contentX}" y="${titleY}" fill="${c.title}" font-size="45" font-weight="700" letter-spacing="-0.03em">${P.escapeXml(P.PROFILE_COPY.title)}</text>
            <rect x="${chipX}" y="${chipY}" width="${chipW}" height="32" rx="16" fill="${c.chipBg}" />
            <circle class="chip-dot" cx="${chipX + 16}" cy="${chipY + 16}" r="4" fill="${c.chipDot}" />
            <text class="font" x="${chipX + 28}" y="${(chipY + 21).toFixed(1)}" fill="${c.chipText}" font-size="14" font-weight="500">${P.escapeXml(P.PROFILE_COPY.headline)}</text>
${bioMarkup}
          </g>`,
		});

		const buttons = [
			["web", P.HERO_BTN_SLOTS[0], c.webBg, "kohl.gg", 80,
				`        <circle cx="0" cy="0" r="9.25" fill="none" stroke="${c.webFg}" stroke-width="1.5" />\n`
				+ `        <ellipse cx="0" cy="0" rx="4.25" ry="9.25" fill="none" stroke="${c.webFg}" stroke-width="1.5" />\n`
				+ `        <line x1="-9.25" y1="0" x2="9.25" y2="0" stroke="${c.webFg}" stroke-width="1.5" />`],
			["discord", P.HERO_BTN_SLOTS[1], c.discordBg, "Discord", 120,
				`        <path fill="${c.discordFg}" transform="translate(-10.0, -10.0) scale(0.8333)" d="${P.DISCORD_ICON_PATH}" />`],
			["email", P.HERO_BTN_SLOTS[2], c.emailBg, "Email", 160,
				`        <path fill="${c.emailFg}" transform="translate(-11.4, -11.4) scale(0.95)" d="${P.EMAIL_ICON_PATH}" />`],
		];
		for (const [key, slotW, bg, label, delayMs, iconMarkup] of buttons) {
			files[`hero-${key}-${mode}.svg`] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${slotW} ${P.HERO_BTN_HEIGHT}" width="${slotW}" height="${P.HERO_BTN_HEIGHT}" role="img" aria-label="${P.escapeXml(label)}">
${HERO_BTN_STYLE}
  <g transform="translate(${slotW / 2}, ${P.HERO_BTN_PAD_Y + P.HERO_BTN_RADIUS})">
    <g class="tile" style="--d:${delayMs}ms">
      <circle cx="0" cy="0" r="${P.HERO_BTN_RADIUS}" fill="${bg}" />
      <g class="icon-in">
${iconMarkup}
      </g>
    </g>
  </g>
</svg>\n`;
		}
	}
	return files;
}

const LINK_PILL_SPECS = [
	["docs", "Docs"], ["api", "API"], ["download", "Download"], ["benchmarks", "Benchmarks"],
	["npm", "npm", 13, 1.1667, 14, P.NPM_ICON_PATH],
	["creator", "Creator Store", 12.25, 1, 15.5, P.CREATOR_STORE_ICON_PATH],
];

/** Renders all centralized M3E 1.5.0 Small (40dp) README link buttons kept in `main/.github/img/`. */
export function renderLinkBadgeAssets() {
	const files = {};
	for (const mode of ["light", "dark"]) {
		const suffix = mode === "dark" ? "-dark" : "";
		const [hero, surface] = [HERO_PALETTE[mode], M3E_SURFACE[mode]];
		files[`link-discord${suffix}.svg`] = renderLinkBadgeSvg(
			40, "Discord", `<circle cx="20" cy="20" r="20" fill="${hero.discordBg}" />`,
			`        <path fill="${hero.discordFg}" transform="translate(-10, -10) scale(0.8333)" d="${P.DISCORD_ICON_PATH}" />`,
		);
		for (const [slug, label, iconY, iconScale, iconW, iconPath] of LINK_PILL_SPECS) {
			const pillW = Math.ceil(32 + (iconPath ? iconW + 8 : 0) + P.estimateTextWidth(label, 14, 600));
			const pillCx = pillW / 2;
			const content = iconPath
				? `          <path fill="${surface.fg}" transform="translate(16, ${iconY})${iconScale === 1 ? "" : ` scale(${iconScale})`}" d="${iconPath}" />\n`
					+ `          <text x="${Number((24 + iconW).toFixed(1))}" y="25" class="font" fill="${surface.fg}" font-size="14" font-weight="600">${P.escapeXml(label)}</text>`
				: `          <text x="${pillCx}" y="25" text-anchor="middle" class="font" fill="${surface.fg}" font-size="14" font-weight="600">${P.escapeXml(label)}</text>`;
			files[`link-${slug}${suffix}.svg`] = renderLinkBadgeSvg(
				pillW, label, `<rect width="${pillW}" height="40" rx="20" fill="${surface.chipBg}" />`,
				`        <g transform="translate(${-pillCx}, -20)">\n${content}\n        </g>`,
			);
		}
	}
	return files;
}

/** Renders the standalone Discord icon-only badge pair (subset of `renderLinkBadgeAssets`). */
export const renderLinkDiscordAssets = () => {
	const all = renderLinkBadgeAssets();
	return { "link-discord.svg": all["link-discord.svg"], "link-discord-dark.svg": all["link-discord-dark.svg"] };
};

/** Generates light/dark card SVGs for top repositories (2-column bento pairs). */
export const renderTopRepoAssets = (repos) => {
	const entries = P.resolveUniqueRepoSlugs(repos);
	return Object.fromEntries(entries.flatMap(({ repo, slug }, index) =>
		["light", "dark"].map((mode) => [`repo-${slug}-card-${mode}.svg`, renderRepoCardSvg(repo, { mode, index, total: entries.length })]),
	));
};

/** Renders the concatenated 2-column Top Repositories links (422px x N) placed between REPOS:START/END. */
export function renderTopReposReadmeBlock(
	repos,
	{ owner = P.DEFAULT_LOGIN, repoName = P.DEFAULT_LOGIN, branch = "badges" } = {},
) {
	const encBranch = String(branch || "").split("/").map(encodeURIComponent).join("/");
	const base = P.escapeXml(`${P.RAW_GITHUB_URL}/${encodeURIComponent(String(owner || ""))}/${encodeURIComponent(String(repoName || ""))}/${encBranch}`);
	return P.resolveUniqueRepoSlugs(repos).map(({ repo, slug }) => {
		const [starN, forkN] = [P.safeCount(repo?.stargazerCount), P.safeCount(repo?.forkCount)];
		const desc = resolveRepoDescription(repo);
		const stats = [
			String(repo?.primaryLanguage?.name || "").trim(),
			`${P.formatCount(starN)} ${starN === 1 ? "star" : "stars"}`,
			`${P.formatCount(forkN)} ${forkN === 1 ? "fork" : "forks"}`,
		].filter(Boolean).join(", ");
		const alt = P.escapeXml(`${String(repo?.name || "").trim()}${desc ? ` — ${desc}` : ""} (${stats})`);
		const picture = `<picture><source media="(prefers-color-scheme: dark)" srcset="${base}/repo-${slug}-card-dark.svg"><img alt="${alt}" src="${base}/repo-${slug}-card-light.svg" width="${P.REPO_COL_SLOT_W}"></picture>`;
		const ownerRepo = String(repo?.nameWithOwner || "").trim();
		const href = P.sanitizeHttpUrl(repo?.url)
			|| (/^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(ownerRepo) ? P.sanitizeHttpUrl(`https://github.com/${ownerRepo}`) : "");
		return href ? `<a href="${P.escapeXml(href)}">${picture}</a>` : picture;
	}).join("");
}
