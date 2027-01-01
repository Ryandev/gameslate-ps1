import type { PsxDisc } from '../psx-iso.js';
import {
    CT_DISC_FILES,
    CT_DISC_OFFSETS,
    CT_SCRIPT,
    decodeCtFixedText,
    decodeCtMenuText,
} from './addresses.js';
import { CT_MAIN_CHAPTERS } from './items.js';
import { inOrderOfWaysBack } from '../doors.js';
import { decompressCtSnesLz } from './lz.js';
import { openCtRoomPackage, type CtRoomPackage } from './room-tiles.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS, ctRoomTitle, ctWorldPinName, getCtPlaceForMapId } from './places.js';
import { ctPickupPins, type CtPickupPinSpec } from './pickups.js';
import { CT_STORY_PLACE_ID } from './rooms.js';
import { findCtPickups } from './scripts.js';

/*
 * Clean-room binary decoders for Chrono Trigger US (`SLUS-01363`):
 * - `GAME1/K_NEW3.BIN`: 244 English Item Names, 117 Tech Names, 249 Treasure Chests, 496 Map Headers
 * - `ROM.BIN @ 0x250000`: 814 7-byte Field Exits (doorways, stairs, and Era Overworld entrances)
 * - `ROM.BIN @ 0x36A000`: every room's script, read for the sealed chests and things on the ground in it
 * - `GAME2/MC_WRITE.BIN @ 0xD85C`: 26 official Chapter Titles (`labels` asset)
 * - `GAME1/KAZ_ROM.BIN @ 0x7FD00`: 8 Era Overworld `96x64` (`1536x1024` px) continent/ocean/mountain grids
 * - `DATA/SUBMAP.DAT`: 496 Field Map packages (`0xB000` B stride, `ptrs[9]` 3-byte RLE collision grid)
 */

export type CtFieldTileKind = 'floor' | 'stairs' | 'blocked';
export type CtOverworldTileKind = 'ocean' | 'land' | 'forest' | 'mountain';

export interface CtChestPinSpec {
    readonly chestIndex: number; // 1..248 (`collectedBy` bit index in `chests` flagSet)
    readonly mapId: number;
    readonly tileX: number;
    readonly tileY: number;
    /** what is in it, which its pin's name never says (CT-19); null when the disc names nothing */
    readonly contents: string | null;
}

export interface CtExitPinSpec {
    readonly exitIndex: number;
    readonly srcMapId: number;
    /** the middle of it, where its pin is */
    readonly tileX: number;
    readonly tileY: number;
    /** every tile that takes the party through */
    readonly tiles: ReadonlyArray<readonly [x: number, y: number]>;
    readonly destMapId: number;
    readonly destTileX: number;
    readonly destTileY: number;
    readonly label: string;
    readonly toLocationId: string;
    readonly toRoomId?: number;
}

export interface CtOverworldEntranceSpec {
    /** its place on the disc's list, which its pin goes by */
    readonly index: number;
    readonly eraMapId: number;
    readonly tile8X: number; // 0..191 (8x8 px tile -> pixel = tile8 * 8 + 4)
    readonly tile8Y: number; // 0..127
    readonly fieldMapId: number;
    readonly toLocationId: string;
    readonly label: string;
    readonly kind: 'town' | 'dungeon' | 'time_gate';
}

export interface CtDiscMetadata {
    readonly itemNames: readonly string[];
    readonly techNames: readonly string[];
    readonly chapterLabels: Readonly<Record<string, string>>;
    readonly mapHeaders: Uint8Array;
    /** every set of room colours, one after another (`kNew3RoomColoursOff`) */
    readonly roomColours: Uint8Array;
    readonly chestsByMap: ReadonlyMap<number, readonly CtChestPinSpec[]>;
    readonly exitsByMap: ReadonlyMap<number, readonly CtExitPinSpec[]>;
    readonly overworldEntrances: ReadonlyMap<number, readonly CtOverworldEntranceSpec[]>;
    /** a room's script, unpacked when it's asked for */
    readonly readScript: (mapId: number) => Uint8Array;
}

