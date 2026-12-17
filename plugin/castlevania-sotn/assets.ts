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
import { buildSotnCastleOverview, buildSotnZoneMap, type SotnCastleOverview } from './map.js';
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

interface CachedSotnDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly draBytes: Uint8Array;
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
                        { id: ENEMIES_ASSET_ID, label: "Enemies' HP, elements and drops" },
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
            if (id === ENEMIES_ASSET_ID) {
                const notes = sotnActorNotes(readSotnEnemyDefs(parsed.draBytes));
                return [{ kind: 'notes', id: ENEMIES_ASSET_ID, json: JSON.stringify(notes) }];
            }
            const zoneSpec = SOTN_ZONES.find(z => z.id === id);
            if (!zoneSpec) throw new Error(`unknown Castlevania: SotN zone "${id}"`);
            const parsedZone = parsed.zones.get(zoneSpec.id);
            if (!parsedZone) throw new Error(`unparsed Castlevania: SotN zone "${id}"`);
            const overview = zoneSpec.inverted ? parsed.invertedOverview : parsed.normalOverview;
            return sotnZoneOutputs(parsedZone, overview);
        },
    };
}

/**
 * A zone's map, with its castle's whole-castle drawing beside it: the core takes a location only
 * with every floorplan its layers name built by the same asset (its `writer.ts`), so each zone
 * builds its castle's too. Every zone of a castle writes the same file.
 */
export function sotnZoneOutputs(zone: SotnParsedZone, overview: SotnCastleOverview): AssetOutput[] {
    const { drawing, location, usesOverview } = buildSotnZoneMap(zone, overview);
    return [
        ...(usesOverview
            ? [{ kind: 'floorplan' as const, id: overview.id, drawing: overview.drawing }]
            : []),
        { kind: 'floorplan', id: zone.spec.id, drawing },
        { kind: 'location', id: zone.spec.id, location },
    ];
}
