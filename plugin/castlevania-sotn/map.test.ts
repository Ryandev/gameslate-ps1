import fs from 'node:fs';
import {
    actorFilterEntryProblems,
    ActorNotesFileSchema,
    actorLabelToSlug,
    builtAssetProblems,
    CollectibleEntrySchema,
    evaluate,
    FloorplanDrawingSchema,
    cellViewFor,
    SPOILER_LEVELS,
    type AssetBuild,
    type GameState,
    type MapLayer,
    type SpoilerView,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { SOTN_ENEMY_LIST_ENTRIES, SOTN_US_BUILD } from './addresses.js';
import {
    SOTN_MAP_ASSETS,
    sotnCastleOutputs,
    sotnCastlePictureOutputs,
    sotnExtractor,
    sotnMapAssetOutputs,
    sotnPictureNoteId,
    sotnZoneOutputs,
    sotnZonePictureOutputs,
    type SotnParsedMaps,
} from './assets.js';
import { castleCellId, roomCells } from './castle-map.js';
import { buildSotnCastleOverview, buildSotnZoneMap, sotnCastlePxToWorld, sotnPxAt } from './map.js';
import { NOTHING_PLACED, SOTN_NPC_PIN_IDS } from './npcs.fixtures.js';
import { SOTN_ZONES } from './places.js';
import { oneCell, overlay } from './render.fixtures.js';
import { maxUpsIn, PICKUPS_ASSET_ID, SOTN_PICKUP_ITEMS_KEY, sotnMaxUpEntries } from './pickups.js';
import { ROOMS_ASSET_ID, SOTN_ROOMS_KEY } from './rooms.js';
import { sotnPack } from './pack.js';
import { SHOP_ASSET_ID, SOTN_SHOP_KEY } from './shop.js';
import { SOTN_BOTH_CASTLES_ROOMS } from './story.js';
import {
    classifyCollisionByte,
    parseSotnCastleBlueprint,
    parseSotnZone,
    type SotnParsedZone,
} from './stage.js';

/* no tiles: the hand-made rooms' one empty layer draws them black */
const blankVram = (): Uint16Array => new Uint16Array(1024 * 512);
const handStage = overlay([{ tiles: oneCell(0), defs: [[0, 0, 0]], rect: [0, 0, 0, 0], zPriority: 0x60, flags: 1 }]);
const handFg = handStage.refs[0] ?? null;

/* a hand-made Castle Entrance: two rooms (one a Save Room), a passage out, an exit and Cube of Zoe */
function handZone(): SotnParsedZone {
    const zoneSpec = SOTN_ZONES[1];
    if (!zoneSpec) throw new Error('missing zone spec');
    return {
        spec: zoneSpec,
        stageBins: new Map([['NP3', handStage.bin]]),
        rooms: [
            {
                stageDir: 'NP3',
                fg: handFg,
                bg: null,
                roomIndex: 0,
                left: 2,
                top: 38,
                right: 5,
                bottom: 38,
                isSaveRoom: false,
                isTransitionRoom: false,
                isHiddenRoom: false,
                isWarpRoom: false,
                isSealed: false,
                isOffMap: false,
                offMapCells: new Set(),
                solidSpans: [{ x0: 512, y0: 9952, x1: 1536, y1: 9984 }],
                platformSpans: [{ x0: 768, y0: 9856, x1: 1024, y1: 9872 }],
                waterSpans: [],
                hazardSpans: [],
            },
            {
                stageDir: 'NP3',
                fg: handFg,
                bg: null,
                roomIndex: 1,
                left: 6,
                top: 38,
                right: 6,
                bottom: 38,
                isSaveRoom: true,
                isTransitionRoom: false,
                isHiddenRoom: false,
                isWarpRoom: false,
                isSealed: false,
                isOffMap: false,
                offMapCells: new Set(),
                solidSpans: [{ x0: 1536, y0: 9952, x1: 1792, y1: 9984 }],
                platformSpans: [],
                waterSpans: [],
                hazardSpans: [],
            },
            {
                stageDir: 'NP3',
                fg: handFg,
                bg: null,
                roomIndex: 2,
                left: 7,
                top: 38,
                right: 7,
                bottom: 38,
                isSaveRoom: false,
                isTransitionRoom: true,
                isHiddenRoom: false,
                isWarpRoom: false,
                isSealed: false,
                isOffMap: false,
                offMapCells: new Set(),
                solidSpans: [],
                platformSpans: [],
                waterSpans: [],
                hazardSpans: [],
            },
        ],
        exits: [
            {
                castleX: 1792,
                castleY: 9856,
                destZoneId: 'alchemy-laboratory',
                destZoneName: 'Alchemy Laboratory',
            },
        ],
        relics: [
            {
                relicIndex: 10, // Cube of Zoe
                castleX: 900,
                castleY: 9880,
            },
        ],
    };
}

describe('Castlevania: Symphony of the Night map & icon extraction', () => {
    it('classifies foreground collision bytes across air, slopes, platforms, water, hazards, and solid blocks', () => {
        expect(classifyCollisionByte(0x00)).toBe(0); // air
        expect(classifyCollisionByte(0x04)).toBe(0); // non-solid low flags
        expect(classifyCollisionByte(0x01)).toBe(1); // low-bit solid
        expect(classifyCollisionByte(0x02)).toBe(1); // low-bit solid
        expect(classifyCollisionByte(0x80 | 0x12)).toBe(1); // slope <= 0x27
        expect(classifyCollisionByte(0x80 | 0x65)).toBe(2); // jump-through platform
        expect(classifyCollisionByte(0x80 | 0x68)).toBe(2); // drop-through platform
        expect(classifyCollisionByte(0x80 | 0x6a)).toBe(3); // water
        expect(classifyCollisionByte(0x80 | 0x6d)).toBe(3); // water
        expect(classifyCollisionByte(0x80 | 0x79)).toBe(3); // water
        expect(classifyCollisionByte(0x80 | 0x74)).toBe(4); // floor spikes
        expect(classifyCollisionByte(0x80 | 0x78)).toBe(4); // mist grate
        expect(classifyCollisionByte(0x80 | 0x70)).toBe(1); // half/full solid block
        expect(classifyCollisionByte(0x80 | 0x7f)).toBe(1); // full solid block
        expect(classifyCollisionByte(0x80 | 0x40)).toBe(0); // unassigned special -> air

        /* Malformed or truncated extra stage overlay throws loud instead of silently dropping rooms */
        const zoneSpec = SOTN_ZONES[1];
        if (!zoneSpec) throw new Error('missing zone spec');
        expect(() =>
            parseSotnZone(
                {
                    buildId: SOTN_US_BUILD,
                    serial: 'SLUS-00067',
                    volumeId: 'CASTLEVANIA',
                    bootPath: 'SLUS_000.67',
                    sectorCount: 100,
                    exe: {
                        pc0: 0x80010000,
                        loadAddress: 0x80010000,
                        textSize: 1,
                        crc32: 0xf9c90ea5,
                        bytes: new Uint8Array(1),
                    },
                    findFile: () => ({ name: 'NP3.BIN', lba: 10, size: 16, isDirectory: false }),
                    listDir: () => [],
                    readSector: () => new Uint8Array(2048),
                    readRange: () => new Uint8Array(16),
                },
                new Uint8Array(0x4000),
                zoneSpec,
            ),
        ).toThrow(/truncated/);
    });

    it('projects room-local and castle coordinates inside the extracted SVG viewBox', () => {
        const fakeZone = handZone();
        const zoneSpec = fakeZone.spec;

        const { drawing, location } = buildSotnZoneMap(fakeZone, undefined, NOTHING_PLACED);
        expect(drawing.layers.length).toBeGreaterThan(2);
        const layer = location.map?.layers[0];
        expect(layer).toBeDefined();
        if (!layer) return;
        const [a, , dx, , negScale, dz] = layer.affine;
        const playerWorld = sotnCastlePxToWorld(2 * 256 + 128, 38 * 256 + 160);
        const [px, py] = sotnPxAt({ scale: a, dx, dz }, playerWorld);
        expect(negScale).toBeCloseTo(-a, 5);
        expect(px).toBeCloseTo((2 * 256 + 128) * a + dx, 5);
        expect(py).toBeCloseTo((38 * 256 + 160) * a + dz, 5);
        expect(px).toBeGreaterThan(0);
        expect(px).toBeLessThan(drawing.width);
        expect(py).toBeGreaterThan(0);
        expect(py).toBeLessThan(drawing.height);
        expect(layer.landmarks.some(p => p.id === 'pin_relic_cube_of_zoe')).toBe(true);
        expect(layer.landmarks.some(p => p.label === 'Save Room')).toBe(true);
        expect(layer.landmarks.some(p => p.label === 'To Alchemy Laboratory')).toBe(true);

        /* SOTN-12: pins wait for their area and, a relic's, for its cell on the game's own map */
        const pin = (id: string) => layer.landmarks.find(p => p.id === id);
        expect(pin('pin_relic_cube_of_zoe')).toMatchObject({
            /* SOTN-112: Richter's game marks it found from the start */
            hiddenWhen: { flag: 'richterGame' },
            area: zoneSpec.id,
            revealWhen: { bit: { set: 'castleMap', index: (3 >> 2) + 38 * 16, mask: 0b11 } },
        });
        expect(layer.landmarks.find(p => p.label === 'To Alchemy Laboratory')?.area).toBe('alchemy-laboratory');
        expect(pin(`unexplored_${zoneSpec.id}_r0`)).toMatchObject({
            category: 'unexplored',
            hiddenWhen: {
                all: [2, 3, 4, 5].map(x => ({
                    bit: { set: 'castleMap', index: (x >> 2) + 38 * 16, mask: 1 << ((3 - (x & 3)) * 2) },
                })),
            },
        });
    });

    it('mirrors the Inverted Castle blueprint and keeps its extra room cells, without a disc', () => {
        /* A hand-made F_MAP.BIN: one lit 4x4 cell at tile (10, 20), open to its right */
        const fmap = new Uint8Array(0x8000);
        const setPx = (px: number, py: number, v: number) => {
            const i = py * 128 + (px >>> 1);
            fmap[i] = (px & 1) === 0 ? ((fmap[i] ?? 0) & 0xf0) | v : ((fmap[i] ?? 0) & 0x0f) | (v << 4);
        };
        setPx(10 * 4 + 2, 20 * 4 + 2, 1);
        setPx(10 * 4 + 4, 20 * 4 + 2, 1);

        const normal = parseSotnCastleBlueprint(fmap, false);
        expect(normal).toEqual([
            expect.objectContaining({ tileX: 10, tileY: 20, kind: 1, openRight: true, openLeft: false }),
        ]);

        /* Inverted: the same cell turned half a turn, its right opening now on the left */
        const extra = { tileX: 40, tileY: 5 }; // SOTN-91: marked as the stage's alone
        const inverted = parseSotnCastleBlueprint(fmap, true, [extra]);
        expect(inverted).toEqual([
            expect.objectContaining({ tileX: 40, tileY: 5, kind: 1, isOffMap: true }),
            expect.objectContaining({ tileX: 53, tileY: 43, kind: 1, openLeft: true, openRight: false }),
        ]);
        expect(inverted[1]).not.toHaveProperty('isOffMap');
        /* Without the zone's room cells the dark cell isn't drawn */
        expect(parseSotnCastleBlueprint(fmap, true).map(c => `${c.tileX},${c.tileY}`)).toEqual(['53,43']);
        expect(() => parseSotnCastleBlueprint(fmap.slice(0, 100), true)).toThrow(/truncated/);
    });

    const twoCells = [
        { tileX: 0, tileY: 0, kind: 1 as const, openTop: false, openBottom: false, openLeft: false, openRight: true },
        { tileX: 1, tileY: 0, kind: 4 as const, openTop: false, openBottom: false, openLeft: true, openRight: false },
    ];
    /* the hand zone's row: a castle whose map frames its rooms (2..7 on row 38) */
    const handCells = [2, 7].map(tileX => ({
        tileX,
        tileY: 38,
        kind: 1 as const,
        openTop: false,
        openBottom: false,
        openLeft: tileX === 7,
        openRight: tileX === 2,
    }));
    /* both castles' placements, as the disc's stages give them */
    const bothCastles = [
        { relicIndex: 10, castleX: 300, castleY: 120 } /* Cube of Zoe: first castle */,
        { relicIndex: 25, castleX: 200, castleY: 60 } /* Heart of Vlad: second castle */,
        { relicIndex: 23, castleX: 40, castleY: 40 } /* Sprite Card: unused in play */,
    ];
    const relicPinIds = (inverted: boolean) =>
        buildSotnCastleOverview(twoCells, inverted, bothCastles, [])
            .landmarks.filter(l => l.label.startsWith('Relic: '))
            .map(l => l.id);

    it('pins each relic at its disc placement on its own castle\'s overview, and only those', () => {
        const overview = buildSotnCastleOverview(twoCells, false, bothCastles, []);
        expect(overview.id).toBe('sotn-normal-castle');
        /* SOTN-02, SOTN-21: the first castle's layer names no second castle */
        expect(overview.name).toBe('Whole map');
        expect(overview.landmarks.filter(l => l.label.startsWith('Relic: '))).toEqual([
            expect.objectContaining({
                id: 'ov_relic_cube_of_zoe',
                world: sotnCastlePxToWorld(300, 120),
                collectedBy: { has: 'relic_cube_of_zoe' },
                /* SOTN-112 */
                hiddenWhen: { flag: 'richterGame' },
            }),
        ]);
        expect(overview.landmarks.filter(l => l.label === 'Save Room')).toHaveLength(1);
        /* A relic with no placement on the disc gets no pin, rather than a guessed one */
        expect(buildSotnCastleOverview(twoCells, false, [], []).landmarks.some(l => l.label.startsWith('Relic: '))).toBe(
            false,
        );
    });

    it("SOTN-14: keeps each castle's relic pins to that castle, whatever placements it's handed", () => {
        expect(relicPinIds(false)).toEqual(['ov_relic_cube_of_zoe']);
        expect(relicPinIds(true)).toEqual(['ov_relic_heart_of_vlad']);
    });

    it('SOTN-15: tags every cell the overview draws, explored once the game marks it entered', () => {
        const inverted = buildSotnCastleOverview(twoCells, true, [], []);
        const drawn = new Set(inverted.drawing.layers.flatMap(l => l.cells ?? []));
        expect([...drawn].sort()).toEqual(['i0_0', 'i1_0']);
        for (const layer of inverted.drawing.layers) expect(layer.cells).toHaveLength(layer.paths.length);
        /* the low bit of the cell's pair, in the second castle's half (0x400 on) */
        expect(inverted.exploredWhen).toEqual({
            i0_0: { bit: { set: 'castleMap', index: 0x400, mask: 1 << 6 } },
            i1_0: { bit: { set: 'castleMap', index: 0x400, mask: 1 << 4 } },
        });
        expect(Object.keys(buildSotnCastleOverview(twoCells, false, [], []).exploredWhen).sort()).toEqual(['n0_0', 'n1_0']);
    });

    it("SOTN-13: builds each castle's whole-castle drawing once, in its own asset, for every zone's castle layer", () => {
        const overview = buildSotnCastleOverview(handCells, false, [], []);
        const castle: AssetBuild = { id: overview.id, outputs: sotnCastleOutputs(overview) };
        const map = buildSotnZoneMap(handZone(), overview, NOTHING_PLACED);
        const zone: AssetBuild = { id: handZone().spec.id, outputs: sotnZoneOutputs(handZone(), map) };
        /* SOTN-18: its drawing and its picture, filed under the id every zone's whole-map layer has */
        expect(castle.outputs.map(o => `${o.kind}:${o.id}`)).toEqual(['floorplan:sotn-normal-castle']);
        expect(sotnCastlePictureOutputs(overview, [handZone()], { vramFor: blankVram }).map(o => `${o.kind}:${o.id}`)).toEqual([
            'image:sotn-normal-castle',
            'notes:picture-sotn-normal-castle',
        ]);
        expect(zone.outputs.map(o => `${o.kind}:${o.id}`)).toEqual([
            `floorplan:${handZone().spec.id}`,
            `location:${handZone().spec.id}`,
        ]);
        /* SOTN-50: its place again with its picture, or screens wouldn't look for the picture */
        const picture = sotnZonePictureOutputs(handZone(), map, { vramFor: blankVram });
        expect(picture.map(o => `${o.kind}:${o.id}`)).toEqual([
            `location:${handZone().spec.id}`,
            `image:${handZone().spec.id}`,
            `notes:picture-${handZone().spec.id}`,
        ]);
        expect(picture[0]).toEqual(zone.outputs[1]);
        expect(builtAssetProblems([castle, zone])).toEqual([]);
        /* without the castle's asset, the zone's castle layer draws a floorplan nothing builds */
        expect(builtAssetProblems([zone])).toEqual([
            `${handZone().spec.id}: a map layer draws maps/sotn-normal-castle.svg, which no asset builds`,
        ]);
        /* the prologue has no castle layer, so it needs no castle drawing */
        const prologue = SOTN_ZONES.find(z => z.id === 'prologue-bloodlines');
        if (!prologue) throw new Error('no prologue zone');
        const prologueZone = { ...handZone(), spec: prologue };
        const prologueOutputs = sotnZoneOutputs(prologueZone, buildSotnZoneMap(prologueZone, overview, NOTHING_PLACED));
        expect(builtAssetProblems([{ id: prologue.id, outputs: prologueOutputs }])).toEqual([]);
    });

    describe('SOTN-13: the listed map assets, built from hand-made stages', () => {
        const parsed: SotnParsedMaps = {
            zones: new Map(SOTN_ZONES.map(spec => [spec.id, { ...handZone(), spec }])),
            normalOverview: buildSotnCastleOverview(handCells, false, [], []),
            invertedOverview: buildSotnCastleOverview(handCells, true, [], []),
            vramFor: blankVram,
            /* hand-made stages have no code to run: every room is drawn from its tiles alone */
            objectsFor: () => {
                throw new Error('a hand-made stage');
            },
            /* a made-up place in the hand zone's rooms (2..7 on row 38) */
            npcs: [{ npcId: 'librarian', castleX: 3 * 256 + 40, castleY: 38 * 256 + 100 }],
            /* a made-up fight in the same rooms (SOTN-94) */
            bosses: [{ eventIndex: 17, castleX: 6 * 256 + 60, castleY: 38 * 256 + 120 }],
            /* a made-up item in the same rooms (SOTN-25) */
            pickups: [
                {
                    stageDir: 'LIB',
                    index: 1,
                    kind: 'item',
                    name: 'Made-up Blade',
                    zoneId: 'long-library',
                    inverted: false,
                    places: [{ castleX: 4 * 256 + 60, castleY: 38 * 256 + 120 }],
                },
            ],
            /* a made-up place for the Outer Wall's lever in the same rooms (SOTN-55) */
            switches: [{ switchId: 'outer-wall-lever', castleX: 5 * 256 + 60, castleY: 38 * 256 + 120 }],
        };
        /* built once: drawing each zone's picture takes a while on a loaded machine */
        let builtOnce: AssetBuild[] | undefined;
        const built = (): AssetBuild[] =>
            (builtOnce ??= SOTN_MAP_ASSETS.map(({ id }) => ({ id, outputs: sotnMapAssetOutputs(id, parsed) })));
        /* room, not a budget: 34 pictures took 11-40 s in loaded checks */
        const BUILD_TIMEOUT_MS = 120_000;

        it('builds every zone and both castles as the core takes them together', () => {
            expect(builtAssetProblems(built())).toEqual([]);
        }, BUILD_TIMEOUT_MS);

        it("builds each castle's drawing once, by its own asset", () => {
            const castleDrawings = built().flatMap(({ id, outputs }) =>
                outputs.flatMap(o => (o.kind === 'floorplan' && o.id.endsWith('-castle') ? [`${id}:${o.id}`] : [])),
            );
            expect(castleDrawings.sort()).toEqual([
                'plan-sotn-inverted-castle:sotn-inverted-castle',
                'plan-sotn-normal-castle:sotn-normal-castle',
            ]);
        }, BUILD_TIMEOUT_MS);

        it('SOTN-50: gives every zone a plain map that needs no picture, and each picture a map to lie on', () => {
            const isPicture = (b: AssetBuild): boolean => b.outputs.some(o => o.kind === 'image');
            const plain = built().filter(b => !isPicture(b));
            expect(plain.map(b => b.id)).toEqual(['sotn-normal-castle', 'sotn-inverted-castle', ...SOTN_ZONES.map(z => z.id)].map(id => `plan-${id}`));
            expect(builtAssetProblems(plain)).toEqual([]);
            const pictures = built().flatMap(b => b.outputs.flatMap(o => (o.kind === 'image' ? [`${b.id}:${o.id}`] : [])));
            /* under the id the map and its picture had as one part, so a failed one keeps its earlier build */
            expect(pictures).toEqual(plain.map(b => b.id.replace('plan-', '')).map(id => `${id}:${id}`));
        }, BUILD_TIMEOUT_MS);

        it("SOTN-19: puts the disc's people on their zone's own map", () => {
            const npcPins = built().flatMap(({ id, outputs }) =>
                outputs.flatMap(o =>
                    o.kind === 'location'
                        ? (o.location.map?.layers ?? []).flatMap(l => l.landmarks.filter(p => p.kind === 'npc').map(p => `${id}:${l.id}:${p.id}`))
                        : [],
                ),
            );
            /* the zone's place comes with its map and again, the same, with its picture (SOTN-50) */
            expect(npcPins).toEqual([
                'plan-long-library:long-library:npc_librarian',
                'long-library:long-library:npc_librarian',
            ]);
        }, BUILD_TIMEOUT_MS);

        it("SOTN-55: puts the disc's levers on their zone's own map", () => {
            const pins = built().flatMap(({ id, outputs }) =>
                outputs.flatMap(o =>
                    o.kind === 'location'
                        ? (o.location.map?.layers ?? []).flatMap(l =>
                              l.landmarks.filter(p => p.category === 'switches').map(p => `${id}:${l.id}:${p.id}`),
                          )
                        : [],
                ),
            );
            expect(pins).toEqual([
                'plan-outer-wall:outer-wall:switch_outer-wall-lever',
                'outer-wall:outer-wall:switch_outer-wall-lever',
            ]);
        }, BUILD_TIMEOUT_MS);

        it('SOTN-53: says beside each picture which rooms went without their objects, and why', () => {
            const library = built().find(b => b.id === 'long-library')?.outputs.find(o => o.kind === 'notes');
            expect(library).toMatchObject({ id: 'picture-long-library' });
            const { leftOut } = JSON.parse(library?.kind === 'notes' ? library.json : '{}') as { leftOut: string[] };
            expect(leftOut).toHaveLength(handZone().rooms.length);
            for (const why of leftOut) expect(why).toContain('a hand-made stage: drawn without its objects');
        }, BUILD_TIMEOUT_MS);

        it('fails an id it neither lists nor knows', () => {
            expect(() => sotnMapAssetOutputs('not-a-zone', parsed)).toThrow('unknown Castlevania: SotN zone');
            expect(() => sotnMapAssetOutputs('plan-not-a-zone', parsed)).toThrow('unknown Castlevania: SotN zone');
        });
    });

    describe('SOTN-15: a zone draws only the rooms the game has marked entered, below level 3', () => {
        const castleMap = (...entered: Array<[number, number]>): number[] => {
            const map = new Array<number>(0x800).fill(0);
            for (const [x, y] of entered) {
                const at = (x >> 2) + y * 16;
                map[at] = (map[at] ?? 0) | (1 << ((3 - (x & 3)) * 2));
            }
            return map;
        };
        const stateWith = (map: number[] | undefined): GameState => ({
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            counters: {},
            objectives: {},
            flags: {},
            ...(map ? { flagSets: { castleMap: map } } : {}),
        });
        const zoneLayer = (): MapLayer => {
            const layer = buildSotnZoneMap(handZone(), undefined, NOTHING_PLACED).location.map?.layers[0];
            if (!layer) throw new Error('no zone layer');
            return layer;
        };
        const room0 = `${handZone().spec.id}-r0`;
        const views = (state: GameState) =>
            SPOILER_LEVELS.map(level => cellViewFor(zoneLayer(), state, level)(room0));

        it('tags every shape of a room with the room, outline and floors alike', () => {
            const drawing = buildSotnZoneMap(handZone(), undefined, NOTHING_PLACED).drawing;
            for (const layer of drawing.layers) expect(layer.cells).toHaveLength(layer.paths.length);
            /* the cell areas aren't drawn (SOTN-34) */
            const drawn = drawing.layers.filter(l => l.cellAreas !== true);
            expect(new Set(drawn.flatMap(l => l.cells ?? []))).toEqual(
                new Set([room0, `${handZone().spec.id}-r1`, `${handZone().spec.id}-r2`]),
            );
        });

        it("SOTN-34: gives each castle cell of the zone's rooms its area, by the id the whole map tags it with", () => {
            const zone = handZone();
            const areas = buildSotnZoneMap(zone, undefined, NOTHING_PLACED).drawing.layers.filter(l => l.cellAreas === true);
            expect(areas).toHaveLength(1);
            const cells = roomCells(zone.rooms, zone.spec.inverted).map(castleCellId);
            expect(areas[0]?.cells).toEqual(cells);
            /* room 0 spans columns 2 to 5 of row 38: four cells, not one room */
            expect(cells.slice(0, 4)).toEqual(['n2_38', 'n3_38', 'n4_38', 'n5_38']);
            /* the core takes it: one path a cell, each a closed box */
            expect(FloorplanDrawingSchema.safeParse(buildSotnZoneMap(zone, undefined, NOTHING_PLACED).drawing).success).toBe(true);
            for (const d of areas[0]?.paths ?? []) expect(d).toMatch(/^M[^M]*Z$/);
        });

        it('SOTN-34: a zone off the castle map has no cell areas: the game counts none of its rooms', () => {
            for (const id of ['prologue-bloodlines', 'nightmare']) {
                const spec = SOTN_ZONES.find(z => z.id === id);
                if (!spec) throw new Error(`no zone ${id}`);
                const layers = buildSotnZoneMap({ ...handZone(), spec }, undefined, NOTHING_PLACED).drawing.layers;
                expect(layers.some(l => l.cellAreas === true), id).toBe(false);
            }
        });

        it('draws a passage between stages always, entered or not', () => {
            const passage = `${handZone().spec.id}-r2`;
            expect(zoneLayer().exploredWhen).not.toHaveProperty(passage);
            expect(SPOILER_LEVELS.map(level => cellViewFor(zoneLayer(), stateWith(castleMap()), level)(passage))).toEqual([
                'shown',
                'shown',
                'shown',
            ]);
        });

        it('SOTN-91: draws the road to the castle always, and where nobody can go only once the save has been there', () => {
            const zone = handZone();
            const [hall, save, passage] = zone.rooms;
            if (!hall || !save || !passage) throw new Error('no rooms');
            const road = { ...hall, stageDir: 'NO3', isOffMap: true };
            const shut = { ...save, isSealed: true };
            const { drawing, location } = buildSotnZoneMap({ ...zone, rooms: [hall, shut, passage, road] }, undefined, NOTHING_PLACED);
            const layer = location.map?.layers[0];
            /* the other stage's room 0 is not this one's: each waits for its own cells, or for none */
            expect(Object.keys(layer?.exploredWhen ?? {})).toEqual([room0]);
            const drawn = new Set(drawing.layers.filter(l => l.cellAreas !== true).flatMap(l => l.cells ?? []));
            const [shutId, roadId] = [`${zone.spec.id}-r1`, `${zone.spec.id}-no3-r0`];
            expect(drawn).toEqual(new Set([room0, shutId, `${zone.spec.id}-r2`, roadId]));
            if (!layer) throw new Error('no zone layer');
            const seen = (id: string, state: GameState) => SPOILER_LEVELS.map(level => cellViewFor(layer, state, level)(id));
            expect(seen(shutId, stateWith(castleMap()))).toEqual(['withheld', 'withheld', 'shown']);
            /* a glitched save that has been in is drawn where it's been */
            expect(seen(shutId, stateWith(castleMap([6, 38])))).toEqual(['shown', 'shown', 'shown']);
            const roadSeen = (richterGame: boolean) => seen(roadId, { ...stateWith(castleMap()), flags: { richterGame } });
            expect(roadSeen(false)).toEqual(['shown', 'shown', 'shown']);
            /* Richter's game starts inside, past the gate */
            expect(roadSeen(true)).toEqual(['withheld', 'withheld', 'shown']);
            const pins = (layer?.landmarks ?? []).map(p => p.id).filter(id => /^(save|unexplored)_/.test(id));
            expect(pins).toEqual([`unexplored_${zone.spec.id}_r0`]);
        });

        it("SOTN-91: draws the last fight's arena once it has begun: the game never records that room", () => {
            const spec = SOTN_ZONES.find(z => z.id === 'reverse-center');
            const [hall] = handZone().rooms;
            if (!spec || !hall) throw new Error('no zone');
            const arena = { ...hall, stageDir: spec.stageDir, roomIndex: 2, isOffMap: true, isSealed: true };
            const under = { ...hall, stageDir: spec.stageDir, roomIndex: 3, isSealed: true };
            const layer = buildSotnZoneMap({ ...handZone(), spec, rooms: [arena, under] }, undefined, NOTHING_PLACED).location.map?.layers[0];
            if (!layer) throw new Error('no zone layer');
            const view = (id: string, flags: Record<string, boolean>) =>
                cellViewFor(layer, { ...stateWith(castleMap()), flags }, 'left')(id);
            expect(view('reverse-center-r2', {})).toBe('withheld');
            expect(view('reverse-center-r2', { ta_28_met: true })).toBe('shown');
            expect(view('reverse-center-r3', { ta_28_met: true })).toBe('withheld');
        });

        it("SOTN-91: the whole map draws a cell the game's map doesn't have only once entered", () => {
            const off = { ...handCells[0], tileX: 12, tileY: 38, kind: 1 as const, isOffMap: true as const };
            const cells = [...handCells, { ...off, openTop: false, openBottom: false, openLeft: false, openRight: false }];
            const overview = buildSotnCastleOverview(cells, true, [], []);
            expect(Object.keys(overview.exploredWhen)).toEqual(['i2_38', 'i7_38']);
            const layer = buildSotnZoneMap(handZone(), overview, NOTHING_PLACED).location.map?.layers[1];
            if (!layer) throw new Error('no whole map');
            const view = (...entered: Array<[number, number]>) =>
                SPOILER_LEVELS.map(level => cellViewFor(layer, stateWith([...new Array<number>(0x400).fill(0), ...castleMap(...entered).slice(0, 0x400)]), level)('i12_38'));
            expect(view()).toEqual(['withheld', 'withheld', 'shown']);
            expect(view([12, 38])).toEqual(['shown', 'shown', 'shown']);
        });

        it("SOTN-91: the whole map draws the last fight's arena once it has begun, no other sealed room", () => {
            const spec = SOTN_ZONES.find(z => z.id === 'reverse-center');
            const [hall] = handZone().rooms;
            const [cell] = handCells;
            if (!spec || !hall || !cell) throw new Error('no zone');
            const at = (tileX: number) => ({ left: tileX, right: tileX, top: 38, bottom: 38, isSealed: true });
            const rooms = [{ ...hall, ...at(12), isOffMap: true as const }, { ...hall, ...at(14) }];
            const cells = [12, 14].map(tileX => ({ ...cell, tileX, tileY: 38, kind: 1 as const }));
            const overview = buildSotnCastleOverview(cells, true, [], [{ ...handZone(), spec, rooms }]);
            const shown = (id: string, flags: Record<string, boolean>) => {
                const when = overview.secretWhen[id];
                if (!when) throw new Error(`${id} isn't secret`);
                return evaluate(when, { ...stateWith(new Array<number>(0x800).fill(0)), flags });
            };
            expect(shown('i12_38', { ta_28_met: false })).toBe('unmet');
            expect(shown('i12_38', { ta_28_met: true })).toBe('met');
            expect(shown('i14_38', { ta_28_met: true })).toBe('unmet');
        });

        it('draws the prologue and the nightmare always: they are off the castle map', () => {
            for (const id of ['prologue-bloodlines', 'nightmare']) {
                const spec = SOTN_ZONES.find(z => z.id === id);
                if (!spec) throw new Error(`no zone ${id}`);
                const layer = buildSotnZoneMap({ ...handZone(), spec }, undefined, NOTHING_PLACED).location.map?.layers[0];
                expect(layer?.exploredWhen, id).toEqual({});
            }
        });

        it.each<[string, GameState, SpoilerView[]]>([
            /* levels found, left, all */
            ['not entered: left out, an outline, drawn', stateWith(castleMap()), ['withheld', 'masked', 'shown']],
            ['one of its four cells entered: drawn at every level', stateWith(castleMap([4, 38])), ['shown', 'shown', 'shown']],
            /* the bought map's high bit is not the player's visit */
            [
                'shown by the bought map alone: not explored',
                stateWith(castleMap().map((b, i) => (i === (2 >> 2) + 38 * 16 ? b | (2 << ((3 - (2 & 3)) * 2)) : b))),
                ['withheld', 'masked', 'shown'],
            ],
            /* unknown is never "not explored" */
            ['the map memory not read: drawn', stateWith(undefined), ['shown', 'shown', 'shown']],
        ])('%s', (_name, state, expected) => {
            expect(views(state)).toEqual(expected);
        });
    });

    describe('SOTN-92: a save or warp room is named once the game map shows it', () => {
        const at = (tileX: number, tileY: number, mask: number) => ({
            bit: { set: 'castleMap', index: (tileX >> 2) + tileY * 16, mask: mask << ((3 - (tileX & 3)) * 2) },
        });
        const zone = handZone();
        const warps = { ...zone, rooms: zone.rooms.map(r => ({ ...r, isSaveRoom: false, isWarpRoom: r.isSaveRoom })) };

        it.each([
            ['save', zone],
            ['warp', warps],
        ] as const)("a zone's own %s room, by any cell of it, and goes with the room", (kind, of) => {
            const layer = buildSotnZoneMap(of, undefined, NOTHING_PLACED).location.map?.layers[0];
            const pin = layer?.landmarks.find(p => p.id === `${kind}_${of.spec.id}_r1`);
            expect(pin).toMatchObject({ cell: `${of.spec.id}-r1`, revealWhen: { any: [at(6, 38, 0b11)] } });
            expect(pin).not.toHaveProperty('area');
            /* or "Only what I've found" couldn't hold it back */
            expect(Object.keys(layer?.exploredWhen ?? {})).toContain(pin?.cell);
        });

        it.each([
            ['save', 4],
            ['warp', 5],
        ] as const)('a %s room on the whole map, by its cell', (kind, cellKind) => {
            const [a, b] = handCells;
            if (!a || !b) throw new Error('no cells');
            const { landmarks, exploredWhen } = buildSotnCastleOverview([a, { ...b, kind: cellKind }], false, [], []);
            const pin = landmarks.find(p => p.id === `ov_${kind}_7_38`);
            expect(pin).toMatchObject({ cell: 'n7_38', revealWhen: { any: [at(7, 38, 0b11)] } });
            expect(exploredWhen).toHaveProperty('n7_38');
        });
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        'builds every listed asset from retail SOTN_ROM as the core takes them: icons, enemy cards, both castles and every zone',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const inputFile = {
                    name: 'Castlevania - Symphony of the Night (USA) (Track 1).bin',
                    size: stat.size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                };
                const extractor = sotnExtractor();
                const listed = extractor.listAssets([inputFile], 'folder');
                expect(listed.notes).toEqual([]);
                /* the icons, the enemy cards, the rooms list, the room items, the shop, the portraits, the game's display, and each castle and zone twice: its map and its picture (SOTN-50) */
                expect(listed.assets.length).toBe(7 + 2 * (2 + SOTN_ZONES.length));

                const built: AssetBuild[] = listed.assets.map(asset => ({
                    id: asset.id,
                    outputs: extractor.buildAsset(asset.id, [inputFile]),
                }));
                for (const { id, outputs } of built) {
                    expect(outputs.length, `${SOTN_US_BUILD} ${id}`).toBeGreaterThan(0);
                    for (const out of outputs) {
                        if (out.kind !== 'notes') continue;
                        if (out.id === ROOMS_ASSET_ID) {
                            /* as the web app reads a set's localSource: entries at its key */
                            const file = z.record(z.string(), z.array(CollectibleEntrySchema)).parse(JSON.parse(out.json));
                            expect(file[SOTN_ROOMS_KEY]).toHaveLength(SOTN_BOTH_CASTLES_ROOMS);
                            continue;
                        }
                        if (out.id === SHOP_ASSET_ID) {
                            /* SOTN-28: the shop's rows, as the web app reads a set's localSource */
                            const file = z.record(z.string(), z.array(CollectibleEntrySchema)).parse(JSON.parse(out.json));
                            expect((file[SOTN_SHOP_KEY] ?? []).length).toBeGreaterThan(0);
                            continue;
                        }
                        if (out.id === PICKUPS_ASSET_ID) {
                            /* SOTN-25: every room item the game keeps a bit for, each named */
                            const file = z.record(z.string(), z.array(CollectibleEntrySchema)).parse(JSON.parse(out.json));
                            const items = file[SOTN_PICKUP_ITEMS_KEY] ?? [];
                            expect(items).toHaveLength(maxUpsIn(false).items + maxUpsIn(true).items);
                            expect(new Set(items.map(i => i.id)).size).toBe(items.length);
                            continue;
                        }
                        if (out.id === sotnPictureNoteId(id)) {
                            /* SOTN-53: nothing in any picture had to be left out */
                            expect(JSON.parse(out.json), id).toEqual({ leftOut: [] });
                            continue;
                        }
                        const notes = ActorNotesFileSchema.parse(JSON.parse(out.json));
                        expect(Object.keys(notes.actors).length, out.id).toBeGreaterThan(0);
                        /* SOTN-23: the Enemy List, every entry named, each gated on its own bit */
                        const inList = Object.values(notes.actors).filter(a => a.name !== undefined);
                        expect(inList).toHaveLength(SOTN_ENEMY_LIST_ENTRIES);
                        expect(new Set(inList.map(a => JSON.stringify(a.seenWhen))).size).toBe(SOTN_ENEMY_LIST_ENTRIES);
                        /* SOTN-73, SOTN-74: every entry is under an area, and each filter names only what the list offers */
                        expect(inList.filter(a => !a.filters?.area)).toEqual([]);
                        expect(inList.some(a => a.filters?.kind)).toBe(true);
                        expect(actorFilterEntryProblems(sotnPack.catalogue.actorNotes?.reference?.filters, notes)).toEqual([]);
                        /* SOTN-24: every entry has its picture, and every picture a note names is built beside it */
                        const pictures = new Set(
                            outputs.flatMap(o => (o.kind === 'image' && o.purpose === 'actor' ? [o.id] : [])),
                        );
                        expect(inList.filter(a => a.picture === undefined)).toEqual([]);
                        const named = Object.values(notes.actors).flatMap(a => (a.picture ? [a.picture] : []));
                        expect(named.filter(pic => !pictures.has(pic))).toEqual([]);
                        /* SOTN-38: a name's dots draw the picture built under the name's own key */
                        const byName = Object.entries(notes.actors).filter(([key]) => !key.startsWith('enemy-list-'));
                        expect(byName.filter(([key, a]) => a.picture !== undefined && a.picture !== key)).toEqual([]);
                        /* SOTN-148: so does every dot that names its own row's card: none is a plain dot */
                        const ownCards = byName.filter(([key]) => key.startsWith('enemy-id-'));
                        expect(ownCards.length).toBeGreaterThan(0);
                        expect(ownCards.filter(([key]) => !pictures.has(key)).map(([key]) => key)).toEqual([]);
                        expect(inList.flatMap(a => (a.name && !pictures.has(actorLabelToSlug(a.name)) ? [a.name] : []))).toEqual([]);
                    }
                }
                /* SOTN-46: every picture a Ref entry names is built, each Characters portrait among them */
                const icons = new Set(built.flatMap(({ outputs }) => outputs.flatMap(o => (o.kind === 'image' && o.purpose === 'icon' ? [o.id] : []))));
                const refIcons = (sotnPack.catalogue.reference ?? []).flatMap(sec => sec.entries.flatMap(e => (e.icon ? [e.icon] : [])));
                expect(refIcons.filter(id => id.startsWith('sotn_portrait_'))).toHaveLength(8);
                expect(refIcons.filter(id => !icons.has(id))).toEqual([]);
                /* as the core's writer takes them, together: 0.4.3 built 4 of 34 for want of this */
                expect(builtAssetProblems(built)).toEqual([]);
                /* each castle's drawing is built once, by its own asset */
                const castleDrawings = built.flatMap(({ id, outputs }) =>
                    outputs.flatMap(o => (o.kind === 'floorplan' && o.id.endsWith('-castle') ? [`${id}:${o.id}`] : [])),
                );
                expect(castleDrawings.sort()).toEqual([
                    'plan-sotn-inverted-castle:sotn-inverted-castle',
                    'plan-sotn-normal-castle:sotn-normal-castle',
                ]);
                /* SOTN-18: each castle's picture is built by an asset of its own, under its layers' id */
                const castlePictures = built.flatMap(({ id, outputs }) =>
                    outputs.flatMap(o => (o.kind === 'image' && o.id.endsWith('-castle') ? [`${id}:${o.id}:${o.width}`] : [])),
                );
                expect(castlePictures.sort()).toEqual([
                    'sotn-inverted-castle:sotn-inverted-castle:3072',
                    'sotn-normal-castle:sotn-normal-castle:3072',
                ]);
                /* SOTN-19: every person the pack knows is on the disc, on their zone's map */
                const plainMaps = built.filter(({ outputs }) => !outputs.some(o => o.kind === 'image'));
                const zonePins = plainMaps.flatMap(({ outputs }) =>
                    outputs.flatMap(o =>
                        o.kind === 'location'
                            ? (o.location.map?.layers[0]?.landmarks ?? []).filter(l => l.kind === 'npc').map(l => l.id)
                            : [],
                    ),
                );
                expect(zonePins.sort()).toEqual(SOTN_NPC_PIN_IDS);
                /* SOTN-25: every Max-Up is pinned where its zone's rooms put it, and the list opens it */
                const pickupPins = new Set(
                    built.flatMap(({ outputs }) =>
                        outputs.flatMap(o =>
                            o.kind === 'location'
                                ? (o.location.map?.layers[0]?.landmarks ?? []).filter(l => l.id.startsWith('pickup_')).map(l => l.id)
                                : [],
                        ),
                    ),
                );
                expect([...sotnMaxUpEntries('life'), ...sotnMaxUpEntries('heart')].filter(e => !pickupPins.has(e.pinId ?? ''))).toEqual([]);
            } finally {
                fs.closeSync(fd);
            }
        },
        /* room, not a budget: the castles' pictures draw every room again */
        180_000,
    );
});
