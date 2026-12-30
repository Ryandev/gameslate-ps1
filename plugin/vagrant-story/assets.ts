/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import {
    isCoreInput,
    type AssetDescriptor,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { VS_EXE_ZONE_MAP_FILE_OFFSET, VS_MAINMENU_ITEM_ACTIONS_OFFSET, VS_US_BUILD } from './addresses.js';
import { CHECKLISTS_ASSET_ID, vsChecklistsFile } from './checklists.js';
import { extractVsIcons } from './icons.js';
import { buildVsAreaMap, fitNorthUp, vsDrawingId } from './map.js';
import { readVsMesh, readVsZoneVram } from './mesh.js';
import {
    parseVsArmRoomTitles,
    parseVsMenu5DoorTables,
    parseVsMpdRoom,
    readVsZoneMapLookup,
    type VsRoomFloorplan,
} from './mpd.js';
import { paintRoom, type PaintedRoom } from './painted.js';
import { VS_AREAS, type VsAreaSpec } from './places.js';
import { VS_PORTRAITS_ID, vsPortraitOutputs } from './portraits.js';

const VS_SERIAL_RE = /^S[LC][UP][SM]-(?:01040|02377)\./i;
const ICONS_ASSET_ID = 'icons';
const PICTURE_ENCODING = { format: 'webp', quality: 85 } as const;

/*
 * An area's rooms are painted in a part of their own, after every area's outlines: the Map has a
 * plan and its pins for everywhere before any picture is waited for.
 */
const PICTURE_PREFIX = 'picture-';
/* a picture is 4 MB until it's packed, and four parts are painted at once: a whole area a part took 1.6 GB at its peak, eight rooms 1.1 */
const ROOMS_A_PART = 8;

interface PicturePart {
    readonly area: VsAreaSpec;
    /** the area's first room in this part, by its place among them */
    readonly from: number;
    readonly asset: AssetDescriptor;
}

const PICTURE_PARTS = VS_AREAS.flatMap((area): PicturePart[] => {
    const count = Math.ceil(area.rooms / ROOMS_A_PART);
    return Array.from({ length: count }, (_, i) => ({
        area,
        from: i * ROOMS_A_PART,
        asset: {
            id: `${PICTURE_PREFIX}${area.id}${i > 0 ? `-${i + 1}` : ''}`,
            label: `${area.name}: pictures${count > 1 ? ` (${i + 1} of ${count})` : ''}`,
            locations: [area.id],
        },
    }));
});

interface ParsedVsDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly roomsByScene: ReadonlyMap<number, readonly VsRoomFloorplan[]>;
    readonly sceneByMpd: ReadonlyMap<number, number>;
    readonly roomTitles: ReadonlyMap<number, string>;
}

function indexVsDiscRooms(file: InputFile, disc: PsxDisc): ParsedVsDisc {
    const lookup = readVsZoneMapLookup(disc.exe.bytes);
    const menu5Entry = disc.findFile('MENU/MENU5.PRG');
    const menu5 = menu5Entry
        ? parseVsMenu5DoorTables(disc.readRange(menu5Entry.lba, menu5Entry.size))
        : undefined;

    const roomTitles = new Map<number, string>();
    for (let sceneId = 1; sceneId <= 30; sceneId++) {
        const armEntry = disc.findFile(`SMALL/SCEN${sceneId.toString().padStart(3, '0')}.ARM`);
        if (!armEntry || armEntry.size === 0) continue;
        parseVsArmRoomTitles(disc.readRange(armEntry.lba, armEntry.size), lookup, roomTitles);
    }

    const byScene = new Map<number, VsRoomFloorplan[]>();
    const sceneByMpd = new Map<number, number>();

    for (const mpdId of lookup.activeMpdIds) {
        const name = `MAP/MAP${mpdId.toString().padStart(3, '0')}.MPD`;
        const entry = disc.findFile(name);
        if (!entry || entry.size === 0) {
            throw new Error(`${name} listed in vs_main_locationZoneMapIds is missing on disc`);
        }
        const parsed = parseVsMpdRoom(
            mpdId,
            disc.readRange(entry.lba, entry.size),
            lookup,
            menu5,
        );
        if (!parsed) {
            throw new Error(`${name} has malformed MPD header or zero walkable tiles`);
        }
        sceneByMpd.set(mpdId, parsed.sceneId);
        const list = byScene.get(parsed.sceneId) ?? [];
        list.push(parsed);
        byScene.set(parsed.sceneId, list);
    }

    return { file, disc, roomsByScene: byScene, sceneByMpd, roomTitles };
}

/** The end of `vs_mainMenu_miscItemToActionMap`: 135 misc items, ids 323 to 457. */
const ITEM_ACTIONS_BYTES = 135;

function readItemActions(disc: PsxDisc): Uint8Array {
    const entry = disc.findFile('MENU/MAINMENU.PRG');
    const end = VS_MAINMENU_ITEM_ACTIONS_OFFSET + ITEM_ACTIONS_BYTES;
    if (!entry || entry.size < end) throw new Error('MENU/MAINMENU.PRG is missing or truncated on disc');
    return disc.readRange(entry.lba, end).subarray(VS_MAINMENU_ITEM_ACTIONS_OFFSET, end);
}

const three = (id: number): string => id.toString().padStart(3, '0');

