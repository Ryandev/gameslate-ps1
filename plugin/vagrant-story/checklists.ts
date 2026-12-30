/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import type { CollectibleEntry, Condition } from '@mabelguide/sdk';
import {
    VS_ACTIONS,
    VS_EXE_ACTIONS_FILE_OFFSET,
    VS_EXE_ARTS_POINTS_FILE_OFFSET,
} from './addresses.js';
import { decodeVsString } from './items.js';
import type { VsRoomFloorplan, VsRoomItem } from './mpd.js';
import { VS_AREAS, type VsAreaSpec } from './places.js';

/*
 * What a tap on Grimoire Spells, Break Arts, Chain & Defense Arts and Rooms Visited opens (design
 * rule 12, VS-06 to VS-09). The rows are ticked by the save's own bits; their names, the kills an
 * art takes and where each grimoire is come off the player's disc at asset time and are never
 * committed (data-licensing.md).
 */

export const CHECKLISTS_ASSET_ID = 'checklists';
export const VS_CHECKLISTS_FILE = `notes/${CHECKLISTS_ASSET_ID}.json`;
export const VS_SPELLS_KEY = 'spells';
export const VS_ARTS_KEY = 'breakArts';
export const VS_ABILITIES_KEY = 'abilities';
export const VS_ROOMS_KEY = 'rooms';

/* flag sets the decoder streams: bit `id` is byte `id >> 3`, mask `1 << (id & 7)` */
export const VS_ACTIONS_SET = 'actionsLearned';
export const VS_ROOMS_SET = 'visitedRooms';
export const VS_AREAS_SET = 'visitedAreas';

export const vsBit = (set: string, id: number): Condition => ({
    bit: { set, index: id >> 3, mask: 1 << (id & 7) },
});

/**
 * Ashley's spells, by the menu's four classes (`vs_battle_warlockSpellIds` and its three
 * neighbours): 50. The action table also holds the higher levels of seven Warlock spells and the
 * versions only foes cast, which the menus never list as spells of their own.
 */
export const VS_SPELL_CLASSES = [
    {
        name: 'Warlock',
        ids: [97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 110, 114, 118, 122, 126, 130, 94, 95],
    },
    { name: 'Shaman', ids: [96, 87, 88, 90, 91, 77] },
    {
        name: 'Sorcerer',
        ids: [60, 54, 61, 55, 62, 56, 63, 57, 75, 76, 82, 83, 85, 79, 80, 92, 93, 58],
    },
    { name: 'Enchanter', ids: [66, 67, 68, 69, 70, 71, 72, 73] },
] as const;
export const VS_SPELL_IDS: readonly number[] = VS_SPELL_CLASSES.flatMap(c => [...c.ids]);

/** Spells a second copy of the grimoire raises a level (`levelledSpells`, `MENU0.PRG`). */
const FIRST_LEVELLED = 106;
const LAST_LEVELLED = 133;

/**
 * The Break Arts' weapon types in `vs_main_artsStatus` order (`equippedWeaponCategory % 10`), each
 * with its first art's action id (`artsActionIds`); a type has four, in the order they're learned.
 */
export const VS_ART_WEAPONS = [
    { category: 0, first: 220, name: 'Bare Hands', withIt: 'your bare hands' },
    { category: 1, first: 184, name: 'Dagger', withIt: 'a dagger' },
    { category: 2, first: 188, name: 'Sword', withIt: 'a sword' },
    { category: 3, first: 192, name: 'Great Sword', withIt: 'a great sword' },
    { category: 4, first: 196, name: 'Axe & Mace', withIt: 'an axe or a mace' },
    { category: 5, first: 200, name: 'Great Axe', withIt: 'a great axe' },
    { category: 6, first: 204, name: 'Staff', withIt: 'a staff' },
    { category: 7, first: 208, name: 'Heavy Mace', withIt: 'a heavy mace' },
    { category: 8, first: 212, name: 'Polearm', withIt: 'a polearm' },
    { category: 9, first: 216, name: 'Crossbow', withIt: 'a crossbow' },
] as const;
export const ARTS_PER_WEAPON = 4;
export const VS_ART_IDS: readonly number[] = VS_ART_WEAPONS.flatMap(w =>
    Array.from({ length: ARTS_PER_WEAPON }, (_, i) => w.first + i),
);
/** The kills with a weapon type that count towards its arts, a counter per type. */
export const vsArtKills = (category: number): string => `artKills${category}`;

