import { actorLabelToSlug, type ActorFacts, type ActorNotesFile } from '@gameslate/sdk';
import {
    SOTN_DRA_ACCESSORY_DEFS_OFF,
    SOTN_DRA_ACCESSORY_STRIDE,
    SOTN_DRA_ENEMY_DEFS_OFF,
    SOTN_DRA_ENEMY_STRIDE,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_EQUIP_STRIDE,
    SOTN_DRA_LOAD_ADDR,
    SOTN_BODY_ITEM_COUNT,
    SOTN_HAND_ITEM_COUNT,
} from './addresses.js';
import { decodeSotnMenuString } from './source.js';

/*
 * What the game's own enemy table says of each enemy (MAP-20), read from the player's `DRA.BIN`
 * at asset-build time and never committed (data-licensing.md). `g_EnemyDefs` (sotn-decomp
 * `include/game.h`, `EnemyDef`, size 0x28) sits in `DRA.BIN`, which the game loads whole at
 * 0x800A0000, so its name pointers are file offsets plus that address.
 */

/** the asset that builds the notes, and the file the catalogue's `actorNotes` names */
export const ENEMIES_ASSET_ID = 'enemies';
export const SOTN_ENEMY_NOTES_FILE = `notes/${ENEMIES_ASSET_ID}.json`;

const ENEMY_DEF_COUNT = 400;
/* ids below this aren't enemies: the live read names them "Enemy" too (`source.ts`) */
const FIRST_ENEMY_ID = 6;
const NAME_BYTES = 24;
const UNUSED_ROW = 0;

const DEF = {
    name: 0x00,
    hitPoints: 0x04,
    attack: 0x06,
    defense: 0x0a,
    weaknesses: 0x0e,
    strengths: 0x10,
    immunes: 0x12,
    absorbs: 0x14,
    level: 0x16,
    exp: 0x18,
    rareItemId: 0x1a,
    uncommonItemId: 0x1c,
} as const;

/** `Elements` (sotn-decomp `include/game.h`): the bits the four masks use, named as the decomp names them. */
const ELEMENTS: ReadonlyArray<[number, string]> = [
    [0x20, 'Hit'],
    [0x40, 'Cut'],
    [0x80, 'Poison'],
    [0x100, 'Curse'],
    [0x200, 'Stone'],
    [0x400, 'Water'],
    [0x800, 'Dark'],
    [0x1000, 'Holy'],
    [0x2000, 'Ice'],
    [0x4000, 'Thunder'],
    [0x8000, 'Fire'],
];

/*
 * A drop id of 0x80 and up is equipment (`collision.h`: `E_EQUIP_ITEM_DROP` with id - 0x80;
 * `e_collect.h`: a hand item below `NUM_HAND_ITEMS`, then the accessories). Below 0x80 it's a
 * prize (a heart, gold, a sub-weapon), which the game names nowhere: left out, said in Caveats.
 */
const EQUIP_DROP_BASE = 0x80;

export interface SotnEnemyDef {
    readonly id: number;
    readonly name: string;
    readonly facts: ActorFacts;
}

