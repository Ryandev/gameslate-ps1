import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc } from '../psx-iso.js';
import { tilePictureOutput } from '../tile-map.js';
import { FFIV_BUILD } from './addresses.js';
import { readFfivCartridge, type FfivCartridge } from './cartridge.js';
import { readFfivField, readFfivHappens, type FfivHappens, type FfivSpot } from './field.js';
import { ffivLists, FFIV_LISTS_ASSET } from './lists.js';
import { ffivFloor, ffivWorldFloor, type FfivDrawnFloor, type FfivTarget } from './map.js';
import { FfivPainter } from './paint.js';
import { ffivReachedWhen } from './story.js';
import { FFIV_PLACES, FFIV_WORLD_NAME, FFIV_WORLDS, type FfivPlace } from './places.js';
import { readFfivWorld } from './world.js';

/*
 * What the player's disc gives: every place's floors and the three worlds, as the game draws them. Each place is a part
 * of its own, so one that can't be read fails alone, with its reason; the pictures come after every outline.
 */
const SERIAL = /^SL(?:US-01360|PS-\d{5}|PM-\d{5})\./;
const PICTURE = 'picture-';
const HYSTERESIS_MS = 250;

/** The cartridge, and what the doors of every map say of the others: read once. */
export class FfivMaps {
    private readonly happens = new Map<number, FfivHappens>();
    private known: { readonly waysIn: Map<number, FfivTarget[]>; readonly arrivals: Map<number, FfivSpot[]> } | null = null;

    constructor(readonly cartridge: FfivCartridge) {}

    happensOn(map: number): FfivHappens {
        const known = this.happens.get(map) ?? readFfivHappens(this.cartridge, readFfivField(this.cartridge, map));
        this.happens.set(map, known);
        return known;
    }

    private get doors() {
        if (this.known) return this.known;
        const [waysIn, arrivals] = [new Map<number, FfivTarget[]>(), new Map<number, FfivSpot[]>()];
        const add = (map: number, from: FfivTarget): void => void waysIn.set(map, [...(waysIn.get(map) ?? []), from]);
        for (const { map } of FFIV_PLACES.flatMap(p => p.floors))
            for (const way of this.happensOn(map).ways) {
                if (way.to === 'world') continue;
                add(way.map, { to: 'map', map });
                arrivals.set(way.map, [...(arrivals.get(way.map) ?? []), way.arrives]);
            }
        for (const world of FFIV_WORLDS.keys()) for (const door of readFfivWorld(this.cartridge, world).doors) add(door.map, { to: 'world', world });
        this.known = { waysIn, arrivals };
        return this.known;
    }

    floorsOf(place: FfivPlace): FfivDrawnFloor[] {
        const { waysIn, arrivals } = this.doors;
        return place.floors.map(floor => ffivFloor({ place, floor, field: readFfivField(this.cartridge, floor.map), happens: this.happensOn(floor.map), waysIn }, arrivals.get(floor.map) ?? []));
    }
}

function locationOf(id: string, name: string, floors: readonly FfivDrawnFloor[]): AssetOutput {
    const [first] = floors;
    guardNotNull(first?.layer.viewBox, () => `${name} has no floors`);
    return { kind: 'location', id, location: { name, ...ffivReachedWhen(id), map: { viewBox: first.layer.viewBox, hysteresisMs: HYSTERESIS_MS, layers: floors.map(f => f.layer) } } };
}
const outlinesOf = (floors: readonly FfivDrawnFloor[]): AssetOutput[] => floors.map(({ layer: { id }, drawing }) => ({ kind: 'floorplan', id, drawing }));

/** The place comes again with its pictures, the same: the app looks again only when a part writes one. */
function buildPlace(maps: FfivMaps, place: FfivPlace, isPicture: boolean): AssetOutput[] {
    const floors = maps.floorsOf(place);
    const shapes = isPicture
        ? floors.map(({ layer, frame }, i) => {
            const floor = place.floors[i];
            guardNotNull(floor, 'a floor drawn that the place has not');
            return tilePictureOutput(layer.id, new FfivPainter(maps.cartridge, readFfivField(maps.cartridge, floor.map)).paint(frame));
        })
        : outlinesOf(floors);
    return [...shapes, locationOf(place.id, place.name, floors)];
}

function buildWorld(maps: FfivMaps, number: number, id: string, isPicture: boolean): AssetOutput[] {
    const world = readFfivWorld(maps.cartridge, number);
    const floor = ffivWorldFloor(number, world);
    return [...(isPicture ? [tilePictureOutput(id, world.picture())] : outlinesOf([floor])), locationOf(id, FFIV_WORLD_NAME, [floor])];
}

/** The parts, in the order they are built. They go by number: the list is read before the game is played. */
export function ffivParts(): AssetDescriptor[] {
    const all = [...FFIV_WORLDS, ...FFIV_PLACES];
    const each = (prefix: string, what: string): AssetDescriptor[] => all.map(({ id }, i) => ({ id: `${prefix}${id}`, label: `Place ${i + 1} of ${all.length}: ${what}`, locations: [id] }));
    return [...each('', 'map'), { id: FFIV_LISTS_ASSET, label: 'Chests and spells' }, ...each(PICTURE, 'picture')];
}

export function buildFfivPart(id: string, maps: FfivMaps): AssetOutput[] {
    if (id === FFIV_LISTS_ASSET) return ffivLists(maps);
    const isPicture = id.startsWith(PICTURE);
    const wanted = isPicture ? id.slice(PICTURE.length) : id;
    const world = FFIV_WORLDS.findIndex(w => w.id === wanted);
    if (world >= 0) return buildWorld(maps, world, wanted, isPicture);
    const place = FFIV_PLACES.find(p => p.id === wanted);
    guard(place !== undefined, () => `unknown Final Fantasy IV part "${id}"`);
    return buildPlace(maps, place, isPicture);
}

/** Why there is nothing to build: another release's disc, or none. */
function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs
        .filter(f => !isCoreInput(f.name))
        .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
        .find(f => f.id !== null && SERIAL.test(f.id));
    const note = other
        ? `${other.name} is ${other.id}, which isn’t supported: only the first US release (${FFIV_BUILD}) is.`
        : 'No Final Fantasy IV disc found: choose the .bin, .img or .iso file of the first disc of your US Final Fantasy Chronicles.';
    return { assets: [], notes: [note] };
}

let last: { readonly key: string; readonly maps: FfivMaps } | null = null;
function readDisc(inputs: readonly InputFile[]): FfivMaps | null {
    const files = inputs.filter(f => !isCoreInput(f.name));
    const key = files.map(f => `${f.name} ${f.size}`).join('\n');
    if (last?.key === key) return last.maps;
    const disc = files.map(file => openPsxDisc(file)).find(d => d?.buildId === FFIV_BUILD);
    if (!disc) return null;
    last = { key, maps: new FfivMaps(readFfivCartridge(disc)) };
    return last.maps;
}

export const ffivAssets: AssetExtractor = {
    listAssets(inputs): AssetList {
        const isOurs = inputs.some(f => !isCoreInput(f.name) && openPsxDisc(f)?.buildId === FFIV_BUILD);
        return isOurs ? { assets: ffivParts(), notes: [] } : nothingFrom(inputs);
    },
    buildAsset(id, inputs): AssetOutput[] {
        const maps = readDisc(inputs);
        guardNotNull(maps, 'no Final Fantasy IV disc in the chosen files');
        return buildFfivPart(id, maps);
    },
};
