import { append, type CollectibleEntry, type Condition } from '@gameslate/sdk';
import { CT_RAM } from './addresses.js';
import { CT_CHARACTERS, CT_ELEMENTAL_ROCKS } from './items.js';
import { findCtPlaceForMapId } from './places.js';
import type { CtChestPinSpec, CtDiscMetadata } from './terrain.js';

/*
 * What a tap on Techs Learned and Treasure Chests Opened opens (design rule 12, CT-06, CT-07). The
 * rows are ticked by the save's own bits; the Techs' names and the chests' contents come off the
 * player's disc at asset time and are never committed (data-licensing.md).
 */

export const CHECKLISTS_ASSET_ID = 'checklists';
export const CT_CHECKLISTS_FILE = `notes/${CHECKLISTS_ASSET_ID}.json`;
export const CT_TECHS_KEY = 'techs';
export const CT_CHESTS_KEY = 'chests';

/* flag sets the decoder streams */
export const CT_CHESTS_SET = 'chests';
export const CT_TECHS_SET = 'techs';

const SINGLES_PER_CHARACTER = 8;
const DUALS_PER_PAIR = 3;
/* K_NEW3's Tech names: a blank, then each character's eight, each pair's three, each trio's one */
const FIRST_SINGLE_NAME = 1;

const [CRONO, MARLE, LUCCA, ROBO, FROG, AYLA, MAGUS] = [0, 1, 2, 3, 4, 5, 6] as const;

/** The pairs with Dual Techs, in the order of the save's bytes and the disc's names. */
export const CT_DUAL_PAIRS: readonly (readonly [number, number])[] = [
    [CRONO, MARLE],
    [CRONO, LUCCA],
    [CRONO, ROBO],
    [CRONO, FROG],
    [CRONO, AYLA],
    [MARLE, LUCCA],
    [MARLE, ROBO],
    [MARLE, FROG],
    [MARLE, AYLA],
    [LUCCA, ROBO],
    [LUCCA, AYLA],
    [ROBO, FROG],
    [ROBO, AYLA],
    [FROG, AYLA],
    [LUCCA, FROG],
];

/** The trios with a Triple Tech, in the same order; the last five need a rock equipped. */
export const CT_TRIPLE_TRIOS: readonly {
    readonly who: readonly [number, number, number];
    readonly rock?: string;
}[] = [
    { who: [CRONO, MARLE, LUCCA] },
    { who: [CRONO, MARLE, ROBO] },
    { who: [CRONO, MARLE, FROG] },
    { who: [CRONO, MARLE, AYLA] },
    { who: [CRONO, LUCCA, ROBO] },
    { who: [CRONO, LUCCA, FROG] },
    { who: [CRONO, LUCCA, AYLA] },
    { who: [CRONO, ROBO, FROG] },
    { who: [CRONO, ROBO, AYLA] },
    { who: [CRONO, FROG, AYLA] },
    { who: [MARLE, LUCCA, MAGUS], rock: 'rock_black' },
    { who: [LUCCA, ROBO, MAGUS], rock: 'rock_blue' },
    { who: [ROBO, FROG, AYLA], rock: 'rock_silver' },
    { who: [MARLE, LUCCA, AYLA], rock: 'rock_white' },
    { who: [MARLE, ROBO, FROG], rock: 'rock_gold' },
];

const FIRST_DUAL_NAME = FIRST_SINGLE_NAME + CT_RAM.charCount * SINGLES_PER_CHARACTER;
const FIRST_TRIPLE_NAME = FIRST_DUAL_NAME + CT_DUAL_PAIRS.length * DUALS_PER_PAIR;
export const CT_TECH_COUNT = FIRST_TRIPLE_NAME + CT_TRIPLE_TRIOS.length - FIRST_SINGLE_NAME;

/** The nth Tech of a byte of `CT_TECHS_SET`, from its top bit down. */
const techBit = (index: number, nth: number): Condition => ({
    bit: { set: CT_TECHS_SET, index, mask: 0x80 >> nth },
});

export const ctChestBit = (chestIndex: number): Condition => ({
    bit: { set: CT_CHESTS_SET, index: chestIndex >>> 3, mask: 1 << (chestIndex & 7) },
});

function getCharacter(index: number): (typeof CT_CHARACTERS)[number] {
    const found = CT_CHARACTERS.find(c => c.charIndex === index);
    if (!found) throw new RangeError(`no character ${index}`);
    return found;
}

function getTechName(names: readonly string[], index: number): string {
    const name = names[index];
    if (!name) throw new RangeError(`Tech ${index} has no name on the disc`);
    return name;
}

