import { guardNotNull, type Condition } from '@mabelguide/sdk';
import { SR_PLACES, srBeenFlag, srLevelNumber } from './places.js';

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
    { level: 'under3', thing: 209, place: 'underworld' },
    { level: 'clfpil3', thing: 363, place: 'lake' },
    { level: 'huba8', thing: 238, place: 'stronghold' },
    { level: 'out10', thing: 413, place: 'necropolis' },
    { level: 'city6', thing: 380, place: 'citadel' },
    { level: 'cathy58', thing: 273, place: 'cathedral' },
    { level: 'cathy62', thing: 255, place: 'cathedral' },
    { level: 'stone15', thing: 448, place: 'ruined-city' },
    { level: 'add6', thing: 397, place: 'tomb' },
    { level: 'aluka43', thing: 430, place: 'abbey' },
    { level: 'fill3', thing: 347, place: 'tunnels' },
    { level: 'hubb4', thing: 327, place: 'canyon' },
    { level: 'oracle1', thing: 309, place: 'far-caves' },
    { level: 'chrono17', thing: 291, place: 'far-halls' },
] as const;
export type SrGateLevel = (typeof SR_GATES)[number]['level'];
const GATE_LIT: ReadonlyMap<string, Condition> = new Map(SR_GATES.map(({ level }, i) => [level, inSet(SR_GATES_SET, i)] as const));
export function srGateLit(level: SrGateLevel): Condition {
    return conditionOf(GATE_LIT, level);
}
const GATE_AT: ReadonlyMap<number, number> = new Map(SR_GATES.map(({ level }, i) => [srLevelNumber(level), i] as const));

/** The game keeps something for these two from its start, before he has been there, so what it keeps for them says nothing. */
const MARKED_FROM_AFAR: ReadonlySet<number> = new Set(['out1', 'train12'].map(srLevelNumber));

/**
 * What lies before the door a step is about, in the place behind it: he is there long before he can pass, so it says nothing of the step.
 * The hall of the pillars is behind bars; the cathedral behind a round door, in the last of these.
 */
export const SR_FRONTS = {
    sanctuary: ['pillars9', 'pillars8'],
    cathedral: ['cathy64', 'cathy1', 'cathy2', 'cathy50', 'cathy57', 'cathy58', 'cathy71', 'cathy72', 'cathy73', 'cathy3'],
} as const;

const behind = (place: keyof typeof SR_FRONTS): readonly string[] => {
    const front: readonly string[] = SR_FRONTS[place];
    return SR_PLACES.find(p => p.id === place)?.levels.filter(level => !front.includes(level)) ?? [];
};
/** The parts of a place a step ends at, each by its levels. */
const ROOMS: Readonly<Record<string, readonly string[]>> = { pit: ['skinnr9'], bellTower: ['aluka6'], throne: ['nightb3'], sanctuaryHalls: behind('sanctuary'), cathedralHalls: behind('cathedral') };
const FLAGS_OF: ReadonlyMap<number, readonly string[]> = new Map(
    SR_PLACES.flatMap(({ id, levels }) =>
        levels.map(name => [srLevelNumber(name), [srBeenFlag(id), ...Object.entries(ROOMS).flatMap(([room, its]) => (its.includes(name) ? [srBeenFlag(room)] : []))]] as const),
    ),
);
const EVERY_FLAG = [...SR_PLACES.map(({ id }) => id), ...Object.keys(ROOMS)].map(srBeenFlag);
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
