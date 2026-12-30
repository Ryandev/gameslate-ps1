import { describe, expect, it } from 'vitest';
import plugin from './live.js';
import { contrast, luminance, mix, psxTheme } from './psx-theme.js';

/* text on what it sits on, as the app draws it (docs/game-skins.md) */
const TEXT_PAIRS = [
    ['ink', 'appBg'],
    ['ink', 'surface'],
    ['ink', 'surfaceSubtle'],
    ['muted', 'appBg'],
    ['muted', 'surface'],
    ['accent', 'appBg'],
    ['accent', 'surface'],
    ['activeInk', 'activeBg'],
    ['highlight', 'appBg'],
    ['pageInk', 'pageTop'],
    ['pageInk', 'pageBottom'],
] as const;

const MIN_THEME_DELTA_E = 12;

function srgbChannelToLinear(c: number): number {
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/* sRGB -> CIELAB (D65), matching mabelguide-n64's SKIN-04 perceptual theme distance check */
export function cielab(hex: string): [number, number, number] {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${hex} isn't a #rrggbb colour`);
    const r = srgbChannelToLinear(parseInt(hex.slice(1, 3), 16) / 255);
    const g = srgbChannelToLinear(parseInt(hex.slice(3, 5), 16) / 255);
    const b = srgbChannelToLinear(parseInt(hex.slice(5, 7), 16) / 255);
    const f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export const deltaE = (a: readonly number[], b: readonly number[]): number =>
    Math.hypot(...a.map((v, i) => v - (b[i] ?? v)));

describe('PSX themes', () => {
    it('SKIN-01: gives every game it ships a theme', () => {
        const bare = plugin.packs.filter(p => p.theme === undefined).map(p => p.id);
        expect(bare).toEqual([]);
    });

    it.each(plugin.packs.map(p => [p.id, p] as const))(
        'SKIN-02: %s: every text reads at 4.5:1 or better, on a dark base',
        (_id, pack) => {
            const colors = pack.theme?.colors ?? {};
            expect(luminance(colors.appBg ?? '')).toBeLessThan(0.03);
            const failing = TEXT_PAIRS.flatMap(([text, under]) => {
                const ratio = contrast(colors[text] ?? '', colors[under] ?? '');
                return ratio < 4.5 ? [`${text} on ${under}: ${ratio.toFixed(2)}`] : [];
            });
            expect(failing).toEqual([]);
        },
    );

    it('SKIN-04: keeps every two games apart by a mean CIELAB ΔE of 12 or more', () => {
        const seeds = plugin.packs.map(p => {
            const c = p.theme?.colors ?? {};
            return [
                p.id,
                [c.appBg, c.accent, c.pageTop, c.pageBottom].map(h => cielab(h ?? '')),
            ] as const;
        });
        const close = seeds.flatMap(([a, ca], i) =>
            seeds.slice(i + 1).flatMap(([b, cb]) => {
                const mean =
                    ca.reduce((sum, lab, k) => sum + deltaE(lab, cb[k] ?? lab), 0) / ca.length;
                return mean < MIN_THEME_DELTA_E ? [`${a} / ${b}: ${mean.toFixed(1)}`] : [];
            }),
        );
        expect(close).toEqual([]);
    });

    it.each(plugin.packs.map(p => [p.id, p.theme?.colors?.accent ?? ''] as const))(
        "SKIN-04: %s: the accent isn't a done green",
        (_id, accent) => {
            const [, a, b] = cielab(accent);
            const hue = (Math.atan2(b, a) * 180) / Math.PI;
            expect(Math.hypot(a, b) > 25 && hue > 115 && hue < 170).toBe(false);
        },
    );

    it('measures colour distance as CIELAB does', () => {
        expect(deltaE(cielab('#000000'), cielab('#ffffff'))).toBeCloseTo(100, 0);
        expect(deltaE(cielab('#5fd4d0'), cielab('#5fd4d0'))).toBe(0);
    });

    it('picks dark lettering for a light page and light lettering for a dark one', () => {
        const light = psxTheme({
            base: '#0b1230',
            accent: '#62c4e8',
            page: ['#e4d8b4', '#bfa978'],
        });
        const dark = psxTheme({
            base: '#08131c',
            accent: '#62c4e8',
            page: ['#244258', '#152938'],
        });
        expect(luminance(light.colors?.pageInk ?? '')).toBeLessThan(0.05);
        expect(luminance(dark.colors?.pageInk ?? '')).toBeGreaterThan(0.8);
    });

    it('mixes and measures as WCAG does', () => {
        expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
        expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
        expect(() => contrast('red', '#ffffff')).toThrow(/#rrggbb/);
    });
});
