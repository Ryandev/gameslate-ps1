import { guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc } from '../psx-iso.js';
import { SR_BUILD } from './addresses.js';
import { SrArchive } from './bigfile.js';
import { readSrLevel } from './level.js';
import { srPlaceOutputs } from './map.js';
import { SR_PLACES } from './places.js';

/* What the player's disc gives: each place from its own levels. One that can't be read fails alone, with its reason. */
const SERIAL = /^SL(?:US-00708|ES-\d{5}|PS-\d{5}|PM-\d{5})\./;

/** The label is shown while a part is built, so it names no place: that would tell what is still to come. */
export const srParts = (): AssetDescriptor[] => SR_PLACES.map(({ id }, i) => ({ id, label: `Maps, ${i + 1} of ${SR_PLACES.length}`, locations: [id] }));

export function buildSrPart(id: string, archive: Pick<SrArchive, 'level' | 'pictures'>): AssetOutput[] {
    const place = SR_PLACES.find(p => p.id === id);
    guardNotNull(place, () => `unknown Soul Reaver part "${id}"`);
    return srPlaceOutputs(place, place.levels.map(name => readSrLevel(archive.level(name))), name => archive.pictures(name));
}

function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs.map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? '' })).find(f => SERIAL.test(f.id));
    const note = other
        ? `${other.name} is another release, ${other.id}, which isn’t supported: only the US one (${SR_BUILD}) is.`
        : 'No Soul Reaver disc found: choose the .bin, .img or .iso file of your US disc.';
    return { assets: [], notes: [note] };
}

let last: { readonly key: string; readonly archive: SrArchive } | null = null;
function open(inputs: readonly InputFile[]): SrArchive | null {
    const key = inputs.map(f => `${f.name} ${f.size}`).join('\n');
    if (last?.key === key) return last.archive;
    const disc = inputs.map(file => openPsxDisc(file)).find(d => d?.buildId === SR_BUILD);
    if (!disc) return null;
    last = { key, archive: new SrArchive(disc) };
    return last.archive;
}
const discsIn = (inputs: readonly InputFile[]): InputFile[] => inputs.filter(f => !isCoreInput(f.name));

export const srAssets: AssetExtractor = {
    listAssets: inputs => (open(discsIn(inputs)) === null ? nothingFrom(discsIn(inputs)) : { assets: srParts(), notes: [] }),
    buildAsset(id, inputs) {
        const archive = open(discsIn(inputs));
        guardNotNull(archive, 'no Soul Reaver disc in the chosen files');
        return buildSrPart(id, archive);
    },
};
