import { guard, type Condition } from '@mabelguide/sdk';
import type { PsxDisc } from '../../psx-iso.js';
import { mgsCollision, type MgsCollision, type MgsSpot } from './collision.js';
import { mgsModel, mgsModels, type MgsPart } from './model.js';
import { mgsScript, type MgsCommand, type MgsValue } from './script.js';
import { mgsNameCode, mgsStageSectors, readMgsStage, type MgsStageFiles } from './stage-files.js';
import { mgsThere } from './there.js';
import { MGS_COMMAND, mgsOption, mgsWalk, type MgsFound } from './walk.js';

/*
 * A place put together as its script does it: the ground of each of its parts, and what stands on it.
 */
const SCRIPT = mgsNameCode('scenerio');

/** The kinds of thing that only stand there, by the game's own number for each. */
const STANDS = { wall: 0xec77, many: 0xf4c3, breaks: 0x32fc, painted: 0x58f0, weakFloor: 0x9d00, panel: 0xdd95, drum: 0x4be8 } as const;
export const MGS_THING = { ...STANDS, item: 0x8767, door: 0xb997, door2: 0x73f8, camera: 0x6e90, camera2: 0x56cc, gunCamera: 0xa9c5, lift: 0x2abc, liftPanel: 0xe253, mine: 0x3c0c, shutter: 0x03d9, switchboard: 0x169c } as const;

/** A model where the script puts it: moved, and turned by the game's three angles, 4096 a whole turn. */
export interface MgsPlaced {
    readonly model: number;
    readonly at: MgsSpot;
    readonly turn: MgsSpot;
    readonly parts: readonly number[];
}
export interface MgsPlacePart {
    readonly name: number;
    readonly models: readonly number[];
    readonly collision: MgsCollision;
}
/** A place that the story opens more of: from when, and what its parts are until then. */
export interface MgsOpens {
    readonly when: Condition;
    readonly before: readonly MgsPlacePart[];
}
export interface MgsPlace {
    readonly id: string;
    /** As they are in the end. */
    readonly parts: readonly MgsPlacePart[];
    readonly opens?: MgsOpens;
    readonly things: readonly MgsFound[];
    readonly placed: readonly MgsPlaced[];
    readonly model: (name: number) => readonly MgsPart[] | undefined;
    readonly picture: (name: number) => Uint8Array | undefined;
}

/** A plain number of the script; one it has to work out isn't one. */
export function mgsNumber(value: MgsValue | undefined): number | undefined {
    if (value?.kind === 'number' || value?.kind === 'name') return value.value;
    /* a number below zero is written as `0 25000 neg` */
    if (value?.kind !== 'sum') return undefined;
    const [, of, sign] = value.parts;
    return value.parts.length === 3 && of?.kind === 'number' && sign?.kind === 'sign' && sign.sign === 1 ? -of.value : undefined;
}

export function mgsSpots(values: readonly MgsValue[] | undefined): MgsSpot[] {
    const numbers = (values ?? []).map(mgsNumber);
    const spots: MgsSpot[] = [];
    for (let i = 0; i + 2 < numbers.length; i += 3) {
        const [x, y, z] = numbers.slice(i, i + 3);
        if (x !== undefined && y !== undefined && z !== undefined) spots.push([x, y, z]);
    }
    return spots;
}

/** What kind of thing a step puts there. */
export const mgsThing = ({ step }: MgsFound): number | undefined => (step.command === MGS_COMMAND.thing ? mgsNumber(step.values[0]) : undefined);

function placedBy(found: MgsFound): MgsPlaced[] {
    const kind = mgsThing(found);
    if (found.isLater || !Object.values(STANDS).some(stands => stands === kind)) return [];
    const [model] = (mgsOption(found.step, 'm') ?? []).map(mgsNumber);
    if (model === undefined) return [];
    if (kind === STANDS.many) {
        const spots = mgsSpots(mgsOption(found.step, 's'));
        return spots.flatMap((at, i) => (i % 2 === 0 ? [{ model, at, turn: spots[i + 1] ?? [0, 0, 0], parts: found.parts }] : []));
    }
    const [at] = mgsSpots(mgsOption(found.step, 'p'));
    const [turn] = mgsSpots(mgsOption(found.step, 'd'));
    return at ? [{ model, at, turn: turn ?? [0, 0, 0], parts: found.parts }] : [];
}

