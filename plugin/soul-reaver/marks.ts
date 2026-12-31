import { guardNotNull, type Condition } from '@mabelguide/sdk';
import { SR_PLACES, srLevelNumber } from './places.js';

/*
 * What the game itself keeps of how far he is: one bit for each power he has, one number for each warp gate that is lit, and the levels
 * something has happened in (soul-re and this release's program for the meaning; the disc for the levels). Facts only, no code.
 */
export const SR_ABILITIES_SET = 'abilities';
export const SR_GATES_SET = 'gates';

/** By the bit of the game's own word; in the order the story gives them. */
export const SR_POWERS = [
    { id: 'phase', bit: 0, name: 'Walk through bars' },
    { id: 'reaver', bit: 3, name: 'Soul Reaver' },
    { id: 'climb', bit: 1, name: 'Climb walls' },
    { id: 'force', bit: 2, name: 'Force bolt' },
    { id: 'swim', bit: 4, name: 'Swim' },
    { id: 'constrict', bit: 5, name: 'Constrict' },
    { id: 'fire_reaver', bit: 15, name: 'Fire Reaver' },
] as const;
export type SrPower = (typeof SR_POWERS)[number]['id'];
export const SR_GLYPHS = [
    { id: 'force_glyph', bit: 18, name: 'Force Glyph' },
    { id: 'stone_glyph', bit: 19, name: 'Stone Glyph' },
    { id: 'sound_glyph', bit: 20, name: 'Sound Glyph' },
    { id: 'water_glyph', bit: 21, name: 'Water Glyph' },
    { id: 'fire_glyph', bit: 22, name: 'Fire Glyph' },
    { id: 'sunlight_glyph', bit: 23, name: 'Sunlight Glyph' },
] as const;
function conditionOf(known: ReadonlyMap<string, Condition>, id: string): Condition {
    const condition = known.get(id);
    guardNotNull(condition, () => `the game keeps no mark for ${id}`);
    return condition;
}
const inSet = (set: string, bit: number): Condition => ({ bit: { set, index: bit >> 3, mask: 1 << (bit & 7) } });
const POWER_BITS: ReadonlyMap<string, Condition> = new Map([...SR_POWERS, ...SR_GLYPHS].map(({ id, bit }) => [id, inSet(SR_ABILITIES_SET, bit)] as const));
/** Made once for each: the same object wherever it is asked. */
export function srHas(id: SrPower | (typeof SR_GLYPHS)[number]['id']): Condition {
    return conditionOf(POWER_BITS, id);
}

/** The fourteen gates in the game's own round, each with its level and the number its first half has on the disc. */
export const SR_GATES = [
    { level: 'under3', thing: 209, place: 'underworld', name: 'Underworld' },
    { level: 'clfpil3', thing: 363, place: 'lake', name: 'Lake of the Dead' },
    { level: 'huba8', thing: 238, place: 'stronghold', name: 'The halls past the lake' },
    { level: 'out10', thing: 413, place: 'necropolis', name: 'Necropolis' },
    { level: 'city6', thing: 380, place: 'citadel', name: 'Human Citadel' },
    { level: 'cathy58', thing: 273, place: 'cathedral', name: 'Silenced Cathedral, near the way in' },
    { level: 'cathy62', thing: 255, place: 'cathedral', name: 'Silenced Cathedral, high up' },
    { level: 'stone15', thing: 448, place: 'ruined-city', name: 'The ruined city' },
    { level: 'add6', thing: 397, place: 'tomb', name: 'The tomb past the Sanctuary' },
    { level: 'aluka43', thing: 430, place: 'abbey', name: 'Drowned Abbey' },
    { level: 'fill3', thing: 347, place: 'tunnels', name: 'The tunnels beside the cathedral' },
    { level: 'hubb4', thing: 327, place: 'canyon', name: 'The canyon past the lake' },
    { level: 'oracle1', thing: 309, place: 'far-caves', name: 'The caves past the canyon' },
    { level: 'chrono17', thing: 291, place: 'far-halls', name: 'The halls past the caves' },
] as const;
export type SrGateLevel = (typeof SR_GATES)[number]['level'];
const GATE_LIT: ReadonlyMap<string, Condition> = new Map(SR_GATES.map(({ level }, i) => [level, inSet(SR_GATES_SET, i)] as const));
export function srGateLit(level: SrGateLevel): Condition {
    return conditionOf(GATE_LIT, level);
}
const GATE_AT: ReadonlyMap<number, number> = new Map(SR_GATES.map(({ level }, i) => [srLevelNumber(level), i] as const));

/** The game keeps something for these two from its start, before he has been there, so what it keeps for them says nothing. */
const MARKED_FROM_AFAR: ReadonlySet<number> = new Set(['out1', 'train12'].map(srLevelNumber));

/** The rooms a step ends at, each a level of its own. */
export const SR_ROOMS = { pit: 'skinnr9', bellTower: 'aluka6', throne: 'nightb3' } as const;
/** The flag for having been in a place, or in one of those rooms. */
export const srBeenFlag = (id: string): string => `been_${id}`;
const FLAGS_OF: ReadonlyMap<number, readonly string[]> = new Map(
    SR_PLACES.flatMap(({ id, levels }) =>
        levels.map(name => [srLevelNumber(name), [srBeenFlag(id), ...Object.entries(SR_ROOMS).flatMap(([room, level]) => (level === name ? [srBeenFlag(room)] : []))]] as const),
    ),
);
const EVERY_FLAG = [...SR_PLACES.map(({ id }) => id), ...Object.keys(SR_ROOMS)].map(srBeenFlag);
const BEEN: ReadonlyMap<string, Condition> = new Map(EVERY_FLAG.map(flag => [flag, { flag }] as const));
/** `id` is a place's, or one of those rooms'. */
export function srBeen(id: string): Condition {
    return conditionOf(BEEN, srBeenFlag(id));
}

/** Every place and room as a flag, from the levels something has happened in and the one he is in. */
export function srBeenFlags(marked: readonly number[], here: number): Record<string, boolean> {
    const flags: Record<string, boolean> = {};
    for (const flag of EVERY_FLAG) flags[flag] = false;
    for (const level of [...marked.filter(l => !MARKED_FROM_AFAR.has(l)), here]) for (const flag of FLAGS_OF.get(level) ?? []) flags[flag] = true;
    return flags;
}

/** The lit gates as the set's bytes, from the levels whose gate the save says is lit. */
export function srGateBytes(litLevels: readonly number[]): number[] {
    const bytes = [0, 0];
    for (const level of litLevels) {
        const at = GATE_AT.get(level);
        if (at !== undefined) bytes[at >> 3] = (bytes[at >> 3] ?? 0) | (1 << (at & 7));
    }
    return bytes;
}
