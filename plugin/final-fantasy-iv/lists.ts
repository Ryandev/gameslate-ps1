import { guard, guardNotNull, type AssetOutput, type CatalogueCounter, type CollectibleEntry, type CollectibleSet } from '@mabelguide/sdk';
import { FFIV_ROM } from './addresses.js';
import type { FfivMaps } from './assets.js';
import type { FfivCartridge } from './cartridge.js';
import { ffivLetters } from './letters.js';
import { ffivChestOpen, ffivHappened } from './marks.js';
import { FFIV_PLACES } from './places.js';
import { FFIV_LEARNERS, FFIV_SPELL_COUNT, ffivKnows } from './spells.js';

/* Every chest by its place, and who learns what: read off the player's disc, never committed. */
export const FFIV_LISTS_ASSET = 'lists';
const FILE = `notes/${FFIV_LISTS_ASSET}.json`;
const [CHESTS, SPELLS] = ['chests', 'spells'] as const;
export const FFIV_CHESTS_OPENED = 'chestsOpened';
export const FFIV_SPELLS_KNOWN = 'spellsKnown';
export const FFIV_CHEST_COUNT = 401;
/** Marks no chest has that one can walk to. */
export const FFIV_NO_CHEST: ReadonlySet<number> = new Set([49, 201, 202, 209, 210, 211, 212, 213, 249, 250, 251, 252, 253, 254, 255, 289, 316, 379, 380, 385, 386, 397, 405, 411, 423]);
const LAST_CHEST = FFIV_CHEST_COUNT + FFIV_NO_CHEST.size;
export const countFfivChests = (marks: readonly number[]): number =>
    Array.from({ length: LAST_CHEST }, (_, mark) => mark).filter(mark => !FFIV_NO_CHEST.has(mark) && ((marks[mark >> 3] ?? 0) >> (mark & 7)) & 1).length;

export const FFIV_LIST_COUNTERS: readonly CatalogueCounter[] = [
    { id: FFIV_CHESTS_OPENED, label: 'Chests opened', max: FFIV_CHEST_COUNT },
    { id: FFIV_SPELLS_KNOWN, label: 'Spells learned', max: FFIV_SPELL_COUNT },
];
export const FFIV_LIST_SETS: readonly CollectibleSet[] = [
    { id: 'treasure_chests', title: 'Chests by place', noun: 'chest', counter: FFIV_CHESTS_OPENED, localSource: { file: FILE, key: CHESTS }, rows: 'left', namesSafe: true },
    /* a spell's name tells nothing of the story; whose it is waits until they are known */
    { id: 'spells_by_person', title: 'Spells by person', noun: 'spell', counter: FFIV_SPELLS_KNOWN, localSource: { file: FILE, key: SPELLS }, namesSafe: true },
];

/** By where each is, never by what it holds: that waits on its pin, as everywhere on the Map. */
export function ffivChestRows(maps: FfivMaps): CollectibleEntry[] {
    return FFIV_PLACES.flatMap(place => {
        const chests = place.floors.flatMap(floor => maps.happensOn(floor.map).chests.map(({ mark, isChest }) => ({ mark, kind: `${floor.name === place.name ? '' : `${floor.name}: `}${isChest ? 'chest' : 'hidden'}` })));
        return chests.map(({ mark, kind }): CollectibleEntry => {
            const alike = chests.filter(c => c.kind === kind);
            const name = alike.length === 1 ? kind : `${kind} ${alike.findIndex(c => c.mark === mark) + 1}`;
            const id = `chest_${mark}`;
            return { id, name: `${name.charAt(0).toUpperCase()}${name.slice(1)}`, locationId: place.id, locationName: place.name, pinId: id, collectedBy: ffivChestOpen(mark) };
        });
    });
}

const END = 0xff;
/** Each list's spells, with the level each comes at. */
export function readFfivLevels(cartridge: FfivCartridge): ReadonlyMap<number, number>[] {
    let at: number = FFIV_ROM.spellLevels;
    return Array.from({ length: 13 }, () => {
        const levels = new Map<number, number>();
        for (; cartridge.byte(at) !== END; at += 2) levels.set(cartridge.byte(at + 1), cartridge.byte(at));
        at++;
        return levels;
    });
}

export function ffivSpellRows(cartridge: FfivCartridge, nameOf: (spell: number) => string): CollectibleEntry[] {
    const levels = readFfivLevels(cartridge);
    return FFIV_LEARNERS.flatMap(({ list, name: who, spells, how, from }) => {
        const told = spells.map(spell => ({ spell, level: levels[list]?.get(spell) }));
        const inOrder = [...told.filter(t => t.level === undefined), ...told.filter(t => t.level !== undefined).sort((a, b) => (a.level ?? 0) - (b.level ?? 0))];
        return inOrder.map(({ spell, level }): CollectibleEntry => {
            const where = level === undefined ? how[spell] : `At level ${level}.`;
            guardNotNull(where, () => `${who} learns spell ${spell} by no level, and nothing says how`);
            return { id: `spell_${list}_${spell}`, name: nameOf(spell), locationName: who, where, collectedBy: ffivKnows(list, spell), revealWhen: ffivHappened(from) };
        });
    });
}

/** The first 72 spells' names, each after the little picture of its kind. */
export function readFfivSpellName(cartridge: FfivCartridge, spell: number): string {
    const name = ffivLetters(cartridge.part(FFIV_ROM.spells + FFIV_ROM.spellBytes * spell, FFIV_ROM.spellBytes)).trim();
    guard(name !== '', () => `spell ${spell} has no name on this disc`);
    return name;
}

export const ffivLists = (maps: FfivMaps): AssetOutput[] => [{
    kind: 'notes', id: FFIV_LISTS_ASSET,
    json: JSON.stringify({ [CHESTS]: ffivChestRows(maps), [SPELLS]: ffivSpellRows(maps.cartridge, spell => readFfivSpellName(maps.cartridge, spell)) }),
}];
