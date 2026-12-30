import {
    guardNotNull,
    isCoreInput,
    type AssetDescriptor,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SOTN_LIB_PATH, SOTN_MONSTER_PATH, SOTN_SCREEN_PICTURE_ID, SOTN_US_BUILD } from './addresses.js';
import {
    ENEMIES_ASSET_ID,
    equipName,
    readSotnEnemyDefs,
    readSotnEnemyList,
} from './enemies.js';
import { sotnEntryFilters } from './enemy-areas.js';
import { extractSotnIcons } from './icons.js';
import {
    buildSotnCastleOverview,
    buildSotnZoneMap,
    onCastleMap,
    SOTN_INVERTED_OVERVIEW_ID,
    SOTN_NORMAL_OVERVIEW_ID,
    sotnCastleZones,
    sotnWholeMapName,
    type SotnCastleOverview,
    type SotnPlacedThings,
    type SotnZoneMap,
} from './map.js';
import { findSotnSwitches, sotnFirstFrameOn, type SotnSwitchPlacement } from './switches.js';
import { withSotnGoalPins } from './goal-pins.js';
import { findSotnBosses, type SotnBossPlacement } from './bosses.js';
import { discFileReader, findSotnNpcs, type SotnNpcPlacement } from './npcs.js';
import { findSotnPickups, PICKUPS_ASSET_ID, sotnPickupsFile, type SotnPickup } from './pickups.js';
import { SHOP_ASSET_ID, sotnShopFile } from './shop.js';
import { SOTN_ZONES } from './places.js';
import { secondCastleBlueprint } from './second-castle-map.js';
import { createSotnStageObjects, type SotnProgram, type SotnStageObjects, type SotnUnpacked } from './objects.js';
import { renderSotnCastle, renderSotnRoom, renderSotnZone, sotnStageVram, type SotnDrawnFrom, type SotnVram } from './render.js';
import { SOTN_DOUBLE_PATH } from './boss-pictures.js';
import { sotnEnemyAssetOutputs } from './pictures.js';
import { SOTN_SCREEN_ROOM, sotnScreenOutput } from './on-screen.js';
import { PORTRAITS_ASSET_ID, sotnPortraitOutputs } from './portraits.js';
import { ROOMS_ASSET_ID, sotnRoomsFile } from './rooms.js';
import { markOffMapRooms, markSealedRooms } from './sealed-rooms.js';
import {
    parseAllSotnZones,
    parseSotnCastleBlueprint,
    type SotnCastleBlueprintCell,
    type SotnParsedZone,
    type SotnRelicPlacement,
} from './stage.js';

const SOTN_SERIAL_RE = /^S[LC][UP][SM]-(?:00067|00524|86023)\./i;
const ICONS_ASSET_ID = 'icons';

interface CachedSotnDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly draBytes: Uint8Array;
    /** the video memory a stage's tiles are drawn from, read from the disc each time */
    readonly vramFor: (stageDir: string) => SotnVram;
    /** a stage loaded as the console loads it, for the objects in its rooms */
    readonly objectsFor: (stageDir: string) => SotnStageObjects;
    readonly zones: ReadonlyMap<string, SotnParsedZone>;
    readonly normalBlueprint: readonly SotnCastleBlueprintCell[];
    readonly invertedBlueprint: readonly SotnCastleBlueprintCell[];
    readonly normalOverview: SotnCastleOverview;
    readonly invertedOverview: SotnCastleOverview;
    /** where the castle's people stand */
    readonly npcs: readonly SotnNpcPlacement[];
    /** where each boss is fought */
    readonly bosses: readonly SotnBossPlacement[];
    /** the fixed pickups, what each is and where it lies */
    readonly pickups: readonly SotnPickup[];
    /** the levers, lifts and hidden ways, and where each stands */
    readonly switches: readonly SotnSwitchPlacement[];
    /** the second castle's cells as its map draws them, without the stage rooms the overview adds */
    readonly invertedMapCells: readonly SotnCastleBlueprintCell[];
}

