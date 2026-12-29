import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SH_BUILDS, type ShBuild } from './addresses.js';
import { isShPlace, type ShPlace } from './places.js';
import { shLocation, SH_PLACE_SHEETS, SH_SHEET_DRAWING, shSheetId, shSheetMesh, shSheetsOf, type ShSheetPins } from './sheet-maps.js';
import { buildShSheetPart, openShSheets, type ShSheetDisc } from './sheets/pictures.js';
import { readShStepPins } from './step-pins.js';

/*
 * What the player's disc gives: each of the game's paper maps, as the floor of the places it is for, with where
 * the walkthrough's steps are on it.
 */
const SERIAL = /^SLUS-00707\./;

interface ShDisc extends ShSheetDisc {
    readonly pinsOn: ShSheetPins;
}

export const openShDisc = (disc: PsxDisc, pinsFrom: typeof readShStepPins = readShStepPins): ShDisc => ({ ...openShSheets(disc), pinsOn: pinsFrom(disc) });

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

/** The label is shown while a part is built, so it names no place: that would tell what is still to come. */
export const shParts = (): AssetDescriptor[] => SETS.map(({ id, places }, i) => ({ id, label: `Paper maps, ${i + 1} of ${SETS.length}`, locations: [...places] }));

export function buildShPart(id: string, disc: ShDisc): AssetOutput[] {
    const set = SETS.find(s => s.id === id);
    guardNotNull(set, `unknown Silent Hill part "${id}"`);
    const floors = set.numbers.map(shSheetId).flatMap((floor): AssetOutput[] => {
        const [picture] = buildShSheetPart(floor, disc);
        guard(picture?.kind === 'image', `${floor} has a picture`);
        return [
            { ...picture, purpose: 'atlas' },
            { kind: 'floorplan', id: floor, drawing: SH_SHEET_DRAWING },
            { kind: 'mesh', id: floor, data: shSheetMesh(), atlas: floor },
        ];
    });
    return [...floors, ...set.places.map((place): AssetOutput => ({ kind: 'location', id: place, location: shLocation(place, disc.pinsOn) }))];
}

export function shExtractorFor(builds: readonly ShBuild[] = SH_BUILDS, pinsFrom: typeof readShStepPins = readShStepPins): AssetExtractor {
    let last: { readonly file: InputFile; readonly found: ShDisc | null } | null = null;
    const isOurs = (disc: PsxDisc | null): disc is PsxDisc => builds.some(b => b.id === disc?.buildId);
    const open = (inputs: readonly InputFile[]): ShDisc | null => {
        for (const file of inputs.filter(f => !isCoreInput(f.name))) {
            if (last?.file === file && last.found) return last.found;
            const disc = openPsxDisc(file);
            if (!isOurs(disc)) continue;
            const found = openShDisc(disc, pinsFrom);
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
