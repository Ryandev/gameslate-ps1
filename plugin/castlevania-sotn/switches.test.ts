import fs from 'node:fs';
import { evaluate, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { castleMapCellBits, SOTN_CASTLE_MAP_SET } from './castle-map.js';
import { stageOverlay, type Entry } from './layout.fixtures.js';
import { readSotnLayoutEntities } from './layout.js';
import { sotnCastlePxToWorld } from './map.js';
import { discFileReader, insideZone, type SotnDiscFile } from './npcs.js';
import { sotnPack } from './pack.js';
import { getSotnZone, SOTN_ZONES } from './places.js';
import { room } from './render.fixtures.js';
import { parseAllSotnZones, type SotnParsedZone } from './stage.js';
import {
    findSotnSwitches,
    SOTN_SWITCH_SET,
    SOTN_SWITCHES,
    sotnFirstFrameOn,
    sotnSwitchPins,
    type SotnFirstFrame,
} from './switches.js';
import { SOTN_SWITCH_FLAG, type SotnSwitchBit, type SotnSwitchFlag, type SotnSwitchSpec } from './switch-spec.js';

/*
 * A made-up disc: each stage has one room at cells 10,20..13,21, its switches 300 px apart. The
 * second of a kind lands a cell further on. Nothing here is the game's.
 */
const ROOM: [number, number, number, number] = [10, 20, 13, 21];

const entriesFor = (stageDir: string): Entry[] =>
    SOTN_SWITCHES.filter(s => s.stageDir === stageDir).flatMap((spec, row) =>
        Array.from({ length: spec.places ?? 1 }, (_, i) => ({
            px: 40 + i * 300,
            /* switches on the lower row, away from what they work */
            py: (spec.kind === 'switch' ? 400 : 100) + row,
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

/* what the disc's code does to the few it stands elsewhere: here, 20 px right and 30 down */
const codeMoves: SotnFirstFrame = (_, { castleX, castleY }) => ({ castleX: castleX + 20, castleY: castleY + 30 });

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

/** The save with these switches' flags set (1, or the byte given) and these cells of a castle on the game's map. */
function state(
    flags: ReadonlyArray<SotnSwitchFlag | [SotnSwitchFlag, number]>,
    cells: ReadonlyArray<[number, number]> = [],
    inverted = false,
): GameState {
    const castleMap = new Array<number>(0x800).fill(0);
    for (const [tileX, tileY] of cells) {
        const { index, shift } = castleMapCellBits({ tileX, tileY, inverted });
        castleMap[index] = (castleMap[index] ?? 0) | (0b10 << shift);
    }
    const switches = new Array<number>(0x100).fill(0);
    for (const f of flags) {
        const [flag, byte] = typeof f === 'string' ? [f, 1] : f;
        switches[SOTN_SWITCH_FLAG[flag]] = byte;
    }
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

const getSpec = (id: string): SotnSwitchSpec => {
    const spec = SOTN_SWITCHES.find(s => s.id === id);
    if (!spec) throw new Error(`no switch ${id}`);
    return spec;
};

const holds = (condition: Condition | undefined, s: GameState): boolean => {
    if (condition === undefined) throw new Error('the pin has no such condition');
    return evaluate(condition, s) === 'met';
};

describe("SOTN-55: the castle's levers, lifts and hidden ways, where the disc places them", () => {
    const outerWall = sotnSwitchPins(findSotnSwitches(discOf(), zones(), codeMoves), 'outer-wall', sotnCastlePxToWorld);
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
        expect(sotnSwitchPins(findSotnSwitches(discOf(), zones(), codeMoves), 'nightmare', sotnCastlePxToWorld)).toEqual([]);
        const listed = new Set(sotnPack.catalogue.pinCategories?.map(c => c.id));
        for (const zone of SOTN_ZONES)
            for (const p of sotnSwitchPins(findSotnSwitches(discOf(), zones(), codeMoves), zone.id, sotnCastlePxToWorld))
                expect(listed, p.id).toContain(p.category);
        expect(sotnPack.catalogue.flagSets).toContain(SOTN_SWITCH_SET);
    });

    it("takes a hidden lift's upper end, not the foot of its shaft", () => {
        const foot = { px: 700, py: 100, entityId: 0x35, params: 1 };
        const found = findSotnSwitches(discOf([foot]), zones(), codeMoves).filter(p => p.switchId === 'outer-wall-hidden-lift');
        expect(found.map(p => p.castleX)).toEqual([10 * 256 + 40]);
    });

    it('fails one the disc places too often, too rarely, or outside its zone', () => {
        const lever = { px: 9, py: 9, entityId: 0x1d, params: 0 };
        expect(() => findSotnSwitches(discOf([lever]), zones(), codeMoves)).toThrow('entrance-caverns-lever: the disc places it 2 times, not 1');
        expect(() => findSotnSwitches(discOf([], []), zones(), codeMoves)).toThrow('entrance-caverns-lever: the disc places it 0 times, not 1');
        expect(() => findSotnSwitches(discOf([], undefined, [40, 40, 43, 41]), zones(), codeMoves)).toThrow("outside castle-entrance's rooms");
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
        for (const spec of SOTN_SWITCHES.filter(s => s.kind === 'hiddenWay'))
            expect(spec.reveal, spec.id).not.toBe('seen');
    });
});

const found = findSotnSwitches(discOf(), zones(), codeMoves);
const pinsOf = (spec: SotnSwitchSpec) =>
    sotnSwitchPins(found, spec.zoneId, sotnCastlePxToWorld).filter(p => p.id.replace(/_\d+$/, '') === `switch_${spec.id}`);
const byteOf = ({ flag, bit }: SotnSwitchBit): [SotnSwitchFlag, number] => [flag, 1 << (bit ?? 0)];

describe('SOTN-59: every zone of the castle', () => {
    it('gives each its own id, and as many pins as places', () => {
        expect(new Set(SOTN_SWITCHES.map(s => s.id)).size).toBe(SOTN_SWITCHES.length);
        const pins = SOTN_ZONES.flatMap(z => sotnSwitchPins(found, z.id, sotnCastlePxToWorld));
        expect(new Set(pins.map(p => p.id)).size).toBe(pins.length);
        expect(pins).toHaveLength(SOTN_SWITCHES.reduce((n, s) => n + (s.places ?? 1), 0));
    });

    it('puts each kind under its own Map Options switch', () => {
        const under = (id: string) => pinsOf(getSpec(id)).map(p => p.category);
        expect(under('entrance-caverns-lever')).toEqual(['switches']);
        expect(under('chapel-statue')).toEqual(['gates']);
        /* SOTN-98: a switch, so "Activated", though it hides in a wall: named only once pressed */
        expect(under('keep-stair-switch')).toEqual(['switches']);
        expect(getSpec('keep-stair-switch').reveal).toEqual({ found: { flag: 'TOP_SECRET_STAIRS' } });
        expect(under('center-lift')).toEqual(['elevators']);
        expect(under('mine-breakable-wall')).toEqual(['hidden_ways']);
    });

    it('SOTN-55: pins one its code stands elsewhere where that code does, and the rest where the layout says', () => {
        const byCode = SOTN_SWITCHES.filter(spec => spec.placedByCode).map(spec => spec.id);
        expect(byCode).toEqual(['keep-lift', 'caverns-crate', 'caverns-wall-switch']);
        for (const id of byCode) expect(found.find(p => p.switchId === id)?.castleX, id).toBe(10 * 256 + 60);
        const row = SOTN_SWITCHES.filter(s => s.stageDir === 'TOP').findIndex(s => s.id === 'keep-lift');
        expect(found.find(p => p.switchId === 'keep-lift')?.castleY).toBe(20 * 256 + 100 + row + 30);
        expect(found.find(p => p.switchId === 'keep-small-lift')?.castleX).toBe(10 * 256 + 40);
    });

    it('SOTN-60: each is ticked off by its own flag alone, by its own bit where the flag is shared', () => {
        for (const spec of SOTN_SWITCHES)
            for (const { id, collectedBy } of pinsOf(spec)) {
                if (spec.doneBy === undefined) {
                    expect(collectedBy, id).toBeUndefined();
                    continue;
                }
                const [flag, byte] = byteOf(spec.doneBy);
                expect(holds(collectedBy, state([[flag, byte]])), id).toBe(true);
                const others = Object.keys(SOTN_SWITCH_FLAG).filter((f): f is SotnSwitchFlag => f !== flag);
                expect(holds(collectedBy, state(others.map(f => [f, 0xff]))), id).toBe(false);
                if (spec.doneBy.bit !== undefined)
                    expect(holds(collectedBy, state([[flag, 0xff & ~byte]])), id).toBe(false);
            }
    });

    it('SOTN-57: a hidden one shows by its own find, never by its square on the map', () => {
        const everyCell = [9, 10, 11, 12, 13, 14].flatMap(x => [20, 21].map((y): [number, number] => [x, y]));
        for (const spec of SOTN_SWITCHES) {
            if (spec.reveal === 'seen' || !('found' in spec.reveal)) continue;
            const { inverted } = getSotnZone(spec.zoneId);
            for (const { id, revealWhen } of pinsOf(spec)) {
                expect(holds(revealWhen, state([], everyCell, inverted)), id).toBe(false);
                const { found: flag, andSeen = false } = spec.reveal;
                expect(holds(revealWhen, state([byteOf(flag)])), id).toBe(!andSeen);
                expect(holds(revealWhen, state([byteOf(flag)], everyCell, inverted)), id).toBe(true);
            }
        }
    });

    it("SOTN-57: turning the Long Library's bookcase doesn't give away the Forbidden Library's", () => {
        for (const spec of SOTN_SWITCHES) {
            if (spec.reveal === 'seen' || !('found' in spec.reveal)) continue;
            const { flag, bit } = spec.reveal.found;
            const elsewhere = SOTN_SWITCHES.some(
                s => s.zoneId !== spec.zoneId && s.doneBy?.flag === flag && s.doneBy.bit === bit,
            );
            const { inverted } = getSotnZone(spec.zoneId);
            expect(spec.reveal.andSeen === true, spec.id).toBe(elsewhere && inverted);
        }
    });

    it('SOTN-57: a hidden door no flag records shows once the room on its far side is on the map', () => {
        const [door] = pinsOf(getSpec('tower-gear-door'));
        expect(holds(door?.revealWhen, state([], [[10, 20]]))).toBe(false);
        expect(holds(door?.revealWhen, state([], [[9, 20]]))).toBe(true);
    });

    it("SOTN-62: the second castle's go by its own map's squares, not the first castle's under them", () => {
        const [lift] = pinsOf(getSpec('reverse-center-lift'));
        expect(holds(lift?.revealWhen, state([], [[10, 20]], true))).toBe(true);
        expect(holds(lift?.revealWhen, state([], [[10, 20]]))).toBe(false);
        const [door] = pinsOf(getSpec('reverse-tower-gear-door'));
        const at = found.find(p => p.switchId === 'reverse-tower-gear-door');
        const tileX = Math.floor((at?.castleX ?? NaN) / 256);
        const tileY = Math.floor((at?.castleY ?? NaN) / 256);
        expect(holds(door?.revealWhen, state([], [[tileX, tileY]], true))).toBe(false);
        expect(holds(door?.revealWhen, state([], [[tileX + 1, tileY]], true))).toBe(true);
    });

    it('SOTN-60: what a switch works leads to it: the switch is named once either is on the map', () => {
        for (const spec of SOTN_SWITCHES.filter(s => s.seenWith))
            for (const other of spec.seenWith ?? []) expect(getSpec(other).zoneId, spec.id).toBe(spec.zoneId);
        const [lift] = pinsOf(getSpec('colosseum-elevator-switch'));
        expect(holds(lift?.revealWhen, state([], [[12, 20]]))).toBe(true);
        expect(holds(lift?.revealWhen, state([], [[13, 20]]))).toBe(false);
    });

    it('says nothing of the second castle in the first', () => {
        for (const spec of SOTN_SWITCHES.filter(s => !getSotnZone(s.zoneId).inverted))
            expect(`${spec.label} ${spec.context}`, spec.id).not.toMatch(/invert|reverse|second castle|upside/i);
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
            const zones = parseAllSotnZones(disc, read('DRA.BIN'));
            const programOf = (stageDir: string) => {
                const [stageId] = SOTN_ZONES.find(z => z.stageDir === stageDir)?.stageIds ?? [];
                if (stageId === undefined) throw new Error(`no zone of ${stageDir}`);
                const overlay = read(`ST/${stageDir}/${stageDir}.BIN`);
                return { stageId, exe: disc.exe.bytes, exeAddr: disc.exe.loadAddress, dra: read('DRA.BIN'), overlay };
            };
            const found = findSotnSwitches(read, zones, sotnFirstFrameOn(programOf));
            /*
             * SOTN-55: every one's own code is run, and one it stands a tile or more off the layout's
             * place says so in its row. Not a lift that starts a ride away from the stop its pin marks.
             */
            const startsElsewhere = ['colosseum-elevator', 'center-lift', 'black-marble-clock-lift'];
            const firstFrame = sotnFirstFrameOn(programOf);
            const movedByCode = SOTN_SWITCHES.filter(spec => {
                const { overlay } = programOf(spec.stageDir);
                const [at] = readSotnLayoutEntities(overlay, spec.stageDir).filter(
                    e => e.entityId === spec.entityId && (spec.params === undefined || e.params === spec.params),
                );
                if (!at) throw new Error(`${spec.id}: not placed`);
                const stands = firstFrame(spec.stageDir, at);
                return Math.abs(stands.castleX - at.castleX) >= 16 || Math.abs(stands.castleY - at.castleY) >= 16;
            }).map(spec => spec.id);
            expect(movedByCode.filter(id => !startsElsewhere.includes(id))).toEqual(
                SOTN_SWITCHES.filter(spec => spec.placedByCode).map(spec => spec.id),
            );
            /* a door named by the room behind it has one there */
            for (const spec of SOTN_SWITCHES)
                if (spec.reveal !== 'seen' && 'beyond' in spec.reveal) {
                    const at = found.find(p => p.switchId === spec.id);
                    const zone = zones.get(spec.zoneId);
                    if (!at || !zone) throw new Error(`${spec.id}: not placed`);
                    const across = spec.reveal.beyond === 'left' ? -256 : 256;
                    expect(insideZone(zone, at.castleX + across, at.castleY), spec.id).toBe(true);
                }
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
