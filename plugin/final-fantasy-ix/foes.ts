import { guard } from '@mabelguide/sdk';
import { FF9_PART, firstOf, readFf9Box } from './archive.js';
import { ff9LooksOf, type Ff9Looks } from './figures.js';
import { readFf9Name, readFf9Names } from './text.js';

/* What a battle's file says of each kind of enemy in it: read off the player's disc, never committed. */
export const FF9_ELEMENTS = ['Fire', 'Ice', 'Thunder', 'Earth', 'Water', 'Wind', 'Holy', 'Shadow'] as const;

export interface Ff9Foe {
    readonly name: string;
    readonly level: number;
    readonly hp: number;
    readonly gil: number;
    readonly exp: number;
    /** Things by the game's number, the likeliest first. */
    readonly drops: readonly number[];
    readonly steals: readonly number[];
    readonly immuneTo: readonly string[];
    readonly absorbs: readonly string[];
    readonly resists: readonly string[];
    readonly weakTo: readonly string[];
    readonly looks: Ff9Looks;
}

/** A battle: a head of four counts, its line-ups, its kinds of enemy, then its attacks. */
const [HEAD, LINE_UP, FOE, ATTACK] = [8, 56, 116, 16];
const COUNTS = { lineUps: 1, foes: 2, attacks: 3 } as const;
const AT = { hp: 12, gil: 16, exp: 18, drops: 20, steals: 24, immune: 60, absorbs: 61, halves: 62, weak: 63, level: 64 } as const;
const SLOTS = 4;
const NOTHING = 0xff;

/*
 * Some bosses hold 10,000 more than they have, so that their own script can stop the fight for a scene before they
 * fall. The sign is a script that weighs their HP (its fields 0x23 and 0x24) against 10,000; the staged fights at the
 * start do the same without asking, and nothing of so low a level has as much.
 */
const HELD_BACK = 10_000;
const STAGED_LEVEL = 10;
const asksAfterHeldBack = (script: Uint8Array): boolean =>
    script.some((byte, i) => {
        if (byte !== 0x7d || script[i + 1] !== 0x10 || script[i + 2] !== 0x27) return false;
        const at = script[i - 1] === 0x2b ? i - 3 : i - 2;
        return script[at] === 0x29 && (script[at + 1] === 0x23 || script[at + 1] === 0x24);
    });

export function readFf9Battle(file: Uint8Array): Ff9Foe[] {
    const parts = readFf9Box(file);
    /* a few numbers have no battle left in them */
    if (!parts.some(p => p.kind === FF9_PART.battle)) return [];
    const data = firstOf(parts, FF9_PART.battle);
    const count = (at: number): number => data[at] ?? 0;
    const from = HEAD + LINE_UP * count(COUNTS.lineUps);
    const foes = count(COUNTS.foes);
    guard(from + FOE * foes + ATTACK * count(COUNTS.attacks) <= data.length, 'a battle ends inside its own rows');
    const names = readFf9Names(firstOf(parts, FF9_PART.text), foes);
    const isHeldBack = asksAfterHeldBack(firstOf(parts, FF9_PART.script));
    return names.flatMap((name, i) => {
        const row = data.subarray(from + FOE * i, from + FOE * (i + 1));
        const view = new DataView(row.buffer, row.byteOffset, row.byteLength);
        const things = (at: number): number[] => [...new Set(row.subarray(at, at + SLOTS))].filter(n => n !== NOTHING);
        const elements = (at: number): string[] => FF9_ELEMENTS.filter((_, bit) => (view.getUint8(at) >> bit) & 1);
        const [held, level] = [view.getUint16(AT.hp, true), view.getUint8(AT.level)];
        const hp = held >= HELD_BACK && (isHeldBack || level < STAGED_LEVEL) ? held - HELD_BACK : held;
        /* a person who has joined is named by the player */
        if (name === null) return [];
        return [{
            name, level, hp, gil: view.getUint16(AT.gil, true), exp: view.getUint16(AT.exp, true), drops: things(AT.drops), steals: things(AT.steals),
            immuneTo: elements(AT.immune), absorbs: elements(AT.absorbs), resists: elements(AT.halves), weakTo: elements(AT.weak), looks: ff9LooksOf(row),
        }];
    });
}

