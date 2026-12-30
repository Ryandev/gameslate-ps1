import type { Catalogue, Condition, ReferenceEntry } from '@mabelguide/sdk';
import type { Ff7Mark } from './field-finds.js';
import { ff7Marked } from './find-pins.js';
import { COLLECTIONS } from './notes/collections.js';
import type { QuestEntry } from './notes/shape.js';
import { SIDE_QUESTS } from './notes/side-quests.js';
import { FF7_MARKS_SET } from './places.js';
import { ff7FieldLocation } from './source.js';

/*
 * The side quests Missions lists: those of the guide's lists that something in the save ticks (FF7-25).
 * The others stay in Reference alone. A mark is a bit of the save's banks, read off the field script that sets it.
 */
interface Shown {
    readonly done: Condition;
    /** The story number from which the player can do it, so may be told its name. */
    readonly from: number;
    /** From this story number on there is no way back to it. */
    readonly lostFrom?: number;
    /** Its own pin on the Map, where the field's script gives it one. */
    readonly pin?: { readonly locationId: string; readonly pinId: string };
}

type Place = Ff7Mark & { readonly field?: number };

const anyBit = (index: number, mask: number): Condition => ({ bit: { set: FF7_MARKS_SET, index, mask } });

const pinAt = ({ index, bit, field }: Place): Pick<Shown, 'pin'> =>
    field === undefined ? {} : { pin: { locationId: ff7FieldLocation(field), pinId: `find_f${field}_${index}_${bit}` } };
const taken = (from: number, place: Place): Shown => ({ from, done: ff7Marked(place), ...pinAt(place) });
/** Taken where the script marks it, or held: some shared saves were edited to hold everything. */
const weapon = (id: number, from: number, place: Place, lostFrom?: number): Shown => ({
    ...taken(from, place),
    done: { any: [ff7Marked(place), { has: `item_${id}` }] },
    ...(lostFrom === undefined ? {} : { lostFrom }),
});

/** Who has joined: the mark stays while they are away for a time, and some edited saves have them without it. */
const friend = (who: string, from: number, place: Ff7Mark): Shown => ({ from, done: { any: [ff7Marked(place), { has: who }] } });

/** The three great enemies are bits of one byte. The wiki names them, and two saves agree (README). */
const GREAT_ENEMIES = 123;
const STABLES_OWNED = 344;
/** One bit for each stable somebody lives in. */
const STABLES_FULL = 347;
/** In each stable's own record, the kind of chocobo there. */
const CHOCOBO_KINDS: readonly number[] = [559, 575, 591, 607, 1263, 1279];
const KIND = { green: 1, blue: 2, black: 3, gold: 4 } as const;
/** Someone of one of these kinds is in a stable. A later kind proves the earlier ones, whose stable may have been given up. */
const keeps = (...kinds: readonly number[]): Condition => ({
    any: CHOCOBO_KINDS.flatMap((index, stable) => kinds.map(eq => ({ all: [anyBit(STABLES_FULL, 1 << stable), { byte: { set: FF7_MARKS_SET, index, eq } }] }))),
});

/* story numbers from which each can be done */
const WUTAI = 566;
const HIGHWIND = 1033;
const PARTY_WHOLE_AGAIN = 1120;
const SUBMARINE = 1299;
const AFTER_DIAMOND = 1580;
const RAID = 1602;
const DISC_3 = 1620;

const fromStory = (gte: number): Condition => ({ counter: 'storyProgress', gte });

