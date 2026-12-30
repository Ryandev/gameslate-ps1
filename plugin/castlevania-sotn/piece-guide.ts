import { guard, guardNotNull, type Condition, type ReferenceEntry, type ReferenceRow } from '@mabelguide/sdk';
import { SOTN_BAG_ITEMS, type SotnBagItem } from './equipment.js';
import { getPickupZone, pickupId, pickupTaken, SOTN_PICKUP_STAGES } from './pickups.js';
import { SOTN_PIECE_SOURCES } from './piece-sources.js';
import { pieceText, SOTN_MEAL_TICKET } from './piece-text.js';
import type { SotnZoneSpec } from './places.js';
import { placeReachedWhen, SECOND_CASTLE_OPEN } from './story.js';
import { SOTN_SAVE_READ } from './weapons.js';

/*
 * What a tap on a piece in Items opens (SOTN-140 to 143): what it does, where it comes from as far
 * as the player has been, and "Show on map" for one lying in a room.
 */

interface RoomPickup {
    readonly id: string;
    readonly zone: SotnZoneSpec;
    readonly reached: Condition;
    readonly taken: Condition;
}

const ROOM_PICKUPS: ReadonlyMap<string, RoomPickup> = new Map(
    SOTN_PICKUP_STAGES.flatMap(stage =>
        stage.items.map((index): [string, RoomPickup] => {
            const id = pickupId(stage, index);
            const zone = getPickupZone(stage.stageDir);
            const reached = placeReachedWhen(zone.id);
            guardNotNull(reached, `nothing says when ${zone.id} is reached`);
            return [id, { id, zone, reached, taken: pickupTaken(stage, index) }];
        }),
    ),
);

export const sourcesOf = (piece: SotnBagItem) => SOTN_PIECE_SOURCES.get(piece.label) ?? {};

export function pickupsOf(piece: SotnBagItem): RoomPickup[] {
    return (sourcesOf(piece).at?.split(' ') ?? []).map(bit => {
        const p = ROOM_PICKUPS.get(`pickup_${bit}`);
        guardNotNull(p, `${piece.label}: no room pickup ${bit}`);
        return p;
    });
}

const not = (c: Condition): Condition => ({ not: c });
const allTaken = (lying: readonly RoomPickup[]): Condition => {
    const [first] = lying;
    guard(first, 'no pickups to be taken');
    return lying.length === 1 ? first.taken : { all: lying.map(p => p.taken) };
};

interface Place {
    readonly zone: SotnZoneSpec;
    readonly reached: Condition;
    readonly lying: readonly RoomPickup[];
}
/** the first castle's before the second's, which `entriesOf` counts on */
function byZone(pickups: readonly RoomPickup[]): Place[] {
    const zones = new Map<string, RoomPickup[]>();
    for (const p of pickups) zones.set(p.zone.id, [...(zones.get(p.zone.id) ?? []), p]);
    const places = [...zones.values()].flatMap(lying => (lying[0] ? [{ zone: lying[0].zone, reached: lying[0].reached, lying }] : []));
    return [...places.filter(p => !p.zone.inverted), ...places.filter(p => p.zone.inverted)];
}

const anyOf = (conditions: readonly Condition[]): Condition => {
    const [only, ...others] = conditions;
    guard(only, 'none to be any of');
    return others.length === 0 ? only : { any: [...conditions] };
};

/*
 * "One is left to take in this place", by name: several entries of a piece ask it, each in two rows.
 */
const LEFT = new Map<string, Condition>();
function leftIn({ reached, lying }: Place): Condition {
    const [first] = lying;
    guard(first, 'a place with nothing lying in it');
    const id = first.id.replace('pickup', 'left');
    LEFT.set(id, { all: [reached, not(allTaken(lying))] });
    return { ref: id };
}
const SAVE_READ = 'read';
/** the conditions the cards name, for the catalogue's `conditions` */
export const getPieceConditions = (): Record<string, Condition> => ({ [SAVE_READ]: SOTN_SAVE_READ, ...Object.fromEntries(LEFT) });

