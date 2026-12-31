import type { Catalogue, Condition, ReferenceEntry } from '@mabelguide/sdk';
import type { Ff7Mark } from './field-finds.js';
import { ff7Marked } from './find-pins.js';
import { ff7FaceIcon } from './icons.js';
import { COLLECTIONS } from './notes/collections.js';
import type { QuestEntry } from './notes/shape.js';
import { SIDE_QUESTS } from './notes/side-quests.js';
import { FF7_MARKS_SET, ff7FieldLocation } from './places.js';
import { ff7QuestPlaces, type Ff7QuestPlace } from './quest-spots.js';
import { beforeStory, fromStory } from './story.js';

/*
 * The side quests Missions lists: those of the guide's lists that something in the save ticks (FF7-25).
 * The others stay in Reference alone. A mark is a bit of the save's banks, read off the field script that sets it.
 */
interface Shown {
    readonly done: Condition;
    /** The story number from which the player can do it, so may be told its name. */
    readonly from: number;
    /** There is no way back to it once this holds. */
    readonly lost?: Condition;
    /** Its own pin on the Map, where the field's script gives it one. */
    readonly pin?: { readonly locationId: string; readonly pinId: string };
    /** Whose face stands at its row: for one with no place on the Map, whose row would be bare. */
    readonly face?: number;
}

type Place = Ff7Mark & { readonly field?: number };

const anyBit = (index: number, mask: number): Condition => ({ bit: { set: FF7_MARKS_SET, index, mask } });

const pinAt = ({ index, bit, field }: Place): Pick<Shown, 'pin'> =>
    field === undefined ? {} : { pin: { locationId: ff7FieldLocation(field), pinId: `find_f${field}_${index}_${bit}` } };