/**
 * Chain and Defense abilities (`vs_battle_chainAbilityOffsets`, `vs_battle_defenseAbilityOffsets`).
 * `given` aren't among the 11 of each kind the unlock menu offers (`unlockableChainAbilities`,
 * `unlockableDefenseAbilities`): the story hands them over together.
 */
export const VS_ABILITY_KINDS = [
    {
        name: 'Chain Abilities',
        given: [22, 23, 28],
        chosen: [24, 25, 26, 27, 29, 30, 31, 32, 34, 35, 37],
    },
    {
        name: 'Defense Abilities',
        given: [40, 43, 46],
        chosen: [41, 42, 44, 45, 47, 48, 49, 50, 51, 52, 53],
    },
] as const;
export const VS_ABILITY_IDS: readonly number[] = VS_ABILITY_KINDS.flatMap(k => [
    ...k.given,
    ...k.chosen,
]);

/**
 * The rooms the game's own map percentage counts (`vs_battle_mapCompletionFlags`), a word per 32
 * room ids: 361.
 */
export const VS_COUNTED_ROOM_WORDS: readonly number[] = [
    0xff3ffe00, 0xbebfdff7, 0xfffffde8, 0xdffffe6f, 0xfffff807, 0xfffbe87d, 0xf007ffff, 0xffffffff,
    0xffffffff, 0xffffffff, 0xffdfffff, 0xffffffff, 0x0effffff, 0, 0, 0,
];
export const VS_COUNTED_ROOM_IDS: readonly number[] = VS_COUNTED_ROOM_WORDS.flatMap((word, w) =>
    Array.from({ length: 32 }, (_, bit) => bit)
        .filter(bit => ((word >>> bit) & 1) !== 0)
        .map(bit => w * 32 + bit),
);

/* the room the game counts where its own map draws, and titles, another: seeing 55 marks 54 seen */
const TITLED_AS: ReadonlyMap<number, number> = new Map([[55, 54]]);

const FIRST_MISC_ITEM = 323;

export interface VsChecklistInput {
    readonly exe: Uint8Array;
    /** `vs_mainMenu_miscItemToActionMap`: the action each misc item uses, by item id less 323 */
    readonly itemActions: Uint8Array;
    readonly rooms: readonly VsRoomFloorplan[];
    readonly roomTitles: ReadonlyMap<number, string>;
}

function getArea(room: VsRoomFloorplan): VsAreaSpec {
    const area = VS_AREAS.find(a => a.sceneId === room.sceneId);
    if (!area) throw new RangeError(`room ${room.mpdId} is in no Lea Monde area (scene ${room.sceneId})`);
    return area;
}

function actionName(exe: Uint8Array, id: number): string {
    const at = VS_EXE_ACTIONS_FILE_OFFSET + id * VS_ACTIONS.STRIDE + VS_ACTIONS.NAME;
    const name = decodeVsString(exe, at, VS_ACTIONS.NAME_BYTES);
    if (name === '' || name === 'untitled') throw new RangeError(`action ${id} has no name on the disc`);
    return name;
}

const placeName = (room: VsRoomFloorplan, titles: ReadonlyMap<number, string>): string => {
    const title = titles.get(room.mpdId);
    const area = getArea(room).name;
    return title ? `${title} (${area})` : area;
};

