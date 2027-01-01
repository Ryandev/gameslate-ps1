import { heightAt } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';
import type { Ff8Field } from './field-file.js';
import { FF8_SAVE } from './addresses.js';
import { FF8_FIRST_PLACE, ff8IsWorldField } from './places.js';
import { ff8Opening, scanFf8Script, type Ff8Told } from './script-run.js';
import { ff8OpensWith, type Ff8Opens } from './script-ways.js';
import { OP, type Ff8Instruction, type Ff8Thing } from './script.js';

/*
 * What a field's files say about getting about in it: the ways out, the draw points, the save points, and what is
 * there to be had. All are told by what the scripts ask the game to do, for they give nothing a name.
 */
/** Variables past this one are the field's own, and gone when it is left. */
const KEPT_VARIABLES = 1024;
/** The instructions that go somewhere, and how far down the field's number is among the values put down for them. */
const GOES: ReadonlyMap<number, number> = new Map([[OP.mapJump, 4], [OP.mapJump3, 5], [OP.mapJump0, 2]]);
/** What the party rides, from this number: trains. */
const FIRST_TRAIN = 16;
/** Talking to a thing and pushing against it come before the scripts that only others ask for. */
const USED_BY_THE_PLAYER = 4;
/** Two corners of three numbers. */
const LINE_VALUES = 6;
/** What a script puts down for a game of cards: who it is against comes first. */
const CARD_GAME_VALUES = 7;

/** The fights some scripts begin; one whose number isn't written down can't be told. */
export const ff8ScriptedFights = (told: readonly Ff8Told[]): number[] => [
    ...new Set(told.flatMap(({ op, stack }) => { const fight = op === OP.battle ? stack.at(-2) : null; return fight === null || fight === undefined ? [] : [fight]; })),
];

export interface Ff8Exit {
    /** What tells it from the field's others: from the disc's own order. */
    readonly key: string;
    readonly at: Vec3;
    /** null for the World Map. */
    readonly toField: number | null;
    /** Where on the World Map, by the number of the way out; null for a field. */
    readonly landing: number | null;
    /** What the save has to say before it lets anybody through; none for what is always open. */
    readonly opens?: readonly Ff8Opens[];
}
export interface Ff8DrawPoint {
    readonly number: number;
    readonly at: Vec3;
    /** Only seen with the Move-Find ability. */
    readonly isHidden: boolean;
}
export interface Ff8Find {
    readonly key: string;
    readonly at: Vec3;
    readonly item: number;
    /** The save's bit for it, counted from the scripts' first variable. */
    readonly mark: number;
}
/** Where a fight that a script begins is begun; null where the thing that does it has no place of its own. */
export interface Ff8SetFight {
    readonly fight: number;
    readonly at: Vec3 | null;
}
/** Where shops are gone into: one counter may open several. */
export interface Ff8Counter {
    readonly key: string;
    readonly at: Vec3 | null;
    /** By the number a script opens each with. */
    readonly shops: readonly number[];
}
/** Somebody or something in a field, and what its scripts do that a mark of ours can stand for. */
export interface Ff8Spot {
    readonly key: string;
    /** Where it stands on a new game, or first of all where it is away then. */
    readonly at: Vec3;
    /** Where it stands from later counts of the story on, in their order; none for what never moves. */
    readonly moves?: readonly { readonly from: number; readonly at: Vec3 }[];
    /** The save's bits it sets, counted from the scripts' first variable. */
    readonly marks: readonly number[];
    /** What it puts the story's count to. */
    readonly counts: readonly number[];
    /** Whom one plays cards with there, by the number the save has for whoever holds a rare card. */
    readonly players: readonly number[];
}
export interface Ff8Finds {
    readonly spots: readonly Ff8Spot[];
    readonly counters: readonly Ff8Counter[];
    readonly fights: readonly Ff8SetFight[];
    readonly exits: readonly Ff8Exit[];
    readonly drawPoints: readonly Ff8DrawPoint[];
    readonly savePoints: readonly Vec3[];
    readonly finds: readonly Ff8Find[];
}

const isWhole = (values: readonly (number | null)[]): values is number[] => values.every(v => v !== null);
const last = ({ stack }: Pick<Ff8Told, 'stack'>, count: number): number[] | null => {
    const values = stack.slice(-count);
    return values.length === count && isWhole(values) ? values : null;
};