const taken = (from: number, place: Place): Shown => ({ from, done: ff7Marked(place), ...pinAt(place) });
/** Taken where the script marks it, or held: some shared saves were edited to hold everything. */
const weapon = (id: number, from: number, place: Place, lost?: Condition): Shown => ({
    ...taken(from, place),
    done: { any: [ff7Marked(place), { has: `item_${id}` }] },
    ...(lost === undefined ? {} : { lost }),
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
const GRAVEYARD = 212;
const SHINRA = 257;
const MIDGAR_LEFT = 335;
const MARSH = 385;
const FORT_CONDOR = 387;
const JUNON = 400;
const SHIP = 409;
const GOLD_SAUCER = 436;
const PRISON = 446;
const BUGGY = 469;
const GI_CAVE = 502;
const NIBELHEIM = 523;
const ROCKET_TOWN = 535;
const WUTAI = 566;
const TEMPLE = 604;
const SLEEPING_FOREST = 652;
const SNOWFIELD = 677;
const TEMPLE_GONE = 641;
/** Cid leads from here on: Tifa, whom the piano wants in front, never does again (field 720). */
const TIFA_LED_UNTIL = 1102;
const HIGHWIND = 1033;
const MIDEEL = 1033;
const COREL_TRAIN = 1116;
const PARTY_WHOLE_AGAIN = 1120;
const SUBMARINE = 1299;
const HUGE_MATERIA_LEFT = 1391;
const AFTER_DIAMOND = 1580;
const RAID = 1602;
const LAST_CAVE = 1604;
const DISC_3 = 1620;

/** The first of these the player can read, and the one that hangs where nobody comes back to. */
const FLYERS = 450;
const [SHINRA_FLYER, FLYERS_PAID] = [1, 7];
const COLLECTOR = 393;
/** How many of its special battles were won, as a number. */
const SPECIAL_BATTLES = 664;
const MIDEEL_SHOP = { given: { index: 1201, bit: 7 }, lied: { index: 1202, bit: 2 } } as const;

/** The World Map's own scripts let her rob the party only before the raid (WM0.EV, meshes 364 and 690): begun by then, it can still be ended. */
const NEVER_ROBBED: Condition = { all: [fromStory(RAID), { not: ff7Marked({ index: 463, bit: 5 }) }] };

/** By the guide's own ids. */
const FF7_SIDE_SHOWN: Readonly<Record<string, Shown>> = {
    'party-yuffie': { ...friend('char_5', 387, { index: 463, bit: 0 }), face: 5 },
    'party-vincent': friend('char_7', 523, { index: 848, bit: 2 }),
    /* the Odin materia lies where the fight was */
    'boss-lost-number': taken(523, { index: 1058, bit: 4, field: 299 }),
    'boss-rapps': { ...taken(WUTAI, { index: 1160, bit: 7 }), lost: NEVER_ROBBED },
    /* the last master hands over Leviathan */
    'boss-pagoda': taken(WUTAI, { index: 1166, bit: 1 }),
    /* the raid's own mark: those two are elsewhere from then on */
    'boss-gelnika-turks': { ...taken(SUBMARINE, { index: 391, bit: 4 }), lost: ff7Marked({ index: 1152, bit: 2 }) },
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
    'weapon-barret': { ...weapon(175, RAID, { index: 1170, bit: 4, field: 740 }, fromStory(LAST_CAVE)), done: { has: 'item_175' } },
    'weapon-aeris': weapon(200, 609, { index: 1136, bit: 6 }, fromStory(TEMPLE_GONE)),
    'weapon-red-xiii': weapon(189, DISC_3, { index: 447, bit: 7 }),
    'weapon-cait-sith': weapon(241, RAID, { index: 428, bit: 2, field: 247 }, fromStory(LAST_CAVE)),
    'weapon-yuffie': weapon(228, SUBMARINE, { index: 1105, bit: 6, field: 90 }),
    'weapon-vincent': weapon(254, HIGHWIND, { index: 51, bit: 4 }),
    'weapon-cid': weapon(214, 1389, { index: 1108, bit: 5, field: 551 }),
    'quest-flyers': {
        /* the steps tell of each flyer on the way: the list of them all names towns still to come */
        ...taken(WUTAI, { index: FLYERS, bit: FLYERS_PAID }),
        lost: { all: [fromStory(LAST_CAVE), { not: ff7Marked({ index: FLYERS, bit: SHINRA_FLYER }) }] },
    },
    'quest-great-gospel': { ...taken(BUGGY, { index: 51, bit: 1 }), lost: fromStory(TEMPLE_GONE) },
    /* it ends with the fight on the mountain */
    'quest-wutai': { ...taken(WUTAI, { index: 1160, bit: 7 }), lost: NEVER_ROBBED },
    /* and it says something only to somebody who played it in the memory */
    'quest-piano': { ...taken(HIGHWIND, { index: 769, bit: 2 }), lost: { any: [fromStory(TIFA_LED_UNTIL), { not: ff7Marked({ index: 769, bit: 1 }) }] } },
    'quest-chocobo-sage': taken(HIGHWIND, { index: 51, bit: 7 }),
    'quest-curse-ring': { ...taken(MIDEEL, MIDEEL_SHOP.given), lost: { any: [ff7Marked(MIDEEL_SHOP.lied), fromStory(PARTY_WHOLE_AGAIN)] } },
    'quest-contain': taken(MIDEEL, { index: 1203, bit: 0 }),
    'quest-fire-cave': { from: SUBMARINE, done: { all: [ff7Marked({ index: 58, bit: 5 }), ff7Marked({ index: 1166, bit: 3 })] }, ...pinAt({ index: 58, bit: 5, field: 585 }) },
    /* the key, and what the machine in Wall Market gives */
    'quest-sector5-key': { from: PARTY_WHOLE_AGAIN, done: { all: [ff7Marked({ index: 67, bit: 5 }), ff7Marked({ index: 37, bit: 5 })] }, ...pinAt({ index: 37, bit: 5, field: 198 }) },
    'quest-kalm-traveller': { from: PARTY_WHOLE_AGAIN, done: { all: [3, 4, 5].map(bit => ff7Marked({ index: COLLECTOR, bit })) } },
    'quest-special-battle': { from: AFTER_DIAMOND, done: { not: { byte: { set: FF7_MARKS_SET, index: SPECIAL_BATTLES, eq: 0 } } } },
};

/** Lines Missions doesn't have, for nothing ticks them there: each is told from the story number its place opens at. */
const TOLD_FROM: Readonly<Record<string, number>> = {
    'boss-midgar-zolom': MARSH,
    'quest-gelnika': SUBMARINE,
    'quest-fort-condor': FORT_CONDOR,
    'quest-pagoda': WUTAI,
    'quest-lucrecia': HIGHWIND,
    'quest-ancient-forest': HIGHWIND,
    'quest-huge-materia': HUGE_MATERIA_LEFT,
    'breed-first-pair': HIGHWIND,
    'breed-feed-race': HIGHWIND,
    'breed-wonderful': HIGHWIND,
};

/**
 * Lines named from the start, whose place and way are told from this story number. A name held back is held back on every page, and
 * these are the names of things too: with Titan kept, the bag would not name the Titan Bangle.
 */
export const FF7_PLACE_TOLD_FROM: Readonly<Record<string, number>> = {
    /* the seller's hut turns everyone out before (field 79) */
    'limit-aeris': WUTAI,
    'limit-red-xiii': NIBELHEIM,
    'limit-cloud': WUTAI,
    'limit-barret': COREL_TRAIN,
    'limit-yuffie': WUTAI,
    'limit-tifa': PARTY_WHOLE_AGAIN,
    'limit-cid': SUBMARINE,
    'limit-vincent': HIGHWIND,
    'summon-choco-mog': MARSH,
    'summon-shiva': FORT_CONDOR,
    'summon-ifrit': SHIP,
    'summon-ramuh': PRISON,
    'summon-titan': BUGGY,
    'summon-odin': NIBELHEIM,
    'summon-leviathan': WUTAI,
    'summon-bahamut': TEMPLE,
    'summon-kjata': SLEEPING_FOREST,
    'summon-alexander': SNOWFIELD,
    'summon-neo-bahamut': SNOWFIELD,
    'summon-phoenix': COREL_TRAIN,
    'summon-hades': SUBMARINE,
    'summon-typoon': HIGHWIND,
    'summon-bahamut-zero': HUGE_MATERIA_LEFT,
    'summon-knights': HIGHWIND,
    'lost-ghost-hand': GRAVEYARD,
    'lost-shinra-beta': SHIP,
    'lost-vagyrisk-claw': FORT_CONDOR,
    'lost-umbrella': GOLD_SAUCER,
    'lost-shop-weapons': ROCKET_TOWN,
    'lost-earth-mallet': SNOWFIELD,
    'es-materia-1': SHINRA,
    'es-materia-2': JUNON,
    'es-materia-3': SLEEPING_FOREST,
    'es-materia-4': HIGHWIND,
    'es-frog-song': BUGGY,
    'es-l4-suicide': MARSH,
    'es-magic-hammer': WUTAI,
    'es-white-wind': FORT_CONDOR,
    'es-big-guard': BUGGY,
    'es-angel-whisper': LAST_CAVE,
    'es-dragon-force': LAST_CAVE,
    'es-death-force': WUTAI,
    'es-flame-thrower': MARSH,
    'es-laser': PRISON,
    'es-matra-magic': MIDGAR_LEFT,
    'es-bad-breath': SNOWFIELD,
    'es-beta': MARSH,
    'es-aqualung': BUGGY,
    'es-trine': NIBELHEIM,
    'es-magic-breath': SNOWFIELD,
    'es-question-marks': NIBELHEIM,
    'es-goblin-punch': HIGHWIND,
    'es-chocobuckle': MARSH,
    'es-l5-death': LAST_CAVE,
    'es-death-sentence': GI_CAVE,
    'es-roulette': LAST_CAVE,
    'es-shadow-flare': AFTER_DIAMOND,
    'es-pandoras-box': LAST_CAVE,
};

/** What Reference says of a line by the save: whether it's done, and when it may be told. */
export function ff7SideStatus(id: string): Pick<ReferenceEntry, 'done' | 'revealWhen'> {
    const shown = FF7_SIDE_SHOWN[id];
    const from = shown?.from ?? TOLD_FROM[id];
    return { ...(shown ? { done: shown.done } : {}), ...(from === undefined ? {} : { revealWhen: fromStory(from) }) };
}

/** From when a side quest or its fight can't be begun any more; none for one that waits for ever. */
export const ff7SideLost = (id: string): Condition | undefined => FF7_SIDE_SHOWN[id]?.lost;

/** Each list by the heading Missions gives it, and the note under it. */
const LISTS: Readonly<Record<string, { readonly section: string; readonly note: string }>> = {
    'optional-party': { section: 'Friends to Find', note: 'Two people join only if you go looking for them.' },
    'optional-bosses': { section: 'Extra Fights', note: 'The story needs none of these.' },
    'chocobo-breeding': { section: 'Breeding for a Gold One', note: 'Each step needs the one before it.' },
    'side-quests': { section: 'Other Quests', note: 'Everything here can be left alone.' },
    'materia-caves': { section: 'Caves by Chocobo', note: 'Only a chocobo of the right kind gets you there.' },
    'best-weapons': { section: 'Best Weapons', note: 'The strongest weapon for each of the party.' },
};

type Mission = Catalogue['missions'][number];

/** While the quest is at this one of its places; nothing for one that never moves. */
export function atQuestPlace({ from, until }: Pick<Ff7QuestPlace, 'from' | 'until'>): Condition | undefined {
    if (from !== undefined) return fromStory(from);
    return until === undefined ? undefined : beforeStory(until);
}

function pinOf(place: Ff7QuestPlace): NonNullable<Mission['pins']>[number] {
    const when = atQuestPlace(place);
    return { ...(when === undefined ? {} : { when }), locationId: ff7FieldLocation(place.field), pinId: place.pinId };
}

function missionOf(section: string, entry: QuestEntry, { done, from, lost, pin, face }: Shown): Mission {
    const pins = pin === undefined ? ff7QuestPlaces(entry.id).map(pinOf) : [pin];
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
        ...(lost === undefined ? {} : { failed: lost }),
        revealWhen: fromStory(from),
        ...(pins.length === 0 ? {} : { pins }),
        ...(face === undefined ? {} : { shows: [{ icon: ff7FaceIcon(face) }] }),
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
