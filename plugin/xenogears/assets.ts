/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { CHECKLISTS_ASSET_ID, xgChecklistsFile } from './checklists.js';
import {
    isCoreInput,
    type AssetDescriptor,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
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
import { buildXgFieldLocationMap, buildXgWorldMap, xgDrawingId, xgRoomGround, xgWorldFit } from './map.js';
import { readXgMesh, readXgVram } from './mesh.js';
import { paintXgField, type XgPainted } from './painted.js';
import { paintXgWorld } from './painted-world.js';
import { readXgThings, thingsToPaint } from './things.js';
import {
    XG_FIELD_LOCATIONS,
    XG_LOCATION_BY_ID,
    XG_WORLD_MAP_ID,
    xgFieldIdsForLocation,
    xgLocationName,
    type XgLocationSpec,
} from './places.js';
import { XG_GEARS_ASSET_ID, xgGearOutputs } from './gears.js';
import { XG_PORTRAITS_ASSET_ID, xgPortraitOutputs } from './portraits.js';
import {
    extractXgWorldMapData,
    parseXgFieldRoom,
    readXgItemNameTables,
    type XgFieldWalkmesh,
    type XgItemNameTables,
} from './walkmesh.js';

/* only to say that a disc is Xenogears in another release: what is built comes from XG_US_BUILDS alone */
const XG_SERIAL_RE = /^SLUS-(?:00664|00669)\./i;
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
        if (!disc || !XG_US_BUILDS.has(disc.buildId)) continue;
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

/** A field's own file, or with `pictures` the textures that follow it. */
function pickFieldBundle(fieldId: number, discs: readonly LoadedXgDisc[], what: 'field' | 'pictures' = 'field'): Uint8Array | null {
    const fileIndex = 184 + fieldId * 2 + (what === 'field' ? 0 : 1);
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

const PICTURE_ENCODING = { format: 'webp', quality: 85 } as const;
const PICTURE_PREFIX = 'picture-';
const WORLD_PICTURE: AssetDescriptor = {
    id: `${PICTURE_PREFIX}${XG_WORLD_MAP_ID}`,
    label: `${xgLocationName(XG_WORLD_MAP_ID)}: picture`,
    locations: [XG_WORLD_MAP_ID],
};
/* a picture is up to 4 MB until it's packed, and four parts are painted at once */
const ROOMS_A_PART = 8;

/** Some of a place's rooms, painted in a part of their own after every outline: the Map has a plan and its pins for everywhere before any picture is waited for. */
interface PicturePart {
    readonly loc: XgLocationSpec;
    readonly fields: readonly number[];
    readonly asset: AssetDescriptor;
}

function picturePartsOf(loc: XgLocationSpec, discs: readonly LoadedXgDisc[]): PicturePart[] {
    const fields = xgFieldIdsForLocation(loc).filter(f => discs.some(d => d.fs.fileSize(XG_DISC_DIRS.field, 184 + f * 2) > 64));
    const count = Math.ceil(fields.length / ROOMS_A_PART);
    return Array.from({ length: count }, (_, i) => ({
        loc,
        fields: fields.slice(i * ROOMS_A_PART, (i + 1) * ROOMS_A_PART),
        asset: {
            id: `${PICTURE_PREFIX}${loc.id}${i > 0 ? `-${i + 1}` : ''}`,
            label: `${loc.name}: pictures${count > 1 ? ` (${i + 1} of ${count})` : ''}`,
            locations: [loc.id],
        },
    }));
}

const pictureOutput = (id: string, painted: XgPainted): AssetOutput => ({ kind: 'image', id, purpose: 'map', encoding: PICTURE_ENCODING, ...painted });

interface XgPlace extends ReturnType<typeof buildXgFieldLocationMap> {
    readonly rooms: readonly XgFieldWalkmesh[];
}

/** XG-18: the room as the game draws it, from above; none when it can't be told what that is (XG-19), or it's too little (XG-20). */
function pictureOf(loc: XgLocationSpec, rooms: readonly XgFieldWalkmesh[], fieldId: number, discs: readonly LoadedXgDisc[]): AssetOutput[] {
    const room = rooms.find(r => r.fieldId === fieldId);
    const field = pickFieldBundle(fieldId, discs);
    const pictures = pickFieldBundle(fieldId, discs, 'pictures');
    if (!room || !field || !pictures) return [];
    const things = thingsToPaint(readXgThings(field));
    if (things === null) return [];
    const { fit, ground } = xgRoomGround(room);
    const painted = paintXgField(fit, readXgMesh(field, things), readXgVram(pictures), ground);
    return painted ? [pictureOutput(xgDrawingId(loc.id, rooms, fieldId), painted)] : [];
}

export function xgExtractor(): AssetExtractor {
    let lastPlace: { readonly loc: XgLocationSpec; readonly inputs: string; readonly place: XgPlace } | null = null;

    /** A place's rooms and its map. The last one is kept: its pictures come in several parts. */
    const placeOf = (loc: XgLocationSpec, discs: readonly LoadedXgDisc[]): XgPlace => {
        const inputs = discs.map(d => d.file.name).join('\n');
        if (lastPlace?.loc === loc && lastPlace.inputs === inputs) return lastPlace.place;
        const rooms = xgFieldIdsForLocation(loc).flatMap(fid => {
            const bundle = pickFieldBundle(fid, discs);
            const room = bundle && parseXgFieldRoom(fid, bundle);
            return room ? [room] : [];
        });
        const place = { rooms, ...buildXgFieldLocationMap(loc, rooms, discs[0]?.itemTables) };
        lastPlace = { loc, inputs, place };
        return place;
    };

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
            const places = XG_FIELD_LOCATIONS.filter(loc => locationHasAnyField(loc, discs));
            const hasWorld = primary.fs.fileSize(XG_DISC_DIRS.worldmap, 46) > 0;
            /* XG-21: the maps, each naming its place so the core builds the player's own first (MAP-51),
             * then those places painted, then the icons, people and lists they do without until then */
            const assets: AssetList['assets'] = [
                ...(hasWorld ? [{ id: XG_WORLD_MAP_ID, label: xgLocationName(XG_WORLD_MAP_ID), locations: [XG_WORLD_MAP_ID] }] : []),
                ...places.map(loc => ({ id: loc.id, label: loc.name, locations: [loc.id] })),
                ...(hasWorld ? [WORLD_PICTURE] : []),
                ...places.flatMap(loc => picturePartsOf(loc, discs)).map(p => p.asset),
                { id: ICONS_ASSET_ID, label: 'Character Portraits & HUD Icons' },
                { id: XG_PORTRAITS_ASSET_ID, label: 'Portraits of the people in Ref' },
                { id: XG_GEARS_ASSET_ID, label: 'Pictures of the Gears' },
            ];
            if (primary.fs.fileSize(XG_DISC_DIRS.textTables, 5) > 0) {
                assets.push({ id: CHECKLISTS_ASSET_ID, label: 'Deathblows still to learn' });
            }
            if (primary.fs.fileSize(XG_DISC_DIRS.textTables, 1) > 0) {
                assets.push({ id: CHAPTERS_ASSET_ID, label: 'Scenario Save-Block Chapter Titles' });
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
            if (assetId === XG_GEARS_ASSET_ID) {
                return xgGearOutputs(primary.fs);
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

            if (assetId === WORLD_PICTURE.id) {
                const wm = extractXgWorldMapData(primary.fs);
                if (!wm) throw new Error('Xenogears World Map radar data missing from disc');
                return [
                    pictureOutput(XG_WORLD_MAP_ID, paintXgWorld(primary.fs, xgWorldFit(wm))),
                    { kind: 'location', id: XG_WORLD_MAP_ID, location: buildXgWorldMap(wm).location },
                ];
            }
            const part = XG_FIELD_LOCATIONS.flatMap(l => picturePartsOf(l, discs)).find(p => p.asset.id === assetId);
            if (part) {
                const { rooms, location } = placeOf(part.loc, discs);
                /* the place comes again, the same as its outlines' part gives it: the core has screens
                 * look again only when a part writes a place (MAP-52) */
                return [...part.fields.flatMap(f => pictureOf(part.loc, rooms, f, discs)), { kind: 'location', id: part.loc.id, location }];
            }

            const loc = XG_LOCATION_BY_ID.get(assetId);
            if (!loc) {
                throw new Error(`Unknown Xenogears asset "${assetId}"`);
            }
            const { drawings, location } = placeOf(loc, discs);
            return [
                ...drawings().map(({ id, drawing }): AssetOutput => ({ kind: 'floorplan', id, drawing })),
                { kind: 'location', id: loc.id, location },
            ];
        },
    };
}