const middleOf = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** Where a thing stands as the field opens. The game takes the height from the ground there, and so does this. */
function standsAt(thing: Ff8Thing, ground: Ff8Field['ground'], story = 0): Vec3 | null {
    const placed = ff8Opening(thing, new Map([[FF8_SAVE.story, story]])).filter(c => c.op === OP.set3 || c.op === OP.set).at(-1);
    if (!placed) return null;
    const [x, y, height] = placed.op === OP.set3 ? placed.stack.slice(-3) : placed.stack.slice(-2);
    if (x === undefined || y === undefined) return null;
    const [a, b, c] = ground[placed.value] ?? [];
    const onIt = a && b && c ? heightAt([a, b, c], x, y) : null;
    return [x, onIt ?? height ?? a?.[1] ?? 0, y];
}

/** The line on the floor a line thing watches, by its middle. */
function lineOf(thing: Ff8Thing): Vec3 | null {
    const values = ff8Opening(thing).filter(c => c.op === OP.setLine).at(-1)?.stack.slice(0 - LINE_VALUES);
    if (values?.length !== LINE_VALUES) return null;
    const [ax = 0, ay = 0, ah = 0, bx = 0, by = 0, bh = 0] = values;
    return middleOf([ax, ah, ay], [bx, bh, by]);
}

/** Which way out onto the World Map: its number, what the party rides from there, and a road or rail it follows. One by train starts from where the train does. */
function worldLanding(stack: Ff8Told['stack']): number | null {
    const [landing = null, ride = null] = stack.slice(-3);
    return landing !== null && ride !== null && ride < FIRST_TRAIN ? landing : null;
}

const ASKS_FOR: readonly number[] = [OP.ask, OP.askAndStart, OP.askAndWait];
const CHOOSES: readonly number[] = [OP.choose, OP.chooseIn];
const SAYS: readonly number[] = [OP.say, OP.sayAndWait, OP.sayAlong];
/** A line asks somebody to climb, say, and that one asks for the leaving. */
const MOST_ASKED = 2;
/** People who talk, or a story that moves on with no choice given: the player is taken along then, and it's no way out. A ladder says one thing at most. */
const isScene = (told: readonly Ff8Told[]): boolean =>
    told.filter(t => SAYS.includes(t.op)).length > 1 || (told.flatMap(putInto(FF8_SAVE.story)).length > 0 && !told.some(t => CHOOSES.includes(t.op)));
/** What scripts ask of others, and they of more. */
function askedBy(told: readonly Ff8Told[], things: readonly Ff8Thing[], more = MOST_ASKED): Ff8Told[] {
    if (more === 0) return [];
    return told.filter(t => ASKS_FOR.includes(t.op)).flatMap(({ stack }) => {
        const number = stack.at(-1) ?? -1;
        const asked = scanFf8Script(things.flatMap(({ first, scripts }) => scripts[number - first] ?? []));
        return [...asked, ...askedBy(asked, things, more - 1)];
    });
}

/** Where scripts lead. Those that lead to several places do so by the time of the story, and the first is taken. */
function leadsTo(all: readonly Ff8Told[]): number | null | undefined {
    for (const told of all) {
        if (told.op === OP.worldJump) return worldLanding(told.stack);
        const depth = GOES.get(told.op);
        const field = depth === undefined ? undefined : told.stack.at(0 - depth);
        if (field !== undefined && field !== null) return field;
    }
    return undefined;
}

interface Way {
    readonly code: readonly Ff8Instruction[];
    readonly told: readonly Ff8Told[];
}
/** By way of others: a line that has somebody climb. */
const lineWays = (thing: Ff8Thing, things: readonly Ff8Thing[]): Way[] =>
    thing.scripts.slice(2).map(code => { const own = scanFf8Script(code); return { code, told: [...own, ...askedBy(own, things)] }; }).filter(({ told }) => !isScene(told));
/** A door, a hatch or a lift that is used: it takes the controls, says nothing and leads away. What leads away without taking them begins a scene. */
const doorWays = ({ scripts }: Ff8Thing): Way[] =>
    scripts.slice(2, USED_BY_THE_PLAYER).map(code => ({ code, told: scanFf8Script(code) })).filter(({ told }) => told.some(t => t.op === OP.takeControls) && !told.some(t => SAYS.includes(t.op)) && !isScene(told));
