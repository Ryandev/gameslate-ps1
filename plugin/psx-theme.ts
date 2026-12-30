import type { PackTheme } from '@mabelguide/sdk';

/*
 * Every PSX game's look from four seed colours, following docs/game-skins.md in the core: a dark
 * base (the app is dark only), an accent for what is picked, and the two ends of its pages'
 * gradient. Surfaces, borders, muted text, the page's rim and its lettering are derived here so
 * every pair meets WCAG 4.5:1 contrast (psx-theme.test.ts).
 */
export interface PsxThemeSeed {
    /** the page behind everything: a dark colour from the game's own screens */
    base: string;
    /** what is picked: the current tab, links, the cursor. Never red (danger) or green (done). */
    accent: string;
    /** a section's page, top to bottom */
    page: readonly [string, string];
    logo?: string;
    headingFont?: PackTheme['headingFont'];
    tabTitles?: PackTheme['tabTitles'];
    tabIcons?: PackTheme['tabIcons'];
}

const INK = '#f4f1e6';
const WHITE = '#ffffff';
const BLACK = '#000000';
const LIGHT_PAGE_INK = '#fff8e6';

export function psxTheme({
    base,
    accent,
    page,
    logo,
    headingFont,
    tabTitles,
    tabIcons,
}: PsxThemeSeed): PackTheme {
    const [pageTop, pageBottom] = page;
    return {
        colors: {
            appBg: base,
            panelBg: mix(base, WHITE, 0.03),
            mapBg: mix(base, WHITE, 0.05),
            surface: mix(base, WHITE, 0.09),
            surfaceSubtle: mix(base, WHITE, 0.14),
            border: mix(base, WHITE, 0.2),
            borderStrong: mix(base, accent, 0.45),
            ink: INK,
            muted: mix(INK, base, 0.3),
            accent,
            activeBg: accent,
            activeInk: mix(base, BLACK, 0.4),
            trim: accent,
            pageTop,
            pageBottom,
            pageRim: mix(pageBottom, BLACK, 0.35),
            pageInk: pageInkFor(pageTop, pageBottom),
            cursor: mix(accent, WHITE, 0.35),
            highlight: mix(accent, WHITE, 0.2),
        },
        frame: 'page',
        ...(logo !== undefined ? { logo } : {}),
        ...(headingFont !== undefined ? { headingFont } : {}),
        ...(tabTitles !== undefined ? { tabTitles } : {}),
        ...(tabIcons !== undefined ? { tabIcons } : {}),
    };
}

function pageInkFor(top: string, bottom: string): string {
    const dark = mix(bottom, BLACK, 0.82);
    const weakest = (ink: string) => Math.min(contrast(ink, top), contrast(ink, bottom));
    return weakest(dark) >= weakest(LIGHT_PAGE_INK) ? dark : LIGHT_PAGE_INK;
}

function channels(hex: string): [number, number, number] {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (m === null) throw new Error(`${hex} isn't a #rrggbb colour`);
    return [parseInt(m[1] ?? '', 16), parseInt(m[2] ?? '', 16), parseInt(m[3] ?? '', 16)];
}

/** A blend of two colours, `t` of the way from `a` to `b`. */
export function mix(a: string, b: string, t: number): string {
    const ca = channels(a);
    const cb = channels(b);
    return `#${ca.map((v, i) => Math.round(v + ((cb[i] ?? 0) - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** WCAG 2 relative luminance. */
export function luminance(hex: string): number {
    const lin = channels(hex).map(v => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (lin[0] ?? 0) + 0.7152 * (lin[1] ?? 0) + 0.0722 * (lin[2] ?? 0);
}

/** WCAG 2 contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}
