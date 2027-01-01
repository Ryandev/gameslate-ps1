import { append, guardNotNull, type ActorFacts, type ActorNotesFile, type Condition } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { CT_BATTLE, CT_DISC_FILES, CT_DISC_OFFSETS, decodeCtFixedText } from './addresses.js';
import { CT_BOSS_KINDS } from './battle.js';
import {
    CT_BOSSES_WITHOUT_BAR,
    CT_FOE_PLACES,
    CT_FOE_RECORDS,
    CT_FOUGHT_IN,
    CT_NOT_FOES,
    CT_OTHER_BOSSES,
    CT_SHIFTING_BARRIER,
    ctFoeKey,
    ctFoeTip,
    isCtSpekkio,
    type CtFoePlace,
} from './foes.js';
import { CT_FIELD_LOCATIONS, ctLocationName } from './places.js';
import { findCtFoeKinds } from './scripts.js';

/*
 * Ref's Enemies and the card of a foe on the Map (CT-28 to CT-30): each kind's name, health, level and
 * what the elements do to it come off the player's disc, never committed; the tips are ours.
 */
export const CT_ENEMIES_ASSET_ID = 'enemies';
export const CT_ENEMY_NOTES_FILE = `notes/${CT_ENEMIES_ASSET_ID}.json`;

const KIND_FILTER = 'kind';
const BOSS_CHOICE = 'boss';
export const CT_ENEMY_REFERENCE = {
    id: 'enemies',
    title: 'Enemies',
    intro: 'What each enemy is weak to, and how to beat the bosses. In a fight, tap an enemy on the Map for its card and how to beat it. A boss is named here once you have beaten it, any other enemy once the place it lives in is behind you. Only a boss is ticked: the game keeps no record of the others.',
    filters: [{ id: KIND_FILTER, label: 'Kind', choices: [{ id: BOSS_CHOICE, label: 'Bosses' }] }],
};

const LEVEL_AT = 2;
const ELEMENTS_AT = 16;
const ELEMENTS = ['Lightning', 'Shadow', 'Water', 'Fire'] as const;
/* how much an element does: 4 is its full harm, less is more, and the top bit turns it to healing */
const FULL_HARM = 4;
const HEALS = 0x80;

export interface CtFoeKind {
    readonly kind: number;
    readonly name: string;
    readonly hp: number;
    readonly level: number;
    /** in the order of `ELEMENTS` */
    readonly elements: readonly number[];
}

/** Every kind the disc has a record of, from the table of them and the list of their names. */
export function readCtFoeKinds(table: Uint8Array, names: Uint8Array): CtFoeKind[] {
    const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
    const kinds: CtFoeKind[] = [];
    let nameAt = 0;
    for (let kind = 0; kind < CT_DISC_OFFSETS.romFoeCount; kind++) {
        const at = kind * CT_DISC_OFFSETS.romFoeBytes;
        kinds.push({
            kind,
            /* this list writes a hyphen with the item list's ampersand */
            name: decodeCtFixedText(names.subarray(nameAt)).replace('&', '-'),
            hp: view.getUint16(at, true),
            level: view.getUint8(at + LEVEL_AT),
            elements: ELEMENTS.map((_, i) => view.getUint8(at + ELEMENTS_AT + i)),
        });
        const end = names.indexOf(0, nameAt);
        nameAt = end < 0 ? names.length : end + 1;
    }
    return kinds;
}

const elementsWhere = ({ elements }: CtFoeKind, is: (how: number) => boolean): string[] =>
    ELEMENTS.filter((_, i) => is(elements[i] ?? FULL_HARM));

function affinities(foe: CtFoeKind): ActorFacts {
    const lines = {
        weakTo: elementsWhere(foe, how => how > 0 && how < FULL_HARM),
        resists: elementsWhere(foe, how => how > FULL_HARM && how < HEALS),
        immuneTo: elementsWhere(foe, how => how === 0),
        absorbs: elementsWhere(foe, how => how >= HEALS),
    };
    return Object.fromEntries(Object.entries(lines).filter(([, words]) => words.length > 0));
}

/** Two of a name are told apart by their level, as nothing else on the list would. */
const titleOf = (foe: CtFoeKind, isShared: boolean): string => (isShared ? `${foe.name}, level ${foe.level}` : foe.name);