function openCachedSotn(file: InputFile, disc: PsxDisc): CachedSotnDisc {
    const readRequiredFile = discFileReader(disc);
    const draBytes = readRequiredFile('DRA.BIN');
    const fmapBytes = readRequiredFile('F_MAP.BIN');
    const gameChr = readRequiredFile('BIN/F_GAME.BIN');
    const vramFor = (dir: string): SotnVram =>
        sotnStageVram(readRequiredFile(`ST/${dir}/F_${dir}.BIN`), gameChr);
    const normalBlueprint = parseSotnCastleBlueprint(fmapBytes, false);
    const secondCastleMap = secondCastleBlueprint(fmapBytes, draBytes);
    const invertedMapCells = parseSotnCastleBlueprint(secondCastleMap, true);
    const zones = markOffMapRooms(markSealedRooms(parseAllSotnZones(disc, draBytes)), {
        normal: normalBlueprint,
        inverted: invertedMapCells,
    });
    const unpacked: SotnUnpacked = new Map();
    const programOf = (stageDir: string): SotnProgram => {
        for (const zone of zones.values()) {
            const overlay = zone.stageBins.get(stageDir);
            /* a zone's own stage has its first id, and one it adds the next */
            const stageId = zone.spec.stageIds[[zone.spec.stageDir, ...(zone.spec.extraStageDirs ?? [])].indexOf(stageDir)];
            if (overlay && stageId !== undefined)
                return { stageId, exe: disc.exe.bytes, exeAddr: disc.exe.loadAddress, dra: draBytes, overlay };
        }
        throw new Error(`no zone has rooms from ${stageDir}`);
    };
    const objectsFor = (stageDir: string): SotnStageObjects =>
        createSotnStageObjects({ ...programOf(stageDir), stageDir, vram: vramFor(stageDir), unpacked });
    const normalRelics: SotnRelicPlacement[] = [];
    const invertedRelics: SotnRelicPlacement[] = [];
    const invertedRoomCells: Array<{ tileX: number; tileY: number }> = [];

    for (const z of zones.values()) {
        if (z.spec.id === 'prologue-bloodlines' || z.spec.id === 'nightmare') continue;
        if (z.spec.inverted) {
            for (const rel of z.relics) invertedRelics.push(rel);
            for (const r of z.rooms) {
                if (r.isTransitionRoom) continue;
                for (let ty = r.top; ty <= r.bottom; ty++) {
                    for (let tx = r.left; tx <= r.right; tx++) {
                        invertedRoomCells.push({ tileX: tx, tileY: ty });
                    }
                }
            }
        } else {
            for (const rel of z.relics) normalRelics.push(rel);
        }
    }

    const invertedBlueprint = parseSotnCastleBlueprint(secondCastleMap, true, invertedRoomCells);
    const allZones = [...zones.values()];
    const placed: SotnPlacedThings = {
        npcs: findSotnNpcs(readRequiredFile, zones),
        pickups: findSotnPickups(readRequiredFile, equipId => equipName(draBytes, equipId)),
        bosses: findSotnBosses(readRequiredFile, zones),
        switches: findSotnSwitches(readRequiredFile, zones, sotnFirstFrameOn(programOf)),
    };
    return {
        file,
        disc,
        draBytes,
        vramFor,
        objectsFor,
        zones,
        normalBlueprint,
        invertedBlueprint,
        normalOverview: withSotnGoalPins(buildSotnCastleOverview(normalBlueprint, false, normalRelics, allZones), zones, placed),
        invertedOverview: withSotnGoalPins(buildSotnCastleOverview(invertedBlueprint, true, invertedRelics, allZones), zones, placed),
        ...placed,
        invertedMapCells,
    };
}

