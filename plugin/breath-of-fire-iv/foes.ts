import { BOF4_LISTS, type Bof4Program } from './program.js';

/*
 * What the disc has of each kind of enemy, and which are met on each map: read on the player's PC, never committed. The
 * enemy's record is documented by bof4-recomp and what its numbers of harm mean by bof4-notes (facts only: README); how a
 * map names its fights was read off the program.
 */
/** Harm by the game's own order of it, from the record's byte for a blade on. */
export const BOF4_HARMS = ['Blades', 'Shots', 'Magic', 'Breath', 'Fire', 'Wind', 'Water', 'Earth', 'Holy', 'Mind', 'Status', 'Death'] as const;
const FIRST_ELEMENT = 4;
const LAST_ELEMENT = 7;

export interface Bof4Foe {
    /** By its number in the game's own list of those met; a fight of the story leaves no mark there. */
    readonly kind: number;
    readonly name: string;
    readonly hp: number;
    readonly zenny: number;
    readonly experience: number;
    /** By the list the thing is in, its number there, and how often of 256 it is left. */
    readonly drops: readonly { readonly list: number; readonly item: number; readonly of256: number }[];
    /** For each of BOF4_HARMS the game's number, 0 to 7. */
    readonly takes: readonly number[];
    /** Its number among those who are drawn flat, or null for one that is a model. */
    readonly look: number | null;
}

/** A fight's file has this part: eight line-ups, then up to eight kinds of enemy. */
export const BOF4_FIGHT_PART = 0x801f5800;
const FOE = { from: 0xa0, bytes: 0x108, most: 8, nameBytes: 8, kind: 8, zenny: 0x10, experience: 0x12, hp: 0x28, drops: [0x38, 0x3c], takes: 0xc0, look: 0xfe } as const;
const NO_LOOK = 0xffff;
const ODDS = [0, 2, 4, 16, 32, 64, 128, 256] as const;

function foeAt(row: Uint8Array): Bof4Foe {
    const view = new DataView(row.buffer, row.byteOffset, row.byteLength);
    const look = view.getUint16(FOE.look, true);
    const end = row.subarray(0, FOE.nameBytes).indexOf(0);
    return {
        kind: view.getUint8(FOE.kind),
        name: Array.from(row.subarray(0, end < 0 ? FOE.nameBytes : end), letter => String.fromCharCode(letter)).join('').trim(),
        hp: view.getUint32(FOE.hp, true), zenny: view.getUint16(FOE.zenny, true), experience: view.getUint16(FOE.experience, true),
        drops: FOE.drops.flatMap(at => {
            const [item, list, of256] = [view.getUint8(at), view.getUint8(at + 1), ODDS[view.getUint8(at + 2)] ?? 0];
            return item === 0 || of256 === 0 ? [] : [{ list, item, of256 }];
        }),
        takes: Array.from(row.subarray(FOE.takes, FOE.takes + BOF4_HARMS.length)),
        look: look === NO_LOOK ? null : look,
    };
}
/** Every kind of enemy in a fight's file: those who stand there as it begins, and those who are called in or come of others as it goes on. */
export function readBof4Fight(part: Uint8Array): Bof4Foe[] {
    return Array.from({ length: FOE.most }, (_, nth) => part.subarray(FOE.from + nth * FOE.bytes, FOE.from + (nth + 1) * FOE.bytes)).filter(row => row.length === FOE.bytes && (row[0] ?? 0) !== 0).map(foeAt);
}

/* A map's program names, for each floor, stretches of ground, and for each stretch a list of fights: a number and how many times of eight. */
const [STRETCH_BYTES, STRETCH_LIST, FIGHT_BYTES, TIMES, MOST_FLOORS] = [8, 5, 2, 8, 64];
/** How many fights there are, but the story's own: the file after the last has a stand-in of the makers' and no more. */
export const BOF4_FIGHTS = 130;

function fightsIn(program: Bof4Program, list: number): number[] | null {
    if (!program.has(list) || !program.has(list + 3) || !program.has(program.u32(list))) return null;
    const fights: number[] = [];
    let times = 0;
    for (let at = program.u32(list); times < TIMES; at += FIGHT_BYTES) {
        if (!program.has(at + 1)) return null;
        const [fight, often] = [program.u8(at), program.u8(at + 1)];
        if (fight >= BOF4_FIGHTS || often === 0) return null;
        fights.push(fight);
        times += often;
    }
    return times === TIMES ? fights : null;
}
/** The fights met by chance on a map, by their files' numbers. Neither list says how long it is: each ends where it makes no sense any more. */
export function bof4FightsOf(program: Bof4Program, header: number): number[] {
    const [grounds, lists] = [program.u32(header + BOF4_LISTS.grounds), program.u32(header + BOF4_LISTS.fights)];
    const found = new Set<number>();
    if (!program.has(grounds)) return [];
    for (let floor = 0; floor < MOST_FLOORS; floor++) {
        const at = grounds + floor * 4;
        if (at === lists || !program.has(at + 3)) break;
        const from = program.u32(at);
        if (from !== 0 && !program.has(from)) break;
        for (let stretch = from; from !== 0 && program.has(stretch + STRETCH_BYTES - 1); stretch += STRETCH_BYTES) {
            const [top, left, bottom, right] = [0, 1, 2, 3].map(i => program.u8(stretch + i));
            const fights = fightsIn(program, lists + program.u8(stretch + STRETCH_LIST) * 4);
            if ((top ?? 0) > (bottom ?? 0) || (left ?? 0) > (right ?? 0) || fights === null) break;
            fights.forEach(fight => found.add(fight));
        }
    }
    return [...found].sort((a, b) => a - b);
}

/** In words: what harms it more, less, not at all, and what heals it. What is worked on one by chance (Mind, Status, Death) is only told where it never works. */
export function bof4Harms({ takes }: Pick<Bof4Foe, 'takes'>): { weakTo: string[]; resists: string[]; immuneTo: string[]; absorbs: string[] } {
    const HOLY = BOF4_HARMS.indexOf('Holy');
    const said = (is: (level: number, harm: number) => boolean): string[] => BOF4_HARMS.filter((_, harm) => is(takes[harm] ?? NORMAL, harm));
    /* Holy has a scale of its own: up to 3 it does more, at 6 half, at 7 nothing */
    return {
        weakTo: said((level, harm) => (harm === HOLY ? level <= 3 : harm < HOLY && level <= 1)),
        resists: said((level, harm) => (harm === HOLY ? level === 6 : harm < HOLY && level >= 3 && level <= 5)),
        immuneTo: said((level, harm) => (harm < FIRST_ELEMENT ? level >= 6 : harm <= LAST_ELEMENT ? level === 6 : level === 7)),
        absorbs: said((level, harm) => harm >= FIRST_ELEMENT && harm <= LAST_ELEMENT && level === 7),
    };
}
const NORMAL = 2;