/** "Crono, Marle and Lucca" */
const nameAll = (who: readonly number[]): string => {
    const labels = who.map(i => getCharacter(i).label);
    return `${labels.slice(0, -1).join(', ')} and ${labels.at(-1) ?? ''}`;
};

/** A row's names are kept back until everyone in it has joined. */
const allJoined = (who: readonly number[]): Condition => ({
    all: who.map(i => ({ has: getCharacter(i).id })),
});

/** CT-06: every Tech, by who uses it. */
export function ctTechRows(names: readonly string[]): CollectibleEntry[] {
    const singles = Array.from({ length: CT_RAM.charCount }, (_, c) =>
        Array.from({ length: SINGLES_PER_CHARACTER }, (_, nth): CollectibleEntry => {
            const { id, label } = getCharacter(c);
            return {
                id: `tech_${id}_${nth + 1}`,
                name: getTechName(names, FIRST_SINGLE_NAME + c * SINGLES_PER_CHARACTER + nth),
                locationName: `${label}’s Techs`,
                where: `${label}’s Tech ${nth + 1} of ${SINGLES_PER_CHARACTER}: they come in order, for the Tech Points won in battles ${label} fights.`,
                collectedBy: techBit(c, nth),
                revealWhen: { has: id },
            };
        }),
    ).flat();
    const duals = CT_DUAL_PAIRS.flatMap((who, p) =>
        Array.from({ length: DUALS_PER_PAIR }, (_, nth): CollectibleEntry => {
            const index = FIRST_DUAL_NAME + p * DUALS_PER_PAIR + nth;
            return {
                id: `tech_${index}`,
                name: getTechName(names, index),
                locationName: 'Dual Techs',
                where: `Needs ${nameAll(who)} in the party, each knowing their half of it.`,
                collectedBy: techBit(CT_RAM.charCount + p, nth),
                revealWhen: allJoined(who),
            };
        }),
    );
    const triples = CT_TRIPLE_TRIOS.map(({ who, rock }, t): CollectibleEntry => {
        const index = FIRST_TRIPLE_NAME + t;
        const rockLabel = rock ? getRockLabel(rock) : undefined;
        return {
            id: `tech_${index}`,
            name: getTechName(names, index),
            locationName: 'Triple Techs',
            where: rockLabel
                ? `Needs ${nameAll(who)} in the party, one of them wearing the ${rockLabel}.`
                : `Needs ${nameAll(who)} in the party, each knowing their part of it.`,
            collectedBy: techBit(CT_RAM.charCount + CT_DUAL_PAIRS.length + t, 0),
            revealWhen: rock ? { all: [allJoined(who), { has: rock }] } : allJoined(who),
        };
    });
    return [...singles, ...duals, ...triples];
}

function getRockLabel(id: string): string {
    const rock = CT_ELEMENTAL_ROCKS.find(r => r.id === id);
    if (!rock) throw new RangeError(`no elemental rock ${id}`);
    return rock.label;
}

/** CT-07: every chest, by place, named once one in the same place has been opened. */
export function ctChestRows(
    chestsByMap: ReadonlyMap<number, readonly CtChestPinSpec[]>,
): CollectibleEntry[] {
    const byPlace = new Map<string, { name: string; chests: CtChestPinSpec[] }>();
    for (const [mapId, chests] of chestsByMap) {
        if (chests.length === 0) continue;
        const place = findCtPlaceForMapId(mapId);
        if (!place) throw new RangeError(`the chests of map ${mapId} are in no place`);
        const group = byPlace.get(place.id) ?? { name: place.name, chests: [] };
        append(group.chests, chests);
        byPlace.set(place.id, group);
    }
    return [...byPlace].flatMap(([locationId, { name, chests }]) =>
        chests.map(
            (chest): CollectibleEntry => ({
                id: `chest_${chest.chestIndex}`,
                name: chest.label.replace(/^Chest: /, ''),
                locationId,
                locationName: name,
                where: `A pin on the map of ${name} marks it.`,
                collectedBy: ctChestBit(chest.chestIndex),
                revealWhen: { any: chests.map(c => ctChestBit(c.chestIndex)) },
            }),
        ),
    );
}

/** The checklists file, `CT_CHECKLISTS_FILE`. */
export function ctChecklistsFile(
    disc: Pick<CtDiscMetadata, 'techNames' | 'chestsByMap'>,
): Record<string, CollectibleEntry[]> {
    return {
        [CT_TECHS_KEY]: ctTechRows(disc.techNames),
        [CT_CHESTS_KEY]: ctChestRows(disc.chestsByMap),
    };
}
