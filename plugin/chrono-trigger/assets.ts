import {
    isCoreInput,
    type AssetDescriptor,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { CT_DISC_FILES, CT_US_BUILD } from './addresses.js';
import { CHECKLISTS_ASSET_ID, ctChecklistsFile } from './checklists.js';
import { CT_ENEMIES_ASSET_ID, ctEnemyNotes, readCtDiscFoes } from './enemies.js';
import { extractCtIcons } from './icons.js';
import { buildCtFieldLocationMap, buildCtOverworldMap, ctDrawingId } from './map.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS, type CtFieldLocationSpec } from './places.js';
import { drawCtRoom, drawCtWorld } from './render.js';
import type { CtRoomPackage } from './room-tiles.js';
import {
    parseCtDiscMetadata,
    parseCtFieldRoomGrid,
    parseCtOverworldGrid,
    readCtRoomPackage,
    type CtDiscMetadata,
    type CtFieldRoomGrid,
} from './terrain.js';
import type { CtPicture } from './tiles.js';
import { readCtWorldPictures } from './world-tiles.js';

const CT_SERIAL_RE = /^S[LC][UP][SM]-01363\./i;
const ICONS_ASSET_ID = 'icons';
const CHAPTER_LABELS_ASSET_ID = 'chapters';

/* flat colours and sharp edges: lossless is what suits them, and what the icons are written in */
const PICTURE_ENCODING = { format: 'webp', lossless: true } as const;

/*
 * A place's rooms are drawn in parts of their own, after its plans: the Map has every place's
 * plan and pins before any picture is waited for. A part holds as many rooms as stay well inside
 * what one part may put out.
 */
const PICTURE_PREFIX = 'picture-';
const ROOMS_A_PART = 16;

interface CtPicturePart {
    readonly asset: AssetDescriptor;
    readonly place: CtFieldLocationSpec;
    readonly mapIds: readonly number[];
}

function pictureParts(place: CtFieldLocationSpec): CtPicturePart[] {
    const count = Math.ceil(place.mapIds.length / ROOMS_A_PART);
    return Array.from({ length: count }, (_, i) => ({
        asset: {
            id: `${PICTURE_PREFIX}${place.id}${i > 0 ? `-${i + 1}` : ''}`,
            label: `${place.name}: pictures${count > 1 ? ` (${i + 1} of ${count})` : ''}`,
            locations: [place.id],
        },
        place,
        mapIds: place.mapIds.slice(i * ROOMS_A_PART, (i + 1) * ROOMS_A_PART),
    }));
}

const PICTURE_PARTS: readonly CtPicturePart[] = CT_FIELD_LOCATIONS.flatMap(pictureParts);

interface CachedCtDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly submapLba: number;
    readonly meta: CtDiscMetadata;
}

