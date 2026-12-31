import { Bytes } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS, RE2_OTHERS } from './addresses.js';
import { re2KnownIn } from './pins.js';
import type { Re2Known } from './branches.js';
import { RE2_ROOM_HEADER_BYTES, RE2_STEP_BYTES, re2ScriptParts, re2ScriptsIn } from './scripts.js';

/*
 * A game of Resident Evil 2 played by its rooms' own scripts, for the tests that have the discs: which rooms can be come to,
 * what can be had and which marks can be set, with some of them held back. It reads the scripts for itself, more of them than the
 * Map does: the doors with no lock, those a script shuts, what a place asks to be used on it, and which room was come from.
 */

/* `value` tests one the program keeps, as the thing being used or the room come from; `use` has a script use a spot for the player */
const STEP = { when: 0x06, otherwise: 0x07, unknown: 0x1c, test: 0x21, set: 0x22, value: 0x23, keeps: 0x24, door: 0x3b, near: 0x3e, remake: 0x46, use: 0x47, thing: 0x4e, has: 0x5e, loses: 0x62, gives: 0x76, doorCornered: 0x68, thingCornered: 0x69 } as const;
/** `near` asks this of the player where its first number is 0: whose model they have. */
const WHO = { ofPlayer: 0, model: 6, isEqual: 0, isOther: 5 } as const;
/** The number the program keeps who is played next by. */
const PLAYED_NEXT = 32;
const VALUES = { used: 2, cameFrom: 27, isEqual: 0 } as const;
/** What a spot of a room is, by a step's second number; any other shows words, runs a script or is nothing. */
const SPOT = { door: 1, thing: 2 } as const;
const RUN = 0x18;
const CORNERS_MORE = 8;
const HAS_LOCK = 0x80;
/** A door opened for good from this side, and one that opens only from the other. */
const KEY = { bar: 254, otherSide: 255 } as const;
const BANK = { pickups: 8, latePickups: 34 } as const;
const LATE_PART = 5;
/* each room's script begins with a row for testing the game with: all of it asks for this mark, which nothing sets */
const TESTERS = '4/254';
/* set in the short games the story opens when it is over: the rooms and doors of the story ask for it to be off */
const EXTRA_GAME = '1/6';

type Ask = { readonly kind: 'mark'; readonly mark: string; readonly value: number } | { readonly kind: 'item'; readonly item: number } | { readonly kind: 'from'; readonly room: string } | { readonly kind: 'who'; readonly model: number; readonly isSame: boolean } | { readonly kind: 'unknown' };
interface When {
    readonly isOther: boolean;
    readonly asks: readonly Ask[];
}
type What =
    | { readonly kind: 'door'; readonly spot: number; readonly isOutOfReach: boolean; readonly to: string; readonly lock: number | undefined; readonly key: number }
    | { readonly kind: 'thing'; readonly spot: number; readonly isOutOfReach: boolean; readonly item: number; readonly mark: string }
    | { readonly kind: 'remake'; readonly spot: number; readonly as: number }
    | { readonly kind: 'use'; readonly spot: number }
    | { readonly kind: 'set'; readonly mark: string; readonly value: number }
    | { readonly kind: 'loses' | 'gives'; readonly item: number }
    | { readonly kind: 'plays'; readonly model: number }
    | { readonly kind: 'start'; readonly starts: number };
type Act = What & { readonly when: readonly When[]; /** The script it is in; undefined in the room's first part, all of which is run. */ readonly script: number | undefined };
export interface Re2World {
    readonly character: 'leon' | 'claire';
    readonly rooms: ReadonlyMap<string, readonly Act[]>;
}

const nameOf = (stage: number, room: number): string => `${stage + 1}${room.toString(16).padStart(2, '0')}`;
export const markKey = (bank: number, mark: number): string => `${bank}/${mark}`;