export interface CtFieldRoomGrid {
    readonly mapId: number;
    readonly title: string;
    readonly fullWidth: number;
    readonly fullHeight: number;
    readonly minX: number;
    readonly minY: number;
    readonly maxX: number;
    readonly maxY: number;
    readonly tiles: readonly CtFieldTileKind[]; // `(maxX - minX + 1) * (maxY - minY + 1)` row-major
    readonly chests: readonly CtChestPinSpec[];
    readonly pickups: readonly CtPickupPinSpec[];
    readonly exits: readonly CtExitPinSpec[];
}

export interface CtOverworldGrid {
    readonly mapId: number;
    readonly id: string;
    readonly name: string;
    readonly widthMetatiles: number; // 96 (`96 * 16 = 1536` px)
    readonly heightMetatiles: number; // 64 (`64 * 16 = 1024` px)
    readonly tiles: readonly CtOverworldTileKind[]; // 96 * 64 row-major
    readonly entrances: readonly CtOverworldEntranceSpec[];
}

const CT_STANDING_LEVELS = 0x03;
/* in the third byte: the block's shape stops nobody. Every 600 A.D. house's floor is a full wall with it */
const CT_SHAPE_STOPS_NOBODY = 0x08;

function classifyFieldPropByte(p0: number, standing: number): CtFieldTileKind {
    /*
     * Verified against `Map 0x001` (Crono's House 1F), `Map 0x002` (Crono's Bedroom), and
     * `Map 0x01B` (Leene Square):
     * - `0x04..0x07` and diagonal wall corners (`(p0 & 0x04) !== 0` below `0x50`) are solid walls/furniture.
     * - `0x58..0x5F` are staircases / ladders / level transitions.
     * - `0x00..0x03`, `0x60..0x6F` (under-overhead canopy/bed/archway), and open plaza tiles are walkable floor.
     */
    if (p0 >= 0x58 && p0 <= 0x5f) return 'stairs';
    if (p0 >= 0x04 && p0 <= 0x07) {
        const isFloor = (standing & CT_SHAPE_STOPS_NOBODY) !== 0 && (standing & CT_STANDING_LEVELS) !== 0;
        return isFloor ? 'floor' : 'blocked';
    }
    if (p0 >= 0x10 && p0 < 0x50 && (p0 & 0x04) !== 0) return 'blocked';
    return 'floor';
}

/* from here a block's own shape says how it's climbed: a few of those have no level and are walked on */
const CT_FIRST_CLIMBED = 0x58;
/* and where these stop nobody they are doors, with no level either: their shape alone says which are wall */
const CT_DOORWAYS = { from: 0x38, to: 0x3f };

function isCtStoodOnNowhere(fact: number, standing: number): boolean {
    const isDoorway = fact >= CT_DOORWAYS.from && fact <= CT_DOORWAYS.to && (standing & CT_SHAPE_STOPS_NOBODY) !== 0;
    return (standing & CT_STANDING_LEVELS) === 0 && fact < CT_FIRST_CLIMBED && !isDoorway;
}

/**
 * Where nobody can stand is wall too. The rooms of a dungeon mostly have no other mark for one, and
 * without it each was a plain box (CT-34). A room with no level anywhere says nothing about its walls.
 */
function markCtWalls(
    tiles: CtFieldTileKind[],
    { layers, facts, standing }: CtRoomPackage['layout'],
    part: Pick<CtFieldRoomGrid, 'minX' | 'minY' | 'maxX' | 'maxY'>,
): void {
    const walls: number[] = [];
    let isAnyStoodOn = false;
    for (let y = part.minY; y <= part.maxY; y++) {
        for (let x = part.minX; x <= part.maxX; x++) {
            const i = y * layers[0].width + x;
            if (((standing[i] ?? 0) & CT_STANDING_LEVELS) !== 0) isAnyStoodOn = true;
            if (isCtStoodOnNowhere(facts[i] ?? 0, standing[i] ?? 0)) walls.push(i);
        }
    }
    if (isAnyStoodOn) for (const i of walls) tiles[i] = 'blocked';
}