export function sotnExtractor(): AssetExtractor {
    let cached: CachedSotnDisc | null = null;

    const loadDisc = (inputs: readonly InputFile[]): CachedSotnDisc | null => {
        for (const file of inputs) {
            if (isCoreInput(file.name)) continue;
            if (cached?.file === file) return cached;
            const disc = openPsxDisc(file);
            if (disc && disc.buildId === SOTN_US_BUILD) {
                cached = openCachedSotn(file, disc);
                return cached;
            }
        }
        return null;
    };

    return {
        listAssets(inputs): AssetList {
            const nonCore = inputs.filter(f => !isCoreInput(f.name));
            const matching = nonCore.find(f => openPsxDisc(f)?.buildId === SOTN_US_BUILD);
            if (matching) {
                return {
                    /* SOTN-49: the maps and their pictures, then the icons and lists they do without until then */
                    assets: [
                        ...SOTN_MAP_ASSETS,
                        { id: ICONS_ASSET_ID, label: 'Relic, sub-weapon and equipment icons' },
                        {
                            id: ENEMIES_ASSET_ID,
                            label: "Enemies' HP, elements, drops and Enemy List pictures",
                        },
                        { id: ROOMS_ASSET_ID, label: 'Every room of both castles, by zone' },
                        { id: PICKUPS_ASSET_ID, label: 'The items lying in every room' },
                        { id: SHOP_ASSET_ID, label: "The Librarian's shop" },
                        { id: PORTRAITS_ASSET_ID, label: 'Portraits of the characters, from their dialogue, and their faces for the map' },
                        { id: SOTN_SCREEN_PICTURE_ID, label: 'The game’s display, for the Manual' },
                    ],
                    notes: [],
                };
            }
            const other = nonCore
                .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                .find(f => f.id && SOTN_SERIAL_RE.test(f.id));
            return {
                assets: [],
                notes: [
                    other
                        ? `${other.name} is Castlevania: Symphony of the Night ${other.id}; assets are built from the US disc (${SOTN_US_BUILD}).`
                        : 'No Castlevania: Symphony of the Night US disc image found: choose your SLUS-00067 Track 1 .bin or .iso dump.',
                ],
            };
        },

        buildAsset(id, inputs): AssetOutput[] {
            const parsed = loadDisc(inputs);
            if (!parsed) {
                throw new Error(
                    'no Castlevania: Symphony of the Night US disc image in the chosen files',
                );
            }
            if (id === ICONS_ASSET_ID) {
                return extractSotnIcons(parsed.disc);
            }
            if (id === ENEMIES_ASSET_ID) {
                const read = discFileReader(parsed.disc);
                const defs = readSotnEnemyDefs(parsed.draBytes);
                const list = readSotnEnemyList(read(SOTN_LIB_PATH));
                return sotnEnemyAssetOutputs(defs, list, sotnEntryFilters(read, list, defs), {
                    monster: read(SOTN_MONSTER_PATH),
                    bo4: read(SOTN_DOUBLE_PATH),
                });
            }
            if (id === ROOMS_ASSET_ID) {
                const rooms = sotnRoomsFile(
                    [...parsed.zones.values()],
                    parsed.normalBlueprint,
                    parsed.invertedMapCells,
                );
                return [{ kind: 'notes', id: ROOMS_ASSET_ID, json: JSON.stringify(rooms) }];
            }
            if (id === SHOP_ASSET_ID) {
                const shop = sotnShopFile(discFileReader(parsed.disc)(SOTN_LIB_PATH), equipId =>
                    equipName(parsed.draBytes, equipId),
                );
                return [{ kind: 'notes', id: SHOP_ASSET_ID, json: JSON.stringify(shop) }];
            }
            if (id === PORTRAITS_ASSET_ID) {
                return sotnPortraitOutputs(discFileReader(parsed.disc));
            }
            if (id === PICKUPS_ASSET_ID) {
                return [{ kind: 'notes', id: PICKUPS_ASSET_ID, json: JSON.stringify(sotnPickupsFile(parsed.pickups)) }];
            }
            if (id === SOTN_SCREEN_PICTURE_ID) return [screenPicture(parsed)];
            return sotnMapAssetOutputs(id, parsed);
        },
    };
}

function screenPicture(parsed: CachedSotnDisc): AssetOutput {
    const { zoneId, roomIndex, corner } = SOTN_SCREEN_ROOM;
    const zone = parsed.zones.get(zoneId);
    guardNotNull(zone, `no ${zoneId} on the disc`);
    const dir = zone.spec.stageDir;
    const room = zone.rooms.find(r => r.stageDir === dir && r.roomIndex === roomIndex);
    guardNotNull(room, `${zoneId} has no room ${roomIndex}`);
    const bin = zone.stageBins.get(dir);
    guardNotNull(bin, `no overlay for ${dir}`);
    const picture = renderSotnRoom(room, bin, parsed.vramFor(dir), parsed.objectsFor(dir).enterRoom(roomIndex));
    return sotnScreenOutput(discFileReader(parsed.disc)('BIN/F_GAME.BIN'), parsed.draBytes, picture, corner);
}