function askAt(part: Bytes, at: number): Ask | undefined {
    const [kind, first, second, third] = [0, 1, 2, 3].map(i => part.readUInt8(at + i));
    if (first === undefined || second === undefined || third === undefined) throw new Error('a test is cut short');
    if (kind === STEP.test) return { kind: 'mark', mark: markKey(first, second), value: third };
    if (kind === STEP.has) return { kind: 'item', item: first };
    if (kind === STEP.near && first === WHO.ofPlayer && second === WHO.model && (third === WHO.isEqual || third === WHO.isOther)) return { kind: 'who', model: part.readUInt16LE(at + 4), isSame: third === WHO.isEqual };
    if (kind === STEP.unknown || kind === STEP.near) return { kind: 'unknown' };
    if (kind !== STEP.value) return undefined;
    if (third === VALUES.isEqual && second === VALUES.used) return { kind: 'item', item: part.readUInt16LE(at + 4) };
    if (third === VALUES.isEqual && second === VALUES.cameFrom) return { kind: 'from', room: nameOf(part.readUInt8(at + 5) - 1, part.readUInt8(at + 4)) };
    return { kind: 'unknown' };
}

const sizeAt = (part: Bytes, at: number): number => {
    const bytes = RE2_STEP_BYTES[part.readUInt8(at)];
    if (bytes === undefined) throw new Error(`a script goes wrong at ${at}`);
    return bytes;
};

function asksAt(part: Bytes, from: number, to: number): Ask[] {
    const asks: Ask[] = [];
    for (let at = from; at < to; at += sizeAt(part, at)) {
        const ask = askAt(part, at);
        if (!ask) break;
        asks.push(ask);
    }
    return asks;
}

/** A door or a thing kept in a speck of an area is one nobody can walk to: a script uses it for the player. */
const LEAST_REACH = 100;
function isSpeck(step: Bytes, more: number): boolean {
    const at = (i: number): number => step.readInt16LE(6 + 2 * i);
    if (more === 0) return Math.min(at(2), at(3)) < LEAST_REACH;
    const side = (first: number): number => Math.max(...[0, 2, 4, 6].map(i => at(first + i))) - Math.min(...[0, 2, 4, 6].map(i => at(first + i)));
    return Math.min(side(0), side(1)) < LEAST_REACH;
}

function whatIs(step: Bytes, takenBank: number): What[] {
    const kind = step.readUInt8(0);
    const more = kind === STEP.doorCornered || kind === STEP.thingCornered ? CORNERS_MORE : 0;
    if (kind === STEP.set) return [{ kind: 'set', mark: markKey(step.readUInt8(1), step.readUInt8(2)), value: step.readUInt8(3) }];
    if (kind === STEP.loses) return [{ kind: 'loses', item: step.readUInt8(1) }];
    if (kind === STEP.keeps && step.readUInt8(1) === PLAYED_NEXT) return [{ kind: 'plays', model: step.readUInt16LE(2) }];
    if (kind === STEP.use) return [{ kind: 'use', spot: step.readUInt8(1) }];
    if (kind === STEP.gives) return [{ kind: 'gives', item: step.readUInt8(1) }];
    if (kind === STEP.door || kind === STEP.doorCornered) {
        const lock = step.readUInt8(29 + more);
        return [{ kind: 'door', spot: step.readUInt8(1), isOutOfReach: isSpeck(step, more), to: nameOf(step.readUInt8(22 + more), step.readUInt8(23 + more)), lock: lock & HAS_LOCK ? lock & ~HAS_LOCK : undefined, key: step.readUInt8(30 + more) }];
    }
    if (kind === STEP.thing || kind === STEP.thingCornered) return [{ kind: 'thing', spot: step.readUInt8(1), isOutOfReach: isSpeck(step, more), item: step.readUInt16LE(14 + more), mark: markKey(takenBank, step.readUInt16LE(18 + more)) }];
    if (kind !== STEP.remake) return [];
    const [spot, as] = [step.readUInt8(1), step.readUInt8(2)];
    return [{ kind: 'remake', spot, as }, ...(as === SPOT.thing ? [{ kind: 'thing', spot, isOutOfReach: false, item: step.readUInt16LE(4), mark: markKey(takenBank, step.readUInt16LE(8)) } as const] : [])];
}