export function parseCtDiscMetadata(disc: PsxDisc): CtDiscMetadata {
    const kNew3Entry = disc.findFile(CT_DISC_FILES.K_NEW3_BIN);
    if (!kNew3Entry) throw new Error(`Missing ${CT_DISC_FILES.K_NEW3_BIN} on Chrono Trigger disc`);
    const kNew3 = disc.readRange(kNew3Entry.lba, kNew3Entry.size);
    const kView = new DataView(kNew3.buffer, kNew3.byteOffset, kNew3.byteLength);

    /* 1. 244 English Item Names (`0x12400`) & 117 Tech Names (`0x12E67`) */
    const itemNames: string[] = [];
    for (let i = 0; i < CT_DISC_OFFSETS.kNew3ItemCount; i++) {
        const base = CT_DISC_OFFSETS.kNew3ItemNamesOff + i * CT_DISC_OFFSETS.kNew3ItemEntryBytes;
        itemNames.push(decodeCtFixedText(kNew3.subarray(base + 1, base + 11)));
    }
    const techNames: string[] = [];
    for (let i = 0; i < CT_DISC_OFFSETS.kNew3TechCount; i++) {
        const base = CT_DISC_OFFSETS.kNew3TechNamesOff + i * CT_DISC_OFFSETS.kNew3ItemEntryBytes;
        techNames.push(decodeCtFixedText(kNew3.subarray(base, base + 11)));
    }

    /* 2. 496 14-byte Field Map Headers (`0x1D000`) */
    const mapHeaders = kNew3.slice(
        CT_DISC_OFFSETS.kNew3MapHeadersOff,
        CT_DISC_OFFSETS.kNew3MapHeadersOff + CT_DISC_OFFSETS.fieldMapCount * 14,
    );

    /* 3. 249 Treasure Chests (`0x1B000` ptrs + `0x1B402` 4-byte entries) */
    const chestsByMap = new Map<number, CtChestPinSpec[]>();
    const ptr0 = kView.getUint16(CT_DISC_OFFSETS.kNew3ChestPtrsOff, true);
    /* From map 1: map 0 is the title's, and its one empty chest can't be reached */
    for (let mapId = 1; mapId < CT_DISC_OFFSETS.fieldMapCount; mapId++) {
        const pStart = kView.getUint16(CT_DISC_OFFSETS.kNew3ChestPtrsOff + mapId * 2, true);
        const pEnd = kView.getUint16(CT_DISC_OFFSETS.kNew3ChestPtrsOff + (mapId + 1) * 2, true);
        if (pEnd <= pStart) continue;
        const list: CtChestPinSpec[] = [];
        for (let p = pStart; p < pEnd; p += 4) {
            const chestIndex = (p - ptr0) >>> 2;
            const off = CT_DISC_OFFSETS.kNew3ChestPtrsOff + (p - 0xf000);
            const tileX = kNew3[off] ?? 0;
            const tileY = kNew3[off + 1] ?? 0;
            const b2 = kNew3[off + 2] ?? 0;
            const b3 = kNew3[off + 3] ?? 0;
            let contents: string | null = null;
            if ((b3 & 0x80) === 0) {
                const name = itemNames[b2];
                contents = name && name !== 'no item' ? name : null;
            } else if ((b3 & 0xc0) === 0x80) {
                const gold = ((((b3 << 8) | b2) & 0x3fff) * 2).toLocaleString('en-US');
                contents = `${gold} G`;
            }
            list.push({
                chestIndex,
                mapId,
                tileX,
                tileY,
                contents,
            });
        }
        chestsByMap.set(mapId, list);
    }

    /* 4. 814 Field Exits (`ROM.BIN @ 0x250000..0x251A43`) + Overworld Entrances */
    const romEntry = disc.findFile(CT_DISC_FILES.ROM_BIN);
    if (!romEntry) throw new Error(`Missing ${CT_DISC_FILES.ROM_BIN} on Chrono Trigger disc`);
    const exitBuf = disc.readRange(
        romEntry.lba,
        CT_DISC_OFFSETS.romExitTableBytes,
        CT_DISC_OFFSETS.romExitPtrsOff,
    );
    const eView = new DataView(exitBuf.buffer, exitBuf.byteOffset, exitBuf.byteLength);
    const exitsByMap = new Map<number, CtExitPinSpec[]>();
    const overworldMap = new Map<number, Map<string, CtOverworldEntranceSpec>>();

    for (let mapId = 0; mapId < CT_DISC_OFFSETS.fieldMapCount; mapId++) {
        const pStart = eView.getUint16(mapId * 2, true);
        const pEnd = eView.getUint16((mapId + 1) * 2, true);
        if (pEnd <= pStart) continue;
        const list: CtExitPinSpec[] = [];
        let idx = 0;
        for (let p = pStart; p + 7 <= pEnd && p + 7 <= exitBuf.length; p += 7) {
            const srcX = exitBuf[p] ?? 0;
            const srcY = exitBuf[p + 1] ?? 0;
            const spanAttr = exitBuf[p + 2] ?? 0;
            const spanLen = spanAttr & 0x7f;
            const vertical = (spanAttr & 0x80) !== 0;
            const midX = vertical ? srcX : srcX + spanLen / 2;
            const midY = vertical ? srcY + spanLen / 2 : srcY;
            const destWord = eView.getUint16(p + 3, true);
            const destMapId = destWord & 0x01ff;
            const destX = exitBuf[p + 5] ?? 0;
            const destY = exitBuf[p + 6] ?? 0;
            const destPlace = getCtPlaceForMapId(destMapId);
            const destLabel = destPlace.isOverworld
                ? `To ${destPlace.name}`
                : `To ${ctRoomTitle(destMapId)}`;
            list.push({
                exitIndex: idx++,
                srcMapId: mapId,
                tileX: midX,
                tileY: midY,
                tiles: Array.from({ length: spanLen + 1 }, (_, i) =>
                    vertical ? ([srcX, srcY + i] as const) : ([srcX + i, srcY] as const),
                ),
                destMapId,
                destTileX: destX,
                destTileY: destY,
                label: destLabel,
                toLocationId: destPlace.id,
                ...(destPlace.isOverworld ? {} : { toRoomId: destMapId }),
            });

            const srcPlace = getCtPlaceForMapId(mapId);
            /* an ending's copy of a room keeps its door to the world: that's no way in */
            if (destPlace.isOverworld && srcPlace.id !== CT_STORY_PLACE_ID) {
                let byCoord = overworldMap.get(destMapId);
                if (!byCoord) {
                    byCoord = new Map();
                    overworldMap.set(destMapId, byCoord);
                }
                /*
                 * One pin a spot, and one for a building with two doors side by side: but two buildings
                 * side by side are two pins.
                 */
                const label = ctWorldPinName(mapId);
                const near = (e: CtOverworldEntranceSpec): boolean =>
                    Math.round(e.tile8X / 4) === Math.round(destX / 4) &&
                    Math.round(e.tile8Y / 4) === Math.round(destY / 4);
                const key = `${destX}:${destY}`;
                if (!byCoord.has(key) && ![...byCoord.values()].some(e => e.label === label && near(e))) {
                    const kind: 'town' | 'dungeon' | 'time_gate' =
                        srcPlace.id.includes('canyon') || srcPlace.id.includes('bangor')
                            ? 'time_gate'
                            : srcPlace.id.includes('cave') ||
                                srcPlace.id.includes('mts') ||
                                srcPlace.id.includes('forest') ||
                                srcPlace.id.includes('cathedral') ||
                                srcPlace.id.includes('castle') && srcPlace.id.includes('magus') ||
                                srcPlace.id.includes('fort') ||
                                srcPlace.id.includes('claw') ||
                                srcPlace.id.includes('arris') ||
                                srcPlace.id.includes('factory') ||
                                srcPlace.id.includes('geno') ||
                                srcPlace.id.includes('sun') ||
                                srcPlace.id.includes('death') ||
                                srcPlace.id.includes('lair') ||
                                srcPlace.id.includes('woe') ||
                                srcPlace.id.includes('ruins') ||
                                srcPlace.id.includes('desert')
                              ? 'dungeon'
                              : 'town';
                    byCoord.set(key, {
                        index: byCoord.size,
                        eraMapId: destMapId,
                        tile8X: destX,
                        tile8Y: destY,
                        fieldMapId: mapId,
                        toLocationId: srcPlace.id,
                        label,
                        kind,
                    });
                }
            }
        }
        exitsByMap.set(mapId, list);
    }

    const overworldEntrances = new Map<number, readonly CtOverworldEntranceSpec[]>();
    for (const [eraMapId, byCoord] of overworldMap) {
        overworldEntrances.set(eraMapId, [...byCoord.values()]);
    }

    /* 5. 26 Official Chapter Titles (`GAME2/MC_WRITE.BIN @ 0xD85C`) */
    const mcWriteEntry = disc.findFile(CT_DISC_FILES.MC_WRITE_BIN);
    if (!mcWriteEntry) throw new Error(`Missing ${CT_DISC_FILES.MC_WRITE_BIN} on Chrono Trigger disc`);
    const mcWrite = disc.readRange(mcWriteEntry.lba, mcWriteEntry.size);
    const mcView = new DataView(mcWrite.buffer, mcWrite.byteOffset, mcWrite.byteLength);
    const chapterLabels: Record<string, string> = {};
    for (let i = 0; i < CT_DISC_OFFSETS.mcWriteChapterCount; i++) {
        const ptrVa = mcView.getUint32(CT_DISC_OFFSETS.mcWriteChapterPtrsOff + i * 4, true);
        const fileOff = ptrVa - CT_DISC_OFFSETS.mcWriteLoadVa;
        const spec = CT_MAIN_CHAPTERS[i];
        if (spec && fileOff >= 0 && fileOff < mcWrite.length) {
            const title = decodeCtMenuText(mcWrite, fileOff);
            if (title.length > 0) chapterLabels[spec.id] = title;
        }
    }

    return {
        itemNames,
        techNames,
        chapterLabels,
        mapHeaders,
        roomColours: kNew3.slice(CT_DISC_OFFSETS.kNew3RoomColoursOff),
        chestsByMap,
        exitsByMap,
        overworldEntrances,
        readScript: mapId => readCtScript(disc, romEntry, mapHeaders, mapId),
    };
}

