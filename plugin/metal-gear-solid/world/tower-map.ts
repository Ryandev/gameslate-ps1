import { guard, type AssetOutput, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { MGS_FLIGHT } from '../places.js';
import type { MgsDrawn, MgsFaces, MgsTile } from './faces.js';

/*
 * The flights of a tower's stairs lie over one another, so a part of the Map's list holds many and shows one: each flight
 * is a cell of the floor, drawn while he is on it, and the lowest of them while he is on none.
 */
export const mgsFlightCell = (flight: number): string => `flight_${flight}`;
const isOn = (first: number, last = first): Condition => ({ counter: MGS_FLIGHT, gte: first, lte: last });

export function mgsFlightsDrawn(flights: readonly number[]): Record<string, Condition> {
    const [lowest, highest] = [flights[0] ?? 0, flights[flights.length - 1] ?? 0];
    return Object.fromEntries(flights.map(flight => [mgsFlightCell(flight), flight === lowest ? { any: [isOn(flight), { not: isOn(lowest, highest) }] } : isOn(flight)]));
}

/** A pin on one flight of several is there while that flight is the one shown. */
export function mgsOnFlight(pin: MapLandmark, flight: number, flights: readonly number[]): MapLandmark {
    const shown = mgsFlightsDrawn(flights)[mgsFlightCell(flight)];
    guard(shown !== undefined, 'a flight of this part');
    const isAway: Condition = { not: shown };
    return { ...pin, cell: mgsFlightCell(flight), hiddenWhen: pin.hiddenWhen ? { any: [pin.hiddenWhen, isAway] } : isAway };
}

const joined = (lists: readonly ArrayLike<number>[]): number[] => lists.flatMap(list => Array.from(list));

/** The faces of several flights as one floor's, each in its own cell. */
export function mgsStacked(flights: readonly MgsDrawn[]): MgsDrawn {
    const tiles: MgsTile[] = [];
    const parts = flights.map(({ faces }, square) => {
        const first = tiles.length;
        for (const tile of faces.tiles) tiles.push(tile);
        return { faces, tile: Array.from(faces.tile, own => own + first), square: new Array<number>(faces.count).fill(square) };
    });
    const faces: MgsFaces = {
        count: parts.reduce((all, part) => all + part.faces.count, 0),
        at: Float32Array.from(joined(parts.map(part => part.faces.at))),
        uv: Float32Array.from(joined(parts.map(part => part.faces.uv))),
        tile: Uint16Array.from(joined(parts.map(part => part.tile))),
        square: Uint16Array.from(joined(parts.map(part => part.square))),
        tiles,
    };
    return { faces, picture: name => flights.map(flight => flight.picture(name)).find(picture => picture !== null) ?? null };
}

type Drawing = Extract<AssetOutput, { kind: 'floorplan' }>['drawing'];
/** The line drawings of several flights as one, each path in its flight's cell. */
export const mgsStackedLines = (flights: readonly { readonly cell: string; readonly drawing: Drawing }[], frame: Pick<Drawing, 'width' | 'height'>): Drawing => ({
    ...frame,
    layers: flights.flatMap(({ cell, drawing }) => drawing.layers.map(layer => ({ ...layer, cells: layer.paths.map(() => cell) }))),
});