const isBoss = (kind: number): boolean => [CT_BOSS_KINDS, CT_BOSSES_WITHOUT_BAR, CT_OTHER_BOSSES].some(kinds => kinds.has(kind));

/* The title and loading screens read no save. A condition is unknown there, and the core names an enemy it can't
   tell was met. */
const NOT_ON_THE_TITLE: Condition = { not: { at: 'menus' } };

function factsOf(foe: CtFoeKind, place: CtFoePlace, isShared: boolean): ActorFacts {
    const tip = ctFoeTip(foe.kind);
    /* only a fight of its own leaves a record: that a place is behind the player says nothing of who was met there */
    const beaten = CT_FOE_RECORDS.get(foe.kind);
    return {
        name: titleOf(foe, isShared),
        ...(beaten === undefined ? { namedWhen: { all: [NOT_ON_THE_TITLE, place.doneWhen] } } : { seenWhen: { all: [NOT_ON_THE_TITLE, beaten] }, absentUntilNamed: true as const }),
        where: [ctLocationName(place.placeId)],
        ...(isCtSpekkio(foe.kind) ? {} : { hp: foe.hp, stats: [{ label: 'Level', value: String(foe.level) }] }),
        ...(isCtSpekkio(foe.kind) || foe.kind === CT_SHIFTING_BARRIER ? {} : affinities(foe)),
        ...(isBoss(foe.kind) ? { filters: { [KIND_FILTER]: [BOSS_CHOICE] } } : {}),
        ...(tip ? { tip } : {}),
    };
}

/** The foes of each place, in the story's order, each under the first it lives in. */
function kindsByPlace(readScript: (mapId: number) => Uint8Array): Map<CtFoePlace, number[]> {
    const listed = new Set<number>(CT_NOT_FOES);
    return new Map(
        CT_FOE_PLACES.map(place => {
            const here = CT_FIELD_LOCATIONS.find(l => l.id === place.placeId);
            guardNotNull(here, `no place ${place.placeId}`);
            const rooms = place.rooms ?? here.mapIds;
            const found = new Set(rooms.flatMap(m => findCtFoeKinds(readScript(m))));
            const kinds = [...found].filter(k => !listed.has(k) && (CT_FOUGHT_IN.get(k) ?? place.placeId) === place.placeId);
            append(kinds, [...CT_FOUGHT_IN].filter(([k, id]) => id === place.placeId && !kinds.includes(k)).map(([k]) => k));
            for (const kind of kinds) listed.add(kind);
            return [place, kinds.sort((a, b) => a - b)] as const;
        }),
    );
}

/**
 * The cards by `ctFoeKey`. One the game leaves unnamed has none, nor has one met nowhere listed: Lavos and
 * the shapes it takes, after whom nothing is saved.
 */
export function ctEnemyNotes(kinds: readonly CtFoeKind[], readScript: (mapId: number) => Uint8Array): ActorNotesFile {
    const listed = [...kindsByPlace(readScript)].flatMap(([place, here]) =>
        here.flatMap(k => {
            const foe = kinds[k];
            return foe && foe.name !== '' ? [{ foe, place }] : [];
        }),
    );
    const actors: Record<string, ActorFacts> = {};
    for (const { foe, place } of listed) {
        const isShared = listed.some(o => o.foe.name === foe.name && o.foe.kind !== foe.kind);
        actors[ctFoeKey(foe.kind)] ??= factsOf(foe, place, isShared && !isCtSpekkio(foe.kind));
    }
    return { actors };
}

function readPart(disc: PsxDisc, name: string, at: number, bytes: number): Uint8Array {
    const entry = disc.findFile(name);
    guardNotNull(entry, `Missing ${name} on Chrono Trigger disc`);
    return disc.readRange(entry.lba, bytes, at);
}

export const readCtDiscFoes = (disc: PsxDisc): CtFoeKind[] =>
    readCtFoeKinds(
        readPart(disc, CT_DISC_FILES.ROM_BIN, CT_DISC_OFFSETS.romFoesOff, CT_DISC_OFFSETS.romFoeCount * CT_DISC_OFFSETS.romFoeBytes),
        readPart(disc, CT_DISC_FILES.YANBIN6_BIN, CT_DISC_OFFSETS.yanbin6FoeNamesOff, CT_BATTLE.namesBytes),
    );