function readWhole(disc: PsxDisc, name: string): Uint8Array {
    const entry = disc.findFile(name);
    if (!entry) throw new Error(`${name} is missing on disc`);
    return disc.readRange(entry.lba, entry.size);
}

/** VS-14: the room as the game draws it, from above. */
function pictureOf({ disc }: ParsedVsDisc, room: VsRoomFloorplan): PaintedRoom {
    const zone = disc.exe.bytes[VS_EXE_ZONE_MAP_FILE_OFFSET + 2 * room.mpdId];
    if (zone === undefined) throw new Error(`room ${room.mpdId} is in no zone`);
    const vram = readVsZoneVram(readWhole(disc, `MAP/ZONE${three(zone)}.ZND`));
    const faces = readVsMesh(readWhole(disc, `MAP/MAP${three(room.mpdId)}.MPD`));
    return paintRoom(fitNorthUp(room), faces, vram, room.ground());
}

const areaMap = (area: VsAreaSpec, parsed: ParsedVsDisc): ReturnType<typeof buildVsAreaMap> =>
    buildVsAreaMap(area, parsed.roomsByScene.get(area.sceneId) ?? [], parsed.sceneByMpd, parsed.roomTitles);

/** The place comes again, the same as its outlines' part gives it: the core has screens look again only when a part writes a place (MAP-52). */
function pictureOutputs({ area, from }: PicturePart, parsed: ParsedVsDisc): AssetOutput[] {
    const rooms = parsed.roomsByScene.get(area.sceneId) ?? [];
    if (rooms.length !== area.rooms) throw new Error(`${area.name} has ${rooms.length} rooms on this disc, not ${area.rooms}`);
    return [
        ...rooms.slice(from, from + ROOMS_A_PART).map((room): AssetOutput => ({
            kind: 'image',
            id: vsDrawingId(area.id, rooms, room.mpdId),
            purpose: 'map',
            encoding: PICTURE_ENCODING,
            ...pictureOf(parsed, room),
        })),
        { kind: 'location', id: area.id, location: areaMap(area, parsed).location },
    ];
}

export function vsExtractor(): AssetExtractor {
    let cached: ParsedVsDisc | null = null;

    const loadDisc = (inputs: readonly InputFile[]): ParsedVsDisc | null => {
        for (const file of inputs) {
            if (isCoreInput(file.name)) continue;
            if (cached?.file === file) return cached;
            const disc = openPsxDisc(file);
            if (disc && disc.buildId === VS_US_BUILD) {
                cached = indexVsDiscRooms(file, disc);
                return cached;
            }
        }
        return null;
    };

    return {
        listAssets(inputs): AssetList {
            const nonCore = inputs.filter(f => !isCoreInput(f.name));
            const matching = nonCore.find(f => openPsxDisc(f)?.buildId === VS_US_BUILD);
            if (matching) {
                return {
                    /* VS-10: the maps, each naming its area so the core builds the player's own first
                     * (MAP-51), then those rooms painted, then the icons, people and lists they do without until then */
                    assets: [
                        ...VS_AREAS.map(a => ({ id: a.id, label: `${a.name} map`, locations: [a.id] })),
                        ...PICTURE_PARTS.map(p => p.asset),
                        { id: ICONS_ASSET_ID, label: 'HUD, key, and sigil icons' },
                        { id: VS_PORTRAITS_ID, label: 'Pictures of the characters' },
                        { id: CHECKLISTS_ASSET_ID, label: 'Spells, Break Arts, abilities and rooms still to find' },
                    ],
                    notes: [],
                };
            }
            const other = nonCore
                .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                .find(f => f.id && VS_SERIAL_RE.test(f.id));
            return {
                assets: [],
                notes: [
                    other
                        ? `${other.name} is Vagrant Story ${other.id}; maps are built from the US disc (${VS_US_BUILD}).`
                        : 'No Vagrant Story US disc image found: choose your SLUS-01040 .bin or .iso dump.',
                ],
            };
        },

        buildAsset(id, inputs): AssetOutput[] {
            const parsed = loadDisc(inputs);
            if (!parsed) throw new Error('no Vagrant Story US disc image in the chosen files');
            if (id === ICONS_ASSET_ID) {
                return extractVsIcons(parsed.disc);
            }
            if (id === VS_PORTRAITS_ID) {
                return vsPortraitOutputs(parsed.disc);
            }
            if (id === CHECKLISTS_ASSET_ID) {
                const lists = vsChecklistsFile({
                    exe: parsed.disc.exe.bytes,
                    itemActions: readItemActions(parsed.disc),
                    rooms: [...parsed.roomsByScene.values()].flat(),
                    roomTitles: parsed.roomTitles,
                });
                return [{ kind: 'notes', id: CHECKLISTS_ASSET_ID, json: JSON.stringify(lists) }];
            }
            const part = PICTURE_PARTS.find(p => p.asset.id === id);
            if (part) return pictureOutputs(part, parsed);
            const area = VS_AREAS.find(a => a.id === id);
            if (!area) throw new Error(`unknown Vagrant Story area "${id}"`);
            const { drawings, location } = areaMap(area, parsed);
            return [
                ...drawings.map(
                    ({ id: drawingId, drawing }): AssetOutput => ({
                        kind: 'floorplan',
                        id: drawingId,
                        drawing,
                    }),
                ),
                { kind: 'location', id: area.id, location },
            ];
        },
    };
}
