import { guard } from '@mabelguide/sdk';
import type { Ff8Archive, Ff8File } from './archive.js';
import { readFf8Text } from './text.js';

/*
 * What the disc says of each kind of enemy, and which are in each fight: read off the player's disc, never committed.
 * The layouts are the FF8 Modding Wiki's; each was tried on these discs.
 */
export const FF8_ELEMENTS = ['Fire', 'Ice', 'Thunder', 'Earth', 'Poison', 'Wind', 'Water', 'Holy'] as const;

/** The ills a file has a number for, in its order; what isn't one, as Haste, has no name here. */
export const FF8_ILLS = ['Death', 'Poison', 'Petrify', 'Blind', 'Silence', 'Berserk', 'Zombie', 'Sleep', null, 'Slow', 'Stop', null, null, 'Doom', null, null, 'Confuse'] as const;
/** So many are taken off the number in the file. */
const HOLDS_FROM = 100;

export interface Ff8Foe {
    readonly name: string;
    /** Four numbers its HP is made of, by its level. */
    readonly health: readonly number[];
    /** Its health can't be scanned. */
    readonly isHpHidden: boolean;
    /** Things by the game's number, the likeliest first. */
    readonly drops: readonly number[];
    readonly mugs: readonly number[];
    /** Spells by the game's number. */
    readonly draws: readonly number[];
    /** The Guardian Forces that can be drawn from it, by the game's number. */
    readonly guardians: readonly number[];
    /** How much of each element's harm it takes, in hundredths; below 0 it heals. */
    readonly elements: readonly number[];
    /** How well it holds out against each ill of `FF8_ILLS`, in hundredths: at 100 it never takes. */
    readonly ills: readonly number[];
    /** What heals the living harms it. */
    readonly isUndead: boolean;
}

/** Where the battle's program lists its files: the list of fights, and the first of the enemies, a place and a size each. */
const LISTED = { fights: 0x499b4, enemies: 0x49eec, row: 8 } as const;
const FIGHT = { bytes: 128, enabled: 7, enemies: 0x38, slots: 8, firstEnemy: 0x10 } as const;
/** An enemy's file begins with how many parts it has and where each is; what it is lies in the seventh. */
const PARTS = { info: 7, infoBytes: 380 } as const;
const INFO = { health: 24, flags: 247, draws: 260, mugs: 284, drops: 308, elements: 352, ills: 360, tiers: 3, tierBytes: 8 } as const;
const [UNDEAD, HP_HIDDEN] = [0x01, 0x10];
/** Which spell a draw gives from here on is a Guardian Force. */
const FIRST_GUARDIAN = 64;

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** An enemy's own part of its file; null for a number whose file is only its movements. */
export function readFf8Foe(file: Uint8Array): Ff8Foe | null {
    const view = viewOf(file);
    const count = view.getUint32(0, true);
    guard(count > 0 && 4 + 4 * count <= file.length, `an enemy's file has ${count} parts`);
    if (count < PARTS.info) return null;
    const at = view.getUint32(4 * PARTS.info, true);
    guard(at + PARTS.infoBytes <= file.length, 'an enemy’s file ends inside what it says of it');
    const info = file.subarray(at, at + PARTS.infoBytes);
    const name = readFf8Text(info, 0);
    if (name === null) return null;
    /** The numbers in three tiers, by the enemy's level, each a list of four with how many of each. */
    const listed = (from: number): number[] => {
        const slots = Array.from({ length: (INFO.tiers * INFO.tierBytes) / 2 }, (_, i) => info[from + 2 * i] ?? 0);
        return [...new Set(slots)].filter(n => n > 0);
    };
    return {
        name,
        health: Array.from(info.subarray(INFO.health, INFO.health + 4)),
        isHpHidden: ((info[INFO.flags] ?? 0) & HP_HIDDEN) !== 0,
        drops: listed(INFO.drops), mugs: listed(INFO.mugs), draws: listed(INFO.draws).filter(n => n < FIRST_GUARDIAN),
        guardians: listed(INFO.draws).filter(n => n >= FIRST_GUARDIAN).map(n => n - FIRST_GUARDIAN),
        elements: FF8_ELEMENTS.map((_, i) => 900 - 10 * (info[INFO.elements + i] ?? 0)),
        ills: FF8_ILLS.map((_, i) => (info[INFO.ills + i] ?? 0) - HOLDS_FROM),
        isUndead: ((info[INFO.flags] ?? 0) & UNDEAD) !== 0,
    };
}

/** What a level makes of its health. */
export function ff8HealthAt({ health: [a = 0, b = 0, c = 0, d = 0] }: Pick<Ff8Foe, 'health'>, level: number): number {
    return Math.floor((a * level * level) / 20) + a * level + 10 * b + 100 * c * level + 1000 * d;
}

export interface Ff8Fights {
    /** The enemies a fight begins with, by their number, each once. */
    readonly enemiesIn: (fight: number) => readonly number[];
    /** Those that come into it later: called, or after the first ones are beaten. */
    readonly laterIn: (fight: number) => readonly number[];
    readonly foe: (enemy: number) => Ff8Foe | null;
}
export function ff8FightsOn(archive: Pick<Ff8Archive, 'battleProgram' | 'read'>): Ff8Fights {
    const program = viewOf(archive.battleProgram());
    const listed = (at: number): Ff8File => ({ lba: program.getUint32(at, true), size: program.getUint32(at + 4, true) });
    const fights = archive.read(listed(LISTED.fights));
    const known = new Map<number, Ff8Foe | null>();
    const slotsOf = (fight: number, isOn: boolean): number[] => {
        const row = fights.subarray(fight * FIGHT.bytes, (fight + 1) * FIGHT.bytes);
        guard(row.length === FIGHT.bytes, `the disc has no fight ${fight}`);
        const slots = Array.from({ length: FIGHT.slots }, (_, i) => i).filter(i => (((row[FIGHT.enabled] ?? 0) & (0x80 >> i)) !== 0) === isOn);
        return [...new Set(slots.map(i => (row[FIGHT.enemies + i] ?? 0) - FIGHT.firstEnemy))];
    };
    return {
        enemiesIn: fight => slotsOf(fight, true),
        /* a slot that nobody is in has the first enemy, the makers' own for trying things */
        laterIn: fight => slotsOf(fight, false).filter(enemy => enemy > 0),
        foe: enemy => {
            const read = known.get(enemy);
            if (read !== undefined) return read;
            const foe = readFf8Foe(archive.read(listed(LISTED.enemies + LISTED.row * enemy)));
            known.set(enemy, foe);
            return foe;
        },
    };
}