const PLACED: ReadonlyArray<readonly [VsRoomItem['from'], string]> = [
    ['chest', 'in the chest in'],
    ['foe', 'dropped by a foe in'],
    ['foe-sometimes', 'sometimes dropped by a foe in'],
];
const MAX_CHANCES = 3;

function unique<T>(values: readonly T[]): T[] {
    return [...new Set(values)];
}

/**
 * Where a grimoire is: every sure place, then the first foes that may drop it, unless one chest
 * copy is all there is to get. A foe's sure drop isn't enough: the story can take the foe away.
 */
function grimoirePlaces(itemId: number, levelled: boolean, input: VsChecklistInput) {
    const all = input.rooms.flatMap(room =>
        room.items.filter(i => i.itemId === itemId).map(i => ({ room, from: i.from })),
    );
    const sure = all.filter(p => p.from !== 'foe-sometimes');
    const chances = all.filter(p => p.from === 'foe-sometimes').slice(0, MAX_CHANCES);
    const oneChestIsAll = !levelled && sure.some(p => p.from === 'chest');
    const places = oneChestIsAll ? sure : [...sure, ...chances];
    const texts = PLACED.flatMap(([from, words]) => {
        const names = unique(
            places.filter(p => p.from === from).map(p => placeName(p.room, input.roomTitles)),
        );
        return names.length > 0 ? [`${words} ${names.join(' or ')}`] : [];
    });
    return { texts, scenes: unique(places.map(p => p.room.sceneId)) };
}

const anyOf = (conditions: Condition[]): Condition => {
    const [first] = conditions;
    return conditions.length === 1 && first ? first : { any: conditions };
};

/** VS-06: each spell with its grimoire's places; named once one of their areas has been entered. */
function spellRows(input: VsChecklistInput): CollectibleEntry[] {
    return VS_SPELL_CLASSES.flatMap(kind =>
        kind.ids.map((id): CollectibleEntry => {
            const index = input.itemActions.indexOf(id);
            if (index < 0) throw new RangeError(`no grimoire teaches action ${id}`);
            const levelled = id >= FIRST_LEVELLED && id <= LAST_LEVELLED;
            const { texts, scenes } = grimoirePlaces(FIRST_MISC_ITEM + index, levelled, input);
            if (texts.length === 0) throw new RangeError(`the grimoire for action ${id} is in no room`);
            const levels = levelled ? ' Each further copy raises the spell a level.' : '';
            return {
                id: `spell_${id}`,
                /* "Explosion 1": the level isn't part of the spell's name */
                name: levels ? actionName(input.exe, id).replace(/ 1$/, '') : actionName(input.exe, id),
                locationName: `${kind.name} spells`,
                where: `Use its grimoire: ${texts.join('; ')}.${levels}`,
                collectedBy: vsBit(VS_ACTIONS_SET, id),
                revealWhen: anyOf(scenes.map(s => vsBit(VS_AREAS_SET, s))),
            };
        }),
    );
}

/** VS-07: each weapon type's four arts, named once the one before is learned (the first, once a
 * kill with that weapon has counted). */
function artRows(input: VsChecklistInput): CollectibleEntry[] {
    const view = new DataView(input.exe.buffer, input.exe.byteOffset, input.exe.byteLength);
    return VS_ART_WEAPONS.flatMap(weapon =>
        Array.from({ length: ARTS_PER_WEAPON }, (_, i): CollectibleEntry => {
            const id = weapon.first + i;
            const at = VS_EXE_ARTS_POINTS_FILE_OFFSET + (weapon.category * ARTS_PER_WEAPON + i) * 2;
            const kills = view.getUint16(at, true);
            if (kills === 0) throw new RangeError(`action ${id} takes no kills on the disc`);
            return {
                id: `art_${id}`,
                name: actionName(input.exe, id),
                locationName: weapon.name,
                where: `Defeat ${kills} foes in all with ${weapon.withIt} (a kill by a spell doesn't count), then learn it when the game offers.`,
                collectedBy: vsBit(VS_ACTIONS_SET, id),
                revealWhen:
                    i === 0
                        ? { counter: vsArtKills(weapon.category), gte: 1 }
                        : vsBit(VS_ACTIONS_SET, id - 1),
            };
        }),
    );
}

