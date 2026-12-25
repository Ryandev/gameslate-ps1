/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import {
    isCoreInput,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { LOM_US_BUILD } from './addresses.js';
import { extractLomIcons } from './icons.js';
import { buildLomLandMap, buildLomWorldMapGrid, lomPictureOnMap } from './map.js';
import { LOM_LANDS } from './places.js';
import { LOM_PORTRAITS_ID, lomPortraitOutputs } from './portraits.js';
import {
    extractLomEventLabels,
    indexLomDiscScenes,
    type LomDiscIndex,
} from './skmap.js';

const LOM_SERIAL_RE = /^S[LC][UP][SM]-(?:01013|02170)\./i;
const ICONS_ASSET_ID = 'icons';
const EVENTS_ASSET_ID = 'events';
const WORLD_MAP_ASSET_ID = 'world-map';
const PICTURE_ENCODING = { format: 'webp', quality: 90 } as const;

interface ParsedLomDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly index: LomDiscIndex;
}

export function lomExtractor(): AssetExtractor {
    let cached: ParsedLomDisc | null = null;

    const loadDisc = (inputs: readonly InputFile[]): ParsedLomDisc | null => {
        for (const file of inputs) {
            if (isCoreInput(file.name)) continue;
            if (cached?.file === file) return cached;
            const disc = openPsxDisc(file);
            if (disc && disc.buildId === LOM_US_BUILD) {
                cached = {
                    file,
                    disc,
                    index: indexLomDiscScenes(disc),
                };
                return cached;
            }
        }
        return null;
    };

    return {
        listAssets(inputs): AssetList {
            const nonCore = inputs.filter(f => !isCoreInput(f.name));
            const matching = nonCore.find(f => openPsxDisc(f)?.buildId === LOM_US_BUILD);
            if (matching) {
                return {
                    /* LOM-05: the maps, each naming its place so the player's own is built first
                     * (MAP-51), then the icons and titles they do without until then */
                    assets: [
                        {
                            id: WORLD_MAP_ASSET_ID,
                            label: "Fa'Diel 6x6 Land Make World Map",
                            locations: [WORLD_MAP_ASSET_ID],
                        },
                        ...LOM_LANDS.map(land => ({
                            id: land.id,
                            label: `${land.name} map`,
                            locations: [land.id],
                        })),
                        { id: ICONS_ASSET_ID, label: 'Artifact, Mana Spirit, and HUD icons' },
                        { id: LOM_PORTRAITS_ID, label: 'Pictures of the characters' },
                        { id: EVENTS_ASSET_ID, label: 'Event quest titles' },
                    ],
                    notes: [],
                };
            }
            const other = nonCore
                .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                .find(f => f.id && LOM_SERIAL_RE.test(f.id));
            return {
                assets: [],
                notes: [
                    other
                        ? `${other.name} is Legend of Mana ${other.id}; maps and icons are built from the US disc (${LOM_US_BUILD}).`
                        : 'No Legend of Mana US disc image found: choose your SLUS-01013 .bin or .iso dump.',
                ],
            };
        },

        buildAsset(id, inputs): AssetOutput[] {
            const parsed = loadDisc(inputs);
            if (!parsed) throw new Error('no Legend of Mana US disc image in the chosen files');

            if (id === ICONS_ASSET_ID) {
                return extractLomIcons(parsed.disc);
            }
            if (id === LOM_PORTRAITS_ID) {
                return lomPortraitOutputs(parsed.disc);
            }
            if (id === EVENTS_ASSET_ID) {
                return [
                    {
                        kind: 'labels',
                        id: EVENTS_ASSET_ID,
                        missions: extractLomEventLabels(parsed.disc),
                    },
                ];
            }
            if (id === WORLD_MAP_ASSET_ID) {
                const { drawings, location } = buildLomWorldMapGrid();
                return [
                    ...drawings.map(
                        ({ id: drawingId, drawing }): AssetOutput => ({
                            kind: 'floorplan',
                            id: drawingId,
                            drawing,
                        }),
                    ),
                    { kind: 'location', id: WORLD_MAP_ASSET_ID, location },
                ];
            }

            const land = LOM_LANDS.find(l => l.id === id);
            if (!land) throw new Error(`unknown Legend of Mana location "${id}"`);
            const { drawings, location } = buildLomLandMap(
                { id: land.id, name: land.name },
                parsed.index.landRooms(land.id),
                parsed.index.findLand,
            );
            return [
                ...drawings.flatMap(({ id: drawingId, drawing, room, fit }): AssetOutput[] => [
                    { kind: 'floorplan', id: drawingId, drawing },
                    {
                        kind: 'image',
                        id: drawingId,
                        purpose: 'map',
                        encoding: PICTURE_ENCODING,
                        ...lomPictureOnMap(parsed.index.picture(room), fit),
                    },
                ]),
                { kind: 'location', id: land.id, location },
            ];
        },
    };
}
