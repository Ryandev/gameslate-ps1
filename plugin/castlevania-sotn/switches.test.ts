import fs from 'node:fs';
import path from 'node:path';
import { evaluate, type Condition, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { castleMapCellBits, SOTN_CASTLE_MAP_SET } from './castle-map.js';
import { stageOverlay, type Entry } from './layout.fixtures.js';
import { sotnCastlePxToWorld } from './map.js';
import { discFileReader, type SotnDiscFile } from './npcs.js';
import { sotnPack } from './pack.js';
import { SOTN_ZONES } from './places.js';
import { room } from './render.fixtures.js';
import { parseAllSotnZones, type SotnParsedZone } from './stage.js';
import {
    findSotnSwitches,
    SOTN_SWITCH_FLAG,
    SOTN_SWITCH_SET,
    SOTN_SWITCHES,
    sotnSwitchPins,
    type SotnSwitchFlag,
} from './switches.js';

/*
 * A made-up disc: each stage has one room at cells 10,20..13,21, its switches 300 px apart. The
 * second of a kind lands a cell further on. Nothing here is the game's.
 */
const ROOM: [number, number, number, number] = [10, 20, 13, 21];

const entriesFor = (stageDir: string): Entry[] =>
    SOTN_SWITCHES.filter(s => s.stageDir === stageDir).flatMap((spec, row) =>
        Array.from({ length: spec.places }, (_, i) => ({
            px: 40 + i * 300,
            /* the lever alone on the lower row, away from its lift */
            py: spec.pin.category === 'switches' ? 400 : 100 + row,
            entityId: spec.entityId,
            params: spec.params ?? i,
        })),
    );

const discOf =
    (extra: readonly Entry[] = [], only?: readonly Entry[], at = ROOM): SotnDiscFile =>
    file => {
        const stage = /^ST\/(\w+)\//.exec(file)?.[1] ?? '';
        return stageOverlay({ room: at, entries: [...(only ?? entriesFor(stage)), ...extra] });
    };

const zones = (): Map<string, SotnParsedZone> =>
    new Map(
        SOTN_ZONES.map(spec => [
            spec.id,
            {
                spec,
                stageBins: new Map(),
                rooms: [room({ left: ROOM[0], top: ROOM[1], right: ROOM[2], bottom: ROOM[3] })],
                exits: [],
                relics: [],
            },
        ]),
    );

/** The save with these switches' flags set and these first-castle cells on the game's map. */
function state(flags: readonly SotnSwitchFlag[], cells: ReadonlyArray<[number, number]> = []): GameState {
    const castleMap = new Array<number>(0x800).fill(0);
    for (const [tileX, tileY] of cells) {
        const { index, shift } = castleMapCellBits({ tileX, tileY, inverted: false });
        castleMap[index] = (castleMap[index] ?? 0) | (0b10 << shift);
    }
    const switches = new Array<number>(0x100).fill(0);
    for (const f of flags) switches[SOTN_SWITCH_FLAG[f]] = 1;
    return {
        phase: 'in_stage',
        provenance: { source: 'ram', asOf: 0 },
        locationId: 'outer-wall',
        position: null,
        inventory: [],
        counters: {},
        objectives: {},
        flags: {},
        flagSets: { [SOTN_CASTLE_MAP_SET]: castleMap, [SOTN_SWITCH_SET]: switches },
    };
}

const holds = (condition: Condition | undefined, s: GameState): boolean => {
    if (condition === undefined) throw new Error('the pin has no such condition');
    return evaluate(condition, s) === 'met';
};

describe("SOTN-55: the castle's levers, lifts and hidden ways, where the disc places them", () => {
    const outerWall = sotnSwitchPins(findSotnSwitches(discOf(), zones()), 'outer-wall', sotnCastlePxToWorld);
    const pin = (id: string) => {
        const found = outerWall.find(p => p.id === id);
        if (!found) throw new Error(`no pin ${id}`);
        return found;
    };

    it('pins each place the disc gives, in its own zone, under its own Map Options switch', () => {
        expect(outerWall.map(p => p.id)).toEqual([
            'switch_outer-wall-lever',
            'switch_outer-wall-elevator_0',
            'switch_outer-wall-elevator_1',
            'switch_outer-wall-elevator_2',
            'switch_outer-wall-breakable-wall',
            'switch_outer-wall-hidden-lift',
        ]);
        expect(pin('switch_outer-wall-lever')).toMatchObject({
            label: 'Lever: starts the elevator',
            category: 'switches',
            area: 'outer-wall',
            world: sotnCastlePxToWorld(10 * 256 + 40, 20 * 256 + 400),
        });
        expect(pin('switch_outer-wall-elevator_1').world).toEqual(sotnCastlePxToWorld(10 * 256 + 340, 20 * 256 + 101));
        expect(sotnSwitchPins(findSotnSwitches(discOf(), zones()), 'long-library', sotnCastlePxToWorld)).toEqual([]);
        const listed = new Set(sotnPack.catalogue.pinCategories?.map(c => c.id));
        for (const spec of SOTN_SWITCHES) expect(listed, spec.id).toContain(spec.pin.category);
        expect(sotnPack.catalogue.flagSets).toContain(SOTN_SWITCH_SET);
    });

    it("takes a hidden lift's upper end, not the foot of its shaft", () => {
        const foot = { px: 700, py: 100, entityId: 0x35, params: 1 };
        const found = findSotnSwitches(discOf([foot]), zones()).filter(p => p.switchId === 'outer-wall-hidden-lift');
        expect(found.map(p => p.castleX)).toEqual([10 * 256 + 40]);
    });

    it('fails one the disc places too often, too rarely, or outside its zone', () => {
        const lever = { px: 9, py: 9, entityId: 0x33, params: 0 };
        expect(() => findSotnSwitches(discOf([lever]), zones())).toThrow('outer-wall-lever: the disc places it 2 times, not 1');
        expect(() => findSotnSwitches(discOf([], []), zones())).toThrow('outer-wall-lever: the disc places it 0 times, not 1');
        expect(() => findSotnSwitches(discOf([], undefined, [40, 40, 43, 41]), zones())).toThrow("outside outer-wall's rooms");
    });

    it("SOTN-56: a lever is ticked off by its own flag, and the lift, which stays of use, never is", () => {
        const { collectedBy } = pin('switch_outer-wall-lever');
        expect(holds(collectedBy, state([]))).toBe(false);
        expect(holds(collectedBy, state(['NO1_SECRET_WALL_BROKEN']))).toBe(false);
        expect(holds(collectedBy, state(['NO1_ELEVATOR_ACTIVATED']))).toBe(true);
        expect(pin('switch_outer-wall-elevator_0').collectedBy).toBeUndefined();
        expect(pin('switch_outer-wall-hidden-lift').collectedBy).toBeUndefined();
    });

    it('SOTN-56: the lever is named once its own square or any stop of its elevator is on the map', () => {
        const { revealWhen } = pin('switch_outer-wall-lever');
        expect(holds(revealWhen, state([]))).toBe(false);
        expect(holds(revealWhen, state([], [[13, 21]]))).toBe(false);
        expect(holds(revealWhen, state([], [[10, 21]]))).toBe(true);
        for (const x of [10, 11, 12]) expect(holds(revealWhen, state([], [[x, 20]])), `stop ${x}`).toBe(true);
        /* a stop is named by its own square alone */
        expect(holds(pin('switch_outer-wall-elevator_1').revealWhen, state([], [[10, 20]]))).toBe(false);
        expect(holds(pin('switch_outer-wall-elevator_1').revealWhen, state([], [[11, 20]]))).toBe(true);
    });

    it('SOTN-57: a hidden way is named only once the game says it was found, its square on the map or not', () => {
        for (const id of ['switch_outer-wall-breakable-wall', 'switch_outer-wall-hidden-lift']) {
            const { revealWhen } = pin(id);
            expect(holds(revealWhen, state(['NO1_ELEVATOR_ACTIVATED'], [[10, 20]])), id).toBe(false);
            expect(holds(revealWhen, state(['NO1_SECRET_WALL_BROKEN'])), id).toBe(true);
        }
        /* every hidden way, so a new one can't be named by its square */
        for (const spec of SOTN_SWITCHES.filter(s => s.pin.category === 'hidden_ways'))
            expect(spec.reveal, spec.id).not.toBe('seen');
    });

    const decomp = process.env.SOTN_DECOMP;
    it.skipIf(!decomp)("each is the decomp's: its id the place of its code, its flag the one that code sets", () => {
        for (const spec of SOTN_SWITCHES) {
            const dir = path.join(decomp ?? '', 'src/st', spec.stageDir.toLowerCase());
            const init = fs.readFileSync(path.join(dir, 'e_init.c'), 'utf8');
            const table = /EntityUpdates\)?\[\] = \{([\s\S]*?)\n\};/.exec(init)?.[1] ?? '';
            const names = table.replace(/\/\*.*?\*\//g, '').split(',').map(n => n.trim()).filter(n => /^\w+$/.test(n));
            expect(names[spec.entityId - 1], spec.id).toBe(spec.code);
            if (spec.doneBy === undefined) continue;
            const body = fs
                .readdirSync(dir)
                .filter(f => f.endsWith('.c'))
                .map(f => fs.readFileSync(path.join(dir, f), 'utf8'))
                .map(code => code.slice(Math.max(0, code.indexOf(`void ${spec.code}(Entity* self) {`))))
                .find(code => code.startsWith('void '));
            const own = body?.slice(0, body.indexOf('\n}\n'));
            expect(own, spec.id).toContain(`g_CastleFlags[${spec.doneBy}] = 1;`);
        }
    });

    const rom = process.env.SOTN_ROM;
    it.skipIf(!rom)("from the retail disc: each stands in its zone, the lever above and left of its elevator's top stop", () => {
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
            const read = discFileReader(disc);
            const found = findSotnSwitches(read, parseAllSotnZones(disc, read('DRA.BIN')));
            const placed = (id: string) => found.filter(p => p.switchId === id);
            const [lever] = placed('outer-wall-lever');
            const stops = placed('outer-wall-elevator');
            if (!lever) throw new Error('no lever');
            expect(lever.castleY).toBeLessThan(Math.min(...stops.map(p => p.castleY)));
            expect(lever.castleX).toBeLessThan(Math.min(...stops.map(p => p.castleX)));
        } finally {
            fs.closeSync(fd);
        }
    });
});
