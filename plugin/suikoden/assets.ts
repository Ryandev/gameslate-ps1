import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc } from '../psx-iso.js';
import { tilePictureOutput } from '../tile-map.js';
import { SUIKODEN_BUILD } from './addresses.js';
import type { SuikodenArea } from './area.js';
import { SuikodenDisc } from './disc.js';
import { readSuikodenGround, type Spot } from './ground.js';
import { suikodenFloor, suikodenLayerId, suikodenWorldFloor, type SuikodenFloor } from './map.js';
import { paintSuikodenScreen } from './paint.js';
import { SUIKODEN_PLACES, SUIKODEN_WORLDS, SUIKODEN_ZONES, type SuikodenPlace, type SuikodenWorldPart } from './places.js';
import { readSuikodenEvents, thingsAway, waysOf } from './script.js';
import { suikodenMarksBefore } from './story.js';
import { doorsOf, spotsOf, treasuresOf } from './ways.js';

/*
 * What the player's disc gives: every place's screens and the World Map's parts, as the game draws them. Each place
 * is a part of its own, so one that can't be read fails alone, with its reason; the pictures come after every outline.
 */
const SERIAL = /^SL(?:US-00292|ES-\d{5}|PS-\d{5}|PM-\d{5})\./;
const PICTURE = 'picture-';
const HYSTERESIS_MS = 250;

interface FloorOnDisc extends SuikodenFloor {
    readonly file: string;
    readonly screen: number;
}

/** A place's screens as they are when the player first comes, with what happens on each. */
function screensOf(area: SuikodenArea, place: SuikodenPlace) {
    const always = suikodenMarksBefore(place.id);
    return area.screens().map(screen => {
        const events = readSuikodenEvents(area, screen.number);
        screen.section.takeAway(thingsAway(events, always));
        return { ...screen, events };
    });
}

function floorsOf(disc: SuikodenDisc, place: SuikodenPlace): FloorOnDisc[] {
    return place.files.flatMap(file => {
        const area = disc.area(file);
        const screens = screensOf(area, place);
        const arrivals = new Map<number, Spot[]>();
        const arrive = (screen: number, spot: Spot): void => void arrivals.set(screen, [...(arrivals.get(screen) ?? []), spot]);
        for (const { events } of screens) for (const event of events) for (const way of waysOf(event)) if (way.to === 'screen' && way.area === null) arrive(way.screen, way);
        for (const [zone, files] of SUIKODEN_ZONES.entries()) for (const point of files.includes(file) ? disc.worldPoints(zone) : []) if (files[point.area] === file) arrive(point.screen, point.arrives);
        return screens.map(({ number, section, events }) => {
            const ground = readSuikodenGround(section, [...(arrivals.get(number) ?? []), ...spotsOf(events)]);
            return { ...suikodenFloor({ place, file, screen: number, ground, doors: doorsOf(events, number, ground), treasures: treasuresOf(events) }), file, screen: number };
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
function buildPlace(disc: SuikodenDisc, place: SuikodenPlace, isPicture: boolean): AssetOutput[] {
    const floors = floorsOf(disc, place);
    const shapes = isPicture
        ? place.files.flatMap(file => {
            const area = disc.area(file);
            return screensOf(area, place).map(screen => tilePictureOutput(suikodenLayerId(file, screen.number), paintSuikodenScreen(area, screen)));
        })
        : outlinesOf(floors);
    return [...shapes, locationOf(place.id, place.name, floors)];
}

function buildWorld(disc: SuikodenDisc, part: SuikodenWorldPart, isPicture: boolean): AssetOutput[] {
    const world = disc.world(part.letter);
    const floor = suikodenWorldFloor(part, world, disc.worldPoints(part.zone));
    return [...(isPicture ? [tilePictureOutput(part.id, world.picture(disc.worldWater))] : outlinesOf([floor])), locationOf(part.id, part.name, [floor])];
}

/** The parts, in the order they are built, each with the line the player reads while it is. */
export function suikodenParts(): AssetDescriptor[] {
    const all = [...SUIKODEN_WORLDS, ...SUIKODEN_PLACES];
    const each = (prefix: string, what: string): AssetDescriptor[] => all.map(({ id, name }) => ({ id: `${prefix}${id}`, label: `${name}: ${what}`, locations: [id] }));
    return [...each('', 'map'), ...each(PICTURE, 'picture')];
}

export function buildSuikodenPart(id: string, disc: SuikodenDisc): AssetOutput[] {
    const isPicture = id.startsWith(PICTURE);
    const wanted = isPicture ? id.slice(PICTURE.length) : id;
    const [world, place] = [SUIKODEN_WORLDS.find(w => w.id === wanted), SUIKODEN_PLACES.find(p => p.id === wanted)];
    if (world) return buildWorld(disc, world, isPicture);
    guard(place !== undefined, () => `unknown Suikoden part "${id}"`);
    return buildPlace(disc, place, isPicture);
}

/** Why there is nothing to build: another release's disc, or none. */
function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs
        .filter(f => !isCoreInput(f.name))
        .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
        .find(f => f.id !== null && SERIAL.test(f.id));
    const note = other
        ? `${other.name} is Suikoden ${other.id}, which isn’t supported: only the first US release (${SUIKODEN_BUILD}) is.`
        : 'No Suikoden disc found: choose the .bin, .img or .iso file of your US disc.';
    return { assets: [], notes: [note] };
}

let last: { readonly key: string; readonly disc: SuikodenDisc } | null = null;
function readDisc(inputs: readonly InputFile[]): SuikodenDisc | null {
    const files = inputs.filter(f => !isCoreInput(f.name));
    const key = files.map(f => `${f.name} ${f.size}`).join('\n');
    if (last?.key === key) return last.disc;
    const disc = files.map(file => openPsxDisc(file)).find(d => d?.buildId === SUIKODEN_BUILD);
    if (!disc) return null;
    last = { key, disc: new SuikodenDisc(disc) };
    return last.disc;
}

export const suikodenAssets: AssetExtractor = {
    listAssets(inputs): AssetList {
        return readDisc(inputs) === null ? nothingFrom(inputs) : { assets: suikodenParts(), notes: [] };
    },
    buildAsset(id, inputs): AssetOutput[] {
        const disc = readDisc(inputs);
        guardNotNull(disc, 'no Suikoden disc in the chosen files');
        return buildSuikodenPart(id, disc);
    },
};