/* the zones whose map draws this castle's whole map: every one but the two off the castle map */
const zonesDrawing = (inverted: boolean): string[] =>
    SOTN_ZONES.filter(spec => spec.inverted === inverted && onCastleMap({ spec })).map(z => z.id);

/*
 * A map's line plan is a part of its own, apart from its picture: drawing a castle's takes over a
 * minute. The picture keeps the id the two had as one part (to 0.4.32), so one that fails on a
 * rebuild keeps the picture that release built. A rebuild shows the new plan over the old picture
 * until the new one lands, so a change to how a map is framed must give its picture another id.
 */
const PLAN_PREFIX = 'plan-';
const planAssetId = (mapId: string): string => `${PLAN_PREFIX}${mapId}`;

/**
 * The map assets the extractor lists (SOTN-49): the plain maps, each castle's drawing then each
 * zone, and then their pictures. The parts that name a zone are what its map waits for, so the core
 * builds the player's own first (MAP-51): the castle's drawing, the zone (`sotnZoneOutputs`), the
 * zone's picture. The castles' pictures name no zone, so they come after every plain map, and are
 * listed before the zones' pictures because they take longest: last, they'd each hold up the end.
 */
export const SOTN_MAP_ASSETS: readonly AssetDescriptor[] = [
    { id: planAssetId(SOTN_NORMAL_OVERVIEW_ID), label: sotnWholeMapName(false), locations: zonesDrawing(false) },
    { id: planAssetId(SOTN_INVERTED_OVERVIEW_ID), label: sotnWholeMapName(true), locations: zonesDrawing(true) },
    ...SOTN_ZONES.map(z => ({ id: planAssetId(z.id), label: `${z.name} local map`, locations: [z.id] })),
    { id: SOTN_NORMAL_OVERVIEW_ID, label: `${sotnWholeMapName(false)}: picture` },
    { id: SOTN_INVERTED_OVERVIEW_ID, label: `${sotnWholeMapName(true)}: picture` },
    ...SOTN_ZONES.map(z => ({
        id: z.id,
        label: `${z.name} local map: picture`,
        locations: [z.id],
    })),
];

/** What the disc's parsed stages give the map assets. */
export type SotnParsedMaps = Pick<
    CachedSotnDisc,
    'zones' | 'normalOverview' | 'invertedOverview' | 'vramFor' | 'objectsFor' | 'npcs' | 'bosses' | 'pickups' | 'switches'
>;

/** One map asset's outputs (`SOTN_MAP_ASSETS`), from the disc's parsed stages. */
export function sotnMapAssetOutputs(id: string, parsed: SotnParsedMaps): AssetOutput[] {
    const isPlan = id.startsWith(PLAN_PREFIX);
    const mapId = isPlan ? id.slice(PLAN_PREFIX.length) : id;
    const castle = [parsed.normalOverview, parsed.invertedOverview].find(o => o.id === mapId);
    if (castle) {
        if (isPlan) return sotnCastleOutputs(castle);
        const inverted = castle === parsed.invertedOverview;
        return sotnCastlePictureOutputs(castle, sotnCastleZones([...parsed.zones.values()], inverted), parsed);
    }
    const zoneSpec = SOTN_ZONES.find(z => z.id === mapId);
    if (!zoneSpec) throw new Error(`unknown Castlevania: SotN zone "${mapId}"`);
    const zone = parsed.zones.get(zoneSpec.id);
    if (!zone) throw new Error(`unparsed Castlevania: SotN zone "${mapId}"`);
    const overview = zoneSpec.inverted ? parsed.invertedOverview : parsed.normalOverview;
    const map = buildSotnZoneMap(zone, overview, parsed);
    return isPlan ? sotnZoneOutputs(zone, map) : sotnZonePictureOutputs(zone, map, parsed);
}

/* a picture drawn from tiles: lossy WebP keeps a zone's picture small on a phone */
const RENDER_ENCODING = { format: 'webp', quality: 90 } as const;

/** A castle's whole map, its drawing built once in its own asset for every zone's whole-map layer. */
export const sotnCastleOutputs = (overview: SotnCastleOverview): AssetOutput[] => [
    { kind: 'floorplan', id: overview.id, drawing: overview.drawing },
];

