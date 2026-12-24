/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { CHECKLISTS_ASSET_ID, xgChecklistsFile } from './checklists.js';
import {
    isCoreInput,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import {
    XG_DISC_DIRS,
    XG_US_BUILDS,
    openXgDiscFs,
    parseXgChapterRuns,
    type XgDiscFs,
} from './addresses.js';
import { extractXgIcons } from './icons.js';
import { XG_CHAPTER_MISSIONS } from './items.js';
import { buildXgFieldLocationMap, buildXgWorldMap } from './map.js';
import {
    XG_FIELD_LOCATIONS,
    XG_LOCATION_BY_ID,
    XG_WORLD_MAP_ID,
    xgFieldIdsForLocation,
    xgLocationName,
    type XgLocationSpec,
} from './places.js';
import { XG_PORTRAITS_ASSET_ID, xgPortraitOutputs } from './portraits.js';
import {
    extractXgWorldMapData,
    parseXgFieldRoom,
    readXgItemNameTables,
    type XgFieldWalkmesh,
    type XgItemNameTables,
} from './walkmesh.js';

const XG_SERIAL_RE = /^S[LC][UP][SM]-(?:00664|00669|00661|00662|02362|02363)\./i;
const CHAPTERS_ASSET_ID = 'chapters';
const ICONS_ASSET_ID = 'icons';

interface LoadedXgDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly fs: XgDiscFs;
    readonly itemTables: XgItemNameTables;
}

function loadXgDiscs(files: readonly InputFile[]): LoadedXgDisc[] {
    const loaded: LoadedXgDisc[] = [];
    for (const file of files) {
        if (isCoreInput(file.name)) continue;
        const disc = openPsxDisc(file);
        if (!disc) continue;
        if (!XG_US_BUILDS.has(disc.buildId) && !XG_SERIAL_RE.test(disc.buildId)) continue;
        const fsView = openXgDiscFs(disc);
        loaded.push({
            file,
            disc,
            fs: fsView,
            itemTables: readXgItemNameTables(fsView),
        });
    }
    loaded.sort((a, b) => a.fs.discNumber - b.fs.discNumber);
    return loaded;
}

function pickFieldBundle(fieldId: number, discs: readonly LoadedXgDisc[]): Uint8Array | null {
    const fileIndex = 184 + fieldId * 2;
    for (const d of discs) {
        if (d.fs.fileSize(XG_DISC_DIRS.field, fileIndex) > 64) {
            const bytes = d.fs.readFile(XG_DISC_DIRS.field, fileIndex);
            if (bytes && bytes.byteLength > 64) return bytes;
        }
    }
    return null;
}

function locationHasAnyField(loc: XgLocationSpec, discs: readonly LoadedXgDisc[]): boolean {
    for (const fid of xgFieldIdsForLocation(loc)) {
        const fileIndex = 184 + fid * 2;
        if (discs.some(d => d.fs.fileSize(XG_DISC_DIRS.field, fileIndex) > 64)) {
            return true;
        }
    }
    return false;
}

function extractChapterLabels(xgFs: XgDiscFs): AssetOutput {
    const raw = xgFs.readFile(XG_DISC_DIRS.textTables, 1);
    if (!raw) {
        throw new Error('Xenogears Dir 0x11 File 1 (scenario chapter labels) missing from disc');
    }
    const runs = parseXgChapterRuns(raw);
    const missions: Record<string, string> = {};
    for (const ch of XG_CHAPTER_MISSIONS) {
        const run = runs[ch.index];
        missions[ch.id] = run?.title || ch.fallbackTitle;
    }
    return {
        kind: 'labels',
        id: CHAPTERS_ASSET_ID,
        missions,
    };
}

