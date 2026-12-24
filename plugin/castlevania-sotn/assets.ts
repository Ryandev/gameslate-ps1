import {
    isCoreInput,
    type AssetDescriptor,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SOTN_LIB_PATH, SOTN_MONSTER_PATH, SOTN_US_BUILD } from './addresses.js';
import {
    ENEMIES_ASSET_ID,
    equipName,
    readSotnEnemyDefs,
    readSotnEnemyList,
} from './enemies.js';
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
} from './map.js';
import { discFileReader, findSotnNpcs, type SotnNpcPlacement } from './npcs.js';
import { findSotnPickups, PICKUPS_ASSET_ID, sotnPickupsFile, type SotnPickup } from './pickups.js';
import { SHOP_ASSET_ID, sotnShopFile } from './shop.js';
import { SOTN_ZONES } from './places.js';
import { renderSotnCastle, renderSotnZone, sotnStageVram, type SotnVram } from './render.js';
import { sotnEnemyAssetOutputs } from './pictures.js';
import { PORTRAITS_ASSET_ID, sotnPortraitOutputs } from './portraits.js';
import { ROOMS_ASSET_ID, sotnRoomsFile } from './rooms.js';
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
    readonly zones: ReadonlyMap<string, SotnParsedZone>;
    readonly normalBlueprint: readonly SotnCastleBlueprintCell[];
    readonly invertedBlueprint: readonly SotnCastleBlueprintCell[];
    readonly normalOverview: SotnCastleOverview;
    readonly invertedOverview: SotnCastleOverview;
    /** where the castle's people stand */
    readonly npcs: readonly SotnNpcPlacement[];
    /** the fixed pickups, what each is and where it lies */
    readonly pickups: readonly SotnPickup[];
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
    const zones = parseAllSotnZones(disc, draBytes);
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

    const normalBlueprint = parseSotnCastleBlueprint(fmapBytes, false);
    const invertedBlueprint = parseSotnCastleBlueprint(fmapBytes, true, invertedRoomCells);
    const npcs = findSotnNpcs(readRequiredFile, zones);
    const allZones = [...zones.values()];
    return {
        file,
        disc,
        draBytes,
        vramFor,
        zones,
        normalBlueprint,
        invertedBlueprint,
        normalOverview: buildSotnCastleOverview(normalBlueprint, false, normalRelics, allZones),
        invertedOverview: buildSotnCastleOverview(invertedBlueprint, true, invertedRelics, allZones),
        npcs,
        pickups: findSotnPickups(readRequiredFile, equipId => equipName(draBytes, equipId)),
        invertedMapCells: parseSotnCastleBlueprint(fmapBytes, true),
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
                    /* SOTN-49: the maps, then the pictures and lists they do without until then */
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
                return sotnEnemyAssetOutputs(defs, list, read(SOTN_MONSTER_PATH));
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
            return sotnMapAssetOutputs(id, parsed);
        },
    };
}

/* the zones whose map draws this castle's whole map: every one but the two off the castle map */
const zonesDrawing = (inverted: boolean): string[] =>
    SOTN_ZONES.filter(spec => spec.inverted === inverted && onCastleMap({ spec })).map(z => z.id);

/**
 * The map assets the extractor lists: each castle's whole-castle drawing, then each zone. Each names
 * the zones it's needed for, so the core builds the player's own first: the castle's drawing, which
 * the zone waits for (`sotnZoneOutputs`), then the zone (MAP-51).
 */
export const SOTN_MAP_ASSETS: readonly AssetDescriptor[] = [
    { id: SOTN_NORMAL_OVERVIEW_ID, label: sotnWholeMapName(false), locations: zonesDrawing(false) },
    { id: SOTN_INVERTED_OVERVIEW_ID, label: sotnWholeMapName(true), locations: zonesDrawing(true) },
    ...SOTN_ZONES.map(z => ({ id: z.id, label: `${z.name} local map`, locations: [z.id] })),
];

/** What the disc's parsed stages give the map assets. */
export type SotnParsedMaps = Pick<
    CachedSotnDisc,
    'zones' | 'normalOverview' | 'invertedOverview' | 'vramFor' | 'npcs' | 'pickups'
>;

/** One map asset's outputs (`SOTN_MAP_ASSETS`), from the disc's parsed stages. */
export function sotnMapAssetOutputs(id: string, parsed: SotnParsedMaps): AssetOutput[] {
    const zones = [...parsed.zones.values()];
    if (id === SOTN_NORMAL_OVERVIEW_ID)
        return sotnCastleOutputs(parsed.normalOverview, sotnCastleZones(zones, false), parsed.vramFor);
    if (id === SOTN_INVERTED_OVERVIEW_ID)
        return sotnCastleOutputs(parsed.invertedOverview, sotnCastleZones(zones, true), parsed.vramFor);
    const zoneSpec = SOTN_ZONES.find(z => z.id === id);
    if (!zoneSpec) throw new Error(`unknown Castlevania: SotN zone "${id}"`);
    const parsedZone = parsed.zones.get(zoneSpec.id);
    if (!parsedZone) throw new Error(`unparsed Castlevania: SotN zone "${id}"`);
    const overview = zoneSpec.inverted ? parsed.invertedOverview : parsed.normalOverview;
    return sotnZoneOutputs(parsedZone, overview, parsed.vramFor, parsed.npcs, parsed.pickups);
}

/* a picture drawn from tiles: lossy WebP keeps a zone's picture small on a phone */
const RENDER_ENCODING = { format: 'webp', quality: 90 } as const;

/**
 * A castle's whole map, built once in its own asset for every zone's whole-map layer: its
 * drawing, and its zones' rooms drawn as the game draws them, one picture every zone's layer
 * shows, since they share the layer id it's filed under (SOTN-18).
 */
export function sotnCastleOutputs(
    overview: SotnCastleOverview,
    zones: readonly SotnParsedZone[],
    vramFor: (stageDir: string) => SotnVram,
): AssetOutput[] {
    const picture = renderSotnCastle(overview.id, zones, overview.fit, cachedVram(vramFor));
    return [
        { kind: 'floorplan', id: overview.id, drawing: overview.drawing },
        { kind: 'image', id: overview.id, purpose: 'map', encoding: RENDER_ENCODING, ...picture },
    ];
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
 * A zone's map: its floorplan, its place, and its rooms drawn as the game draws them, which the
 * map shows in place of the floorplan when the player picks the picture. Its castle layer draws
 * the whole-castle drawing its castle's own asset builds (`sotnCastleOutputs`): the core writes
 * the zone once that drawing is written (MAP-21, sdk 0.7.3).
 */
export function sotnZoneOutputs(
    zone: SotnParsedZone,
    overview: SotnCastleOverview,
    vramFor: (stageDir: string) => SotnVram,
    npcs: readonly SotnNpcPlacement[],
    pickups: readonly SotnPickup[],
): AssetOutput[] {
    const { drawing, location, fit } = buildSotnZoneMap(zone, overview, npcs, pickups);
    const picture = renderSotnZone(zone, fit, cachedVram(vramFor));
    return [
        { kind: 'floorplan', id: zone.spec.id, drawing },
        { kind: 'location', id: zone.spec.id, location },
        { kind: 'image', id: zone.spec.id, purpose: 'map', encoding: RENDER_ENCODING, ...picture },
    ];
}