/** The lines of a script that lead away, or have somebody else do it. */
function leavingLines(code: readonly Ff8Instruction[], things: readonly Ff8Thing[]): number[] {
    return code.flatMap(({ op }, i) => {
        if (op === OP.worldJump || GOES.has(op)) return [i];
        return ASKS_FOR.includes(op) && leadsTo(askedBy(scanFf8Script(code.slice(0, i + 1)).slice(-1), things)) !== undefined ? [i] : [];
    });
}

const goesTo = (field: number | null): Pick<Ff8Exit, 'toField' | 'landing'> => (field === null || ff8IsWorldField(field) ? { toField: null, landing: field } : { toField: field, landing: null });

function exitsOf({ gateways, ground }: Ff8Field, things: readonly Ff8Thing[]): Ff8Exit[] {
    const lines = things.filter(t => t.kind === 'line');
    const exit = (thing: Ff8Thing, at: Vec3 | null, ways: readonly Way[]): Ff8Exit[] => {
        const field = leadsTo(ways.flatMap(w => w.told));
        if (at === null || field === undefined) return [];
        const opens = ff8OpensWith(ways.map(({ code }) => ({ code, targets: leavingLines(code, things) })), KEPT_VARIABLES);
        return [{ key: `${thing.kind}_${thing.index}`, at, ...goesTo(field), ...(opens.length === 0 ? {} : { opens }) }];
    };
    const walked = [
        ...gateways.map(({ slot, line: [a, b], toField }): Ff8Exit => ({ key: `${slot}`, at: middleOf(a, b), ...goesTo(toField) })),
        ...lines.flatMap(t => exit(t, lineOf(t), t.scripts.slice(2).map(code => ({ code, told: scanFf8Script(code) })))),
    ];
    /* the rest only where nothing the player walks over leads */
    const others = [
        ...lines.flatMap(t => exit(t, lineOf(t), lineWays(t, things))),
        ...things.filter(t => t.kind === 'other').flatMap(t => exit(t, standsAt(t, ground), doorWays(t))),
    ];
    const led = new Set(walked.map(e => e.toField));
    return [...walked, ...others.filter(e => !led.has(e.toField))].filter(e => e.toField === null || e.toField >= FF8_FIRST_PLACE);
}

function drawPointsOf(thing: Ff8Thing, ground: Ff8Field['ground']): Ff8DrawPoint[] {
    const opening = ff8Opening(thing);
    const number = opening.find(c => c.op === OP.setDrawPointId)?.stack.at(-1);
    const at = standsAt(thing, ground);
    return number === undefined || at === null ? [] : [{ number, at, isHidden: opening.find(c => c.op === OP.setDrawPoint)?.stack.at(-1) === 0 }];
}

/** A thing's one item, given once: the script that gives it also sets a bit that is kept. */
function findsOf(thing: Ff8Thing, ground: Ff8Field['ground']): Ff8Find[] {
    const at = thing.kind === 'line' ? lineOf(thing) : standsAt(thing, ground);
    if (at === null) return [];
    return thing.scripts.slice(2).flatMap((code, i) => {
        const told = scanFf8Script(code);
        const given = told.filter(t => t.op === OP.addItem).map(t => last(t, 2));
        const marks = told.flatMap(t => (t.marks !== undefined && t.marks < 8 * KEPT_VARIABLES ? [t.marks] : []));
        const [[count = 0, item = 0] = [], mark] = [given[0] ?? [], marks[0]];
        return given.length === 1 && marks.length === 1 && mark !== undefined && count > 0 && item > 0 ? [{ key: `${thing.kind}_${thing.index}_${i}`, at, item, mark }] : [];
    });
}

function fightsOf(thing: Ff8Thing, ground: Ff8Field['ground']): Ff8SetFight[] {
    const fights = ff8ScriptedFights(thing.scripts.flatMap(scanFf8Script));
    if (fights.length === 0) return [];
    const at = thing.kind === 'line' ? lineOf(thing) : standsAt(thing, ground);
    return fights.map(fight => ({ fight, at }));
}

