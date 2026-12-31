/*! Derived from retro-save-docs (CC0-1.0) */

/*
 * The number the program's own table gives the town a place belongs to, by the place's id: its byte in the save says that
 * the party has been there. It imports nothing, so that `tools/registry-specs.ts` can load it. A place of a later time
 * shares its number with the first, so nothing tells the two apart, and it is left out; so is one with no number.
 */
export const SUIKODEN2_VISITED: Readonly<Record<string, number>> = {
    va03: 0x01, vb02: 0x03, vb03: 0x04, vb05: 0x05, vb08: 0x06, vc01: 0x09, vc04: 0x0a, vc06: 0x0c, vc07: 0x25, vc12: 0x2f, vd01: 0x0d, vd05: 0x10, vd03: 0x0e, vd04: 0x0f,
    vd06: 0x11, ve01: 0x12, ve02: 0x2a, ve04: 0x07, ve05: 0x0b, vf01: 0x21, vf04: 0x18, vf05: 0x17, vg01: 0x19, vg03: 0x13, vg06: 0x14, vg07: 0x15, vh02: 0x1f, vh01: 0x1e,
    vh03: 0x20, vi01: 0x23, vi11: 0x24, vi12: 0x2e, vi13: 0x22, vj01: 0x28, vj17: 0x2d, vk01: 0x29,
};
const BEEN = 0x80;
interface Reached {
    readonly bit: { readonly set: string; readonly index: number; readonly mask: number };
}
/** When the save says a place was come to, by the place's id. */
export const SUIKODEN2_REACHED: ReadonlyMap<string, Reached> = new Map(Object.entries(SUIKODEN2_VISITED).map(([id, index]): [string, Reached] => [id, { bit: { set: 'towns', index, mask: BEEN } }]));
