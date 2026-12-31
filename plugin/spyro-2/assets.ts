import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { SPYRO_SECOND } from '../spyro/formats.js';
import { openSpyroSlot, type SpyroLevelFile, type SpyroRead } from '../spyro/level-file.js';
import { spyroLevelMap } from '../spyro/level-map.js';
import { spyroThings, type SpyroStart } from '../spyro/things.js';
import { spyroPortals } from '../spyro/world.js';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SPYRO2_BUILDS, type Spyro2Build } from './addresses.js';
import { SPYRO2_INKS } from './look.js';
import { SPYRO2_PLACES, spyro2Place, spyro2Visited, type Spyro2Level } from './places.js';
import { spyro2Pins, spyro2Stands, type Spyro2Thing } from './pins.js';
import { spyro2Talk } from './talk.js';

/* What the player's disc gives: every level from its own world, and what stands in it. */
const SERIAL = /^S[CL][UEP]S-/;
const FILE = 'WAD.WAD';
/** A level has two slots of the file, its program and then the rest, from the fifteenth on. */
const [FIRST_SLOT, SLOTS_A_LEVEL] = [15, 2];

/** The label is shown while a part is built, so it names no level: that would tell what is still to come. */
export const spyro2Parts = (): AssetDescriptor[] => SPYRO2_PLACES.map(({ id }, i) => ({ id, label: `Maps, ${i + 1} of ${SPYRO2_PLACES.length}`, locations: [id] }));

export function spyro2File(disc: Pick<PsxDisc, 'findFile' | 'readRange'>): SpyroRead {
    const file = disc.findFile(FILE);
    guardNotNull(file, 'the disc has no file of levels');
    return (offset, length) => {
        guard(offset >= 0 && offset + length <= file.size, 'a level lies past the end of its file');
        return disc.readRange(file.lba, length, offset);
    };
}
export const spyro2LevelFile = (read: SpyroRead, { at }: Pick<Spyro2Level, 'at'>): SpyroLevelFile => openSpyroSlot(read, FIRST_SLOT + SLOTS_A_LEVEL * at);

/** What stands in a level, with what each of them says who talks. */
export function spyro2Things(file: Uint8Array): { readonly start: SpyroStart; readonly things: Spyro2Thing[] } {
    const { start, things } = spyroThings(file, SPYRO_SECOND);
    return {
        start,
        things: things.map((thing): Spyro2Thing => {
            const talk = spyro2Talk(file, thing);
            return talk ? { ...thing, talk } : thing;
        }),
    };
}

export function buildSpyro2Level(id: string, read: SpyroRead): AssetOutput[] {
    const level = spyro2Place(id);
    guard(level !== undefined, () => `unknown Spyro 2 part "${id}"`);
    const file = spyro2LevelFile(read, level);
    const { start, things } = spyro2Things(file.things());
    const portals = spyroPortals(file.world(), SPYRO_SECOND);
    const { outputs, layer, corners } = spyroLevelMap(file, { format: SPYRO_SECOND, id, name: level.name, stands: [start, ...spyro2Stands(things)], alsoShown: portals, isFlown: level.kind === 'speedway', inks: SPYRO2_INKS });
    const landmarks = [...corners, ...spyro2Pins(level, things, portals)];
    return [
        ...outputs,
        {
            kind: 'location',
            id,
            location: {
                name: level.name,
                ...(level.kind === 'home' ? {} : { levels: [level.home, level.name] }),
                reachedWhen: { flag: spyro2Visited(level) },
                map: { viewBox: layer.viewBox ?? [1, 1], hysteresisMs: 500, layers: [{ ...layer, landmarks }] },
            },
        },
    ];
}

export function spyro2ExtractorFor(builds: readonly Spyro2Build[] = SPYRO2_BUILDS): AssetExtractor {
    let last: { readonly file: InputFile; readonly read: SpyroRead } | null = null;
    const open = (inputs: readonly InputFile[]): SpyroRead | null => {
        for (const file of inputs.filter(f => !isCoreInput(f.name))) {
            if (last?.file === file) return last.read;
            const disc = openPsxDisc(file);
            if (!disc || !builds.some(b => b.id === disc.buildId)) continue;
            last = { file, read: spyro2File(disc) };
            return last.read;
        }
        return null;
    };
    const nothingFrom = (inputs: readonly InputFile[]): AssetList => {
        const other = inputs.filter(f => !isCoreInput(f.name)).map(f => ({ name: f.name, disc: openPsxDisc(f) })).find(({ disc }) => disc !== null && SERIAL.test(disc.serial) && disc.findFile(FILE) !== null);
        return { assets: [], notes: [other ? `${other.name} is another game or release, ${other.disc?.buildId}. The US release of Spyro 2 is the one supported.` : 'No Spyro 2 disc found: choose the .bin or .iso file of the US disc.'] };
    };
    return {
        listAssets: inputs => (open(inputs) === null ? nothingFrom(inputs) : { assets: spyro2Parts(), notes: [] }),
        buildAsset: (id, inputs) => {
            const read = open(inputs);
            guardNotNull(read, 'no Spyro 2 disc in the chosen files');
            return buildSpyro2Level(id, read);
        },
    };
}