export function xgExtractor(): AssetExtractor {
    return {
        listAssets(files: InputFile[]): AssetList {
            const nonCore = files.filter(f => !isCoreInput(f.name));
            const discs = loadXgDiscs(nonCore);
            if (discs.length === 0) {
                const other = nonCore
                    .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                    .find(f => f.id && XG_SERIAL_RE.test(f.id));
                return {
                    assets: [],
                    notes: [
                        other
                            ? `${other.name} is Xenogears ${other.id}; assets are built from the US release (SLUS-00664 / SLUS-00669).`
                            : 'No Xenogears US disc image found: choose your SLUS-00664 / SLUS-00669 .bin or .iso dump.',
                    ],
                };
            }

            const primary = discs[0];
            if (!primary) return { assets: [], notes: [] };
            const assets: AssetList['assets'] = [
                { id: ICONS_ASSET_ID, label: 'Character Portraits & HUD Icons' },
                { id: XG_PORTRAITS_ASSET_ID, label: 'Portraits of the people in Ref' },
            ];
            if (primary.fs.fileSize(XG_DISC_DIRS.textTables, 5) > 0) {
                assets.push({ id: CHECKLISTS_ASSET_ID, label: 'Deathblows still to learn' });
            }
            if (primary.fs.fileSize(XG_DISC_DIRS.textTables, 1) > 0) {
                assets.push({ id: CHAPTERS_ASSET_ID, label: 'Scenario Save-Block Chapter Titles' });
            }
            if (primary.fs.fileSize(XG_DISC_DIRS.worldmap, 46) > 0) {
                assets.push({ id: XG_WORLD_MAP_ID, label: xgLocationName(XG_WORLD_MAP_ID) });
            }
            for (const loc of XG_FIELD_LOCATIONS) {
                if (locationHasAnyField(loc, discs)) {
                    assets.push({ id: loc.id, label: loc.name });
                }
            }

            return { assets, notes: [] };
        },

        buildAsset(assetId: string, files: InputFile[]): AssetOutput[] {
            const discs = loadXgDiscs(files);
            const primary = discs[0];
            if (!primary) {
                throw new Error('No supported Xenogears disc image found');
            }

            if (assetId === ICONS_ASSET_ID) {
                return extractXgIcons(primary.fs);
            }
            if (assetId === XG_PORTRAITS_ASSET_ID) {
                return xgPortraitOutputs(primary.fs);
            }
            if (assetId === CHAPTERS_ASSET_ID) {
                return [extractChapterLabels(primary.fs)];
            }
            if (assetId === CHECKLISTS_ASSET_ID) {
                const json = JSON.stringify(xgChecklistsFile(primary.fs));
                return [{ kind: 'notes', id: CHECKLISTS_ASSET_ID, json }];
            }
            if (assetId === XG_WORLD_MAP_ID) {
                const wm = extractXgWorldMapData(primary.fs);
                if (!wm) throw new Error('Xenogears World Map radar data missing from disc');
                const { drawings, location } = buildXgWorldMap(wm);
                return [
                    ...drawings.map(
                        ({ id, drawing }): AssetOutput => ({
                            kind: 'floorplan',
                            id,
                            drawing,
                        }),
                    ),
                    {
                        kind: 'location',
                        id: XG_WORLD_MAP_ID,
                        location,
                    },
                ];
            }

            const loc = XG_LOCATION_BY_ID.get(assetId);
            if (!loc) {
                throw new Error(`Unknown Xenogears asset "${assetId}"`);
            }

            const rooms: XgFieldWalkmesh[] = [];
            for (const fid of xgFieldIdsForLocation(loc)) {
                const bundle = pickFieldBundle(fid, discs);
                if (!bundle) continue;
                const parsed = parseXgFieldRoom(fid, bundle);
                if (parsed) rooms.push(parsed);
            }

            const { drawings, location } = buildXgFieldLocationMap(loc, rooms, primary.itemTables);
            return [
                ...drawings.map(
                    ({ id, drawing }): AssetOutput => ({
                        kind: 'floorplan',
                        id,
                        drawing,
                    }),
                ),
                {
                    kind: 'location',
                    id: loc.id,
                    location,
                },
            ];
        },
    };
}
