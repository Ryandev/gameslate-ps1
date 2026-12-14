import {
    isCoreInput,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SOTN_US_BUILD } from './addresses.js';
import { extractSotnIcons } from './icons.js';
import {
    buildSotnCastleOverview,
    buildSotnZoneMap,
    SOTN_INVERTED_OVERVIEW_ID,
    SOTN_NORMAL_OVERVIEW_ID,
} from './map.js';
import { SOTN_ZONES } from './places.js';
import {
    parseAllSotnZones,
    parseSotnCastleBlueprint,
    type SotnCastleBlueprintCell,
    type SotnParsedZone,
    type SotnRelicPlacement,
} from './stage.js';

const SOTN_SERIAL_RE = /^S[LC][UP][SM]-(?:00067|00524|86023)\./i;
const ICONS_ASSET_ID = 'icons';
const CASTLE_OVERVIEWS_ASSET_ID = 'castle-overviews';

interface CachedSotnDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly draBytes: Uint8Array;
    readonly zones: ReadonlyMap<string, SotnParsedZone>;
    readonly normalBlueprint: readonly SotnCastleBlueprintCell[];
    readonly invertedBlueprint: readonly SotnCastleBlueprintCell[];
    readonly normalOverview: ReturnType<typeof buildSotnCastleOverview>;
    readonly invertedOverview: ReturnType<typeof buildSotnCastleOverview>;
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
                        {
                            id: CASTLE_OVERVIEWS_ASSET_ID,
                            label: 'Full Normal & Inverted Castle 64x64 overview floorplans',
                        },
                        ...SOTN_ZONES.map(z => ({ id: z.id, label: `${z.name} architectural map` })),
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
            if (id === CASTLE_OVERVIEWS_ASSET_ID) {
                return [
                    {
                        kind: 'floorplan',
                        id: SOTN_NORMAL_OVERVIEW_ID,
                        drawing: parsed.normalOverview.drawing,
                    },
                    {
                        kind: 'floorplan',
                        id: SOTN_INVERTED_OVERVIEW_ID,
                        drawing: parsed.invertedOverview.drawing,
                    },
                ];
            }
            const zoneSpec = SOTN_ZONES.find(z => z.id === id);
            if (!zoneSpec) throw new Error(`unknown Castlevania: SotN zone "${id}"`);
            const parsedZone = parsed.zones.get(zoneSpec.id);
            if (!parsedZone) throw new Error(`unparsed Castlevania: SotN zone "${id}"`);
            const overview = zoneSpec.inverted ? parsed.invertedOverview : parsed.normalOverview;
            const { drawing, location } = buildSotnZoneMap(parsedZone, overview);
            return [
                { kind: 'floorplan', id: zoneSpec.id, drawing },
                { kind: 'location', id: zoneSpec.id, location },
            ];
        },
    };
}