/* Which script is the room's own header's say (bytes 8 and 9) */
function readCtScript(
    disc: PsxDisc,
    rom: { readonly lba: number; readonly size: number },
    mapHeaders: Uint8Array,
    mapId: number,
): Uint8Array {
    const index = (mapHeaders[mapId * 14 + 8] ?? 0) | ((mapHeaders[mapId * 14 + 9] ?? 0) << 8);
    const [low = 0, mid = 0, high = 0] = disc.readRange(rom.lba, 3, CT_DISC_OFFSETS.romScriptPtrsOff + index * 3);
    const at = (low | (mid << 8) | (high << 16)) - CT_DISC_OFFSETS.romScriptPtrBase;
    const packed = disc.readRange(rom.lba, Math.min(CT_SCRIPT.maxPackedBytes, rom.size - at), at);
    return decompressCtSnesLz(packed, 0, CT_SCRIPT.maxBytes);
}

/** A field room's package off the disc: its layout, tile pictures and blocks. */
export function readCtRoomPackage(disc: PsxDisc, submapLba: number, mapId: number): CtRoomPackage {
    const bytes = CT_DISC_OFFSETS.submapPackageBytes;
    return openCtRoomPackage(disc.readRange(submapLba, bytes, mapId * bytes));
}

export function parseCtFieldRoomGrid(
    { layout }: Pick<CtRoomPackage, 'layout'>,
    mapId: number,
    meta: CtDiscMetadata,
): CtFieldRoomGrid {
    const { width: l1w, height: l1h } = layout.layers[0];
    const fullProps = new Array<CtFieldTileKind>(l1w * l1h).fill('blocked');
    layout.facts.forEach((fact, i) => {
        fullProps[i] = classifyFieldPropByte(fact, layout.standing[i] ?? 0);
    });

    /* Active sub-room bounds in 14-byte header bytes `10..13` (`0x80` in byte 10 = full tilemap) */
    const hBase = mapId * 14;
    const hb10 = meta.mapHeaders[hBase + 10] ?? 0x80;
    const hb11 = meta.mapHeaders[hBase + 11] ?? 0;
    const hb12 = meta.mapHeaders[hBase + 12] ?? 0;
    const hb13 = meta.mapHeaders[hBase + 13] ?? 0;

    let minX = 0;
    let minY = 0;
    let maxX = l1w - 1;
    let maxY = l1h - 1;
    if ((hb10 & 0x80) === 0 && hb12 >= hb10 && hb13 >= hb11 && hb12 < l1w && hb13 < l1h) {
        minX = hb10;
        minY = hb11;
        maxX = hb12;
        maxY = hb13;
    }

    const subW = maxX - minX + 1;
    const subH = maxY - minY + 1;
    markCtWalls(fullProps, layout, { minX, minY, maxX, maxY });
    const tiles: CtFieldTileKind[] = new Array<CtFieldTileKind>(subW * subH);
    for (let y = 0; y < subH; y++) {
        for (let x = 0; x < subW; x++) {
            tiles[y * subW + x] = fullProps[(minY + y) * l1w + (minX + x)] ?? 'blocked';
        }
    }

    const chests = (meta.chestsByMap.get(mapId) ?? []).filter(
        c => c.tileX >= minX && c.tileX <= maxX && c.tileY >= minY && c.tileY <= maxY,
    );
    const pickups = ctPickupPins(mapId, findCtPickups(meta.readScript(mapId)), meta.itemNames).filter(
        ({ pixelX, pixelY }) => {
            /* some scripts still have a thing outside the part of the room the game uses, an unused room's copy too */
            const [tileX, tileY] = [Math.floor(pixelX / 16), Math.floor(pixelY / 16)];
            return tileX >= minX && tileX <= maxX && tileY >= minY && tileY <= maxY;
        },
    );
    /* a door the story alone uses (into an ending) is no way out for the player */
    const isStory = getCtPlaceForMapId(mapId).id === CT_STORY_PLACE_ID;
    const exits = (meta.exitsByMap.get(mapId) ?? []).filter(
        e => (isStory || e.toLocationId !== CT_STORY_PLACE_ID) && e.tileX >= minX - 1 && e.tileX <= maxX + 1 && e.tileY >= minY - 1 && e.tileY <= maxY + 1,
    );

    return {
        mapId,
        title: ctRoomTitle(mapId),
        fullWidth: l1w,
        fullHeight: l1h,
        minX,
        minY,
        maxX,
        maxY,
        tiles,
        chests,
        pickups,
        exits,
    };
}

