import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc } from '../psx-iso.js';
import { BOF4_BUILD } from './addresses.js';
import { Bof4Disc, type Bof4Map } from './disc.js';
import { readBof4Ground } from './ground.js';
import { bof4Layer, bof4Picture, type Bof4Drawn, type Bof4Level } from './map.js';
import { BOF4_LEFT_OUT, bof4IdOf, BOF4_PLACES, type Bof4Place } from './places.js';
import type { Bof4Exit, Bof4Spot } from './program.js';

/*
 * What the player's disc gives: every section of a place's maps, floor by floor. Each place is a part of its own, and
 * each map's pictures another, so that none takes long and one that can't be read fails alone.
 */
const SERIAL = /^SL(?:US-01324|ES-\d{5}|PS-\d{5}|PM-\d{5})\./;
const PICTURE = 'picture-';
const HYSTERESIS_MS = 250;

/** Where one comes in, for each section of the place that a way out of it leads to. */
function arrivalsIn(disc: Bof4Disc, { files }: Bof4Place): Map<string, Bof4Spot[]> {
    const arrivals = new Map<string, Bof4Spot[]>();
    const ids = new Map(files.map(file => [bof4IdOf(file), file]));
    const add = ({ map, section, arrives }: Bof4Exit): void => {
        const file = ids.get(map);
        if (file === undefined || arrives === null) return;
        const key = `${file}:${section}`;
        arrivals.set(key, [...(arrivals.get(key) ?? []), arrives]);
    };
    for (const file of files) for (const [first] of sectionsOf(disc.map(file))) disc.map(file).exits(first.number).forEach(add);
    return arrivals;
}

type Section = [first: ReturnType<Bof4Map['block']['floor']>, ...rest: ReturnType<Bof4Map['block']['floor']>[]];
const sectionsOf = (map: Bof4Map): Section[] =>
    map.block.sections().flatMap(([first, ...rest]): Section[] => (first && !BOF4_LEFT_OUT.has(`${map.file}:${first.number}`) ? [[first, ...rest]] : []));

/** What a room is called: the game names only its places, so a place's rooms are counted. */
function nameOf(place: Bof4Place, part: number, level: number, isInside: boolean): string {
    const name = part === 0 ? place.name : `${place.name}, ${isInside ? 'inside' : 'part'} ${part + 1}`;
    return level === 0 ? name : `${name}, floor ${level + 1}`;
}

function levelsOf(disc: Bof4Disc, place: Bof4Place): Bof4Level[] {
    const arrivals = arrivalsIn(disc, place);
    let part = 0;
    return place.files.flatMap(file => {
        const map = disc.map(file);
        return sectionsOf(map).flatMap(section => {
            const [{ number }] = section;
            const exits = map.exits(number);
            const starts = [...(arrivals.get(`${file}:${number}`) ?? []), ...exits.flatMap(e => e.cells)];
            const walked = readBof4Ground(map.block, section, starts).filter(({ walked }) => walked.includes(1));
            const at = part++;
            return walked.map((ground, level): Bof4Level => ({
                place, file, map: map.id, section: number, level, name: nameOf(place, at, level, file.startsWith('S')), ground, exits,
                floors: section.filter(f => f.cells === ground.floor.cells).map(f => f.number),
            }));
        });
    });
}

/** A place's floors, kept for the pictures that come one map after another. */
let kept: { readonly disc: Bof4Disc; readonly place: Bof4Place; readonly levels: readonly Bof4Level[]; readonly drawn: readonly Bof4Drawn[] } | null = null;
function drawnOf(disc: Bof4Disc, place: Bof4Place): { levels: readonly Bof4Level[]; drawn: readonly Bof4Drawn[] } {
    if (kept?.disc === disc && kept.place === place) return kept;
    const levels = levelsOf(disc, place);
    kept = { disc, place, levels, drawn: levels.map(bof4Layer) };
    return kept;
}

function buildPlace(disc: Bof4Disc, place: Bof4Place, picturesOf: string | null): AssetOutput[] {
    const { levels, drawn } = drawnOf(disc, place);
    const viewBox = drawn[0]?.layer.viewBox;
    guardNotNull(viewBox, () => `${place.name} has no ground`);
    const shapes = picturesOf === null
        ? drawn.map(({ layer: { id }, drawing }): AssetOutput => ({ kind: 'floorplan', id, drawing }))
        : levels.filter(l => l.file === picturesOf).map(level => {
            const map = disc.map(picturesOf);
            const section = sectionsOf(map).find(([{ number }]) => number === level.section);
            guardNotNull(section, () => `${picturesOf} has no section ${level.section}`);
            return bof4Picture(level, map.block, map.vram, section);
        });
    return [...shapes, { kind: 'location', id: place.id, location: { name: place.name, map: { viewBox, hysteresisMs: HYSTERESIS_MS, layers: drawn.map(d => d.layer) } } }];
}

const pictureId = (file: string): string => `${PICTURE}${file.toLowerCase()}`;

/** The parts, in the order they are built, each with the line the player reads while it is. */
export function bof4Parts(): AssetDescriptor[] {
    return [
        ...BOF4_PLACES.map(({ id, name }) => ({ id, label: `${name}: map`, locations: [id] })),
        ...BOF4_PLACES.flatMap(({ id, name, files }) => files.map((file, i) => ({ id: pictureId(file), label: `${name}: picture ${i + 1} of ${files.length}`, locations: [id] }))),
    ];
}

export function buildBof4Part(id: string, disc: Bof4Disc): AssetOutput[] {
    const whole = BOF4_PLACES.find(p => p.id === id);
    if (whole) return buildPlace(disc, whole, null);
    const place = BOF4_PLACES.find(p => p.files.some(file => pictureId(file) === id));
    const file = place?.files.find(f => pictureId(f) === id);
    guard(place !== undefined && file !== undefined, () => `unknown Breath of Fire IV part "${id}"`);
    return buildPlace(disc, place, file);
}

/** Why there is nothing to build: another release's disc, or none. */
function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs
        .filter(f => !isCoreInput(f.name))
        .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
        .find(f => f.id !== null && SERIAL.test(f.id));
    const note = other
        ? `${other.name} is ${other.id}, which isn’t supported: only the US release of Breath of Fire IV (${BOF4_BUILD}) is.`
        : 'No Breath of Fire IV disc found: choose the .bin, .img or .iso file of your US disc.';
    return { assets: [], notes: [note] };
}

let last: { readonly key: string; readonly disc: Bof4Disc } | null = null;
function readDisc(inputs: readonly InputFile[]): Bof4Disc | null {
    const files = inputs.filter(f => !isCoreInput(f.name));
    const key = files.map(f => `${f.name} ${f.size}`).join('\n');
    if (last?.key === key) return last.disc;
    const disc = files.map(file => openPsxDisc(file)).find(d => d?.buildId === BOF4_BUILD);
    if (!disc) return null;
    last = { key, disc: new Bof4Disc(disc) };
    return last.disc;
}

export const bof4Assets: AssetExtractor = {
    listAssets(inputs): AssetList {
        return readDisc(inputs) === null ? nothingFrom(inputs) : { assets: bof4Parts(), notes: [] };
    },
    buildAsset(id, inputs): AssetOutput[] {
        const disc = readDisc(inputs);
        guardNotNull(disc, 'no Breath of Fire IV disc in the chosen files');
        return buildBof4Part(id, disc);
    },
};
