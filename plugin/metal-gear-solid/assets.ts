import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { MGS_BUILDS, type MgsBuild } from './addresses.js';
import { MGS_PICTURES_ASSET, mgsItemPictures, mgsPictureFile } from './item-pictures.js';
import { isMgsPlaceId, MGS_PLACE_IDS } from './places.js';
import { openMgsPlaces } from './world/place.js';
import { mgsPlaceMap } from './world/place-map.js';

/* What the player's disc gives: the base itself, place by place, with what each place's scripts put in it. Either disc has all of it. */
const SERIAL = /^SLUS-00(594|776)\./;

/** The label is shown while a part is built, so it names no place: that would tell what is still to come. */
export const mgsParts = (): AssetDescriptor[] => [
    { id: MGS_PICTURES_ASSET, label: 'Pictures of what you carry' },
    ...MGS_PLACE_IDS.map((id, i) => ({ id, label: `Maps, ${i + 1} of ${MGS_PLACE_IDS.length}`, locations: [id] })),
];

type Places = ReturnType<typeof openMgsPlaces>;

export function buildMgsPart(id: string, places: Pick<Places, 'place'>): AssetOutput[] {
    guard(isMgsPlaceId(id), () => `unknown Metal Gear Solid part "${id}"`);
    return mgsPlaceMap(id, places.place);
}

export function mgsExtractorFor(builds: readonly MgsBuild[] = MGS_BUILDS): AssetExtractor {
    let last: { readonly file: InputFile; readonly disc: PsxDisc; readonly places: Places } | null = null;
    const isOurs = (disc: PsxDisc | null): disc is PsxDisc => builds.some(b => b.id === disc?.buildId);
    const open = (inputs: readonly InputFile[]): { readonly disc: PsxDisc; readonly places: Places } | null => {
        for (const file of inputs.filter(f => !isCoreInput(f.name))) {
            if (last?.file === file) return last;
            const disc = openPsxDisc(file);
            if (!isOurs(disc)) continue;
            last = { file, disc, places: openMgsPlaces(disc) };
            return last;
        }
        return null;
    };
    const nothingFrom = (inputs: readonly InputFile[]): AssetList => {
        const other = inputs.filter(f => !isCoreInput(f.name)).map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? '' })).find(f => SERIAL.test(f.id));
        const note = other
            ? `${other.name} is another build of Metal Gear Solid, ${other.id}, which isn’t supported.`
            : 'No Metal Gear Solid disc found: choose the .bin or .iso file of either US disc.';
        return { assets: [], notes: [note] };
    };
    return {
        listAssets: inputs => (open(inputs) === null ? nothingFrom(inputs) : { assets: mgsParts(), notes: [] }),
        buildAsset: (id, inputs) => {
            const opened = open(inputs);
            guardNotNull(opened, 'no Metal Gear Solid disc in the chosen files');
            return id === MGS_PICTURES_ASSET ? mgsItemPictures(mgsPictureFile(opened.disc)) : buildMgsPart(id, opened.places);
        },
    };
}