/** VS-08: the abilities, named once the story has given the first six. */
function abilityRows(input: VsChecklistInput): CollectibleEntry[] {
    return VS_ABILITY_KINDS.flatMap(kind =>
        [...kind.given, ...kind.chosen].map(
            (id): CollectibleEntry => ({
                id: `ability_${id}`,
                name: actionName(input.exe, id),
                locationName: kind.name,
                where: kind.given.some(g => g === id)
                    ? 'The story gives it to you early on.'
                    : 'Keep landing Chain and Defense Abilities in fights: after enough of them the game lets you pick a new one.',
                collectedBy: vsBit(VS_ACTIONS_SET, id),
                revealWhen: vsBit(VS_ACTIONS_SET, VS_ABILITY_KINDS[0].given[0]),
            }),
        ),
    );
}

const isKeyOrSigil = (label: string | undefined): label is string =>
    label !== undefined && / (Key|Sigil)$/.test(label);

/** The rooms with a door into this one, by title, or by area where that's another area. */
function doorsInto(room: VsRoomFloorplan, input: VsChecklistInput): string[] {
    const others = input.rooms.filter(from => from.mpdId !== room.mpdId);
    return unique(
        others.flatMap(from => {
            const place =
                from.sceneId === room.sceneId
                    ? input.roomTitles.get(from.mpdId)
                    : getArea(from).name;
            /* a room of the same area the disc gives no title would only read as the area's name */
            if (!place) return [];
            return from.doors
                .filter(d => d.destMpdId === room.mpdId)
                .map(d => (isKeyOrSigil(d.lockLabel) ? `${place} (${d.lockLabel})` : place));
        }),
    );
}

/** VS-09: every room the game counts, by area, named once its area has been entered. */
function roomRows(input: VsChecklistInput): CollectibleEntry[] {
    const byId = new Map(input.rooms.map(r => [r.mpdId, r]));
    const rows = VS_COUNTED_ROOM_IDS.map(id => {
        const room = byId.get(id);
        if (!room) throw new RangeError(`counted room ${id} has no map on the disc`);
        const area = getArea(room);
        const doors = doorsInto(room, input);
        const row: CollectibleEntry = {
            id: `room_${id}`,
            /* two counted rooms have no title in the game's own map (101, 102) */
            name: input.roomTitles.get(TITLED_AS.get(id) ?? id) ?? 'A room the game leaves unnamed',
            locationId: area.id,
            locationName: area.name,
            where:
                doors.length > 0
                    ? `Through a door from ${doors.join(' or ')}.`
                    : 'No door on the map leads here: the story does.',
            collectedBy: vsBit(VS_ROOMS_SET, id),
            revealWhen: vsBit(VS_AREAS_SET, area.sceneId),
        };
        return { row, order: VS_AREAS.indexOf(area) };
    });
    return rows.sort((a, b) => a.order - b.order).map(r => r.row);
}

/** The checklists file, `VS_CHECKLISTS_FILE`. */
export function vsChecklistsFile(disc: VsChecklistInput): Record<string, CollectibleEntry[]> {
    /* scene 0 is no area of Lea Monde: rooms the game never lets you into */
    const input = { ...disc, rooms: disc.rooms.filter(r => r.sceneId !== 0) };
    return {
        [VS_SPELLS_KEY]: spellRows(input),
        [VS_ARTS_KEY]: artRows(input),
        [VS_ABILITIES_KEY]: abilityRows(input),
        [VS_ROOMS_KEY]: roomRows(input),
    };
}
