import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SH_BUILDS, type ShBuild } from './addresses.js';
import { isShPlace, SH_PLACED_MAPS, type ShPlace } from './places.js';
import { SH_PLACE_SHEETS, shSheetsOf } from './sheet-numbers.js';
import { shLocation, shPapersOf, shSheetDrawing, shSheetId, shSheetsId, shSheetMesh, type ShFloorParts, type ShPicture } from './sheet-maps.js';
import { buildShSheetPart, openShSheets, SH_MARKS_ASSET, type ShSheetDisc } from './sheets/pictures.js';
import { readShMaps } from './map-tables.js';
import { SH_STEP_SPOTS } from './step-spots.js';
import { shPinsFor } from './step-pins.js';
import { openShWorld } from './world/block-sets.js';
import { shSheetAffine } from './world/placing.js';
import { shDrawnWorld, type ShDrawnWorld } from './world/world-map.js';
import { shWorldOf } from './world/worlds.js';

/*
 * What the player's disc gives: the floors of the game's own world, and its paper maps, for the places each is of, with
 * where the walkthrough's steps are on them.
 */
const SERIAL = /^SLUS-00707\./;

/** What a disc's map files say: where the steps are, how each sheet lies, and the floors of the world. */
interface ShGroundwork extends Omit<ShFloorParts, 'sheets' | 'floors'> {
    /** The world a place is drawn from; null for one that has only its paper map. */
    readonly worldOf: (place: ShPlace) => ShDrawnWorld | null;
}

export function readShGroundwork(disc: PsxDisc): ShGroundwork {
    const maps = readShMaps(disc, SH_PLACED_MAPS);
    const world = openShWorld(disc);
    let last: { readonly id: string; readonly drawn: ShDrawnWorld } | null = null;
    return {
        pinsOn: shPinsFor(SH_STEP_SPOTS, world.program, maps),
        affineOf: sheet => shSheetAffine(world.program, sheet),
        worldOf: place => {
            const shared = shWorldOf(place);
            if (!shared) return null;
            /* the last one is kept: the places of a part mostly share theirs, and a street is a lot to hold */
            if (last?.id !== shared.id) last = { id: shared.id, drawn: shDrawnWorld(world, shared, maps) };
            return last.drawn;
        },
    };
}

/** A disc's sheets and floors, and the red marks' pictures once one part has asked for them. */
interface ShDisc extends ShSheetDisc, ShGroundwork {
    pieces?: ReadonlyMap<string, ShPicture>;
}

export const openShDisc = (disc: PsxDisc, read: typeof readShGroundwork = readShGroundwork): ShDisc => ({ ...openShSheets(disc), ...read(disc) });

/** The sheets some places share, and those places. A place needs all its floors at once, so they are built as one part. */
interface ShSet {
    readonly id: string;
    readonly numbers: readonly number[];
    readonly places: readonly ShPlace[];
}
const PLACES = Object.keys(SH_PLACE_SHEETS).filter(isShPlace);
const SETS: readonly ShSet[] = [...new Set(PLACES.map(shSheetsOf))].map(numbers => ({
    id: `sheets-${numbers.join('-')}`,
    numbers,
    places: PLACES.filter(place => shSheetsOf(place) === numbers),
}));

const pictureIn = (output: AssetOutput | undefined): ShPicture => {
    guard(output?.kind === 'image', 'a sheet has a picture');
    return output;
};

/** The label is shown while a part is built, so it names no place: that would tell what is still to come. */
export const shParts = (): AssetDescriptor[] => SETS.map(({ id, places }, i) => ({ id, label: `Maps, ${i + 1} of ${SETS.length}`, locations: [...places] }));

export function buildShPart(id: string, disc: ShDisc): AssetOutput[] {
    const set = SETS.find(s => s.id === id);
    guardNotNull(set, `unknown Silent Hill part "${id}"`);
    disc.pieces ??= new Map(buildShSheetPart(SH_MARKS_ASSET, disc).map(o => [o.id, pictureIn(o)]));
    const { pieces } = disc;
    const worlds = new Map(set.places.map(place => [place, disc.worldOf(place)]));
    const drawn = [...new Set(worlds.values())].flatMap(world => (world ? world.floors.flatMap(world.draw) : []));
    const floorsOf = (place: ShPlace): ShDrawnWorld['floors'] => worlds.get(place)?.floors ?? [];
    /* a place with floors of its own has its sheets on one, and another with the same sheets may not */
    const papers = new Map(set.places.flatMap(place => shPapersOf(set.numbers, floorsOf(place))).map(numbers => [shSheetsId(numbers), numbers]));
    const paper = [...papers].flatMap(([id, numbers]): AssetOutput[] => {
        const papered = numbers.map(number => {
            const sheet = disc.sheets.find(s => s.number === number);
            guardNotNull(sheet, () => `no sheet ${number}`);
            return { sheet, paper: pictureIn(buildShSheetPart(shSheetId(number), disc)[0]) };
        });
        const { mesh, atlas } = shSheetMesh(papered, pieces, disc.affineOf(numbers[0] ?? 0));
        return [
            { kind: 'image', id, purpose: 'atlas', encoding: { format: 'webp', lossless: true }, ...atlas },
            { kind: 'floorplan', id, drawing: shSheetDrawing(numbers) },
            { kind: 'mesh', id, data: mesh, atlas: id },
        ];
    });
    return [...drawn, ...paper, ...set.places.map((place): AssetOutput => ({ kind: 'location', id: place, location: shLocation(place, { ...disc, floors: floorsOf(place) }) }))];
}

export function shExtractorFor(builds: readonly ShBuild[] = SH_BUILDS, read: typeof readShGroundwork = readShGroundwork): AssetExtractor {
    let last: { readonly file: InputFile; readonly found: ShDisc | null } | null = null;
    const isOurs = (disc: PsxDisc | null): disc is PsxDisc => builds.some(b => b.id === disc?.buildId);
    const open = (inputs: readonly InputFile[]): ShDisc | null => {
        for (const file of inputs.filter(f => !isCoreInput(f.name))) {
            if (last?.file === file && last.found) return last.found;
            const disc = openPsxDisc(file);
            if (!isOurs(disc)) continue;
            const found = openShDisc(disc, read);
            last = { file, found };
            return found;
        }
        return null;
    };
    const nothingFrom = (inputs: readonly InputFile[]): AssetList => {
        const other = inputs.filter(f => !isCoreInput(f.name)).map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? '' })).find(f => SERIAL.test(f.id));
        const note = other
            ? `${other.name} is another build of Silent Hill, ${other.id}, which isn’t supported.`
            : 'No Silent Hill disc found: choose the .bin or .iso file of your US disc.';
        return { assets: [], notes: [note] };
    };
    return {
        listAssets: inputs => (open(inputs) === null ? nothingFrom(inputs) : { assets: shParts(), notes: [] }),
        buildAsset: (id, inputs) => {
            const opened = open(inputs);
            guardNotNull(opened, 'no Silent Hill disc in the chosen files');
            return buildShPart(id, opened);
        },
    };
}