function countersOf(thing: Ff8Thing, ground: Ff8Field['ground']): Ff8Counter[] {
    const opened = thing.scripts.flatMap(scanFf8Script).flatMap(t => { const shop = t.op === OP.openShop ? t.stack.at(-1) : null; return shop === null || shop === undefined ? [] : [shop]; });
    if (opened.length === 0) return [];
    return [{ key: `${thing.kind}_${thing.index}`, at: thing.kind === 'line' ? lineOf(thing) : standsAt(thing, ground), shops: [...new Set(opened)] }];
}

/** Where it is at this count of the story. */
export const ff8StandsAt = ({ at, moves = [] }: Pick<Ff8Spot, 'at' | 'moves'>, story: number): Vec3 => moves.filter(m => m.from <= story).at(-1)?.at ?? at;
const ASKS: readonly number[] = [OP.pushWord, OP.pushSignedWord];
/** The counts a thing's opening asks about, and the one after each: only there can it open another way. */
export const ff8CountsAsked = (thing: Ff8Thing): number[] => {
    const asked = thing.scripts.slice(0, 2).flatMap(code => code.flatMap(({ op, value }, i) => { const next = code[i + 1]; return ASKS.includes(op) && value === FF8_SAVE.story && next?.op === OP.push ? [next.value, next.value + 1] : []; }));
    return [...new Set(asked)].sort((a, b) => a - b);
};
/** Each place it stands in, and from which count; one that is away on a new game begins with the first it comes to. */
function placesOf(thing: Ff8Thing, ground: Ff8Field['ground']): { from: number; at: Vec3 }[] {
    const places: { from: number; at: Vec3 }[] = [];
    for (const from of new Set([0, ...ff8CountsAsked(thing)])) {
        const at = standsAt(thing, ground, from);
        if (at !== null && at.join() !== places.at(-1)?.at.join()) places.push({ from, at });
    }
    return places;
}

const putInto = (variable: number) => ({ op, value, stack }: Ff8Told): number[] => {
    const put = op === OP.popByte || op === OP.popWord || op === OP.popLong ? stack.at(-1) : null;
    return value === variable && put !== null && put !== undefined ? [put] : [];
};
/** What is done by itself as a field opens is no spot to go to, so only what somebody sets off counts. */
function spotsOf(thing: Ff8Thing, ground: Ff8Field['ground']): Ff8Spot[] {
    const told = thing.scripts.slice(2).flatMap(scanFf8Script);
    const once = (numbers: readonly number[]): number[] => [...new Set(numbers)];
    const spot = {
        marks: once(told.flatMap(t => (t.marks === undefined ? [] : [t.marks]))),
        counts: once(told.flatMap(putInto(FF8_SAVE.story))),
        players: once(told.flatMap(t => { const who = t.op === OP.cardGame ? t.stack.at(0 - CARD_GAME_VALUES) : null; return who === null || who === undefined ? [] : [who]; })),
    };
    if (spot.marks.length + spot.counts.length + spot.players.length === 0) return [];
    const line = thing.kind === 'line' ? lineOf(thing) : null;
    const [first, ...moves] = line === null ? placesOf(thing, ground) : [{ from: 0, at: line }];
    return first === undefined ? [] : [{ key: `${thing.kind}_${thing.index}`, at: first.at, ...(moves.length === 0 ? {} : { moves }), ...spot }];
}

export function ff8Finds(field: Ff8Field, things: readonly Ff8Thing[]): Ff8Finds {
    const others = things.filter(t => t.kind === 'other');
    const finds = things.filter(t => t.kind === 'other' || t.kind === 'line').flatMap(t => findsOf(t, field.ground));
    const allows = (thing: Ff8Thing): boolean => thing.scripts.slice(2).flatMap(scanFf8Script).some(t => t.op === OP.saveEnable && t.stack.at(-1) === 1);
    return {
        spots: things.flatMap(t => spotsOf(t, field.ground)),
        counters: things.flatMap(t => countersOf(t, field.ground)),
        fights: things.flatMap(t => fightsOf(t, field.ground)),
        exits: exitsOf(field, things),
        drawPoints: others.flatMap(t => drawPointsOf(t, field.ground)),
        savePoints: things.filter(allows).flatMap(t => { const at = t.kind === 'line' ? lineOf(t) : standsAt(t, field.ground); return at === null ? [] : [at]; }),
        /* one thing may be had from either of two spots */
        finds: finds.filter((f, i) => finds.findIndex(g => g.mark === f.mark) === i),
    };
}
