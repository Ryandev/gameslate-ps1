/*! Derived from retro-save-docs (CC0-1.0) */

/*
 * The mark the game itself sets when the party comes to a place, by the place's id: where it is in a save, and which
 * bit. It imports nothing, so that `tools/registry-specs.ts` can load it. Places the game keeps no mark of are left out.
 */
export const SUIKODEN_VISITED = {
    vb1: [0x43b, 0], vb2: [0x43b, 1], vb3: [0x43b, 2], vb4: [0x43b, 3], vb6: [0x43b, 4], vb8: [0x43b, 5], vc1: [0x43b, 6], vc2: [0x43b, 7],
    vc3: [0x43c, 0], vc4: [0x43c, 1], vc6: [0x43c, 3], vd1: [0x43c, 4], vd2: [0x43c, 5], vd3: [0x43c, 6], vd5: [0x43c, 7],
    vd6: [0x43d, 0], vd7: [0x43d, 1], ve1: [0x43d, 2], ve2: [0x43d, 3], ve4: [0x43d, 4], ve6: [0x43d, 5], vf1: [0x43d, 6], vf3: [0x43d, 7],
    vg1: [0x43e, 0], vg2: [0x43e, 1], vg3: [0x43e, 2], vh1: [0x43e, 3], vs2: [0x43e, 4], vd4: [0x43e, 5], vac: [0x43e, 6], vz2: [0x43e, 7],
    vz3: [0x43f, 0], vz5: [0x43f, 1], va6: [0x43f, 2], va7: [0x43f, 3], va8: [0x43f, 4],
} as const satisfies Readonly<Record<string, readonly [offset: number, bit: number]>>;
export type SuikodenVisitedPlace = keyof typeof SUIKODEN_VISITED;

/** The marks begin here in a save, and are told by their place among them. */
export const SUIKODEN_MARKS_FROM = 0x414;
/** The order for the last march: that night the 108 are counted, and nobody joins after it. */
export const SUIKODEN_MARCH = [0x434, 0] as const;
const HEADQUARTERS_SIZES = [1, 2, 3] as const;

/** When the save says a place was come to, by the place's id. */
type Reached = { readonly bit: { readonly set: string; readonly index: number; readonly mask: number } } | { readonly counter: string; readonly gte: number };
export const SUIKODEN_REACHED: ReadonlyMap<string, Reached> = new Map<string, Reached>([
    ...Object.entries(SUIKODEN_VISITED).map(([id, [offset, bit]]): [string, Reached] => [id, { bit: { set: 'marks', index: offset - SUIKODEN_MARKS_FROM, mask: 1 << bit } }]),
    ...HEADQUARTERS_SIZES.map((size): [string, Reached] => [`headquarters-${size}`, { counter: 'castle', gte: size }]),
]);