/** Each thing once, though several branches of the script put it there. */
const once = (all: readonly MgsPlaced[]): MgsPlaced[] => [...new Map(all.map(p => [[p.model, ...p.at, ...p.turn].join(), p])).values()];

function partOf(files: MgsStageFiles, step: MgsCommand): MgsPlacePart | null {
    const name = mgsNumber(step.values[0]);
    const [file, group] = (mgsOption(step, 'h') ?? []).map(mgsNumber);
    const bytes = files.files.find(f => f.kind === 'h' && f.name === file)?.bytes;
    const collision = bytes && mgsCollision(bytes)[group ?? 0];
    if (name === undefined || !collision) return null;
    return { name, collision, models: (mgsOption(step, 'k') ?? []).flatMap(v => mgsNumber(v) ?? []) };
}

/** `map -d` names parts that have one name for all their files. */
function shortParts(files: MgsStageFiles, step: MgsCommand): MgsPlacePart[] {
    const names = (mgsOption(step, 'd') ?? []).flatMap(v => mgsNumber(v) ?? []);
    return names.flatMap((name, i) => {
        const file = names[i + 1];
        const bytes = i % 2 === 0 ? files.files.find(f => f.kind === 'h' && f.name === file)?.bytes : undefined;
        const collision = bytes && mgsCollision(bytes)[0];
        return collision && file !== undefined ? [{ name, collision, models: [file] }] : [];
    });
}

/** The parts the script defines. One said twice is said again for when the story has opened more of it. */
function partsIn(files: MgsStageFiles, things: readonly MgsFound[]): Pick<MgsPlace, 'parts' | 'opens'> {
    const [first, last] = [new Map<number, MgsPlacePart>(), new Map<number, MgsPlacePart>()];
    let when: Condition | undefined;
    for (const { step, tests } of things) {
        const made = step.command === MGS_COMMAND.mapDefine ? [partOf(files, step)] : step.command === MGS_COMMAND.map ? shortParts(files, step) : [];
        for (const part of made) {
            if (!part) continue;
            const from = first.has(part.name) ? mgsThere(tests) : true;
            if (typeof from !== 'boolean') when = from;
            if (!first.has(part.name)) first.set(part.name, part);
            last.set(part.name, part);
        }
    }
    return { parts: [...last.values()], ...(when ? { opens: { when, before: [...first.values()] } } : {}) };
}

export function mgsPlace(files: MgsStageFiles): MgsPlace {
    const script = files.files.find(f => f.kind === 'g' && f.name === SCRIPT);
    guard(script !== undefined, () => `the place ${files.id} has no script`);
    const things = mgsWalk(mgsScript(script.bytes));
    const together = files.files.filter(f => f.kind === 'z').flatMap(f => [...mgsModels(f.bytes)]);
    const models = new Map<number, readonly MgsPart[]>([...together, ...files.files.filter(f => f.kind === 'k').map(f => [f.name, mgsModel(f.bytes)] as const)]);
    const pictures = new Map(files.files.filter(f => f.kind === 'p').map(f => [f.name, f.bytes]));
    return {
        id: files.id,
        ...partsIn(files, things),
        things,
        placed: once(things.flatMap(placedBy)),
        model: name => models.get(name),
        picture: name => pictures.get(name),
    };
}

/** The files every place can use: the player's own models and what is in every one of them. */
const SHARED = 'init';

export function openMgsPlaces(disc: PsxDisc): { readonly ids: readonly string[]; readonly place: (id: string) => MgsPlace } {
    const sectors = mgsStageSectors(disc);
    const filesOf = (id: string): MgsStageFiles => {
        const sector = sectors.get(id);
        guard(sector !== undefined, () => `the disc has no place ${id}`);
        return readMgsStage(disc, id, sector);
    };
    let shared: MgsStageFiles | null = null;
    return {
        ids: [...sectors.keys()],
        place: id => {
            shared ??= filesOf(SHARED);
            const own = filesOf(id);
            return mgsPlace({ id, files: [...shared.files.filter(f => f.kind !== 'g'), ...own.files] });
        },
    };
}
