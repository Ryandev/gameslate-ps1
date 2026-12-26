import { guard, guardNotNull, type Condition, type ReferenceEntry, type ReferenceRow } from '@gameslate/sdk';
import { SOTN_BAG_ITEMS, type SotnBagItem } from './equipment.js';
import { getPickupZone, pickupId, pickupTaken, SOTN_PICKUP_STAGES } from './pickups.js';
import { SOTN_PIECE_SOURCES } from './piece-sources.js';
import { pieceText, SOTN_MEAL_TICKET } from './piece-text.js';
import type { SotnZoneSpec } from './places.js';
import { SOTN_SHOP_LEVEL_COUNTER } from './shop.js';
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
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five'] as const;
const counted = (n: number): string => {
    const word = NUMBER[n];
    guardNotNull(word, `no word for ${n}`);
    return word;
};
const capital = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

const allTaken = (lying: readonly RoomPickup[]): Condition => {
    const [first] = lying;
    guard(first, 'no pickups to be taken');
    return lying.length === 1 ? first.taken : { all: lying.map(p => p.taken) };
};

function byZone(pickups: readonly RoomPickup[]): { zone: SotnZoneSpec; reached: Condition; lying: RoomPickup[] }[] {
    const zones = new Map<string, RoomPickup[]>();
    for (const p of pickups) zones.set(p.zone.id, [...(zones.get(p.zone.id) ?? []), p]);
    return [...zones.values()].flatMap(lying => (lying[0] ? [{ zone: lying[0].zone, reached: lying[0].reached, lying }] : []));
}

/*
 * A row for each place that still has one to take. A place with none left is named only for a piece
 * lying nowhere else: seven rows of "you took it" would bury the one worth going for, so a piece of
 * several places says it once.
 */
function roomRows(pickups: readonly RoomPickup[]): ReferenceRow[] {
    const places = byZone(pickups);
    const left = places.map(({ zone, reached, lying }): ReferenceRow & { revealWhen: Condition } => ({
        label: zone.name,
        detail:
            lying.length === 1
                ? 'One to find here, not taken yet.'
                : `${capital(counted(lying.length))} to find here, not all taken yet.`,
        revealWhen: { all: [reached, not(allTaken(lying))] },
    }));
    const [only, ...others] = places;
    if (!only) return [];
    if (others.length === 0)
        return [
            ...left,
            {
                label: only.zone.name,
                detail: only.lying.length === 1 ? 'You took the one here.' : `You took ${only.lying.length === 2 ? 'both' : `all ${counted(only.lying.length)}`} here.`,
                revealWhen: { all: [only.reached, allTaken(only.lying)] },
            },
        ];
    return [
        ...left,
        {
            label: 'In rooms',
            detail: 'You took every one in the places you’ve been to.',
            revealWhen: { all: [{ any: places.map(p => p.reached) }, not({ any: left.map(r => r.revealWhen) })] },
        },
    ];
}

const MET_LIBRARIAN: Condition = { flag: 'metLibrarian' };
const CHAIR = 'The Librarian’s chair';
const underChair = (does: string) =>
    `Get under his chair and leap up into it, again and again. ${does}`;
/** what gives a piece besides rooms, drops and the shop, by its label: decomp files named beside each */
export const SOTN_PIECE_GIFTS: ReadonlyMap<string, ReferenceRow> = new Map<string, ReferenceRow>([
    /* `servant/tt_004/sword.c` */
    ['Sword Familiar', { label: 'The sword familiar', detail: 'It gives him this when it reaches level 50.' }],
    /* `st/dai/e_confessional.c` */
    ['Grape juice', {
        label: 'The confessional',
        detail: 'In the Royal Chapel, sit in the confessional. If a kind ghost comes, stay seated until it goes: now and then it leaves one.',
        ...revealedAt('royal-chapel'),
    }],
    /* `st/rno1/e_secrets.c` */
    ['Dim Sum set', {
        label: 'Reverse Outer Wall',
        detail: 'Inside the wall that breaks.',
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

const DROPPED = {
    listed: 'Some drop it. Ref’s Enemies says which, as you meet them.',
    unlisted: 'One drops it now and then.',
} as const;

function sourceRows(piece: SotnBagItem): ReferenceRow[] {
    const { stock, dropped } = sourcesOf(piece);
    const pickups = pickupsOf(piece);
    const gift = SOTN_PIECE_GIFTS.get(piece.label);
    const unreached = byZone(pickups.filter(p => !p.zone.inverted)).map(p => not(p.reached));
    const rows: ReferenceRow[] = [
        ...roomRows(pickups),
        ...(stock === undefined
            ? []
            : [
                  {
                      label: 'The Librarian',
                      detail: 'Sells it.',
                      revealWhen: stock === 0 ? MET_LIBRARIAN : { all: [MET_LIBRARIAN, { counter: SOTN_SHOP_LEVEL_COUNTER, gte: stock }] },
                  } satisfies ReferenceRow,
              ]),
        ...(dropped ? [{ label: 'Enemies', detail: DROPPED[dropped] }] : []),
        ...(gift ? [gift] : []),
        ...(piece.group === 'food' && piece.tableIndex !== SOTN_MEAL_TICKET
            ? [{ label: 'Meal ticket', detail: 'One can turn into this when used.' }]
            : []),
        /* the first castle's only: nothing says a second one holds more before it opens (SOTN-04) */
        ...(unreached.length > 0
            ? [{ label: 'Elsewhere', detail: 'One lies in a place you haven’t been yet.', revealWhen: { any: unreached } }]
            : []),
    ];
    /* a save can hold a piece whose every source is still kept back (a gift from another file, a hack) */
    const told = rows.flatMap(r => (r.revealWhen ? [r.revealWhen] : []));
    return told.length < rows.length
        ? rows
        : [...rows, { label: 'Where', detail: 'Not from any place you’ve been to yet.', revealWhen: not({ any: told }) }];
}

/*
 * The pin "Show on map" opens: one not taken in a place reached, else the first in a place
 * reached. An entry for each, as an entry has one pin, and a pin names its place wherever the
 * player stands, so none is given before its place is reached (SOTN-03).
 */
function pinned(piece: SotnBagItem): { when: Condition; pin: RoomPickup }[] {
    const pickups = pickupsOf(piece);
    const left = pickups.length === 1 ? [] : pickups.map(pin => ({ pin, when: { all: [pin.reached, not(pin.taken)] } }));
    const any = byZone(pickups).flatMap(({ lying: [pin], reached }) => (pin ? [{ pin, when: reached }] : []));
    return [...left, ...any];
}

function entriesOf(piece: SotnBagItem): ReferenceEntry[] {
    const text = pieceText(piece);
    const facts = { title: piece.label, item: piece.id, ...text, rows: [...(text.rows ?? []), ...sourceRows(piece)] };
    return [
        ...pinned(piece).map(({ pin, when }, i) => ({
            id: `${piece.id}_${i}`,
            ...facts,
            when,
            pinId: pin.id,
            locationId: pin.zone.id,
        })),
        { id: piece.id, ...facts, when: SOTN_SAVE_READ },
    ];
}

export function sotnPieceGuide(): ReferenceEntry[] {
    const labels = new Set(SOTN_BAG_ITEMS.map(b => b.label));
    for (const label of [...SOTN_PIECE_SOURCES.keys(), ...SOTN_PIECE_GIFTS.keys()])
        guard(labels.has(label), () => `sources for ${label}, which isn't a piece of the bag`);
    return SOTN_BAG_ITEMS.flatMap(entriesOf);
}
