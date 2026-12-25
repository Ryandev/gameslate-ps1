import {
    isCoreInput,
    type AssetList,
    type AssetOutput,
    type InputFile,
    type MissionLabels,
} from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import {
    MENU_PRD_RECORD,
    openCcDiscFs,
    parseDrp,
    readExeStringTable,
    readStblChapters,
    type CcDiscFs,
} from './disc-fs.js';
import { CC_BOSS_PICTURES_ID, ccBossOutputs } from './bosses.js';
import { extractCcIcons } from './icons.js';
import { buildCcLocationMap, type CcLootNameTables } from './map.js';
import { CC_MISSIONS } from './missions.js';
import { CC_MAP_LOCATIONS, type CcLocationSpec } from './places.js';
import { parseRoomWalkmesh, type RoomWalkmesh } from './walkmesh.js';

/*
 * Chrono Cross (US Disc 1 SLUS-01041.3d7086f2 & US Disc 2 SLUS-01080.3d7086f2) local asset
 * extractor:
 * - Builds per-room 2D walkmesh floorplans + doorway pins for every location present on the
 *   player's disc(s) (works with Disc 1 alone, Disc 2 alone, or both discs in the same folder).
 * - Extracts the game's official save-slot chapter titles from `menu/menutest.prd` ("stbl") as a
 *   `labels` asset (`chapters`), so copyrighted chapter prose is read locally rather than committed.
 */

export const CC_US_CD1_BUILD = 'SLUS-01041.3d7086f2';
export const CC_US_CD2_BUILD = 'SLUS-01080.3d7086f2';
const CC_BUILDS = new Set([CC_US_CD1_BUILD, CC_US_CD2_BUILD]);
const CC_SERIAL_RE = /^S[LC][UP][SM]-(?:01041|01080|94640|94641|02364)\./i;
const CHAPTERS_ASSET_ID = 'chapters';
const ICONS_ASSET_ID = 'icons';

interface LoadedCcDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly fs: CcDiscFs;
    readonly lootNames: CcLootNameTables;
}

const FIELD_PRG_RECORD = 4;
/* `field.prg` `0x800BB63C..0x800BB648` (`+0x18334..+0x18340`) `0xBB` consumable chest stack payout */
const FIELD_PRG_STACK_RULE_OFF = 0x18334;

function readConsumableStackRule(
    fsView: CcDiscFs,
): CcLootNameTables['consumableStackRule'] {
    const fieldPrg = fsView.readRecord(FIELD_PRG_RECORD);
    if (!fieldPrg || FIELD_PRG_STACK_RULE_OFF + 16 > fieldPrg.byteLength) return undefined;
    const view = new DataView(fieldPrg.buffer, fieldPrg.byteOffset, fieldPrg.byteLength);
    const addiuWord = view.getUint32(FIELD_PRG_STACK_RULE_OFF, true);
    const sltiuWord = view.getUint32(FIELD_PRG_STACK_RULE_OFF + 4, true);
    const liWord = view.getUint32(FIELD_PRG_STACK_RULE_OFF + 12, true);
    /* Verify MIPS opcodes: addiu $v0,$a0,-minCode (0x2482xxxx), sltiu $v0,$v0,span (0x2C42xxxx), addiu $a1,$zero,qty (0x2405xxxx) */
    if (
        addiuWord >>> 16 !== 0x2482 ||
        sltiuWord >>> 16 !== 0x2c42 ||
        liWord >>> 16 !== 0x2405
    ) {
        return undefined;
    }
    const minCode = -view.getInt16(FIELD_PRG_STACK_RULE_OFF, true);
    const span = view.getUint16(FIELD_PRG_STACK_RULE_OFF + 4, true);
    const quantity = view.getUint16(FIELD_PRG_STACK_RULE_OFF + 12, true);
    if (minCode < 0x0200 || span === 0 || quantity <= 1) return undefined;
    return { minCode, maxCode: minCode + span - 1, quantity };
}

export function readLootNameTables(disc: PsxDisc, fsView: CcDiscFs): CcLootNameTables {
    return {
        equipAndMats: readExeStringTable(disc.exe.bytes, 0),
        elements: readExeStringTable(disc.exe.bytes, 4),
        keyItems: readExeStringTable(disc.exe.bytes, 5),
        consumableStackRule: readConsumableStackRule(fsView),
    };
}

function pickRoomBytes(
    loc: CcLocationSpec,
    roomId: number,
    discs: readonly LoadedCcDisc[],
): { bytes: Uint8Array; discNumber: 1 | 2 } | null {
    const candidates = loc.disc ? discs.filter(d => d.fs.discNumber === loc.disc) : discs;
    for (const candidate of candidates) {
        const bytes = candidate.fs.readRoomBin(roomId);
        if (bytes) return { bytes, discNumber: candidate.fs.discNumber };
    }
    return null;
}

function locationHasAnyRoom(loc: CcLocationSpec, discs: readonly LoadedCcDisc[]): boolean {
    return loc.rooms.some(roomId => pickRoomBytes(loc, roomId, discs) !== null);
}