function actsIn(part: Bytes, { from, end }: { readonly from: number; readonly end: number }, takenBank: number, script: number | undefined): Act[] {
    const acts: Act[] = [];
    let branches: (When & { readonly to: number })[] = [];
    for (let at = from; at < end; at += sizeAt(part, at)) {
        const after = at + sizeAt(part, at);
        const here = at;
        const kind = part.readUInt8(at);
        branches = branches.filter(b => here < b.to);
        if (kind === STEP.when) {
            const to = after + part.readUInt16LE(at + 2);
            branches.push({ to, isOther: false, asks: asksAt(part, after, to) });
        } else if (kind === STEP.otherwise) {
            const first = branches.filter(b => b.to === after).at(-1);
            if (!first) throw new Error(`an other branch of nothing at ${at}`);
            branches = [...branches.filter(b => b !== first), { to: at + part.readUInt16LE(at + 2), isOther: true, asks: first.asks }];
        }
        const step = part.subarray(at, after);
        const starts = Array.from({ length: step.length - 1 }, (_, i) => i).flatMap((i): What[] => (step.readUInt8(i) === RUN ? [{ kind: 'start', starts: step.readUInt8(i + 1) }] : []));
        const when = branches.map(({ isOther, asks }) => ({ isOther, asks }));
        acts.push(...[...whatIs(step, takenBank), ...starts].map(what => ({ ...what, when, script })));
    }
    return acts;
}

export function re2WorldOf(disc: PsxDisc): Re2World {
    const character = RE2_BUILDS.find(b => b.id === disc.buildId)?.character;
    if (!character) throw new Error('not a disc of the game');
    const rooms = disc.listDir(character === 'leon' ? 'PL0/RDT' : 'PL1/RDT').flatMap(({ name, lba, size }): [string, Act[]][] => {
        const room = /^ROOM([1-7][0-9A-F]{2})/i.exec(name)?.[1]?.toLowerCase();
        if (room === undefined) return [];
        const parts = re2ScriptParts(new Bytes(disc.readRange(lba, RE2_ROOM_HEADER_BYTES)), size).map(({ from, to }) => new Bytes(disc.readRange(lba, to - from, from)));
        const takenBank = Number(room[0]) >= LATE_PART ? BANK.latePickups : BANK.pickups;
        const acts = parts.flatMap((part, i) => re2ScriptsIn(part).flatMap((s, n) => actsIn(part, s, takenBank, i === 0 ? undefined : n)));
        return [[room, acts.filter(a => !a.when.some(w => !w.isOther && w.asks.some(k => k.kind === 'mark' && k.mark === TESTERS && k.value === 1)))]];
    });
    return { character, rooms: new Map(rooms) };
}

/** What the program does itself, or the player in the bag: with all of `needs`, in `room` where it is named, `item` is had or `mark` is set. */
export interface Re2Deed {
    readonly needs: readonly number[];
    readonly room?: string;
    readonly item?: number;
    readonly mark?: string;
}
export interface Re2Start {
    readonly scenario: 'a' | 'b';
    readonly room: string;
    readonly carries: readonly number[];
    readonly deeds: readonly Re2Deed[];
    /** Ways this story can't go though a door is there, as "21b>308". */
    readonly closed?: readonly string[];
}
/** What is not to happen: a mark by its key, a room by its name. */
export type Re2Held = ReadonlySet<string>;

export interface Re2Reached {
    readonly rooms: ReadonlySet<string>;
    /** Those the story's own character comes to, and those the one played for a while in it does. */
    readonly ownRooms: ReadonlySet<string>;
    readonly partnersRooms: ReadonlySet<string>;
    readonly items: ReadonlySet<number>;
    readonly marks: ReadonlySet<string>;
    /** Of those, the ones set while the story's own character is played: what the partner takes stays with the partner. */
    readonly ownMarks: ReadonlySet<string>;
    /** What is asked for or taken away in the rooms come to: the item, and where. */
    readonly wanted: ReadonlySet<string>;
    /** The marks some way or thing asks for that no script sets: each is taken to be set where that helps. */
    readonly assumed: ReadonlySet<string>;
}

/** Runs on entry: the room's second part begins with one script for coming in and one for each moment there. */
const isEntry = (act: Act): boolean => act.script === undefined || act.script < 2;

/** Whether a step is of the scene that sets the mark: in the same script, and run only where the mark is set. */
const isOfScene = (act: Act, set: Act): boolean =>
    act.script === set.script && !(isEntry(act) && set.when.length === 0) && JSON.stringify(act.when.slice(0, set.when.length)) === JSON.stringify(set.when);

