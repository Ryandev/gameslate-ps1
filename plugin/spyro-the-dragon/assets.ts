import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { SPYRO_FIRST } from '../spyro/formats.js';
import { openSpyroSlot, type SpyroLevelFile, type SpyroRead } from '../spyro/level-file.js';
import { spyroLevelMap } from '../spyro/level-map.js';
import { spyroThings } from '../spyro/things.js';
import { spyroPortals } from '../spyro/world.js';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SPYRO1_BUILDS, type Spyro1Build } from './addresses.js';
import { spyro1FigureParts, spyro1Figures } from './figures.js';
import { SPYRO1_FOES_ASSET, spyro1FoeCards } from './foe-notes.js';
import { spyro1Lists, SPYRO1_LISTS_ASSET, type Spyro1Held } from './lists.js';
import { SPYRO1_INKS } from './look.js';
import { SPYRO1_PLACES, spyro1Place, spyro1Visited, type Spyro1Level } from './places.js';
import { spyro1Pinned, spyro1Pins, spyro1Stands } from './pins.js';

/* What the player's disc gives: every level from its own world, and what stands in it. */
const SERIAL = /^S[CL][UEP]S-/;
const FILE = 'WAD.WAD';
/** From one storey of a level to the next, and some more. */
const SHADE_METRES = 10;
/** A level has two slots of the file, its program and then the rest, from the tenth on. */
const [FIRST_SLOT, SLOTS_A_LEVEL] = [10, 2];

const FIGURE_WORLDS = Array.from({ length: spyro1Figures.parts }, (_, world) => world);

/** The label is shown while a part is built, so it names no level: that would tell what is still to come. */
export const spyro1Parts = (): AssetDescriptor[] => [
    ...SPYRO1_PLACES.map(({ id }, i) => ({ id, label: `Maps, ${i + 1} of ${SPYRO1_PLACES.length}`, locations: [id] })),
    { id: SPYRO1_FOES_ASSET, label: 'How to beat the enemies' },
    { id: SPYRO1_LISTS_ASSET, label: 'What there is to find' },
    ...FIGURE_WORLDS.map(world => ({ id: spyro1Figures.id(world), label: `Pictures of the enemies, ${world + 1} of ${FIGURE_WORLDS.length}` })),
];

export function spyro1File(disc: Pick<PsxDisc, 'findFile' | 'readRange'>): SpyroRead {
    const file = disc.findFile(FILE);
    guardNotNull(file, 'the disc has no file of levels');
    return (offset, length) => {
        guard(offset >= 0 && offset + length <= file.size, 'a level lies past the end of its file');
        return disc.readRange(file.lba, length, offset);
    };
}
export const spyro1LevelFile = (read: SpyroRead, { at }: Pick<Spyro1Level, 'at'>): SpyroLevelFile => openSpyroSlot(read, FIRST_SLOT + SLOTS_A_LEVEL * at);

export function buildSpyro1Level(id: string, read: SpyroRead): AssetOutput[] {
    const level = spyro1Place(id);
    guard(level !== undefined, () => `unknown Spyro the Dragon part "${id}"`);
    const file = spyro1LevelFile(read, level);
    const { start, things } = spyroThings(file.things(), SPYRO_FIRST);
    const portals = spyroPortals(file.world(), SPYRO_FIRST);
    const { outputs, layer, corners } = spyroLevelMap(file, { format: SPYRO_FIRST, id, name: level.name, stands: [start, ...spyro1Stands(things)], alsoShown: [...portals, ...spyro1Pinned(things)], isFlown: level.kind === 'flight', inks: SPYRO1_INKS, shadeMetres: SHADE_METRES });
    const landmarks = [...corners, ...spyro1Pins(level, things, portals)];
    return [
        ...outputs,
        {
            kind: 'location',
            id,
            location: {
                name: level.name,
                ...(level.kind === 'home' ? {} : { levels: [level.world, level.name] }),
                reachedWhen: { flag: spyro1Visited(level) },
                map: { viewBox: layer.viewBox ?? [1, 1], hysteresisMs: 500, layers: [{ ...layer, landmarks }] },
            },
        },
    ];
}

/** What is in every level, without its ground. */
const heldIn = (read: SpyroRead): Spyro1Held[] => SPYRO1_PLACES.map(level => [level, spyroThings(spyro1LevelFile(read, level).things(), SPYRO_FIRST).things]);

export function spyro1ExtractorFor(builds: readonly Spyro1Build[] = SPYRO1_BUILDS): AssetExtractor {
    let last: { readonly file: InputFile; readonly read: SpyroRead } | null = null;
    const open = (inputs: readonly InputFile[]): SpyroRead | null => {
        for (const file of inputs.filter(f => !isCoreInput(f.name))) {
            if (last?.file === file) return last.read;
            const disc = openPsxDisc(file);
            if (!disc || !builds.some(b => b.id === disc.buildId)) continue;
            last = { file, read: spyro1File(disc) };
            return last.read;
        }
        return null;
    };
    const nothingFrom = (inputs: readonly InputFile[]): AssetList => {
        const other = inputs.filter(f => !isCoreInput(f.name)).map(f => ({ name: f.name, disc: openPsxDisc(f) })).find(({ disc }) => disc !== null && SERIAL.test(disc.serial) && disc.findFile(FILE) !== null);
        return { assets: [], notes: [other ? `${other.name} is another game or release, ${other.disc?.buildId}. The US release of Spyro the Dragon is the one supported.` : 'No Spyro the Dragon disc found: choose the .bin or .iso file of the US disc.'] };
    };
    return {
        listAssets: inputs => (open(inputs) === null ? nothingFrom(inputs) : { assets: spyro1Parts(), notes: [] }),
        buildAsset: (id, inputs) => {
            const read = open(inputs);
            guardNotNull(read, 'no Spyro the Dragon disc in the chosen files');
            if (id === SPYRO1_FOES_ASSET) return spyro1FoeCards(heldIn(read));
            const world = FIGURE_WORLDS.find(at => spyro1Figures.id(at) === id);
            if (world !== undefined) return spyro1FigureParts(world, heldIn(read), level => spyro1LevelFile(read, level));
            return id === SPYRO1_LISTS_ASSET ? spyro1Lists(heldIn(read)) : buildSpyro1Level(id, read);
        },
    };
}
