import {
    isCoreInput,
    type AssetDescriptor,
    type AssetList,
    type AssetOutput,
    type InputFile,
    type MapLandmark,
} from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { FFT_US_BUILD } from './addresses.js';
import {
    FFT_CHECKLISTS_ASSET_ID,
    FFT_LAND_COUNT,
    FFT_LAND_NAMES_SECTION,
    FFT_TREASURE_JOB_COUNT,
    FFT_TREASURE_NAMES_SECTION,
    fftChecklistsFile,
} from './checklists.js';
import { fftHiddenItemPins, readFftHiddenItems, readFftItemNames } from './hidden-items.js';
import { extractFftIcons } from './icons.js';
import { buildFftBattleLocationMap, buildFftIvaliceWorldMap, type FftDrawing, type FftFit, type FftLocationMeta } from './map.js';
import { readFftScene } from './mesh.js';
import { paintField, type PaintedField } from './painted.js';
import {
    FFT_DEEP_DUNGEON_ID,
    FFT_INTERLUDE_LOCATION_ID,
    FFT_INTERLUDE_MAP_IDS,
    FFT_WORLD_MAP_LOCATION_ID,
    FFT_WORLD_NODES,
} from './places.js';
import { FFT_PORTRAITS_ASSET_ID, fftPortraitOutputs } from './portraits.js';
import {
    parseFftIvaliceWorldGraph,
    parseFftTacticalGrid,
    readFftBattleMapTitles,
    readFftTextSection,
    type FftIvaliceWorldGraph,
    type FftTacticalGrid,
} from './terrain.js';
import { paintWorld } from './world-picture.js';

const FFT_SERIAL_RE = /^S[LC][UP][SM]-(?:94221|00770)\./i;
const ICONS_ASSET_ID = 'icons';
const PICTURE_ENCODING = { format: 'webp', quality: 85 } as const;

/** A place with a map: its battlefields, or none for the World Map. */
interface Place {
    readonly id: string;
    readonly name: string;
    readonly mapIds: readonly number[];
}
const PLACES: readonly Place[] = [
    { id: FFT_WORLD_MAP_LOCATION_ID, name: 'Ivalice World Map', mapIds: [] },
    ...FFT_WORLD_NODES,
    { id: FFT_INTERLUDE_LOCATION_ID, name: 'Ivalice Interiors & Tutorials', mapIds: FFT_INTERLUDE_MAP_IDS },
];

/*
 * FFT-24: a place's pictures are painted in parts of their own, after every place's outline: the Map has a
 * plan and its pins for everywhere before any picture is waited for.
 */
const PICTURE_PREFIX = 'picture-';
/* a picture is 4 MB until it's packed, and four parts are painted at once: a few a part keeps the most held at once down */
const FIELDS_A_PART = 4;

interface PicturePart {
    readonly place: Place;
    /** the place's first battlefield in this part, by its place among them */
    readonly from: number;
    readonly asset: AssetDescriptor;
}

const PICTURE_PARTS = PLACES.filter(p => p.id !== FFT_DEEP_DUNGEON_ID).flatMap((place): PicturePart[] => {
    const count = Math.max(1, Math.ceil(place.mapIds.length / FIELDS_A_PART));
    return Array.from({ length: count }, (_, i) => ({
        place,
        from: i * FIELDS_A_PART,
        asset: {
            id: `${PICTURE_PREFIX}${place.id}${i > 0 ? `-${i + 1}` : ''}`,
            label: `${place.name}: pictures${count > 1 ? ` (${i + 1} of ${count})` : ''}`,
            locations: [place.id],
        },
    }));
});

interface CachedFftDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly mapTitles: ReadonlyMap<number, string>;
    readonly worldGraph: FftIvaliceWorldGraph;
    readonly hiddenItemPins: ReadonlyMap<number, readonly MapLandmark[]>;
}

function readHiddenItemPins(disc: PsxDisc): ReadonlyMap<number, readonly MapLandmark[]> {
    const names = readFftItemNames(disc);
    return new Map(
        [...readFftHiddenItems(disc)].map(([mapId, items]) => [
            mapId,
            fftHiddenItemPins(mapId, items, names),
        ]),
    );
}

/** The names the lists are drawn with, in the save's own bit order. */
export function readFftChecklistNames(disc: PsxDisc) {
    return {
        treasures: readFftTextSection(disc, FFT_TREASURE_NAMES_SECTION, FFT_TREASURE_JOB_COUNT),
        lands: readFftTextSection(disc, FFT_LAND_NAMES_SECTION, FFT_LAND_COUNT),
    };
}

const gridsOf = ({ mapIds }: Place, { disc, mapTitles }: CachedFftDisc): FftTacticalGrid[] =>
    mapIds.map(m => parseFftTacticalGrid(disc, m, mapTitles));

