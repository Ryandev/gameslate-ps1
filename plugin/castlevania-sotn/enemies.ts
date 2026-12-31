import {
    actorLabelToSlug,
    guard,
    guardNotNull,
    type ActorDrop,
    type ActorFacts,
    type ActorNotesFile,
    type Condition,
} from '@mabelguide/sdk';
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
    SOTN_ENEMY_LIST_ENTRIES,
    SOTN_LIB_ENEMY_LIST_OFF,
} from './addresses.js';
import { SOTN_BOSSES } from './bosses.js';
import { SOTN_BAG_ITEMS } from './equipment.js';
import { enemyNotesKey, fullHitPoints, isAlsoOrdinary, UNHURTABLE_HIT_POINTS } from './live-enemies.js';
import { decodeSotnMenuString } from './source.js';
import { SOTN_ENEMY_LIST_SET, SOTN_RARE_DROP_SET } from './story.js';
import { sotnTactic } from './tactics.js';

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
    rareItemDropRate: 0x1e,
    uncommonItemDropRate: 0x20,
    flags: 0x24,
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
 * `e_collect.h`: a hand item below `NUM_HAND_ITEMS`, then the accessories). Below it is a prize, which
 * the game names nowhere: the axe is named, and hearts and money are left out, as any enemy that
 * drops things gives those too (`g_testCollPrizeTable`). Said in Caveats.
 */
const EQUIP_DROP_BASE = 0x80;
/* `ITEMDROP_SUBWEAPON_2`, which `aluric_subweapons_id` (`e_collect.h`) gives `SUBWPN_AXE` */
const AXE_PRIZE = 0x0f;

/*
 * How a kill drops something (`HitDetection`, `func_800FF460`, `func_800FF494`): a first roll of 256
 * against 64, 32 or 16, by two of the row's flags, then one against the rare drop's rate, then one
 * against the uncommon's. Luck and the Ring of Arcana raise each, and even no luck adds a little
 * (`func_800FF494`), so no number is right for every player: a drop that comes less than once in 200
 * kills by the two rates alone is said to come rarely.
 */
const DROP_FLAGS_SHIFT = 10;
const DROP_FLAGS_MASK = 3;
const FIRST_ROLL = [0, 64, 32, 16] as const;
const RARELY_BELOW = 1 / 200;

/* the one drop a finished game changes (`collision.h`): until then a Turquoise falls in its place */
const RING_OF_VARDA = 0x173;
const TURQUOISE = 0x16a;

