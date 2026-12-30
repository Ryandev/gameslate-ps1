import fs from 'node:fs';
import path from 'node:path';
import { CollectibleEntrySchema, evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SOTN_PICKUP_FLAG_BYTES, SOTN_PICKUP_FLAGS_OFF } from './addresses.js';
import { equipName } from './enemies.js';
import { stageOverlay, type Entry } from './layout.fixtures.js';
import { cellOnGameMap } from './castle-map.js';
import { sotnCastlePxToWorld } from './map.js';
import type { SotnDiscFile } from './npcs.js';
import {
    countPickupsTaken,
    EQUIP_PRIZE_BASE,
    findSotnPickups,
    maxUpsIn,
    pickupBit,
    pickupTaken,
    SOTN_PICKUP_SET,
    SOTN_PICKUP_STAGES,
    sotnMaxUpEntries,
    sotnPickupPins,
    sotnPickupsFile,
    type SotnPickupStage,
} from './pickups.js';
import { SOTN_CELL_PX } from './stage.js';

/* Nothing here comes from the game: the made-up disc names its items "Made-up <id>". */

const everyMaxUp = () => [...sotnMaxUpEntries('life'), ...sotnMaxUpEntries('heart')];

const ROOM: [number, number, number, number] = [10, 20, 12, 21];
const madeUpName = (equipId: number) => `Made-up ${equipId}`;
const getStage = (dir: string): SotnPickupStage => {
    const stage = SOTN_PICKUP_STAGES.find(s => s.stageDir === dir);
    if (!stage) throw new Error(dir);
    return stage;
};

/** A stage's overlay, its `PrizeDrops` written as its lists say (an item is equipment 0x80 + its index). */
function stageFile(stage: SotnPickupStage, entries: Entry[], prize: (i: number) => number = i => defaultPrize(stage, i)): Uint8Array {
    const overlay = stageOverlay({ room: ROOM, entries });
    const buf = new Uint8Array(Math.max(overlay.length, stage.prizeOff + stage.prizeCount * 2, 0x1000));
    buf.set(overlay);
    const view = new DataView(buf.buffer);
    for (let i = 0; i < stage.prizeCount; i++) view.setUint16(stage.prizeOff + i * 2, prize(i), true);
    return buf;
}

function defaultPrize(stage: SotnPickupStage, i: number): number {
    const lists = stage.sameBitsAs ? getStage(stage.sameBitsAs) : stage;
    if (lists.life.includes(i)) return 0x17;
    if (lists.heart.includes(i)) return 0x0c;
    return EQUIP_PRIZE_BASE + i;
}

const discOf = (overrides: Record<string, Uint8Array> = {}): SotnDiscFile => file => {
    const dir = /^ST\/(\w+)\//.exec(file)?.[1] ?? '';
    return overrides[dir] ?? stageFile(getStage(dir), []);
};

const stateWith = (bits: Array<{ stage: SotnPickupStage; index: number }>): GameState => {
    const flags = new Array<number>(SOTN_PICKUP_FLAG_BYTES).fill(0);
    for (const { stage, index } of bits) {
        const { byte, mask } = pickupBit(stage, index);
        flags[byte] = (flags[byte] ?? 0) | mask;
    }
    return {
        phase: 'in_stage',
        provenance: { source: 'ram', asOf: 0 },
        locationId: 'castle-entrance',
        position: null,
        inventory: [],
        objectives: {},
        flags: {},
        counters: {},
        flagSets: { [SOTN_PICKUP_SET]: flags },
    };
};