/*
 * No row says how many: a pack can't see the spoiler level, and the strictest one shows no count of
 * what is left.
 */
const leftText = ({ lying }: Place) => (lying.length === 1 ? 'Not taken yet.' : 'Some to find here, not all taken yet.');

/** the rows of a piece lying in one place, in the entry drawn once that place is reached */
const onlyPlaceRows = (place: Place): ReferenceRow[] => [
    { label: place.zone.name, detail: leftText(place), revealWhen: not(allTaken(place.lying)) },
    { label: place.zone.name, detail: 'You took what was here.', revealWhen: allTaken(place.lying) },
];

/*
 * A row for each place that still has one to take. A place with none left isn't named: seven rows of
 * "you took it" would bury the one worth going for, so a piece of several places says it once.
 */
function placesRows(places: readonly Place[]): ReferenceRow[] {
    const left = places.map(leftIn);
    return [
        ...places.map(p => ({ label: p.zone.name, detail: leftText(p), revealWhen: leftIn(p) })),
        { label: 'In rooms', detail: 'You took every one in the places you’ve been to.', revealWhen: not(anyOf(left)) },
    ];
}

const MET_LIBRARIAN: Condition = { flag: 'metLibrarian' };
const CHAIR = 'The Librarian’s chair';
const underChair = (does: string) => `Get under his chair and leap up into it, again and again. ${does} Once only.`;
/** what gives a piece besides rooms, drops and the shop, by its label: decomp files named beside each */
export const SOTN_PIECE_GIFTS: ReadonlyMap<string, ReferenceRow> = new Map<string, ReferenceRow>([
    /* `servant/tt_004/sword.c` */
    ['Sword Familiar', { label: 'The sword familiar', detail: 'It gives him this when it reaches level 50. Once only.' }],
    /* `st/dai/e_confessional.c` */
    ['Grape juice', {
        label: 'The confessional',
        detail: 'In the Royal Chapel, sit in the confessional. If a kind ghost comes, stay seated until it goes: now and then it leaves one.',
        ...revealedAt('royal-chapel'),
    }],
    /* `st/rno1/e_secrets.c` */
    ['Dim Sum set', {
        label: 'Reverse Outer Wall',
        detail: 'Inside the wall that breaks. Once only.',
        revealWhen: SECOND_CASTLE_OPEN,
    }],
    /* `st/lib/e_shop.c`, `EntityLibrarianChair` */
    ['Axe Lord armor', { label: CHAIR, detail: underChair('It falls after 64 bumps in one visit.'), revealWhen: MET_LIBRARIAN }],
    ['Ring of Arcana', { label: CHAIR, detail: underChair('It falls after 16 bumps without landing.'), revealWhen: MET_LIBRARIAN }],
    ['Dracula tunic', {
        label: CHAIR,
        detail: underChair('It falls after 24 bumps without landing.'),
        revealWhen: { all: [MET_LIBRARIAN, SECOND_CASTLE_OPEN] },
    }],
]);

function revealedAt(zoneId: string): { revealWhen: Condition } {
    const reached = placeReachedWhen(zoneId);
    guardNotNull(reached, `nothing says when ${zoneId} is reached`);
    return { revealWhen: reached };
}

/*
 * The words after "Dropped by" while no enemy can be named: the app names each one met, from the notes
 * built on the player's PC (SOTN-150). The game's list leaves out the enemy that drops an unlisted one.
 */
const DROPPED_BY = {
    listed: 'Enemies, now and then. The Manual names any you’ve met.',
    unlisted: 'An enemy, now and then.',
} as const;

const SOLD: ReferenceRow = {
    label: 'The Librarian',
    detail: 'Sells it at some point. Librarian’s Stock in Items shows what he has now.',
    revealWhen: MET_LIBRARIAN,
};
const MEAL_TICKET: ReferenceRow = { label: 'Meal ticket', detail: 'One can turn into this when used.' };