function view(bytes: Uint8Array): DataView {
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** The menu-font name a pointer into `DRA.BIN` names; throws on one outside the file. */
function nameAt(dra: Uint8Array, pointer: number): string {
    const at = pointer - SOTN_DRA_LOAD_ADDR;
    if (at < 0 || at + NAME_BYTES > dra.length)
        throw new RangeError(`DRA.BIN name pointer 0x${pointer.toString(16)} outside the file`);
    return decodeSotnMenuString(dra.subarray(at, at + NAME_BYTES));
}

function elementWords(mask: number): string[] | undefined {
    const words = ELEMENTS.filter(([bit]) => (mask & bit) !== 0).map(([, word]) => word);
    return words.length > 0 ? words : undefined;
}

/** An equipment drop's name, from the same tables the inventory names come from. */
function equipName(dra: Uint8Array, equipId: number): string {
    const table =
        equipId < SOTN_HAND_ITEM_COUNT
            ? { off: SOTN_DRA_EQUIP_DEFS_OFF, stride: SOTN_DRA_EQUIP_STRIDE, index: equipId }
            : {
                  off: SOTN_DRA_ACCESSORY_DEFS_OFF,
                  stride: SOTN_DRA_ACCESSORY_STRIDE,
                  index: equipId - SOTN_HAND_ITEM_COUNT,
              };
    if (table.index >= SOTN_BODY_ITEM_COUNT && equipId >= SOTN_HAND_ITEM_COUNT)
        throw new RangeError(`drop equipment id ${equipId} past the accessory table`);
    const name = nameAt(dra, view(dra).getUint32(table.off + table.index * table.stride, true));
    /* equipment always has a name: none means the read went astray */
    if (name.length === 0) throw new RangeError(`drop equipment id ${equipId} has no name`);
    return name;
}

function drops(dra: Uint8Array, ids: readonly number[]): ActorFacts['drops'] {
    const names = ids
        .filter(id => id >= EQUIP_DROP_BASE)
        .map(id => equipName(dra, id - EQUIP_DROP_BASE));
    /* a rare drop that is also the uncommon one is one item */
    const unique = names.filter((name, i) => names.indexOf(name) === i);
    return unique.length > 0 ? unique.map(item => ({ item })) : undefined;
}

/* a negative HP is no enemy's: a wrong offset, not a value to show as 0 */
function hitPoints(id: number, hp: number): number {
    if (hp < 0) throw new RangeError(`g_EnemyDefs[${id}] has ${hp} HP`);
    return hp;
}

/** Every named enemy of `g_EnemyDefs`, with what the table says of it. */
export function readSotnEnemyDefs(dra: Uint8Array): SotnEnemyDef[] {
    const end = SOTN_DRA_ENEMY_DEFS_OFF + ENEMY_DEF_COUNT * SOTN_DRA_ENEMY_STRIDE;
    if (dra.length < end) throw new RangeError(`DRA.BIN truncated (${dra.length} < ${end})`);
    const v = view(dra);
    const defs: SotnEnemyDef[] = [];
    for (let id = FIRST_ENEMY_ID; id < ENEMY_DEF_COUNT; id++) {
        const at = SOTN_DRA_ENEMY_DEFS_OFF + id * SOTN_DRA_ENEMY_STRIDE;
        const pointer = v.getUint32(at + DEF.name, true);
        /* an unused row names nothing; any other pointer outside the file still throws */
        if (pointer === UNUSED_ROW) continue;
        const name = nameAt(dra, pointer);
        if (name.length === 0) continue;
        const u16 = (field: number) => v.getUint16(at + field, true);
        const s16 = (field: number) => v.getInt16(at + field, true);
        const facts: ActorFacts = {
            hp: hitPoints(id, s16(DEF.hitPoints)),
            stats: [
                { label: 'Level', value: String(u16(DEF.level)) },
                { label: 'Attack', value: String(s16(DEF.attack)) },
                { label: 'Defense', value: String(s16(DEF.defense)) },
                { label: 'EXP', value: String(u16(DEF.exp)) },
            ],
        };
        const weakTo = elementWords(u16(DEF.weaknesses));
        const resists = elementWords(u16(DEF.strengths));
        const immuneTo = elementWords(u16(DEF.immunes));
        const absorbs = elementWords(u16(DEF.absorbs));
        const dropped = drops(dra, [u16(DEF.rareItemId), u16(DEF.uncommonItemId)]);
        defs.push({
            id,
            name,
            facts: {
                ...facts,
                ...(weakTo ? { weakTo } : {}),
                ...(resists ? { resists } : {}),
                ...(immuneTo ? { immuneTo } : {}),
                ...(absorbs ? { absorbs } : {}),
                ...(dropped ? { drops: dropped } : {}),
            },
        });
    }
    return defs;
}

/**
 * The actor notes file: one entry a name, as the live dot is labelled. Several table rows share
 * a name (a boss's parts, a palette swap with other numbers); a name whose rows disagree keeps
 * only the facts they all give alike, so no card shows one row's numbers for another's enemy.
 */
export function sotnActorNotes(defs: readonly SotnEnemyDef[]): ActorNotesFile {
    const byKey = new Map<string, ActorFacts[]>();
    for (const def of defs) {
        const key = actorLabelToSlug(def.name);
        /* a name of only characters the key drops is a decode gone wrong */
        if (key.length === 0) throw new RangeError(`g_EnemyDefs[${def.id}] "${def.name}" has no key`);
        byKey.set(key, [...(byKey.get(key) ?? []), def.facts]);
    }
    const actors: Record<string, ActorFacts> = {};
    for (const [key, rows] of byKey) {
        const agreed = factsAllAgree(rows);
        if (Object.keys(agreed).length > 0) actors[key] = agreed;
    }
    return { actors };
}

function factsAllAgree(rows: readonly ActorFacts[]): ActorFacts {
    /* a fact every row gives alike, else none: one only some rows give isn't agreed either */
    const agreed = <T>(get: (r: ActorFacts) => T | undefined): T | undefined => {
        const values = rows.map(get);
        const [first] = values;
        if (first === undefined) return undefined;
        const text = JSON.stringify(first);
        return values.every(v => v !== undefined && JSON.stringify(v) === text) ? first : undefined;
    };
    const hp = agreed(r => r.hp);
    const stats = agreed(r => r.stats);
    const weakTo = agreed(r => r.weakTo);
    const resists = agreed(r => r.resists);
    const immuneTo = agreed(r => r.immuneTo);
    const absorbs = agreed(r => r.absorbs);
    const dropped = agreed(r => r.drops);
    return {
        ...(hp !== undefined ? { hp } : {}),
        ...(stats ? { stats } : {}),
        ...(weakTo ? { weakTo } : {}),
        ...(resists ? { resists } : {}),
        ...(immuneTo ? { immuneTo } : {}),
        ...(absorbs ? { absorbs } : {}),
        ...(dropped ? { drops: dropped } : {}),
    };
}