describe('SOTN-25: the castle’s fixed pickups', () => {
    it.each<[string, number, number, number]>([
        /* stage, pickup, byte, mask: bit base + i of g_CastleFlags[0x100 ..], low bit first */
        ['NO0', 0, 0x00, 0x01],
        ['NO0', 9, 0x01, 0x02],
        ['NO1', 5, 0x02, 0x20],
        ['RNZ1', 11, 0x5c, 0x08],
    ])('%s pickup %i is byte 0x%s', (dir, index, byte, mask) => {
        expect(pickupBit(getStage(dir), index)).toEqual({ byte, mask });
    });

    it('throws on a pickup past the flags the game keeps for them', () => {
        expect(() => pickupBit({ base: 0x2f8 }, 8)).toThrow(/outside g_CastleFlags/);
        expect(() => pickupBit({ base: 0 }, -1)).toThrow(/outside g_CastleFlags/);
    });

    it('ticks a pickup by its own bit only', () => {
        const no0 = getStage('NO0');
        const state = stateWith([{ stage: no0, index: 8 }]);
        expect(evaluate(pickupTaken(no0, 8), state)).toBe('met');
        expect(evaluate(pickupTaken(no0, 9), state)).toBe('unmet');
        expect(evaluate(pickupTaken(no0, 0), state)).toBe('unmet');
    });

    it('counts each kind by its own bits', () => {
        const flags = new Uint8Array(SOTN_PICKUP_FLAG_BYTES);
        /* NO0 0 and 8 Life, 2 Heart, 1 an item; RTOP 6 a Heart */
        for (const [dir, index] of [['NO0', 0], ['NO0', 8], ['NO0', 2], ['NO0', 1], ['RTOP', 6]] as const) {
            const { byte, mask } = pickupBit(getStage(dir), index);
            flags[byte] = (flags[byte] ?? 0) | mask;
        }
        expect(countPickupsTaken(flags, 'life')).toBe(2);
        expect(countPickupsTaken(flags, 'heart')).toBe(2);
        expect(countPickupsTaken(flags, 'item')).toBe(1);
        expect(() => countPickupsTaken(new Uint8Array(4), 'life')).toThrow(/not 96/);
    });

    it('lists every bit once, and each castle’s Max-Ups', () => {
        const bits = SOTN_PICKUP_STAGES.flatMap(s => [...s.life, ...s.heart, ...s.items].map(i => s.base + i));
        expect(new Set(bits).size).toBe(bits.length);
        const entries = everyMaxUp();
        expect(entries).toHaveLength(maxUpsIn(false).life + maxUpsIn(false).heart + maxUpsIn(true).life + maxUpsIn(true).heart);
        for (const e of entries) CollectibleEntrySchema.parse(e);
        /* the second castle's join when it opens, and wait for it to be named */
        const second = entries.filter(e => e.when !== undefined);
        expect(second).toHaveLength(maxUpsIn(true).life + maxUpsIn(true).heart);
        expect(entries.filter(e => e.revealWhen === undefined).map(e => e.locationId)).toEqual([]);
    });

    describe('read from a made-up disc', () => {
        it('names each pickup, and places it where its stage’s rooms drop it', () => {
            const no1 = getStage('NO1');
            const nz0 = getStage('NZ0');
            const nz0Bin = stageFile(nz0, [
                /* container 1 drops table[1] = 3; container 2 is a relic's, and drops none */
                { px: 10, py: 20, entityId: 0x37, params: 1 },
                { px: 11, py: 21, entityId: 0x37, params: 2 },
            ]);
            new DataView(nz0Bin.buffer).setUint16(0xf9c + 2, 3, true);
            const pickups = findSotnPickups(
                discOf({
                    NO1: stageFile(no1, [
                        { px: 40, py: 50, entityId: 0x0c, params: 0 },
                        /* an urn drops params & 0x1FF; NO1's jug drops pickup 3 whatever its params */
                        { px: 60, py: 70, entityId: 0x01, params: 0x7000 | 0x204 },
                        { px: 80, py: 90, entityId: 0x01, params: 0x8000 | 0x55 },
                        /* a candle (type 0) drops nothing the game keeps */
                        { px: 99, py: 99, entityId: 0x01, params: 0x0000 | 0x06 },
                    ]),
                    NZ0: nz0Bin,
                }),
                madeUpName,
            );
            const at = (dir: string, index: number) => pickups.find(p => p.stageDir === dir && p.index === index);
            const x0 = ROOM[0] * SOTN_CELL_PX;
            const y0 = ROOM[1] * SOTN_CELL_PX;
            expect(at('NO1', 0)).toMatchObject({ name: 'Made-up 0', kind: 'item', zoneId: 'outer-wall', places: [{ castleX: x0 + 40, castleY: y0 + 50 }] });
            expect(at('NO1', 4)?.places).toEqual([{ castleX: x0 + 60, castleY: y0 + 70 }]);
            expect(at('NO1', 3)?.places).toEqual([{ castleX: x0 + 80, castleY: y0 + 90 }]);
            expect(at('NO1', 5)).toMatchObject({ name: 'Life Max Up', kind: 'life', places: [] });
            expect(at('NO1', 6)?.places).toEqual([]);
            expect(at('NZ0', 3)).toMatchObject({ name: 'Life Max Up', places: [{ castleX: x0 + 10, castleY: y0 + 20 }] });
            /* every listed pickup once */
            const listed = SOTN_PICKUP_STAGES.reduce((n, s) => n + s.life.length + s.heart.length + s.items.length, 0);
            expect(pickups).toHaveLength(listed);
        });

        it('merges the places of a stage that shares another’s bits (NO3 and NP3)', () => {
            const pickups = findSotnPickups(
                discOf({
                    NP3: stageFile(getStage('NP3'), [{ px: 40, py: 50, entityId: 0x0c, params: 1 }]),
                    /* the same place in the other version, and one of its own */
                    NO3: stageFile(getStage('NO3'), [
                        { px: 40, py: 50, entityId: 0x0c, params: 1 },
                        { px: 70, py: 50, entityId: 0x0c, params: 2 },
                    ]),
                }),
                madeUpName,
            );
            expect(pickups.filter(p => p.stageDir === 'NO3')).toEqual([]);
            expect(pickups.find(p => p.stageDir === 'NP3' && p.index === 1)?.places).toHaveLength(1);
            expect(pickups.find(p => p.stageDir === 'NP3' && p.index === 2)?.places).toHaveLength(1);
        });

        it('pins a pickup with two places twice, the first under the checklist row’s pin id', () => {
            const pickups = findSotnPickups(
                discOf({
                    NP3: stageFile(getStage('NP3'), [{ px: 40, py: 50, entityId: 0x0c, params: 1 }]),
                    NO3: stageFile(getStage('NO3'), [{ px: 70, py: 50, entityId: 0x0c, params: 1 }]),
                }),
                madeUpName,
            );
            const pins = sotnPickupPins(pickups, 'castle-entrance', sotnCastlePxToWorld);
            expect(pins.map(p => p.id)).toEqual(['pickup_31', 'pickup_31_1']);
            expect(everyMaxUp().find(e => e.id === 'pickup_31')?.pinId).toBe('pickup_31');
        });

        it('reads a coffin by its low byte, a skeleton’s (0) dropping none, and a spawner by its params', () => {
            const pickups = findSotnPickups(
                discOf({
                    CAT: stageFile(getStage('CAT'), [
                        /* the high byte is the coffin's facing: 0x01xx and 0x00xx drop the same */
                        { px: 10, py: 20, entityId: 0x2c, params: 0x0100 },
                        { px: 30, py: 20, entityId: 0x2c, params: 0x0107 },
                    ]),
                    RNZ0: stageFile(getStage('RNZ0'), [{ px: 50, py: 60, entityId: 0x28, params: 2 }]),
                }),
                madeUpName,
            );
            const at = (dir: string, index: number) => pickups.find(p => p.stageDir === dir && p.index === index)?.places;
            const x0 = ROOM[0] * SOTN_CELL_PX;
            const y0 = ROOM[1] * SOTN_CELL_PX;
            expect(at('CAT', 0)).toEqual([]);
            expect(at('CAT', 7)).toEqual([{ castleX: x0 + 30, castleY: y0 + 20 }]);
            expect(at('RNZ0', 2)).toEqual([{ castleX: x0 + 50, castleY: y0 + 60 }]);
        });

        it.each<[string, number, number, number]>([
            ['CAT', 0x25, 0, 4],
            ['RCAT', 0x2e, 1, 8],
            ['TOP', 0x1b, 2, 1],
            ['RTOP', 0x1b, 1, 0],
        ])('places %s’s secret walls (entity %i): params 0 drops pickup %i, any other %i', (dir, entityId, ifZero, otherwise) => {
            const pickups = findSotnPickups(
                discOf({
                    [dir]: stageFile(getStage(dir), [
                        { px: 10, py: 20, entityId, params: 0 },
                        /* any params but 0, not only 1 or an odd one (one place a room: one wall here) */
                        { px: 30, py: 40, entityId, params: 0x100 },
                    ]),
                }),
                madeUpName,
            );
            const at = (index: number) => pickups.find(p => p.stageDir === dir && p.index === index)?.places;
            const x0 = ROOM[0] * SOTN_CELL_PX;
            const y0 = ROOM[1] * SOTN_CELL_PX;
            expect(at(ifZero)).toEqual([{ castleX: x0 + 10, castleY: y0 + 20 }]);
            expect(at(otherwise)).toEqual([{ castleX: x0 + 30, castleY: y0 + 40 }]);
        });

        it('places the Alchemy Laboratories’ blue flame tables: NZ0’s by its table, RNZ0’s by its params', () => {
            const nz0Bin = stageFile(getStage('NZ0'), [{ px: 10, py: 20, entityId: 0x36, params: 1 }]);
            /* table[1] = 8: a table entry the container rule (params 0 and 1 only) shares */
            new DataView(nz0Bin.buffer).setUint16(0xf9c + 2, 8, true);
            const pickups = findSotnPickups(
                discOf({ NZ0: nz0Bin, RNZ0: stageFile(getStage('RNZ0'), [{ px: 30, py: 40, entityId: 0x29, params: 4 }]) }),
                madeUpName,
            );
            const at = (dir: string, index: number) => pickups.find(p => p.stageDir === dir && p.index === index)?.places;
            const x0 = ROOM[0] * SOTN_CELL_PX;
            const y0 = ROOM[1] * SOTN_CELL_PX;
            expect(at('NZ0', 8)).toEqual([{ castleX: x0 + 10, castleY: y0 + 20 }]);
            expect(at('RNZ0', 4)).toEqual([{ castleX: x0 + 30, castleY: y0 + 40 }]);
            /* `D_80180F9C` has four entries: a table past them is a layout read gone wrong */
            const past = stageFile(getStage('NZ0'), [{ px: 10, py: 20, entityId: 0x36, params: 4 }]);
            expect(() => findSotnPickups(discOf({ NZ0: past }), madeUpName)).toThrow(/past the 4-entry pickup table/);
        });

        it('keeps one place a room: a table’s parts drop one pickup', () => {
            const lib = getStage('LIB');
            const pickups = findSotnPickups(
                discOf({
                    LIB: stageFile(lib, [
                        { px: 10, py: 20, entityId: 0x3d, params: 0 },
                        { px: 40, py: 20, entityId: 0x3d, params: 0 },
                    ]),
                }),
                madeUpName,
            );
            expect(pickups.find(p => p.stageDir === 'LIB' && p.index === 1)?.places).toHaveLength(1);
        });

        it.each<[string, Record<string, Uint8Array>, RegExp]>([
            ['a placed pickup the game keeps no bit for', { NO1: stageFile(getStage('NO1'), [{ px: 1, py: 1, entityId: 0x0c, params: 6 + 1 }]) }, /keeps no bit for/],
            ['a Life Max-Up whose prize is something else', { NO1: stageFile(getStage('NO1'), [], i => (i === 5 ? 0x0c : EQUIP_PRIZE_BASE + i)) }, /not a Life Max Up/],
            ['an item whose prize isn’t equipment', { NO1: stageFile(getStage('NO1'), [], i => (i === 0 ? 0x05 : defaultPrize(getStage('NO1'), i))) }, /not equipment/],
            ['a file too short for its prizes', { NO1: new Uint8Array(0x400) }, /truncated/],
        ])('throws on %s', (_name, overrides, error) => {
            expect(() => findSotnPickups(discOf(overrides), madeUpName)).toThrow(error);
        });
    });

    it('pins each place in its zone, ticked by the bit and named once the game’s map shows its cell', () => {
        const pickups = findSotnPickups(
            discOf({ NO1: stageFile(getStage('NO1'), [{ px: 40, py: 50, entityId: 0x0c, params: 5 }]) }),
            madeUpName,
        );
        const pins = sotnPickupPins(pickups, 'outer-wall', sotnCastlePxToWorld);
        expect(pins).toHaveLength(1);
        expect(pins[0]).toMatchObject({ id: 'pickup_15', label: 'Life Max Up', category: 'max_ups', area: 'outer-wall' });
        /* named once the game's map has the cell it lies in */
        expect(pins[0]?.revealWhen).toEqual(cellOnGameMap({ tileX: ROOM[0], tileY: ROOM[1], inverted: false }));
        expect(sotnPickupPins(pickups, 'long-library', sotnCastlePxToWorld)).toEqual([]);
        const taken = stateWith([{ stage: getStage('NO1'), index: 5 }]);
        expect(evaluate(pins[0]?.collectedBy ?? { flag: 'none' }, taken)).toBe('met');
        expect(evaluate(pins[0]?.collectedBy ?? { flag: 'none' }, stateWith([]))).toBe('unmet');
    });

    it('lists the room items, with the pin only where one is placed', () => {
        const pickups = findSotnPickups(
            discOf({ NO1: stageFile(getStage('NO1'), [{ px: 40, py: 50, entityId: 0x0c, params: 0 }]) }),
            madeUpName,
        );
        const items = sotnPickupsFile(pickups).items;
        expect(items).toHaveLength(maxUpsIn(false).items + maxUpsIn(true).items);
        for (const e of items) CollectibleEntrySchema.parse(e);
        expect(items.find(e => e.id === 'pickup_10')).toMatchObject({ name: 'Made-up 0', pinId: 'pickup_10', locationId: 'outer-wall' });
        expect(items.find(e => e.id === 'pickup_11')?.pinId).toBeUndefined();
    });

    /* the game's own records, where this machine has them */
    const decomp = process.env.SOTN_DECOMP;
    it.skipIf(!decomp)('lists exactly the bits the decomp names, each kind as it names it, at each stage’s base', () => {
        const root = decomp ?? '';
        const names = readCollectibleNames(fs.readFileSync(path.join(root, 'include/castle_flags.h'), 'utf8'));
        const ours = new Map<number, string>();
        for (const s of SOTN_PICKUP_STAGES) {
            if (s.sameBitsAs) continue;
            for (const kind of ['life', 'heart', 'items'] as const) for (const i of s[kind]) ours.set(s.base + i, `${s.stageDir}:${kind}`);
            /* CHI keeps it in `en_collect.c`, the rest in `e_collect.c` */
            const dir = path.join(root, 'src/st', s.stageDir.toLowerCase());
            const define = fs
                .readdirSync(dir)
                .filter(f => f.endsWith('.c'))
                .map(f => /#define HEART_DROP_CASTLE_FLAG (\w+)/.exec(fs.readFileSync(path.join(dir, f), 'utf8'))?.[1])
                .find(v => v !== undefined);
            expect(Number(define), s.stageDir).toBe(s.base);
        }
        const theirs = new Map(
            [...names].map(([bit, name]) => {
                const stage = name.split('_')[0] ?? '';
                const kind = /LIFE_(VESSEL|UP)/.test(name) ? 'life' : /HEART_(VESSEL|UP)/.test(name) ? 'heart' : 'items';
                return [bit, `${stage}:${kind}`];
            }),
        );
        expect([...ours].sort()).toEqual([...theirs].sort());
    });

    it.skipIf(!decomp)('each wall’s and table’s rule is the decomp’s: its id the place of its code, its pickups the ones it drops', () => {
        const root = decomp ?? '';
        /* a layout's entity id is the place of its code in the stage's EntityUpdates[], counted from 1 */
        const entityId = (dir: string, fn: string): number => {
            const init = fs.readFileSync(path.join(root, `src/st/${dir.toLowerCase()}/e_init.c`), 'utf8');
            const table = /EntityUpdates\)?\[\] = \{([\s\S]*?)\n\};/.exec(init)?.[1] ?? '';
            const names = table.split(',').map(n => n.trim()).filter(n => /^\w+$/.test(n));
            return names.indexOf(fn) + 1;
        };
        const rule = (dir: string, id: number) => getStage(dir).spawners.find(sp => sp.entityId === id)?.index;
        /* the wall turns into the pickup: `if ([!]self->params) { self->params = a; } else { self->params = b; }` */
        for (const [dir, fn, file] of [
            ['CAT', 'EntitySecretWall', 'e_secrets.c'],
            ['RCAT', 'EntitySecretWall', 'e_secrets.c'],
            ['TOP', 'EntityBreakableWall', 'e_breakable_wall.c'],
            ['RTOP', 'EntityBreakableWall', 'e_breakable_wall.c'],
        ] as const) {
            const id = entityId(dir, fn);
            const code = fs.readFileSync(path.join(root, `src/st/${dir.toLowerCase()}/${file}`), 'utf8');
            const body = code.slice(code.indexOf(`void ${fn}(`));
            const drop = body.slice(body.indexOf('self->pfnUpdate = EntityPersistentItemDrop;'));
            const m = /if \((!?)self->params\) \{\s*(?:\/\/[^\n]*\s*)?self->params = (\w+);\s*\} else \{\s*(?:\/\/[^\n]*\s*)?self->params = (\w+);/.exec(drop);
            expect(m, dir).not.toBeNull();
            const [a, b] = [Number(m?.[2]), Number(m?.[3])];
            expect(rule(dir, id), `${dir} ${fn} 0x${id.toString(16)}`).toEqual(m?.[1] === '!' ? { ifZero: a, otherwise: b } : { ifZero: b, otherwise: a });
        }
        /* NZ0's table drops `D_80180F9C[params]`, the containers' table, of the length the rule bounds; RNZ0's its params */
        const nz0Table = /static u16 D_80180F9C\[\] = \{([^}]*)\}/.exec(fs.readFileSync(path.join(root, 'src/st/nz0/e_blue_flame_table.c'), 'utf8'))?.[1] ?? '';
        expect(rule('NZ0', entityId('NZ0', 'EntityBlueFlameTable'))).toMatchObject({ length: nz0Table.split(',').filter(w => w.trim()).length });
        expect(rule('NZ0', entityId('NZ0', 'EntityBlueFlameTable'))).toMatchObject({ table: 0xf9c });
        expect(rule('NZ0', entityId('NZ0', 'EntityRelicContainer'))).toMatchObject({ table: 0xf9c });
        const nz0 = fs.readFileSync(path.join(root, 'src/st/nz0/e_blue_flame_table.c'), 'utf8');
        expect(nz0.slice(nz0.indexOf('void EntityBlueFlameTable('))).toContain('newEntity->params = D_80180F9C[self->params];');
        const rnz0 = fs.readFileSync(path.join(root, 'src/st/rnz0/e_blue_flame_table.c'), 'utf8');
        expect(rnz0.slice(rnz0.indexOf('void EntityBlueFlameTable('))).toContain('newEntity->params = self->params;');
        expect(rule('RNZ0', entityId('RNZ0', 'EntityBlueFlameTable'))).toBe('params');
    });

    const rom = process.env.SOTN_ROM;
    it.skipIf(!rom)(
        'from the retail disc: every pickup named and placed, each secret wall’s twin in the other castle mirrored',
        () => {
            const fd = fs.openSync(rom ?? '', 'r');
            try {
                const disc = openPsxDisc({
                    name: 'sotn.bin',
                    size: fs.fstatSync(fd).size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('SOTN_ROM is no PS1 disc');
                const read: SotnDiscFile = file => {
                    const e = disc.findFile(file);
                    if (!e) throw new Error(`${file} missing`);
                    return disc.readRange(e.lba, e.size);
                };
                const dra = read('DRA.BIN');
                const pickups = findSotnPickups(read, id => equipName(dra, id));
                expect(pickups.filter(p => p.places.length === 0).map(p => `${p.stageDir}:${p.index}`)).toEqual([]);
                /*
                 * the walls and tables these rules read stand mirrored in the second castle, so
                 * each first-castle pickup they drop has its twin at the mirrored place
                 */
                const castlePx = 64 * SOTN_CELL_PX;
                const placeOf = (dir: string, index: number) => {
                    const places = pickups.find(p => p.stageDir === dir && p.index === index)?.places ?? [];
                    expect(places, `${dir}:${index}`).toHaveLength(1);
                    return places[0];
                };
                for (const [first, second] of MIRRORED_WALL_PICKUPS) {
                    const a = placeOf(...first);
                    const b = placeOf(...second);
                    expect([castlePx - (a?.castleX ?? 0), castlePx - (a?.castleY ?? 0)], `${first.join(':')}`).toEqual([b?.castleX, b?.castleY]);
                }
                expect(pickups.every(p => p.name.length > 0)).toBe(true);
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );

    const saves = process.env.SOTN_SAVE_RUNS;
    it.skipIf(!saves)('every pickup bit a shared save holds is one the list has', () => {
        const listed = new Set(SOTN_PICKUP_STAGES.flatMap(s => [...s.life, ...s.heart, ...s.items].map(i => s.base + i)));
        const runs = fs.readdirSync(saves ?? '').filter(d => fs.existsSync(path.join(saves ?? '', d, 'card.mcr')));
        expect(runs.length).toBeGreaterThan(0);
        let held = 0;
        for (const run of runs) {
            const flags = savedPickupFlags(fs.readFileSync(path.join(saves ?? '', run, 'card.mcr')));
            for (let bit = 0; bit < SOTN_PICKUP_FLAG_BYTES * 8; bit++)
                if (((flags[bit >> 3] ?? 0) >> (bit & 7)) & 1) {
                    held++;
                    expect(listed.has(bit), `${run} bit 0x${bit.toString(16)}`).toBe(true);
                }
        }
        /* the saves reach deep into both castles: a check of nothing proves nothing */
        expect(held).toBeGreaterThan(100);
    });
});

/* each secret wall's and flame table's pickup in the first castle, and its twin's in the second */
const MIRRORED_WALL_PICKUPS: ReadonlyArray<readonly [readonly [string, number], readonly [string, number]]> = [
    [['CAT', 0], ['RCAT', 1]],
    [['CAT', 4], ['RCAT', 8]],
    [['TOP', 1], ['RTOP', 0]],
    [['TOP', 2], ['RTOP', 1]],
    [['NZ0', 8], ['RNZ0', 4]],
];

/* `castle_flags.h`: under each `CASTLE_COLLECTIBLES_1xx`, a line a bit, its picture's one 1 the bit (leftmost: bit 0) */
function readCollectibleNames(header: string): Map<number, string> {
    const names = new Map<number, string>();
    let byte: number | null = null;
    for (const line of header.split('\n')) {
        const field = /\/\* 0x([0-9A-F]+) \*\/ (\w+) =/.exec(line);
        if (field) {
            byte = field[2]?.startsWith('CASTLE_COLLECTIBLES_') ? Number.parseInt(field[1] ?? '', 16) : null;
            continue;
        }
        const bit = /\/\* ([01]{8}) \*\/ \/\/ (\w+)/.exec(line);
        if (bit && byte !== null) names.set((byte - SOTN_PICKUP_FLAGS_OFF) * 8 + (bit[1] ?? '').indexOf('1'), bit[2] ?? '');
    }
    return names;
}

/* a raw card's first SotN save (`save-runs.test.ts`): `castleFlags` at 0x6C8, the pickups' 0x100 on */
function savedPickupFlags(card: Buffer): Buffer {
    for (let slot = 1; slot < 16; slot++) {
        const entry = card.subarray(slot * 0x80, (slot + 1) * 0x80);
        if (entry[0] === 0x51 && entry.includes(Buffer.from('BASLUS-00067DRAX'))) {
            const save = card.subarray(slot * 0x2000, (slot + 1) * 0x2000);
            return save.subarray(0x6c8 + SOTN_PICKUP_FLAGS_OFF, 0x6c8 + SOTN_PICKUP_FLAGS_OFF + SOTN_PICKUP_FLAG_BYTES);
        }
    }
    throw new Error('no Symphony of the Night save on the card');
}