/** The World Map's areas, and the battles of each. */
export interface Ff9AreaFights {
    readonly area: string;
    /** The area's place in the game's list, which runs from the first continent on. */
    readonly number: number;
    readonly isForest: boolean;
    readonly battles: readonly number[];
}
const AREAS = 64;
/** Which list of battles each area takes: a byte an area, in the World Map's own program. */
export const FF9_AREA_LISTS = { program: 12, at: 0x25fb4 } as const;
const PACK = { names: 0, fights: 3, friendly: 4 } as const;
const [FIGHTS_ROW, FRIENDLY_ROW] = [10, 24];
const FIRST_FOREST = 36;
const NO_ROW = 0xffff;

function sectionOf(pack: Uint8Array, i: number): Uint8Array {
    const view = new DataView(pack.buffer, pack.byteOffset, pack.byteLength);
    const [count, from, to] = [view.getUint32(0, true), view.getUint32(4 + 4 * i, true), view.getUint32(8 + 4 * i, true)];
    guard(i + 1 < count && from <= to && to <= pack.length, `the World Map’s pack has no section ${i}`);
    return pack.subarray(from, to);
}

/** Each name is ended, then has it again in another alphabet between two zeros. */
function areaNames(section: Uint8Array): (string | null)[] {
    const names: (string | null)[] = [];
    let at = 0;
    while (names.length < AREAS) {
        const end = section.indexOf(0xff, at);
        guard(end >= 0, () => `the World Map names ${names.length} areas`);
        names.push(readFf9Name(section, at));
        at = section.indexOf(0, end + 2) + 1;
        guard(at > 0, 'an area’s name never ends');
    }
    return names;
}

export interface Ff9WorldFights {
    readonly areas: readonly Ff9AreaFights[];
    /** The battles with a friendly one, which are no fights. */
    readonly friendly: ReadonlySet<number>;
}
export function readFf9WorldFights(pack: Uint8Array, program: Uint8Array): Ff9WorldFights {
    const lists = program.subarray(FF9_AREA_LISTS.at, FF9_AREA_LISTS.at + AREAS);
    guard(lists.length === AREAS && lists[0] === 0, 'the World Map’s program isn’t the one we know');
    const section = sectionOf(pack, PACK.fights);
    const view = new DataView(section.buffer, section.byteOffset, section.byteLength);
    const rows = Array.from({ length: Math.floor(section.length / FIGHTS_ROW) }, (_, i) => ({
        battles: [0, 1, 2, 3].map(n => view.getUint16(i * FIGHTS_ROW + 2 * n, true)),
        ground: view.getUint8(i * FIGHTS_ROW + 8) >> 2,
        list: view.getUint8(i * FIGHTS_ROW + 9) >> 1,
    }));
    const kind = sectionOf(pack, PACK.friendly);
    const kindView = new DataView(kind.buffer, kind.byteOffset, kind.byteLength);
    const friendlyRows = Array.from({ length: Math.floor(kind.length / FRIENDLY_ROW) * (FRIENDLY_ROW / 2) }, (_, i) => kindView.getUint16(2 * i, true)).filter(n => n !== NO_ROW);
    /* the last of a row's four is the rare one, and in these rows it is the friendly one */
    const friendly = new Set(friendlyRows.map(n => rows[n - 1]?.battles.at(-1)).filter(n => n !== undefined));
    const areas = areaNames(sectionOf(pack, PACK.names)).flatMap((area, number) => {
        if (area === null) return [];
        const own = rows.filter(r => r.list === lists[number]);
        return [true, false].flatMap(isForest => {
            const battles = [...new Set(own.filter(r => r.ground >= FIRST_FOREST === isForest).flatMap(r => r.battles))].filter(b => !friendly.has(b));
            return battles.length === 0 ? [] : [{ area, number, isForest, battles }];
        });
    });
    return { areas, friendly };
}
