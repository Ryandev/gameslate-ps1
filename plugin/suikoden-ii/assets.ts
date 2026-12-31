import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc } from '../psx-iso.js';
import type { Spot } from '../suikoden/ground.js';
import type { SuikodenFloor } from '../suikoden/map.js';
import { tilePictureOutput } from '../tile-map.js';
import { SUIKODEN2_BUILD } from './addresses.js';
import type { Suikoden2Area, Suikoden2Ground } from './area.js';
import { Suikoden2Disc } from './disc.js';
import { readSuikoden2Ground } from './ground.js';
import { floorOfHouse, houseOn, shopsOf } from './houses.js';
import { suikoden2Floor, suikoden2LayerId, suikoden2WorldFloor, type Suikoden2Arrival } from './map.js';
import { paintSuikoden2Ground } from './paint.js';
import { suikoden2HasHouses, SUIKODEN2_PLACES, suikoden2PlaceOf, suikoden2RoomName, SUIKODEN2_WORLDS, type Suikoden2Place, type Suikoden2WorldPart } from './places.js';
import { readSuikoden2Events, readSuikoden2Figures, type Suikoden2Event, type Suikoden2Figure } from './script.js';
import { doorsOf, spotsOf, treasuresOf, waysOf, ON_THE_WORLD_MAP, type Suikoden2Door, type Suikoden2Way } from './ways.js';
import { paintSuikoden2World, readSuikoden2World, worldFloor } from './world.js';

/*
 * What the player's disc gives: every place's screens and the World Map's parts, as the game draws them. Each place
 * is a part of its own, so one that can't be read fails alone, with its reason; the pictures come after every outline.
 */
const SERIAL = /^SL(?:US-00958|ES-\d{5}|PS-\d{5}|PM-\d{5})\./;
const PICTURE = 'picture-';
const HYSTERESIS_MS = 250;

interface OnGround {
    readonly ground: Suikoden2Ground;
    readonly screens: { readonly number: number; readonly events: readonly Suikoden2Event[]; readonly figures: readonly Suikoden2Figure[] }[];
}
/** A place's grounds, each with the screens that are on it. */
function groundsOf(area: Suikoden2Area): OnGround[] {
    const found = new Map<number, OnGround>();
    for (const screen of area.screens()) {
        const { ground, number } = screen;
        const known = found.get(ground.at) ?? { ground, screens: [] };
        known.screens.push({ number, events: readSuikoden2Events(area, screen), figures: readSuikoden2Figures(area, screen) });
        found.set(ground.at, known);
    }
    return [...found.values()];
}
const oneOfEach = <T>(all: readonly T[], keyOf: (one: T) => string): T[] => [...new Map([...all].reverse().map(one => [keyOf(one), one] as const)).values()].reverse();

/** Which house a spot is in, on a ground of many. */
function houseAt({ ground, screens }: OnGround, spot: Spot): string | null {
    const floor = floorOfHouse(ground, screens.flatMap(s => s.events), spot);
    return floor && houseOn(floor, screens.flatMap(({ events, figures }) => shopsOf(events, figures)));
}

/** What a door comes to: the floor, and of many houses on it which. A place's later form can share the first one's houses, so another file is read when a door leads there. */
function arrivalsOn(disc: Suikoden2Disc, read: Map<string, OnGround[]>): (file: string, way: Suikoden2Way) => Suikoden2Arrival | undefined {
    const groundsIn = (file: string): OnGround[] => {
        const known = read.get(file) ?? groundsOf(disc.area(file));
        read.set(file, known);
        return known;
    };
    return (file, { screen, x, y }) => {
        const on = groundsIn(file).find(({ screens }) => screens.some(s => s.number === (screen ?? 0)));
        const [place, first] = [suikoden2PlaceOf(file), on?.screens[0]];
        if (!on || !first || !place) return undefined;
        if (screen === null || !suikoden2HasHouses(suikoden2RoomName(place, file, first.number))) return { floor: first.number, house: null };
        return { floor: first.number, house: houseAt(on, { x, y }) };
    };
}

function floorsOf(disc: Suikoden2Disc, place: Suikoden2Place): SuikodenFloor[] {
    const all = place.files.map(file => ({ file, grounds: groundsOf(disc.area(file)) }));
    const comesTo = arrivalsOn(disc, new Map(all.map(({ file, grounds }) => [file, grounds])));
    return all.flatMap(({ file, grounds }) => {
        const arrivals = grounds.flatMap(({ screens }) => screens.flatMap(({ events }) => events.flatMap(event => waysOf(event)))).filter(way => way.place === null);
        return grounds.map(on => {
            const { ground, screens } = on;
            const numbers = screens.map(s => s.number);
            const [first, ...others] = numbers;
            guardNotNull(first, () => `${file}: a ground with no screen`);
            const houseOf = (door: Suikoden2Door): string | null => (suikoden2HasHouses(suikoden2RoomName(place, file, first)) ? houseAt(on, door.at) : null);
            const size = { width: ground.width * 2, height: ground.height * 2 };
            const starts: Spot[] = [...arrivals.filter(way => way.screen !== null && numbers.includes(way.screen)), ...screens.flatMap(({ events }) => spotsOf(events, size))];
            const floor = readSuikoden2Ground(ground, starts);
            const doors = oneOfEach(screens.flatMap(({ number, events }) => doorsOf(events, number, floor)), ({ at }) => `${at.x} ${at.y}`);
            const treasures = oneOfEach(screens.flatMap(({ events, figures }) => treasuresOf(events, figures)), ({ mark }) => `${mark.isTaken} ${mark.index} ${mark.mask}`);
            return suikoden2Floor({ place, file, screens: [first, ...others], ground: floor, doors: oneOfEach(doors, d => String(d.event)), treasures, comesTo, houseOf }, disc.names);
        });
    });
}

