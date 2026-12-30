import { guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type FloorplanDrawingOutput, type InputFile } from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';
import { re2Drawing } from './drawings.js';
import { re2ItemPictures, re2PictureFile, RE2_PICTURES_ASSET } from './item-pictures.js';
import { openRe2Map, re2FloorDots, type Re2MapDisc } from './map-disc.js';
import { re2PinsOn } from './pins.js';
import { isRe2Place, re2CutOf, RE2_PLACE_IDS, re2FloorId, re2FloorsIn, re2Location } from './places.js';
import { re2PlacedOn, re2RealDots, re2RealDrawing } from './room-drawings.js';
import type { Re2FloorOf } from './set-out.js';
import { readRe2Story, re2MissingNote, re2RoomsOn, type Re2DiscStory } from './rooms-disc.js';

/*
 * What the player's disc gives: the pictures of the things, and the pages of the game's own map, as the floors of the area each is of. Either disc has them all, but
 * each has only its own character's rooms, so the pins want both.
 */
const SERIALS = /^SLUS-(00421|00592|00748|00756)\./;

/** The label is shown while a part is built, so it names no place: that would tell what is still to come. */
const parts = (): AssetDescriptor[] => [
    ...RE2_PLACE_IDS.map((id, i) => ({ id, label: `Map pages, ${i + 1} of ${RE2_PLACE_IDS.length}`, locations: [id] })),
    { id: RE2_PICTURES_ASSET, label: 'Pictures of the things you carry' },
];

/** The discs that are there: the map's pages from the first, the pins of each one's own stories. */
export interface Re2Discs {
    readonly map: Re2MapDisc;
    /** Read when the pictures are built, and not before. */
    pictures(this: void): Uint8Array;
    readonly stories: readonly Re2DiscStory[];
}

export const openRe2Discs = (discs: readonly PsxDisc[]): Re2Discs | null => {
    const ours = RE2_BUILDS.flatMap(b => discs.find(d => d.buildId === b.id) ?? []);
    const [first] = ours;
    return first ? { map: openRe2Map(first), pictures: () => re2PictureFile(first), stories: ours.map(readRe2Story) } : null;
};

/** The pages drawn from their rooms' own files; the others are still the game's own pictures of them. */
export const RE2_REAL_ROOMS: readonly number[] = [2];

export function buildRe2Part(id: string, { map: disc, stories, pictures }: Re2Discs): AssetOutput[] {
    if (id === RE2_PICTURES_ASSET) return re2ItemPictures(pictures());
    const place = isRe2Place(id) ? id : null;
    guardNotNull(place, `unknown Resident Evil 2 part "${id}"`);
    const cut = re2CutOf(place, disc.floors);
    const [story] = stories;
    guardNotNull(story, 'no story on the disc');
    const real = new Map(re2FloorsIn(place).filter(floor => RE2_REAL_ROOMS.includes(floor)).map(floor => [floor, re2PlacedOn(re2RoomsOn(floor, story), disc.floors)]));
    const drawingOf = (floor: number): FloorplanDrawingOutput => {
        const plans = real.get(floor);
        return plans ? re2RealDrawing(floor, plans, cut) : re2Drawing(disc, floor, cut);
    };
    const pageDots = re2FloorDots(disc);
    const dotsOf: Re2FloorOf = page => {
        const plan = real.get(page.floor)?.find(p => p.piece === page.piece)?.plan;
        return plan ? re2RealDots(plan) : pageDots(page);
    };
    return [
        ...re2FloorsIn(place).map((floor): AssetOutput => ({ kind: 'floorplan', id: re2FloorId(floor), drawing: drawingOf(floor) })),
        { kind: 'location', id: place, location: re2Location(place, disc.floors, re2PinsOn(stories, disc.floors, dotsOf)) },
    ];
}

export function re2ExtractorFor(): AssetExtractor {
    let last: { readonly files: readonly InputFile[]; readonly discs: Re2Discs | null } | null = null;
    const open = (inputs: readonly InputFile[]): Re2Discs | null => {
        const files = inputs.filter(f => !isCoreInput(f.name));
        if (last?.files.length === files.length && last.files.every((f, i) => f === files[i])) return last.discs;
        last = { files, discs: openRe2Discs(files.flatMap(f => openPsxDisc(f) ?? [])) };
        return last.discs;
    };
    const nothingFrom = (inputs: readonly InputFile[]): AssetList => {
        const other = inputs.filter(f => !isCoreInput(f.name)).map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? '' })).find(f => SERIALS.test(f.id));
        const note = other
            ? `${other.name} is another release of Resident Evil 2, ${other.id}, which isn’t supported.`
            : 'No Resident Evil 2 disc found: choose the .bin or .iso file of either of your US discs.';
        return { assets: [], notes: [note] };
    };
    return {
        listAssets: inputs => {
            const discs = open(inputs);
            return discs ? { assets: parts(), notes: re2MissingNote(discs.stories) } : nothingFrom(inputs);
        },
        buildAsset: (id, inputs) => {
            const discs = open(inputs);
            guardNotNull(discs, 'no Resident Evil 2 disc in the chosen files');
            return buildRe2Part(id, discs);
        },
    };
}
