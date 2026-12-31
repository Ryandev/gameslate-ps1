import type { FieldPoint } from './field-file.js';
import { ff7LineOf } from './field-finds.js';
import { ff7PeopleOf, openFf7Script, type Ff7Script } from './field-script.js';

/*
 * The ways out a field's scripts make (FF7-45): lines on the ground that take the player to another field, by themselves or by
 * asking somebody's script to, as a ladder or a lift does. A field's own table of ways out holds none of these.
 */
const ASK_SOMEBODY: ReadonlySet<number> = new Set([0x01, 0x02, 0x03]);
const GO_TO_FIELD = 0x60;
/** The first script sets a line up, before anyone has crossed it. */
const SETUP = 0;
const SCRIPT_BITS = 0x1f;

export interface Ff7Ways {
    /** Each line, by its number among the field's people, with the fields it may lead to. */
    readonly lines: readonly { readonly person: number; readonly spot: FieldPoint; readonly toFields: readonly number[] }[];
    /** Every field any of its scripts goes to. */
    readonly toFields: ReadonlySet<number>;
}

const goesTo = ({ bytes, view }: Ff7Script, orders: readonly number[]): number[] => orders.filter(at => bytes[at] === GO_TO_FIELD).map(at => view.getUint16(at + 1, true));

export function readFf7Ways(bytes: Uint8Array): Ff7Ways {
    const script = openFf7Script(bytes);
    const people = ff7PeopleOf(script);
    const asked = (orders: readonly number[]): number[] =>
        orders.filter(at => ASK_SOMEBODY.has(bytes[at] ?? 0)).flatMap(at => goesTo(script, people[bytes[at + 1] ?? 0]?.get((bytes[at + 2] ?? 0) & SCRIPT_BITS) ?? []));
    const lines = people.flatMap((scripts, person) => {
        const spot = ff7LineOf(script, scripts.get(SETUP) ?? []);
        const crossed = [...scripts].flatMap(([number, orders]) => (number === SETUP ? [] : orders));
        const toFields = [...new Set([...goesTo(script, crossed), ...asked(crossed)])];
        return spot && toFields.length > 0 ? [{ person, spot, toFields }] : [];
    });
    return { lines, toFields: new Set(people.flatMap(scripts => goesTo(script, [...scripts.values()].flat()))) };
}

/** The pin of one, by the line's number among the field's people. */
export const ff7WayPin = (field: number, person: number): string => `way_f${field}_${person}`;

export interface Ff7WayOut {
    readonly person: number;
    readonly spot: FieldPoint;
    readonly toField: number;
}

/**
 * Mideel as the disaster leaves it keeps the doors of the whole town in its table, to houses that are gone: none of them leads back
 * to it, and who sold there or nursed there stands outside. Other fields have doors that lead back elsewhere and are real, so the
 * place is named here.
 */
const DOORS_GONE: Readonly<Record<number, ReadonlySet<number>>> = { 714: new Set([717, 718, 719, 720, 721, 722]) };
/** A way of the field's own table that can be walked. */
export const isFf7WayStanding = (field: number, toField: number): boolean => DOORS_GONE[field]?.has(toField) !== true;

/** Lines nearer than this are one door: those the discs lay side by side are within 20 of each other. */
const BESIDE = 60;
const isBeside = ([ax, ay]: FieldPoint, [bx, by]: FieldPoint): boolean => Math.hypot(ax - bx, ay - by) < BESIDE;

/** What a field knows of the others: whether one leads to another, and what each is called. */
export interface Ff7Beyond {
    readonly leadsTo: (from: number, to: number) => boolean;
    readonly nameOf: (field: number) => string;
}

/**
 * The lines that are doors: the field beyond leads back here, for a line where the story carries the player off does not. A place
 * may be another field at another time of the story, and the first is taken; a line to places of several names, as a lift's,
 * can't be named and is left out. One
 * where a way of the field's own table is, or another line, or to where one leads, is that way.
 */
export function ff7WaysOut(field: number, { lines }: Ff7Ways, inTable: readonly Omit<Ff7WayOut, 'person'>[], { leadsTo, nameOf }: Ff7Beyond): Ff7WayOut[] {
    const ways = lines.flatMap(({ person, spot, toFields }) => {
        const doors = toFields.filter(to => to !== field && leadsTo(to, field));
        const [toField] = doors;
        const isOnePlace = new Set(doors.map(nameOf)).size === 1;
        return toField === undefined || !isOnePlace || doors.some(to => inTable.some(way => way.toField === to)) ? [] : [{ person, spot, toField }];
    });
    return ways.filter(({ spot }, i) => ![...inTable, ...ways.slice(0, i)].some(way => isBeside(way.spot, spot)));
}