/** By the guide's own ids. */
const FF7_SIDE_SHOWN: Readonly<Record<string, Shown>> = {
    'party-yuffie': friend('char_5', 387, { index: 463, bit: 0 }),
    'party-vincent': friend('char_7', 523, { index: 848, bit: 2 }),
    /* the Odin materia lies where the fight was */
    'boss-lost-number': taken(523, { index: 1058, bit: 4, field: 299 }),
    'boss-rapps': taken(WUTAI, { index: 1160, bit: 7 }),
    /* the last master hands over Leviathan */
    'boss-pagoda': taken(WUTAI, { index: 1166, bit: 1 }),
    'boss-ultimate-weapon': taken(AFTER_DIAMOND, { index: GREAT_ENEMIES, bit: 0 }),
    'boss-ruby': taken(AFTER_DIAMOND, { index: GREAT_ENEMIES, bit: 3 }),
    'boss-emerald': taken(SUBMARINE, { index: GREAT_ENEMIES, bit: 4 }),
    'breed-stables': { from: HIGHWIND, done: anyBit(STABLES_OWNED, 0b111) },
    'breed-green-blue': { from: HIGHWIND, done: keeps(KIND.green, KIND.blue, KIND.black, KIND.gold) },
    'breed-black': { from: HIGHWIND, done: keeps(KIND.black, KIND.gold) },
    'breed-gold': { from: HIGHWIND, done: keeps(KIND.gold) },
    'cave-mime': taken(HIGHWIND, { index: 49, bit: 0, field: 82 }),
    'cave-hp-mp': taken(HIGHWIND, { index: 49, bit: 1, field: 83 }),
    'cave-quadra-magic': taken(HIGHWIND, { index: 49, bit: 2, field: 84 }),
    'cave-knights': taken(HIGHWIND, { index: 49, bit: 3, field: 85 }),
    /* the last fight with it gives the sword */
    'weapon-cloud': weapon(143, AFTER_DIAMOND, { index: GREAT_ENEMIES, bit: 0 }),
    'weapon-tifa': weapon(159, PARTY_WHOLE_AGAIN, { index: 37, bit: 5, field: 198 }),
    /* only in hand: a script of the last cave sets its mark too, and gives something else */
    'weapon-barret': { ...weapon(175, RAID, { index: 1170, bit: 4, field: 740 }, DISC_3), done: { has: 'item_175' } },
    'weapon-aeris': weapon(200, 609, { index: 1136, bit: 6 }, 641),
    'weapon-red-xiii': weapon(189, DISC_3, { index: 447, bit: 7 }),
    'weapon-cait-sith': weapon(241, RAID, { index: 428, bit: 2, field: 247 }, DISC_3),
    'weapon-yuffie': weapon(228, SUBMARINE, { index: 1105, bit: 6, field: 90 }),
    'weapon-vincent': weapon(254, HIGHWIND, { index: 51, bit: 4 }),
    'weapon-cid': weapon(214, 1389, { index: 1108, bit: 5, field: 551 }),
};

/** Lines nothing in the save ticks, that would tell of what is to come: told from this story number. */
const NAMES_LATER: Readonly<Record<string, number>> = {
    'quest-special-battle': AFTER_DIAMOND,
    'boss-gelnika-turks': SUBMARINE,
    'quest-gelnika': SUBMARINE,
    'quest-sector5-key': PARTY_WHOLE_AGAIN,
    'quest-kalm-traveller': PARTY_WHOLE_AGAIN,
    'limit-tifa': PARTY_WHOLE_AGAIN,
};

/** What Reference says of a line by the save: whether it's done, and when it may be told. */
export function ff7SideStatus(id: string): Pick<ReferenceEntry, 'done' | 'revealWhen'> {
    const shown = FF7_SIDE_SHOWN[id];
    const from = shown?.from ?? NAMES_LATER[id];
    return { ...(shown ? { done: shown.done } : {}), ...(from === undefined ? {} : { revealWhen: fromStory(from) }) };
}

/** Each list by the heading Missions gives it, and the note under it. */
const LISTS: Readonly<Record<string, { readonly section: string; readonly note: string }>> = {
    'optional-party': { section: 'Friends to Find', note: 'Two people join only if you go looking for them.' },
    'optional-bosses': { section: 'Extra Fights', note: 'The story needs none of these.' },
    'chocobo-breeding': { section: 'Breeding for a Gold One', note: 'Each step needs the one before it.' },
    'materia-caves': { section: 'Caves by Chocobo', note: 'Only a chocobo of the right kind gets you there.' },
    'best-weapons': { section: 'Best Weapons', note: 'The strongest weapon for each of the party.' },
};

type Mission = Catalogue['missions'][number];

function missionOf(section: string, entry: QuestEntry, { done, from, lostFrom, pin }: Shown): Mission {
    return {
        id: entry.id.replaceAll('-', '_'),
        title: entry.name,
        group: 'side',
        section,
        where: entry.where,
        ...(entry.needs === undefined ? {} : { needsText: entry.needs }),
        ...(entry.reward === undefined ? {} : { reward: entry.reward }),
        detail: `${entry.when} ${entry.how}`,
        done,
        ...(lostFrom === undefined ? {} : { failed: fromStory(lostFrom) }),
        revealWhen: fromStory(from),
        ...(pin === undefined ? {} : { pins: [pin] }),
    };
}

const lists = [...SIDE_QUESTS, ...COLLECTIONS].flatMap(({ id, entries }) => {
    const heading = LISTS[id];
    const shown = entries.flatMap(entry => {
        const how = FF7_SIDE_SHOWN[entry.id];
        return how ? [{ entry, how }] : [];
    });
    return heading ? [{ ...heading, shown }] : [];
});

export const FF7_SIDE_MISSIONS: Pick<Catalogue, 'missions' | 'missionSections'> = {
    missions: lists.flatMap(({ section, shown }) => shown.map(({ entry, how }) => missionOf(section, entry, how))),
    /* a heading waits for the first of its quests: a page of "?" from the first hour helps nobody */
    missionSections: lists.map(({ section, note, shown }) => ({ section, note, revealWhen: fromStory(shown.reduce((least, { how }) => Math.min(least, how.from), Infinity)) })),
};