/** what gives it besides rooms and enemies */
function otherRows(piece: SotnBagItem): ReferenceRow[] {
    const { sold } = sourcesOf(piece);
    const gift = SOTN_PIECE_GIFTS.get(piece.label);
    return [
        ...(sold ? [SOLD] : []),
        ...(gift ? [gift] : []),
        ...(piece.group === 'food' && piece.tableIndex !== SOTN_MEAL_TICKET ? [MEAL_TICKET] : []),
    ];
}

/** that a first-castle place not reached has one: nothing says the second holds more before it opens (SOTN-04) */
const elsewhere = (revealWhen?: Condition): ReferenceRow => ({
    label: 'Elsewhere',
    detail: 'Found in a place you haven’t been yet.',
    ...(revealWhen ? { revealWhen } : {}),
});

/* a save can hold a piece whose every source is still kept back (a gift from another file, a hack) */
function neverNothing(rows: ReferenceRow[]): ReferenceRow[] {
    const told = rows.flatMap(r => (r.revealWhen ? [r.revealWhen] : []));
    if (told.length < rows.length) return rows;
    const nowhere: ReferenceRow = { label: 'Where', detail: 'Not from any place you’ve been to yet.' };
    return [...rows, told.length === 0 ? nowhere : { ...nowhere, revealWhen: not(anyOf(told)) }];
}

/*
 * The app draws a piece's first entry whose `when` holds, and an entry has one pin, which names its
 * place wherever the player stands: so there is an entry for each place that could be the first
 * reached, then one, with no pin, for none reached (SOTN-03). Each has only the rows that can show
 * in it: a phone reads the whole pack at every wake (SOTN-144).
 */
function entriesOf(piece: SotnBagItem): ReferenceEntry[] {
    const text = pieceText(piece);
    const places = byZone(pickupsOf(piece));
    const { dropped } = sourcesOf(piece);
    const givenRows = [...otherRows(piece), ...(places.some(p => !p.zone.inverted) ? [elsewhere()] : [])];
    const entry = (id: string, when: Condition, rows: ReferenceRow[]): ReferenceEntry => ({
        id,
        title: piece.label,
        item: piece.id,
        ...text,
        ...(dropped ? { droppedBy: DROPPED_BY[dropped] } : {}),
        rows: [...(text.rows ?? []), ...rows],
        when,
    });
    /* the second castle's are all reached as it opens: the first stands for them */
    const firsts = places.filter((p, i) => !p.zone.inverted || !places.slice(0, i).some(q => q.zone.inverted));
    return [
        ...firsts.map(({ zone, reached, lying: [pin] }, i) => {
            guard(pin, `${piece.label}: nothing lies in ${zone.id}`);
            const later = places.slice(i + 1).filter(p => !p.zone.inverted);
            const rows = [
                ...(places.length === 1 ? places.flatMap(onlyPlaceRows) : placesRows(places.slice(i))),
                ...otherRows(piece),
                /* a place before this one isn't reached, or its entry would be the one drawn */
                ...(i > 0 ? [elsewhere()] : later.length > 0 ? [elsewhere(anyOf(later.map(p => not(p.reached))))] : []),
            ];
            return { ...entry(`${piece.id}_${i}`, reached, rows), pinId: pin.id, locationId: zone.id };
        }),
        entry(
            piece.id,
            { ref: SAVE_READ },
            /* that enemies drop it is something, at any time */
            dropped ? givenRows : neverNothing(givenRows),
        ),
    ];
}

export function sotnPieceGuide(): ReferenceEntry[] {
    const labels = new Set(SOTN_BAG_ITEMS.map(b => b.label));
    for (const label of [...SOTN_PIECE_SOURCES.keys(), ...SOTN_PIECE_GIFTS.keys()])
        guard(labels.has(label), () => `sources for ${label}, which isn't a piece of the bag`);
    return SOTN_BAG_ITEMS.flatMap(entriesOf);
}
