import {
    isCoreInput,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SOTN_US_BUILD } from './addresses.js';
import { ENEMIES_ASSET_ID, readSotnEnemyDefs, sotnActorNotes } from './enemies.js';
import { extractSotnIcons } from './icons.js';
import {
    buildSotnCastleOverview,
    buildSotnZoneMap,
    SOTN_INVERTED_OVERVIEW_ID,
    SOTN_NORMAL_OVERVIEW_ID,
    type SotnCastleOverview,
} from './map.js';
import { SOTN_ZONES } from './places.js';
import { renderSotnZone, sotnStageVram, type SotnVram } from './render.js';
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
}

function readRequiredFile(disc: PsxDisc, path: string): Uint8Array {
    const entry = disc.findFile(path);
    if (!entry || entry.size <= 0) {
        throw new Error(`${path} missing on Castlevania: Symphony of the Night disc`);
    }
    return disc.readRange(entry.lba, entry.size);
}

function openCachedSotn(file: InputFile, disc: PsxDisc): CachedSotnDisc {
    const draBytes = readRequiredFile(disc, 'DRA.BIN');
    const fmapBytes = readRequiredFile(disc, 'F_MAP.BIN');
    const gameChr = readRequiredFile(disc, 'BIN/F_GAME.BIN');
    const vramFor = (dir: string): SotnVram =>
        sotnStageVram(readRequiredFile(disc, `ST/${dir}/F_${dir}.BIN`), gameChr);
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
    return {
        file,
        disc,
        draBytes,
        vramFor,
        zones,
        normalBlueprint,
        invertedBlueprint,
        normalOverview: buildSotnCastleOverview(normalBlueprint, false, normalRelics),
        invertedOverview: buildSotnCastleOverview(invertedBlueprint, true, invertedRelics),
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
                    assets: [
                        { id: ICONS_ASSET_ID, label: 'Relic, sub-weapon, and heirloom equipment icons' },
                        { id: ENEMIES_ASSET_ID, label: "Enemies' HP, elements and drops" },
                        ...SOTN_MAP_ASSETS,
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
                const notes = sotnActorNotes(readSotnEnemyDefs(parsed.draBytes));
                return [{ kind: 'notes', id: ENEMIES_ASSET_ID, json: JSON.stringify(notes) }];
            }
            return sotnMapAssetOutputs(id, parsed);
        },
    };
}

/** The map assets the extractor lists: each castle's whole-castle drawing, then each zone. */
export const SOTN_MAP_ASSETS: readonly { id: string; label: string }[] = [
    { id: SOTN_NORMAL_OVERVIEW_ID, label: 'Whole castle map' },
    { id: SOTN_INVERTED_OVERVIEW_ID, label: 'Whole inverted castle map' },
    ...SOTN_ZONES.map(z => ({ id: z.id, label: `${z.name} architectural map` })),
];

/** What the disc's parsed stages give the map assets. */
export type SotnParsedMaps = Pick<CachedSotnDisc, 'zones' | 'normalOverview' | 'invertedOverview' | 'vramFor'>;

/** One map asset's outputs (`SOTN_MAP_ASSETS`), from the disc's parsed stages. */
export function sotnMapAssetOutputs(id: string, parsed: SotnParsedMaps): AssetOutput[] {
    if (id === SOTN_NORMAL_OVERVIEW_ID) return sotnCastleOutputs(parsed.normalOverview);
    if (id === SOTN_INVERTED_OVERVIEW_ID) return sotnCastleOutputs(parsed.invertedOverview);
    const zoneSpec = SOTN_ZONES.find(z => z.id === id);
    if (!zoneSpec) throw new Error(`unknown Castlevania: SotN zone "${id}"`);
    const parsedZone = parsed.zones.get(zoneSpec.id);
    if (!parsedZone) throw new Error(`unparsed Castlevania: SotN zone "${id}"`);
    const overview = zoneSpec.inverted ? parsed.invertedOverview : parsed.normalOverview;
    return sotnZoneOutputs(parsedZone, overview, parsed.vramFor);
}

/** A castle's whole-castle drawing, built once in its own asset for every zone's castle layer. */
export function sotnCastleOutputs(overview: SotnCastleOverview): AssetOutput[] {
    return [{ kind: 'floorplan', id: overview.id, drawing: overview.drawing }];
}

/* a picture drawn from tiles: lossy WebP keeps a zone's picture small on a phone */
const RENDER_ENCODING = { format: 'webp', quality: 90 } as const;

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
): AssetOutput[] {
    const { drawing, location, fit } = buildSotnZoneMap(zone, overview);
    const vrams = new Map<string, SotnVram>();
    const picture = renderSotnZone(zone, fit, dir => {
        const known = vrams.get(dir);
        if (known) return known;
        const vram = vramFor(dir);
        vrams.set(dir, vram);
        return vram;
    });
    return [
        { kind: 'floorplan', id: zone.spec.id, drawing },
        { kind: 'location', id: zone.spec.id, location },
        { kind: 'image', id: zone.spec.id, purpose: 'map', encoding: RENDER_ENCODING, ...picture },
    ];
}