/** Who is played: the story's own character, or the one played for a while in it. */
type Who = 'own' | 'partner';
const whoOf = (model: number): Who => (RE2_OTHERS.includes(model) ? 'partner' : 'own');

class Playthrough {
    readonly rooms: Set<string>;
    private readonly walked: Readonly<Record<Who, Set<string>>>;
    private who: Who = 'own';
    /** What each has: nothing passes between them but what a script gives. */
    private readonly bags: Readonly<Record<Who, Set<number>>>;
    readonly marks = new Set<string>();
    private readonly ownMarks = new Set<string>();
    private readonly assumed = new Set<string>();
    private readonly unlocked = new Set<number>();
    private readonly started = new Set<string>();
    private readonly known: Re2Known;
    /** The marks some script sets: one that none does is the program's own, and may be anything. */
    private readonly settable: ReadonlySet<string>;
    /** What scenes do that set a mark held back: none of it happens either. */
    private readonly never: ReadonlySet<Act>;
    private hasMore = true;

    constructor(private readonly world: Re2World, private readonly start: Re2Start, private readonly held: Re2Held) {
        this.rooms = new Set([start.room]);
        this.walked = { own: new Set([start.room]), partner: new Set() };
        this.bags = { own: new Set(start.carries), partner: new Set() };
        const known = re2KnownIn(world.character, start.scenario);
        this.known = (bank, mark) => (markKey(bank, mark) === EXTRA_GAME ? 0 : known(bank, mark));
        this.never = new Set([...world.rooms.values()].flatMap(acts => acts.flatMap(a => (a.kind === 'set' && a.value === 1 && held.has(a.mark) ? acts.filter(other => isOfScene(other, a)) : []))));
        const acts = [...world.rooms.values()].flat();
        this.settable = new Set([...acts.flatMap(a => (a.kind === 'thing' || (a.kind === 'set' && a.value === 1) ? [a.mark] : [])), ...start.deeds.flatMap(d => d.mark ?? [])]);
    }

    private add<T>(to: Set<T>, value: T): void {
        if (to.has(value)) return;
        to.add(value);
        this.hasMore = true;
    }

    private canBe(ask: Ask, wanted: boolean): boolean {
        if (ask.kind === 'item') return !wanted || this.bags[this.who].has(ask.item);
        if (ask.kind === 'from') return !wanted || this.rooms.has(ask.room);
        if (ask.kind === 'who') return ((whoOf(ask.model) === this.who) === ask.isSame) === wanted;
        if (ask.kind === 'unknown') return true;
        const value = wanted ? ask.value : 1 - ask.value;
        const [bank = NaN, mark = NaN] = ask.mark.split('/').map(Number);
        const known = this.known(bank, mark);
        if (known !== undefined) return known === value;
        if (value === 0 || this.marks.has(ask.mark)) return true;
        if (!this.settable.has(ask.mark)) this.assumed.add(ask.mark);
        return !this.settable.has(ask.mark);
    }

    private may(when: readonly When[]): boolean {
        return when.every(w => (w.isOther ? w.asks.length === 0 || w.asks.some(a => this.canBe(a, false)) : w.asks.every(a => this.canBe(a, true))));
    }
    /** Whether some state of the game that can be come to has the step not run. */
    private canBeAvoided(when: readonly When[]): boolean {
        return when.some(w => (w.isOther ? w.asks.every(a => this.canBe(a, true)) : w.asks.some(a => this.canBe(a, false))));
    }
    private isRun(room: string, act: Act): boolean {
        return !this.never.has(act) && (isEntry(act) || this.started.has(`${this.who} ${room} ${act.script}`)) && this.may(act.when);
    }
    /** A door or a thing is there when no script shuts its spot as the room is come into, or one can open it again. */
    private isOpen(room: string, acts: readonly Act[], { spot, isOutOfReach }: { readonly spot: number; readonly isOutOfReach: boolean }, as: number): boolean {
        const uses = acts.filter(a => a.kind === 'use' && a.spot === spot);
        if (isOutOfReach && uses.length > 0 && !uses.some(u => this.isRun(room, u))) return false;
        const remakes = acts.flatMap(a => (a.kind === 'remake' && a.spot === spot ? [a] : []));
        const isShut = remakes.some(r => r.as !== as && isEntry(r) && !this.canBeAvoided(r.when));
        return !isShut || remakes.some(r => r.as === as && this.isRun(room, r));
    }