/**
 * A castle's zones' rooms drawn as the game draws them: one picture every zone's whole-map layer
 * shows, since they share the layer id it's filed under (SOTN-18).
 */
export function sotnCastlePictureOutputs(
    overview: SotnCastleOverview,
    zones: readonly SotnParsedZone[],
    from: SotnPictureSource,
): AssetOutput[] {
    const drawing = onePicture(from);
    const picture = renderSotnCastle(overview.id, zones, overview.fit, drawing.from);
    return [
        { kind: 'image', id: overview.id, purpose: 'map', encoding: RENDER_ENCODING, ...picture },
        drawing.note(overview.id),
    ];
}

type SotnPictureSource = Pick<SotnParsedMaps, 'vramFor'> & Partial<Pick<SotnParsedMaps, 'objectsFor'>>;

/** The note beside a picture that says which objects it had to leave out, and why. */
export const sotnPictureNoteId = (pictureId: string): string => `picture-${pictureId}`;

/*
 * What one picture is drawn from: each stage's video memory read once, one stage's objects held at
 * a time (each is some 10 MB, and rooms come a stage at a time), and what couldn't be drawn.
 */
function onePicture({ vramFor, objectsFor }: SotnPictureSource): { from: SotnDrawnFrom; note: (id: string) => AssetOutput } {
    const missing: string[] = [];
    let held: { dir: string; stage: SotnStageObjects | Error } | null = null;
    const letGo = (): void => {
        if (held && !(held.stage instanceof Error))
            for (const [what, times] of held.stage.failed) missing.push(`${what} (${times} times)`);
        held = null;
    };
    const load = (dir: string): SotnStageObjects | Error => {
        try {
            if (!objectsFor) throw new Error('no objects to draw');
            return objectsFor(dir);
        } catch (err) {
            /* recovers: kept, so a stage that can't be set up is tried once, not once a room */
            return err instanceof Error ? err : new Error(String(err));
        }
    };
    const from: SotnDrawnFrom = {
        vramFor: cachedVram(vramFor),
        ...(objectsFor && {
            objectsFor: (dir: string): SotnStageObjects => {
                if (held?.dir !== dir) {
                    letGo();
                    held = { dir, stage: load(dir) };
                }
                if (held.stage instanceof Error) throw held.stage;
                return held.stage;
            },
        }),
        withoutObjects: why => missing.push(`${why}: drawn without its objects`),
    };
    return {
        from,
        note: id => {
            letGo();
            return { kind: 'notes', id: sotnPictureNoteId(id), json: JSON.stringify({ leftOut: missing }) };
        },
    };
}

/* each stage's video memory read once per picture: a castle's zones share stages */
function cachedVram(vramFor: (stageDir: string) => SotnVram): (stageDir: string) => SotnVram {
    const vrams = new Map<string, SotnVram>();
    return dir => {
        const known = vrams.get(dir);
        if (known) return known;
        const vram = vramFor(dir);
        vrams.set(dir, vram);
        return vram;
    };
}

/**
 * A zone's map without its picture: its floorplan and its place. Its castle layer draws the
 * whole-castle drawing its castle's own asset builds (`sotnCastleOutputs`): the core writes the
 * zone once that drawing is written (MAP-21, sdk 0.7.3).
 */
export const sotnZoneOutputs = (zone: SotnParsedZone, map: SotnZoneMap): AssetOutput[] => [
    { kind: 'floorplan', id: zone.spec.id, drawing: map.drawing },
    { kind: 'location', id: zone.spec.id, location: map.location },
];

/**
 * A zone's rooms drawn as the game draws them, which the map shows in place of the floorplan when
 * the player picks the picture. Its place comes again, the same as its plain map's: the core tells
 * screens to look again only when a part writes a place (MAP-52).
 */
export function sotnZonePictureOutputs(
    zone: SotnParsedZone,
    map: SotnZoneMap,
    from: SotnPictureSource,
): AssetOutput[] {
    const drawing = onePicture(from);
    const picture = renderSotnZone(zone, map.fit, drawing.from);
    return [
        { kind: 'location', id: zone.spec.id, location: map.location },
        { kind: 'image', id: zone.spec.id, purpose: 'map', encoding: RENDER_ENCODING, ...picture },
        drawing.note(zone.spec.id),
    ];
}
