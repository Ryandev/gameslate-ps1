import { guardNotNull } from '@mabelguide/sdk';
import { MGS_TOWER } from '../places.js';
import type { MgsCollision, MgsSpot } from './collision.js';
import { mgsNumber, mgsThing, type MgsPlace } from './place.js';
import { mgsOption, type MgsFound } from './walk.js';

const STAIRS = 0x5fd9;

export interface MgsTower {
    /** The names of its three parts, from the lowest. */
    readonly parts: readonly number[];
    /** For each part its flights, by model. */
    readonly flights: readonly (readonly number[])[];
}

export function mgsTower(place: Pick<MgsPlace, 'things'>): MgsTower | null {
    const stairs = place.things.find(found => mgsThing(found) === STAIRS);
    if (!stairs) return null;
    const numbers = (letter: string): number[] => (mgsOption(stairs.step, letter) ?? []).flatMap(v => mgsNumber(v) ?? []);
    const [parts, models, order] = [numbers('n'), numbers('o'), numbers('l')];
    return {
        parts,
        flights: parts.map((_, part) => order.slice(part * MGS_TOWER.flights, (part + 1) * MGS_TOWER.flights).map(which => {
            const model = models[which];
            guardNotNull(model, 'a flight of the stairs has no model');
            return model;
        })),
    };
}

/** The same place with everything in a tower counted from the foot of the whole shaft, not of its part. */
export function mgsWholeShaft(place: MgsPlace): MgsPlace {
    const tower = mgsTower(place);
    if (!tower) return place;
    const upOf = (names: readonly number[]): number => Math.max(0, tower.parts.findIndex(name => names.includes(name))) * MGS_TOWER.partMm;
    const things = place.things.map((found): MgsFound => {
        const by = upOf(found.parts);
        return by === 0 ? found : { ...found, step: { ...found.step, options: found.step.options.map(o => (o.letter === 'p' ? { ...o, values: higher(o.values, by) } : o)) } };
    });
    return {
        ...place,
        things,
        parts: place.parts.map(part => ({ ...part, collision: raised(part.collision, upOf([part.name])) })),
        placed: place.placed.map(one => ({ ...one, at: up(one.at, upOf(one.parts)) })),
    };
}
/** A thing's spot, further up: its second number, and all that is worked out from it. */
const higher = (values: MgsFound['step']['values'], by: number): MgsFound['step']['values'] => values.map((value, i) => (i === 1 ? { kind: 'number', value: (mgsNumber(value) ?? 0) + by } : value));
const up = ([x, y, z]: MgsSpot, by: number): MgsSpot => [x, y + by, z];

/** One part's floors, walls and named boxes, moved to where they are in the whole shaft. */
const raised = ({ walls, floors, boxes }: MgsCollision, by: number): MgsCollision => ({
    walls: walls.map(wall => ({ ...wall, from: up(wall.from, by), to: up(wall.to, by) })),
    floors: floors.map(({ corners: [a, b, c, d], isFlat }) => ({ isFlat, corners: [up(a, by), up(b, by), up(c, by), up(d, by)] })),
    boxes: boxes.map(box => ({ ...box, low: up(box.low, by), high: up(box.high, by) })),
});