export function parseCtOverworldGrid(
    disc: PsxDisc,
    eraIndex: number,
    meta: CtDiscMetadata,
): CtOverworldGrid {
    const spec = CT_ERA_WORLDS.find(w => w.eraIndex === eraIndex);
    if (!spec) throw new Error(`Invalid Chrono Trigger Era index ${eraIndex}`);
    const kazEntry = disc.findFile(CT_DISC_FILES.KAZ_ROM_BIN);
    if (!kazEntry) throw new Error(`Missing ${CT_DISC_FILES.KAZ_ROM_BIN} on Chrono Trigger disc`);
    /* Only need `0x70000..0x7FFFF` (`64 KB`, SNES bank `$C6`) of `GAME1/KAZ_ROM.BIN`! */
    const bankC6 = disc.readRange(kazEntry.lba, 0x10000, 0x70000);
    const view = new DataView(bankC6.buffer, bankC6.byteOffset, bankC6.byteLength);

    const hdrPtr = view.getUint16(0xfd00 + eraIndex * 2, true);
    const tmIdx = bankC6[hdrPtr + 17] ?? 0;
    const prIdx = bankC6[hdrPtr + 18] ?? 0;

    const tmOff = (bankC6[0xff20 + tmIdx * 3] ?? 0) | ((bankC6[0xff20 + tmIdx * 3 + 1] ?? 0) << 8);
    const prOff = (bankC6[0xff80 + prIdx * 3] ?? 0) | ((bankC6[0xff80 + prIdx * 3 + 1] ?? 0) << 8);

    const tm = decompressCtSnesLz(bankC6, tmOff); // 12,288 B = 96x64 L2 + 96x64 L1
    const props = decompressCtSnesLz(bankC6, prOff); // 512 B

    const l1Off = 6144;
    const counts = new Uint16Array(256);
    for (let i = 0; i < 6144; i++) {
        const t = tm[l1Off + i] ?? 0;
        counts[t] = (counts[t] ?? 0) + 1;
    }
    let dominantOceanTile = 0;
    let bestCount = -1;
    for (let t = 0; t < 256; t++) {
        const c = counts[t] ?? 0;
        if (c > bestCount) {
            bestCount = c;
            dominantOceanTile = t;
        }
    }

    const isOceanByte = (t: number, p: number): boolean => {
        if (t === dominantOceanTile) return true;
        /* Standard ocean/wave metatiles across eras (`0x07`, `0xAE..0xBF`, `0xCD..0xDF`, or Zeal sky `0x00`) */
        if (spec.mapId === 0x1f5 || spec.mapId === 0x1f7) return t === 0x00;
        if (t === 0x07 || (t >= 0xae && t <= 0xbf) || (t >= 0xcc && t <= 0xdf)) {
            return p === 0x22 || p === 0x00;
        }
        return false;
    };

    const tiles: CtOverworldTileKind[] = new Array<CtOverworldTileKind>(96 * 64);
    for (let i = 0; i < 96 * 64; i++) {
        const t = tm[l1Off + i] ?? 0;
        const p = props[(t * 2) & 0x1ff] ?? 0;
        const lo = p & 0x0f;
        const hi = p >>> 4;
        if (isOceanByte(t, p)) {
            tiles[i] = 'ocean';
        } else if (lo === 0 || hi === 0) {
            tiles[i] = 'land';
        } else if (lo === 1 || hi === 1) {
            tiles[i] = 'forest';
        } else {
            tiles[i] = 'mountain';
        }
    }

    return {
        mapId: spec.mapId,
        id: spec.id,
        name: spec.name,
        widthMetatiles: 96,
        heightMetatiles: 64,
        tiles,
        entrances: CT_FIELD_LOCATIONS.flatMap(place =>
            inOrderOfWaysBack(
                (meta.overworldEntrances.get(spec.mapId) ?? []).filter(e => e.toLocationId === place.id),
                place.mapIds.flatMap(id => (meta.exitsByMap.get(id) ?? []).filter(e => e.toLocationId === spec.id).map(() => id)),
            ),
        ),
    };
}