export function ctExtractor(): AssetExtractor {
    let cached: CachedCtDisc | null = null;

    const loadDisc = (inputs: readonly InputFile[]): CachedCtDisc | null => {
        for (const file of inputs) {
            if (isCoreInput(file.name)) continue;
            if (cached?.file === file) return cached;
            const disc = openPsxDisc(file);
            if (disc && disc.buildId === CT_US_BUILD) {
                const submap = disc.findFile(CT_DISC_FILES.SUBMAP_DAT);
                if (!submap) {
                    throw new Error(`Missing ${CT_DISC_FILES.SUBMAP_DAT} on Chrono Trigger disc`);
                }
                cached = {
                    file,
                    disc,
                    submapLba: submap.lba,
                    meta: parseCtDiscMetadata(disc),
                };
                return cached;
            }
        }
        return null;
    };

    return {
        listAssets(inputs): AssetList {
            const nonCore = inputs.filter(f => !isCoreInput(f.name));
            const matching = nonCore.find(f => openPsxDisc(f)?.buildId === CT_US_BUILD);
            if (matching) {
                return {
                    assets: [
                        { id: ICONS_ASSET_ID, label: 'Character portraits & equipment/tech icons' },
                        { id: CHAPTER_LABELS_ASSET_ID, label: 'Official Chrono Trigger chapter titles' },
                        { id: CHECKLISTS_ASSET_ID, label: 'Techs and treasure chests still to find' },
                        { id: CT_ENEMIES_ASSET_ID, label: 'What each enemy is weak to' },
                        ...CT_ERA_WORLDS.map(w => ({
                            id: w.id,
                            label: `${w.name} world map`,
                            locations: [w.id],
                        })),
                        ...CT_FIELD_LOCATIONS.map(l => ({
                            id: l.id,
                            label: `${l.name} floorplans`,
                            locations: [l.id],
                        })),
                        ...PICTURE_PARTS.map(p => p.asset),
                    ],
                    notes: [],
                };
            }
            const other = nonCore
                .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                .find(f => f.id && CT_SERIAL_RE.test(f.id));
            return {
                assets: [],
                notes: [
                    other
                        ? `${other.name} is Chrono Trigger ${other.id}; assets are built from the US disc (${CT_US_BUILD}).`
                        : 'No Chrono Trigger US disc image found: choose your SLUS-01363 .bin or .iso dump.',
                ],
            };
        },

        buildAsset(id, inputs): AssetOutput[] {
            const parsed = loadDisc(inputs);
            if (!parsed) {
                throw new Error('no Chrono Trigger US disc image in the chosen files');
            }
            if (id === ICONS_ASSET_ID) {
                return extractCtIcons(parsed.disc);
            }
            if (id === CHAPTER_LABELS_ASSET_ID) {
                return [
                    {
                        kind: 'labels',
                        id: CHAPTER_LABELS_ASSET_ID,
                        missions: { ...parsed.meta.chapterLabels },
                    },
                ];
            }
            if (id === CHECKLISTS_ASSET_ID) {
                const lists = ctChecklistsFile(parsed.meta);
                return [{ kind: 'notes', id: CHECKLISTS_ASSET_ID, json: JSON.stringify(lists) }];
            }
            if (id === CT_ENEMIES_ASSET_ID) {
                const notes = ctEnemyNotes(readCtDiscFoes(parsed.disc), parsed.meta.readScript);
                return [{ kind: 'notes', id: CT_ENEMIES_ASSET_ID, json: JSON.stringify(notes) }];
            }
            const eraWorld = CT_ERA_WORLDS.find(w => w.id === id);
            if (eraWorld) {
                const grid = parseCtOverworldGrid(parsed.disc, eraWorld.eraIndex, parsed.meta);
                const picture = drawCtWorld(readCtWorldPictures(parsed.disc, eraWorld.eraIndex));
                return [...mapOutputs(eraWorld.id, buildCtOverworldMap(grid)), pictureOutput(eraWorld.id, picture)];
            }
            const part = PICTURE_PARTS.find(p => p.asset.id === id);
            if (part) return pictureOutputs(part, parsed);
            const place = CT_FIELD_LOCATIONS.find(l => l.id === id);
            if (!place) throw new Error(`unknown Chrono Trigger location "${id}"`);
            return mapOutputs(place.id, placeMap(place, parsed));
        },
    };
}

type CtBuiltMap = ReturnType<typeof buildCtFieldLocationMap>;

const mapOutputs = (id: string, { drawings, location }: CtBuiltMap): AssetOutput[] => [
    ...drawings.map((d): AssetOutput => ({ kind: 'floorplan', id: d.id, drawing: d.drawing })),
    { kind: 'location', id, location },
];

const pictureOutput = (id: string, picture: CtPicture): AssetOutput => ({
    kind: 'image',
    id,
    purpose: 'map',
    encoding: PICTURE_ENCODING,
    ...picture,
});

function readRoom(mapId: number, from: CachedCtDisc): { pkg: CtRoomPackage; grid: CtFieldRoomGrid } {
    const pkg = readCtRoomPackage(from.disc, from.submapLba, mapId);
    return { pkg, grid: parseCtFieldRoomGrid(pkg, mapId, from.meta) };
}

const placeMap = (place: CtFieldLocationSpec, from: CachedCtDisc): CtBuiltMap =>
    buildCtFieldLocationMap(place, place.mapIds.map(m => readRoom(m, from).grid));

/**
 * One part of a place's rooms, drawn, with a note of any that keep their outline and why. The place
 * comes again, the same as its plans' part gives it: the core tells screens to look again only
 * when a part writes a place (MAP-52).
 */
function pictureOutputs({ asset, place, mapIds }: CtPicturePart, from: CachedCtDisc): AssetOutput[] {
    const pictures: AssetOutput[] = [];
    const outlineOnly: { room: number; why: string }[] = [];
    for (const mapId of mapIds) {
        const { pkg, grid } = readRoom(mapId, from);
        const drawn = drawCtRoom(grid, pkg, { mapHeaders: from.meta.mapHeaders, colours: from.meta.roomColours });
        if (drawn.kind === 'drawn') pictures.push(pictureOutput(ctDrawingId(place, mapId), drawn.picture));
        else outlineOnly.push({ room: mapId, why: drawn.why });
    }
    return [
        { kind: 'location', id: place.id, location: placeMap(place, from).location },
        ...pictures,
        { kind: 'notes', id: asset.id, json: JSON.stringify({ outlineOnly }) },
    ];
}