const mapOf = (place: Place, grids: readonly FftTacticalGrid[], parsed: CachedFftDisc): { drawings: FftDrawing[]; location: FftLocationMeta } =>
    place.id === FFT_WORLD_MAP_LOCATION_ID ? buildFftIvaliceWorldMap(parsed.worldGraph) : buildFftBattleLocationMap(place, grids, parsed.hiddenItemPins);

/** The place comes again, the same as its outlines' part gives it: the core has screens look again only when a part writes a place (MAP-52). */
function pictureOutputs({ place, from }: PicturePart, parsed: CachedFftDisc): AssetOutput[] {
    const grids = gridsOf(place, parsed);
    const { drawings, location } = mapOf(place, grids, parsed);
    const paint = (fit: FftFit, grid: FftTacticalGrid | undefined): PaintedField =>
        grid ? paintField(fit, readFftScene(parsed.disc, grid.mapId), grid) : paintWorld(parsed.disc, fit);
    return [
        ...drawings.slice(from, from + FIELDS_A_PART).map(({ id, fit }, i): AssetOutput => ({
            kind: 'image',
            id,
            purpose: 'map',
            encoding: PICTURE_ENCODING,
            ...paint(fit, grids[from + i]),
        })),
        { kind: 'location', id: place.id, location },
    ];
}

export function fftExtractor(): AssetExtractor {
    let cached: CachedFftDisc | null = null;

    const loadDisc = (inputs: readonly InputFile[]): CachedFftDisc | null => {
        for (const file of inputs) {
            if (isCoreInput(file.name)) continue;
            if (cached?.file === file) return cached;
            const disc = openPsxDisc(file);
            if (disc && disc.buildId === FFT_US_BUILD) {
                cached = {
                    file,
                    disc,
                    mapTitles: readFftBattleMapTitles(disc),
                    worldGraph: parseFftIvaliceWorldGraph(disc),
                    hiddenItemPins: readHiddenItemPins(disc),
                };
                return cached;
            }
        }
        return null;
    };

    return {
        listAssets(inputs): AssetList {
            const nonCore = inputs.filter(f => !isCoreInput(f.name));
            const matching = nonCore.find(f => openPsxDisc(f)?.buildId === FFT_US_BUILD);
            if (matching) {
                return {
                    /* FFT-24: the maps, each naming its place so the core builds the player's own first (MAP-51), then
                     * their pictures, then the icons, people and lists they do without until then */
                    assets: [
                        { id: FFT_WORLD_MAP_LOCATION_ID, label: 'Ivalice World Map (43 locations & 48 routes)', locations: [FFT_WORLD_MAP_LOCATION_ID] },
                        ...FFT_WORLD_NODES.map(n => ({ id: n.id, label: `${n.name} tactical battlefields`, locations: [n.id] })),
                        { id: FFT_INTERLUDE_LOCATION_ID, label: 'Ivalice Interiors & Tutorial tactical grids', locations: [FFT_INTERLUDE_LOCATION_ID] },
                        ...PICTURE_PARTS.map(p => p.asset),
                        { id: ICONS_ASSET_ID, label: 'Zodiac Stone, Scripture, and Legendary Arm icons' },
                        { id: FFT_PORTRAITS_ASSET_ID, label: 'Portraits of people and jobs' },
                        { id: FFT_CHECKLISTS_ASSET_ID, label: 'Treasures and Unexplored Lands still to find' },
                    ],
                    notes: [],
                };
            }
            const other = nonCore
                .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                .find(f => f.id && FFT_SERIAL_RE.test(f.id));
            return {
                assets: [],
                notes: [
                    other
                        ? `${other.name} is Final Fantasy Tactics ${other.id}; assets are built from the US disc (${FFT_US_BUILD}).`
                        : 'No Final Fantasy Tactics US disc image found: choose your SCUS-94221 .bin or .iso dump.',
                ],
            };
        },

        buildAsset(id, inputs): AssetOutput[] {
            const parsed = loadDisc(inputs);
            if (!parsed) {
                throw new Error('no Final Fantasy Tactics US disc image in the chosen files');
            }
            if (id === ICONS_ASSET_ID) {
                return extractFftIcons(parsed.disc);
            }
            if (id === FFT_PORTRAITS_ASSET_ID) {
                return fftPortraitOutputs(parsed.disc);
            }
            if (id === FFT_CHECKLISTS_ASSET_ID) {
                const lists = fftChecklistsFile(readFftChecklistNames(parsed.disc));
                return [{ kind: 'notes', id, json: JSON.stringify(lists) }];
            }
            const part = PICTURE_PARTS.find(p => p.asset.id === id);
            if (part) return pictureOutputs(part, parsed);
            const place = PLACES.find(p => p.id === id);
            if (!place) throw new Error(`unknown Final Fantasy Tactics location "${id}"`);
            const { drawings, location } = mapOf(place, gridsOf(place, parsed), parsed);
            return [
                ...drawings.map((d): AssetOutput => ({ kind: 'floorplan', id: d.id, drawing: d.drawing })),
                { kind: 'location', id, location },
            ];
        },
    };
}