function locationOf(id: string, name: string, floors: readonly SuikodenFloor[]): AssetOutput {
    const [first] = floors;
    guardNotNull(first?.layer.viewBox, () => `${name} has no screens`);
    return { kind: 'location', id, location: { name, map: { viewBox: first.layer.viewBox, hysteresisMs: HYSTERESIS_MS, layers: floors.map(f => f.layer) } } };
}
const outlinesOf = (floors: readonly SuikodenFloor[]): AssetOutput[] => floors.map(({ layer: { id }, drawing }) => ({ kind: 'floorplan', id, drawing }));

/** The place comes again with its pictures, the same: the app looks again only when a part writes one. */
function buildPlace(disc: Suikoden2Disc, place: Suikoden2Place, isPicture: boolean): AssetOutput[] {
    const floors = floorsOf(disc, place);
    const shapes = isPicture
        ? place.files.flatMap(file => groundsOf(disc.area(file)).map(({ ground, screens }) => tilePictureOutput(suikoden2LayerId(file, screens[0]?.number ?? 0), paintSuikoden2Ground(ground))))
        : outlinesOf(floors);
    return [...shapes, locationOf(place.id, place.name, floors)];
}

function buildWorld(disc: Suikoden2Disc, part: Suikoden2WorldPart, isPicture: boolean): AssetOutput[] {
    const area = disc.area(`W${part.letter}`);
    const world = readSuikoden2World(area);
    const events = area.screens().flatMap(screen => readSuikoden2Events(area, screen));
    const ground = worldFloor(world, spotsOf(events, world));
    const floor = suikoden2WorldFloor(part, ground, doorsOf(events, 0, ground, ON_THE_WORLD_MAP));
    return [...(isPicture ? [tilePictureOutput(part.id, paintSuikoden2World(world))] : outlinesOf([floor])), locationOf(part.id, part.name, [floor])];
}

/** The parts, in the order they are built, each with the line the player reads while it is. */
export function suikoden2Parts(): AssetDescriptor[] {
    const all = [...SUIKODEN2_WORLDS, ...SUIKODEN2_PLACES];
    const each = (prefix: string, what: string): AssetDescriptor[] => all.map(({ id, name }) => ({ id: `${prefix}${id}`, label: `${name}: ${what}`, locations: [id] }));
    return [...each('', 'map'), ...each(PICTURE, 'picture')];
}

export function buildSuikoden2Part(id: string, disc: Suikoden2Disc): AssetOutput[] {
    const isPicture = id.startsWith(PICTURE);
    const wanted = isPicture ? id.slice(PICTURE.length) : id;
    const [world, place] = [SUIKODEN2_WORLDS.find(w => w.id === wanted), SUIKODEN2_PLACES.find(p => p.id === wanted)];
    if (world) return buildWorld(disc, world, isPicture);
    guard(place !== undefined, () => `unknown Suikoden II part "${id}"`);
    return buildPlace(disc, place, isPicture);
}

/** Why there is nothing to build: another release's disc, or none. */
function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs.filter(f => !isCoreInput(f.name)).map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null })).find(f => f.id !== null && SERIAL.test(f.id));
    const note = other
        ? `${other.name} is ${other.id}, which isn’t supported: only the US release of Suikoden II (${SUIKODEN2_BUILD}) is.`
        : 'No Suikoden II disc found: choose the .bin, .img or .iso file of your US disc.';
    return { assets: [], notes: [note] };
}

let last: { readonly key: string; readonly disc: Suikoden2Disc } | null = null;
function readDisc(inputs: readonly InputFile[]): Suikoden2Disc | null {
    const files = inputs.filter(f => !isCoreInput(f.name));
    const key = files.map(f => `${f.name} ${f.size}`).join('\n');
    if (last?.key === key) return last.disc;
    const disc = files.map(file => openPsxDisc(file)).find(d => d?.buildId === SUIKODEN2_BUILD);
    if (!disc) return null;
    last = { key, disc: new Suikoden2Disc(disc) };
    return last.disc;
}

export const suikoden2Assets: AssetExtractor = {
    listAssets(inputs): AssetList {
        return readDisc(inputs) === null ? nothingFrom(inputs) : { assets: suikoden2Parts(), notes: [] };
    },
    buildAsset(id, inputs): AssetOutput[] {
        const disc = readDisc(inputs);
        guardNotNull(disc, 'no Suikoden II disc in the chosen files');
        return buildSuikoden2Part(id, disc);
    },
};