    private mark(mark: string): void {
        if (this.held.has(mark)) return;
        this.add(this.marks, mark);
        if (this.who === 'own') this.add(this.ownMarks, mark);
    }
    private goThrough(door: Extract<Act, { kind: 'door' }>): void {
        if (door.lock !== undefined && !this.unlocked.has(door.lock)) {
            if (door.key === KEY.otherSide || (door.key !== KEY.bar && !this.bags[this.who].has(door.key))) return;
            this.add(this.unlocked, door.lock);
        }
        this.enter(door.to, this.who);
    }
    private enter(room: string, who: Who): void {
        if (this.held.has(room)) return;
        this.add(this.rooms, room);
        this.add(this.walked[who], room);
    }
    private run(room: string, acts: readonly Act[], act: Act): void {
        if (act.kind === 'start') this.add(this.started, `${this.who} ${room} ${act.starts}`);
        else if (act.kind === 'set' && act.value === 1) this.mark(act.mark);
        /* the story's own character goes on from where they were left, not from here */
        else if (act.kind === 'plays' && whoOf(act.model) === 'partner') this.enter(room, 'partner');
        else if (act.kind === 'gives') this.add(this.bags[this.who], act.item);
        else if (act.kind === 'door' && !this.start.closed?.includes(`${room}>${act.to}`) && this.isOpen(room, acts, act, SPOT.door)) this.goThrough(act);
        else if (act.kind === 'thing' && !this.held.has(act.mark) && this.isOpen(room, acts, act, SPOT.thing)) {
            this.add(this.bags[this.who], act.item);
            this.mark(act.mark);
        }
    }
    private deeds(): void {
        for (const { needs, room, item, mark } of this.start.deeds) {
            if ((room !== undefined && !this.rooms.has(room)) || !needs.every(n => this.bags.own.has(n))) continue;
            if (item !== undefined) this.add(this.bags.own, item);
            if (mark !== undefined) this.mark(mark);
        }
    }

    play(): Re2Reached {
        while (this.hasMore) {
            this.hasMore = false;
            this.who = 'own';
            this.deeds();
            for (const who of ['own', 'partner'] as const) {
                this.who = who;
                for (const room of [...this.walked[who]]) {
                    const acts = this.world.rooms.get(room) ?? [];
                    for (const act of acts) if (this.isRun(room, act)) this.run(room, acts, act);
                }
            }
        }
        return { rooms: this.rooms, ownRooms: this.walked.own, partnersRooms: this.walked.partner, items: this.bags.own, marks: this.marks, ownMarks: this.ownMarks, wanted: this.wanted(), assumed: this.assumed };
    }

    /** Asked of each in the rooms they come to: some places ask only the one, or only the other. */
    private wanted(): Set<string> {
        const wanted = new Set<string>();
        for (const who of ['own', 'partner'] as const) {
            this.who = who;
            this.wantedOf(this.walked[who], wanted);
        }
        return wanted;
    }
    private wantedOf(rooms: ReadonlySet<string>, wanted: Set<string>): void {
        for (const room of rooms)
            for (const act of this.world.rooms.get(room) ?? []) {
                const rest = act.when.map(w => ({ ...w, asks: w.asks.filter(a => a.kind !== 'item') }));
                if (!this.may(rest.filter(w => !w.isOther || w.asks.length > 0))) continue;
                const asked = [...act.when.flatMap(w => (w.isOther ? [] : w.asks.flatMap(a => (a.kind === 'item' ? [a.item] : [])))), ...(act.kind === 'loses' ? [act.item] : [])];
                const key = act.kind === 'door' && act.lock !== undefined && act.key !== KEY.bar && act.key !== KEY.otherSide ? [act.key] : [];
                for (const item of [...asked, ...key]) wanted.add(`${item} in ${room}`);
            }
    }
}

/** Everything that can be come to from the beginning with what is held back never happening. */
export const playRe2 = (world: Re2World, start: Re2Start, held: Re2Held): Re2Reached => new Playthrough(world, start, held).play();