export interface SotnEnemyDef {
    readonly id: number;
    readonly name: string;
    readonly facts: ActorFacts;
    /** its rare drop as the card lists it, when that is a piece of equipment and not also
     * its uncommon drop (that one the game records nowhere, so a tick would miss it) */
    readonly rareItem?: string;
    /** the names of the equipment it can drop, as the game gives them */
    readonly pieces: readonly string[];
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
export function equipName(dra: Uint8Array, equipId: number): string {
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

const PIECE_IDS: ReadonlyMap<string, string> = new Map(SOTN_BAG_ITEMS.map(p => [`${p.kind} ${p.tableIndex}`, p.id]));
/* the piece of the bag it is, by its place in the game's tables; the disc test holds that every drop is one */
const pieceId = (equipId: number): string | undefined =>
    PIECE_IDS.get(equipId < SOTN_HAND_ITEM_COUNT ? `hand ${equipId}` : `body ${equipId - SOTN_HAND_ITEM_COUNT}`);

interface DropSlot {
    readonly id: number;
    readonly rarely: boolean;
}

/** The row's rare drop, then its uncommon one; a 0 id is none. */
function dropSlots(v: DataView, at: number): { rare: DropSlot; uncommon: DropSlot } {
    const u16 = (field: number) => v.getUint16(at + field, true);
    /* 0: its own code lets it drop (or not), so nothing is said of how often */
    const first = FIRST_ROLL[(v.getUint32(at + DEF.flags, true) >>> DROP_FLAGS_SHIFT) & DROP_FLAGS_MASK] ?? 0;
    const slot = (id: number, rate: number) => ({ id, rarely: first > 0 && (first / 256) * (rate / 256) < RARELY_BELOW });
    return {
        rare: slot(u16(DEF.rareItemId), u16(DEF.rareItemDropRate)),
        uncommon: slot(u16(DEF.uncommonItemId), u16(DEF.uncommonItemDropRate)),
    };
}

const often = (name: string, { rarely }: DropSlot): string => (rarely ? `${name}, rarely` : name);

interface NamedDrops {
    readonly lines: ActorDrop[];
    readonly pieces: string[];
    /** the line of the rare drop the game records */
    readonly rareLine?: string;
}

function drops(dra: Uint8Array, { rare, uncommon }: { rare: DropSlot; uncommon: DropSlot }): NamedDrops {
    const nameOf = (slot: DropSlot): string | undefined => {
        if (slot.id >= EQUIP_DROP_BASE) return equipName(dra, slot.id - EQUIP_DROP_BASE);
        return slot.id === AXE_PRIZE ? 'Axe (sub-weapon)' : undefined;
    };
    /* the piece's own card names the enemies whose drop holds its id (SOTN-150) */
    const line = (item: string, dropId: number): ActorDrop => {
        const itemId = dropId >= EQUIP_DROP_BASE ? pieceId(dropId - EQUIP_DROP_BASE) : undefined;
        return { item, ...(itemId === undefined ? {} : { itemId }) };
    };
    const lineOf = (slot: DropSlot): ActorDrop[] => {
        const name = nameOf(slot);
        if (name === undefined) return [];
        if (slot.id === RING_OF_VARDA) {
            const until = equipName(dra, TURQUOISE - EQUIP_DROP_BASE);
            return [line(`${name}, once the game has been beaten`, slot.id), line(`${until}, until then`, TURQUOISE)];
        }
        return [line(often(name, slot), slot.id)];
    };
    const isEquip = (slot: DropSlot) => slot.id >= EQUIP_DROP_BASE;
    const piecesOf = (slot: DropSlot): string[] => {
        if (!isEquip(slot)) return [];
        const own = equipName(dra, slot.id - EQUIP_DROP_BASE);
        return slot.id === RING_OF_VARDA ? [own, equipName(dra, TURQUOISE - EQUIP_DROP_BASE)] : [own];
    };
    /* a rare drop that is also the uncommon one is one item, as often as the uncommon one */
    const slots = rare.id === uncommon.id ? [uncommon] : [rare, uncommon];
    const rareLine = rare.id !== uncommon.id && isEquip(rare) ? lineOf(rare)[0]?.item : undefined;
    return {
        lines: slots.flatMap(lineOf),
        pieces: slots.flatMap(piecesOf),
        ...(rareLine === undefined ? {} : { rareLine }),
    };
}

const HP_LABEL = 'HP';
const CANNOT_BE_KILLED = 'Can’t be killed';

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
        const hp = fullHitPoints(id, hitPoints(id, s16(DEF.hitPoints)));
        const isHurtable = hp < UNHURTABLE_HIT_POINTS;
        const facts: ActorFacts = {
            ...(isHurtable ? { hp } : {}),
            stats: [
                /* the game's mark for what can't be hurt, not an amount (SOTN-151) */
                ...(isHurtable ? [] : [{ label: HP_LABEL, value: CANNOT_BE_KILLED }]),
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
        const dropped = drops(dra, dropSlots(v, at));
        defs.push({
            id,
            name,
            pieces: dropped.pieces,
            ...(dropped.rareLine === undefined ? {} : { rareItem: dropped.rareLine }),
            facts: {
                ...facts,
                ...(weakTo ? { weakTo } : {}),
                ...(resists ? { resists } : {}),
                ...(immuneTo ? { immuneTo } : {}),
                ...(absorbs ? { absorbs } : {}),
                ...(dropped.lines.length > 0 ? { drops: dropped.lines } : {}),
            },
        });
    }
    return defs;
}


/** The row an enemy is made from and the row the list names for it, where they differ: the list's
 * Corpseweed is `ENEMY_CORPSEWEED_UNUSED` (`include/enemies.h`). */
export const SOTN_LISTED_AS: ReadonlyMap<number, number> = new Map([[159, 158]]);

/* the rows as they are met: a listed row no enemy is made from has the facts of the one that is */
function rowsAsMet(defs: readonly SotnEnemyDef[]): SotnEnemyDef[] {
    const madeFrom = new Map([...SOTN_LISTED_AS].map(([made, listed]) => [listed, made]));
    return defs
        .filter(d => !SOTN_LISTED_AS.has(d.id))
        .map(def => {
            const made = madeFrom.get(def.id);
            if (made === undefined) return def;
            const row = defs.find(d => d.id === made);
            guardNotNull(row, () => `g_EnemyDefs has no row ${made} for the listed ${def.id}`);
            return { ...row, id: def.id };
        });
}

/** What one entry is under in each of the list's filters, by filter id. */
export type EntryFilters = NonNullable<ActorFacts['filters']>;

/** The player has hit an enemy of list entry `index`: the game then names it in the list. */
export function enemyListEntered(index: number): Condition {
    if (index < 0 || index >= SOTN_ENEMY_LIST_ENTRIES)
        throw new RangeError(`enemy list entry ${index} outside 0..${SOTN_ENEMY_LIST_ENTRIES - 1}`);
    return { bit: { set: SOTN_ENEMY_LIST_SET, index: index >> 3, mask: 1 << (index & 7) } };
}

/** The Dracula of the fight that opens the game, by his `g_EnemyDefs` row; the last fight's is another. */
const FIRST_DRACULA = 169;
/** the game's record of that win, as Missions reads it (`SOTN_MILESTONES`, the first) */
const FIRST_DRACULA_WON = 'ta_0';

/**
 * Whether the player has met the enemy of list entry `index`: the game's list has it, or, for the Dracula
 * of the fight that opens the game, that fight is won. The list has no mark of him then (SOTN-163).
 */
export function enemyMet(index: number, enemyId: number): Condition {
    const entered = enemyListEntered(index);
    return enemyId === FIRST_DRACULA ? { any: [entered, { flag: FIRST_DRACULA_WON }] } : entered;
}

/** The Enemy List's enemy ids, in its order, from the player's `ST/LIB/LIB.BIN`. */
export function readSotnEnemyList(lib: Uint8Array): number[] {
    const end = SOTN_LIB_ENEMY_LIST_OFF + SOTN_ENEMY_LIST_ENTRIES * 2;
    if (lib.length < end) throw new RangeError(`LIB.BIN truncated (${lib.length} < ${end})`);
    const v = view(lib);
    return Array.from({ length: SOTN_ENEMY_LIST_ENTRIES }, (_, i) =>
        v.getUint16(SOTN_LIB_ENEMY_LIST_OFF + i * 2, true),
    );
}

/** The game has seen the rare drop of an enemy of list entry `index` fall, picked up or not (SOTN-37). */
export function rareDropHad(index: number): Condition {
    if (index < 0 || index >= SOTN_ENEMY_LIST_ENTRIES)
        throw new RangeError(`enemy list entry ${index} outside 0..${SOTN_ENEMY_LIST_ENTRIES - 1}`);
    return { bit: { set: SOTN_RARE_DROP_SET, index: index >> 3, mask: 1 << (index & 7) } };
}

/* the entry's drops, its rare one ticked by the game's record of it dropped (SOTN-37) */
function dropsOfEntry(def: SotnEnemyDef, index: number): ActorFacts['drops'] {
    return def.facts.drops?.map(d => (d.item === def.rareItem ? { ...d, hadWhen: rareDropHad(index) } : d));
}

/** A list entry's key in the notes: its number in the game's list, apart from the name keys. */
export const enemyListKey = (index: number): string =>
    `enemy-list-${String(index + 1).padStart(3, '0')}`;

/*
 * Each list entry with its row and its picture id (SOTN-24, SOTN-38). The first entry of a name
 * files its picture under the name's actor key, the key the core's map draws a live dot's or
 * pin's token from (`local-assets/<game>/actors/<actorLabelToSlug(label)>`), so an enemy's dot
 * is its picture; a later entry of the name (a palette swap, a second Merman) keeps its own
 * under its list key.
 */
function listEntries(
    defs: readonly SotnEnemyDef[],
    list: readonly number[],
): Array<{ def: SotnEnemyDef; picture: string }> {
    const byId = new Map(defs.map(d => [d.id, d]));
    const named = new Set<string>();
    return list.map((enemyId, index) => {
        const def = byId.get(enemyId);
        /* an id the enemy table doesn't name is a list read gone wrong */
        if (!def) throw new RangeError(`Enemy List entry ${index} names enemy ${enemyId}, which has no name`);
        const key = actorLabelToSlug(def.name);
        if (named.has(key)) return { def, picture: enemyListKey(index) };
        named.add(key);
        return { def, picture: key };
    });
}

/** Each list entry's picture id, in list order: the ids its pictures are built under. */
export const sotnEnemyPictureIds = (defs: readonly SotnEnemyDef[], list: readonly number[]): string[] =>
    listEntries(defs, list).map(e => e.picture);

/* how to fight it, in our words (SOTN-71) */
function tipOf(def: SotnEnemyDef): Pick<ActorFacts, 'tip'> {
    const tip = sotnTactic(def.id);
    return tip ? { tip } : {};
}

/*
 * Ref's Enemies (QUEST-09, SOTN-23): each entry of the game's Enemy List, in its order, named
 * as the game names it and with its own row's facts (two Mermen are two entries, each with its
 * own numbers), named below spoiler level 3 once the game's list does (`seenWhen`), and with what
 * each filter puts it under (SOTN-73, SOTN-74; `enemy-areas.ts`).
 */
function enemyListActors(
    defs: readonly SotnEnemyDef[],
    list: readonly number[],
    filters: readonly EntryFilters[],
): Record<string, ActorFacts> {
    /* a short or long list is a read gone wrong, not the game's whole list */
    if (list.length !== SOTN_ENEMY_LIST_ENTRIES)
        throw new RangeError(`the Enemy List has ${list.length} entries, not ${SOTN_ENEMY_LIST_ENTRIES}`);
    guard(filters.length === list.length, () => `${filters.length} entries' filters for ${list.length} entries`);
    const actors: Record<string, ActorFacts> = {};
    listEntries(defs, list).forEach(({ def, picture }, index) => {
        const dropped = dropsOfEntry(def, index);
        actors[enemyListKey(index)] = {
            name: def.name,
            seenWhen: enemyMet(index, def.id),
            /* the page the list draws of this entry (`pictures.ts`, SOTN-24) */
            picture,
            ...def.facts,
            ...(dropped ? { drops: dropped } : {}),
            ...tipOf(def),
            filters: filters[index],
        };
    });
    return actors;
}

/**
 * The actor notes file: one entry a name, as the live dot is labelled. Several table rows share
 * a name (a boss's parts, a palette swap with other numbers); a name whose rows disagree keeps
 * only the facts they all give alike, or both entries' numbers, so no card shows one row's for another's enemy.
 */
export function sotnActorNotes(
    table: readonly SotnEnemyDef[],
    list: readonly number[],
    filters: readonly EntryFilters[],
): ActorNotesFile {
    const defs = rowsAsMet(table);
    const byKey = new Map<string, ActorFacts[]>();
    for (const def of defs) {
        const key = actorLabelToSlug(def.name);
        /* a name of only characters the key drops is a decode gone wrong */
        if (key.length === 0) throw new RangeError(`g_EnemyDefs[${def.id}] "${def.name}" has no key`);
        byKey.set(key, [...(byKey.get(key) ?? []), def.facts]);
    }
    const pictures = listPicturesByKey(defs, list);
    const onlyEntries = onlyEntryByKey(defs, list);
    const actors: Record<string, ActorFacts> = {};
    for (const [key, rows] of byKey) {
        const picture = pictures.get(key);
        const only = onlyEntries.get(key);
        /* a name the list gives one entry ticks that entry's rare drop on its dots' cards too */
        const alike = factsAllAgree(rows);
        const had = only && alike.drops ? dropsOfEntry(only.def, only.index) : undefined;
        const agreed = {
            ...alike,
            ...eitherEntrysStats(entriesNamed(key, defs, list), alike.hp),
            ...(had ? { drops: had } : {}),
            ...(picture ? { picture } : {}),
            /* a name of two entries is two enemies: neither's tactics are the other's */
            ...(only ? tipOf(only.def) : {}),
        };
        if (Object.keys(agreed).length > 0) actors[key] = agreed;
    }
    return { actors: { ...enemyListActors(defs, list, filters), ...actors, ...ownRowActors(defs, list, actors, onlyEntries) } };
}

/*
 * A live enemy's card where its name's doesn't do (SOTN-148), under the key the live read sends with its
 * dot (`enemyNotesKey`): two list entries of one name, a row outside the list whose
 * drops the others of its name lack, and a boss fight in which an enemy that drops things elsewhere
 * drops nothing. No `name`, so Ref lists none of them.
 */
function ownRowActors(
    defs: readonly SotnEnemyDef[],
    list: readonly number[],
    byName: Readonly<Record<string, ActorFacts>>,
    onlyEntries: ReadonlyMap<string, { index: number }>,
): Record<string, ActorFacts> {
    const pictures = sotnEnemyPictureIds(defs, list);
    const own: Record<string, ActorFacts> = {};
    for (const def of defs) {
        const named = byName[actorLabelToSlug(def.name)] ?? {};
        const index = list.indexOf(def.id);
        const picture = pictures[index];
        const twins = defs.filter(d => d.name === def.name);
        const differs = twins.some(d => JSON.stringify(d.facts) !== JSON.stringify(def.facts));
        const listedTwice = twins.filter(d => list.includes(d.id)).length > 1;
        if (index >= 0 && (differs || listedTwice)) {
            const dropped = dropsOfEntry(def, index);
            own[enemyNotesKey(def.id)] = {
                ...def.facts,
                ...(dropped ? { drops: dropped } : {}),
                ...(picture === undefined ? {} : { picture }),
                ...tipOf(def),
            };
        } else if (differs && def.facts.drops && !named.drops) {
            /* the game records its rare drop under its name's one entry (`g_testCollEnemyLookup`) */
            const only = onlyEntries.get(actorLabelToSlug(def.name));
            const dropped = only ? dropsOfEntry(def, only.index) : def.facts.drops;
            own[enemyNotesKey(def.id)] = { ...named, ...def.facts, drops: dropped };
        }
        if (def.facts.drops && isAlsoOrdinary(def.id)) {
            const { drops: _elsewhere, ...asBoss } = own[enemyNotesKey(def.id)] ?? named;
            own[enemyNotesKey(def.id, true)] = asBoss;
        }
    }
    return own;
}

/*
 * A live dot's card shows the picture of the first list entry of its name (SOTN-24), filed under
 * the name's key (`sotnEnemyPictureIds`): entries of one name are one enemy drawn alike or a
 * palette swap, and a name no entry has (a boss's part) has none.
 */
function listPicturesByKey(
    defs: readonly SotnEnemyDef[],
    list: readonly number[],
): Map<string, string> {
    const byId = new Map(defs.map(d => [d.id, d]));
    const pictures = new Map<string, string>();
    for (const enemyId of list) {
        const def = byId.get(enemyId);
        if (def) pictures.set(actorLabelToSlug(def.name), actorLabelToSlug(def.name));
    }
    return pictures;
}

/* the one list entry of each name that has exactly one, with its row (SOTN-37) */
function onlyEntryByKey(
    defs: readonly SotnEnemyDef[],
    list: readonly number[],
): Map<string, { def: SotnEnemyDef; index: number }> {
    const byId = new Map(defs.map(d => [d.id, d]));
    const entries = new Map<string, { def: SotnEnemyDef; index: number }[]>();
    list.forEach((enemyId, index) => {
        const def = byId.get(enemyId);
        if (!def) return;
        const key = actorLabelToSlug(def.name);
        entries.set(key, [...(entries.get(key) ?? []), { def, index }]);
    });
    const only = new Map<string, { def: SotnEnemyDef; index: number }>();
    for (const [key, list_] of entries) if (list_.length === 1 && list_[0]) only.set(key, list_[0]);
    return only;
}

const entriesNamed = (key: string, defs: readonly SotnEnemyDef[], list: readonly number[]): SotnEnemyDef[] =>
    /* in the game's list order, which gives the one met first first */
    [...new Set(list)].flatMap(id => defs.filter(d => d.id === id && actorLabelToSlug(d.name) === key));

const FOUGHT_AS_A_BOSS: ReadonlySet<number> = new Set(SOTN_BOSSES.flatMap(b => b.fought.map(f => f.enemyId)));

/*
 * Two enemies of one name whose numbers differ (the two Axe Knights): a live dot says only the name, so its
 * card gives both, "32 or 42", rather than nothing (SOTN-113). A boss's name is left out: a second Dracula's
 * numbers would tell of him. The card's own HP line is there only where every row of the name agrees, so
 * without one HP is a number here, even where the list's two entries agree and a row outside it doesn't.
 */
function eitherEntrysStats(entries: readonly SotnEnemyDef[], agreedHp: number | undefined): Pick<ActorFacts, 'stats'> {
    const [first, ...others] = entries;
    if (!first || others.length === 0 || entries.some(d => FOUGHT_AS_A_BOSS.has(d.id))) return {};
    /* "32 or 42"; three as "90, 100 or 540" (the Spectral Swords) */
    const either = (values: readonly string[]): string => [...new Set(values)].join(', ').replace(/, ([^,]*)$/, ' or $1');
    const hpOf = ({ facts }: SotnEnemyDef): string[] =>
        facts.hp === undefined ? (facts.stats ?? []).filter(st => st.label === HP_LABEL).map(st => st.value) : [String(facts.hp)];
    const numbers = (first.facts.stats ?? []).filter(st => st.label !== HP_LABEL).map(({ label }) => ({
        label,
        value: either(entries.flatMap(d => (d.facts.stats ?? []).filter(st => st.label === label).map(st => st.value))),
    }));
    return { stats: [...(agreedHp !== undefined ? [] : [{ label: HP_LABEL, value: either(entries.flatMap(hpOf)) }]), ...numbers] };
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
