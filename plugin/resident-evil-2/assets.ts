import { guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';
import { re2ItemPictures, re2PictureFile, RE2_PICTURES_ASSET } from './item-pictures.js';
import { re2FloorsOnDisc } from './map-disc.js';
import { re2PinsOn } from './pins.js';
import { isRe2Place, re2CutOf, RE2_PLACE_IDS, re2FloorId, re2FloorsIn, re2Location } from './places.js';
import { re2BoundsOf, re2PlacedOn, re2RealDots, re2RealDrawing } from './room-drawings.js';
import type { Re2PlacedPlan } from './room-joins.js';
import type { Re2FloorOf } from './set-out.js';
import type { Re2Floors } from './sheets.js';
import { readRe2Story, re2MissingNote, re2RoomsOn, type Re2DiscStory } from './rooms-disc.js';

/*
 * What the player's discs give: the pictures of the things, and the rooms, each where the game's own map has it, as the floors of the area
 * each is of. Either disc has nearly all the rooms, but only its own character's things and doors, so the pins want both.
 */
const SERIALS = /^SLUS-(00421|00592|00748|00756)\./;

/** The label is shown while a part is built, so it names no place: that would tell what is still to come. */
const parts = (): AssetDescriptor[] => [
    ...RE2_PLACE_IDS.map((id, i) => ({ id, label: `Map pages, ${i + 1} of ${RE2_PLACE_IDS.length}`, locations: [id] })),
    { id: RE2_PICTURES_ASSET, label: 'Pictures of the things you carry' },
];

/** The discs that are there: where the rooms lie from the first, the rooms and their pins of each one's own stories. */
export interface Re2Discs {
    readonly floors: Re2Floors;
    /** Read when the pictures are built, and not before. */
    pictures(this: void): Uint8Array;
    readonly stories: readonly Re2DiscStory[];
}

export const openRe2Discs = (discs: readonly PsxDisc[]): Re2Discs | null => {
    const ours = RE2_BUILDS.flatMap(b => discs.find(d => d.buildId === b.id) ?? []);
    const [first] = ours;
    return first ? { floors: re2FloorsOnDisc(first), pictures: () => re2PictureFile(first), stories: ours.map(readRe2Story) } : null;
};

/** The real rooms of one page of the game's. */
export const re2PlansOf = ({ floors, stories }: Pick<Re2Discs, 'floors' | 'stories'>, floor: number): Re2PlacedPlan[] => re2PlacedOn(re2RoomsOn(floor, stories), floors);

export function buildRe2Part(id: string, { floors, stories, pictures }: Re2Discs): AssetOutput[] {
    if (id === RE2_PICTURES_ASSET) return re2ItemPictures(pictures());
    const place = isRe2Place(id) ? id : null;
    guardNotNull(place, `unknown Resident Evil 2 part "${id}"`);
    const pages = re2FloorsIn(place).map(floor => ({ floor, plans: re2PlansOf({ floors, stories }, floor) }));
    const cut = re2CutOf(place, floors, pages.flatMap(({ plans }) => plans.map(p => re2BoundsOf(p.plan))));
    const known = new Map<string, ReturnType<Re2FloorOf>>();
    const dotsOf: Re2FloorOf = page => {
        const key = `${page.floor}-${page.piece}`;
        const dots = known.get(key) ?? dotsIn(page);
        known.set(key, dots);
        return dots;
    };
    const dotsIn: Re2FloorOf = page => {
        /* a pin on another area's page is that area's part to place */
        const on = pages.find(p => p.floor === page.floor);
        if (!on) return [];
        /* nor has one disc alone the other character's own room (`room-plan.disc.test.ts` holds that the two have them all) */
        const plan = on.plans.find(p => p.piece === page.piece)?.plan;
        return plan ? re2RealDots(plan) : [];
    };
    return [
        ...pages.map(({ floor, plans }): AssetOutput => ({ kind: 'floorplan', id: re2FloorId(floor), drawing: re2RealDrawing(floor, plans, cut) })),
        { kind: 'location', id: place, location: re2Location(place, floors, cut, re2PinsOn(stories, floors, dotsOf)) },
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
