import { heightAt } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';
import type { Ff8Field } from './field-file.js';
import { FF8_FIRST_PLACE, ff8IsWorldField } from './places.js';
import { ff8Opening, scanFf8Script, type Ff8Told } from './script-run.js';
import { OP, type Ff8Thing } from './script.js';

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
/** Two corners of three numbers. */
const LINE_VALUES = 6;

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
export interface Ff8Finds {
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
function standsAt(thing: Ff8Thing, ground: Ff8Field['ground']): Vec3 | null {
    const placed = ff8Opening(thing).filter(c => c.op === OP.set3 || c.op === OP.set).at(-1);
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

/** Where a line leads. One that leads to several places does so by the time of the story, and the first is taken. */
function leadsTo(thing: Ff8Thing): number | null | undefined {
    for (const told of thing.scripts.slice(2).flatMap(scanFf8Script)) {
        if (told.op === OP.worldJump) return worldLanding(told.stack);
        const depth = GOES.get(told.op);
        const field = depth === undefined ? undefined : told.stack.at(0 - depth);
        if (field !== undefined && field !== null) return field;
    }
    return undefined;
}

const goesTo = (field: number | null): Pick<Ff8Exit, 'toField' | 'landing'> => (field === null || ff8IsWorldField(field) ? { toField: null, landing: field } : { toField: field, landing: null });

function exitsOf({ gateways }: Ff8Field, things: readonly Ff8Thing[]): Ff8Exit[] {
    const walked = gateways.map(({ slot, line: [a, b], toField }): Ff8Exit => ({ key: `${slot}`, at: middleOf(a, b), ...goesTo(toField) }));
    const told = things.filter(t => t.kind === 'line').flatMap((thing): Ff8Exit[] => {
        const [at, field] = [lineOf(thing), leadsTo(thing)];
        return at === null || field === undefined ? [] : [{ key: `line_${thing.index}`, at, ...goesTo(field) }];
    });
    return [...walked, ...told].filter(e => e.toField === null || e.toField >= FF8_FIRST_PLACE);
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

export function ff8Finds(field: Ff8Field, things: readonly Ff8Thing[]): Ff8Finds {
    const others = things.filter(t => t.kind === 'other');
    const finds = things.filter(t => t.kind === 'other' || t.kind === 'line').flatMap(t => findsOf(t, field.ground));
    const allows = (thing: Ff8Thing): boolean => thing.scripts.slice(2).flatMap(scanFf8Script).some(t => t.op === OP.saveEnable && t.stack.at(-1) === 1);
    return {
        counters: things.flatMap(t => countersOf(t, field.ground)),
        fights: things.flatMap(t => fightsOf(t, field.ground)),
        exits: exitsOf(field, things),
        drawPoints: others.flatMap(t => drawPointsOf(t, field.ground)),
        savePoints: things.filter(allows).flatMap(t => { const at = t.kind === 'line' ? lineOf(t) : standsAt(t, field.ground); return at === null ? [] : [at]; }),
        /* one thing may be had from either of two spots */
        finds: finds.filter((f, i) => finds.findIndex(g => g.mark === f.mark) === i),
    };
}