function extractChapterLabels(fsView: CcDiscFs): MissionLabels {
    const menuPrd = fsView.readRecord(MENU_PRD_RECORD);
    if (!menuPrd) throw new Error('menu/menutest.prd (record 42) missing on Chrono Cross disc');
    const stbl = parseDrp(menuPrd).find(e => e.tag === 'stbl');
    if (!stbl) throw new Error('"stbl" chapter table missing in menu/menutest.prd');
    const byScenario = new Map(
        readStblChapters(stbl.payload).map(entry => [entry.scenario, entry.title]),
    );
    const labels: MissionLabels = {};
    for (const mission of CC_MISSIONS) {
        const title = byScenario.get(mission.startScenario);
        if (title) labels[mission.id] = title;
    }
    return labels;
}

export function ccExtractor(): AssetExtractor {
    const cache = new Map<InputFile, LoadedCcDisc | null>();

    const openSupportedDiscs = (inputs: readonly InputFile[]): LoadedCcDisc[] => {
        const out: LoadedCcDisc[] = [];
        for (const file of inputs) {
            if (isCoreInput(file.name)) continue;
            if (!cache.has(file)) {
                const disc = openPsxDisc(file);
                if (disc && CC_BUILDS.has(disc.buildId)) {
                    const fsView = openCcDiscFs(disc);
                    cache.set(file, {
                        file,
                        disc,
                        fs: fsView,
                        lootNames: readLootNameTables(disc, fsView),
                    });
                } else {
                    cache.set(file, null);
                }
            }
            const loaded = cache.get(file);
            if (loaded) out.push(loaded);
        }
        /* Prefer Disc 1 first, then Disc 2, deterministically */
        return out.sort((a, b) => a.fs.discNumber - b.fs.discNumber);
    };

    return {
        listAssets(inputs): AssetList {
            const discs = openSupportedDiscs(inputs);
            if (discs.length === 0) {
                const other = inputs
                    .filter(f => !isCoreInput(f.name))
                    .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                    .find(f => f.id && CC_SERIAL_RE.test(f.id));
                return {
                    assets: [],
                    notes: [
                        other
                            ? `${other.name} is Chrono Cross ${other.id}; maps are built from the US discs (${CC_US_CD1_BUILD} / ${CC_US_CD2_BUILD}).`
                            : 'No Chrono Cross US disc image found: choose your Disc 1 / Disc 2 .bin or .iso dumps.',
                    ],
                };
            }

            const hasCd1 = discs.some(d => d.fs.discNumber === 1);
            const hasCd2 = discs.some(d => d.fs.discNumber === 2);
            const notes: string[] = [];
            if (!hasCd2) {
                notes.push(
                    'Only Disc 1 was found: include Disc 2 (SLUS-01080) in the same folder to extract Sea of Eden, Chronopolis, Forbidden Island, and Terra Tower maps, and two bosses’ pictures.',
                );
            } else if (!hasCd1) {
                notes.push(
                    'Only Disc 2 was found: include Disc 1 (SLUS-01041) in the same folder to extract The Dead Sea and Disc 1 exclusive event rooms.',
                );
            }

            const mapAssets = CC_MAP_LOCATIONS.filter(loc => locationHasAnyRoom(loc, discs)).map(
                loc => ({ id: loc.id, label: `${loc.name} map` }),
            );
            return {
                assets: [
                    { id: ICONS_ASSET_ID, label: 'Character portraits and key item icons' },
                    { id: CC_BOSS_PICTURES_ID, label: 'Pictures of the bosses' },
                    { id: CHAPTERS_ASSET_ID, label: 'Story chapter titles' },
                    ...mapAssets,
                ],
                notes,
            };
        },

        buildAsset(id, inputs): AssetOutput[] {
            const discs = openSupportedDiscs(inputs);
            const firstDisc = discs[0];
            if (!firstDisc) {
                throw new Error('no Chrono Cross US disc image in the chosen files');
            }
            if (id === ICONS_ASSET_ID) {
                return extractCcIcons(firstDisc.fs);
            }
            if (id === CC_BOSS_PICTURES_ID) {
                return ccBossOutputs(discs.map(d => d.fs));
            }
            if (id === CHAPTERS_ASSET_ID) {
                return [
                    {
                        kind: 'labels',
                        id: CHAPTERS_ASSET_ID,
                        missions: extractChapterLabels(firstDisc.fs),
                    },
                ];
            }

            const spec = CC_MAP_LOCATIONS.find(l => l.id === id);
            if (!spec) throw new Error(`unknown Chrono Cross map asset "${id}"`);

            const rooms: RoomWalkmesh[] = [];
            let chosenDisc: 1 | 2 = spec.disc ?? firstDisc.fs.discNumber;
            for (const roomId of spec.rooms) {
                const picked = pickRoomBytes(spec, roomId, discs);
                if (!picked) continue;
                chosenDisc = picked.discNumber;
                rooms.push(parseRoomWalkmesh(roomId, picked.bytes));
            }
            const { drawings, location } = buildCcLocationMap(
                {
                    id: spec.id,
                    name: spec.name,
                    discNumber: chosenDisc,
                    lootNames: firstDisc.lootNames,
                },
                rooms,
            );
            return [
                ...drawings.map(
                    ({ id: drawingId, drawing }): AssetOutput => ({
                        kind: 'floorplan',
                        id: drawingId,
                        drawing,
                    }),
                ),
                { kind: 'location', id: spec.id, location },
            ];
        },
    };
}
