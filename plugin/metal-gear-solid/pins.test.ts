import { evaluate, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { MGS_MARK_BYTES, mgsFlagSets } from './marks.js';
import { mgsPins } from './pins.js';
import { mgsRoomOf } from './places.js';
import { MGS_THING, type MgsPlace } from './world/place.js';
import { mgsScript } from './world/script.js';
import { script, spot, thing } from './world/stage.fixtures.js';
import { MGS_COMMAND, mgsWalk } from './world/walk.js';

/* A made-up place in two files: a box that comes back, one that is there once, and a thing found once that makes room for another. */
const { block, call, command, kept, number, proc, sign, sum } = script;
const [BACK, TAKEN, ONCE, SOCOM] = [0x14040001, 0x12000079, 0x14020030, 0x11800022];
const BOX = { ammo: [2, 0], ration: [4, 13], chaff: [0, 8], socom: [0, 0], c4: [0, 6] } as const;
const set = (code: number, value: number[]): number[] => command(MGS_COMMAND.set, [sum(kept(code), value, sign(20))]);
const box = (own: number, [kind, item]: readonly [number, number], at: number, more: Readonly<Record<string, number[][]>> = {}): number[] => thing(MGS_THING.item, own, { p: spot(at, 0, 0), b: [number(kind)], i: [number(item)], ...more });
const when = (test: number[], ...steps: number[][]): number[] => command(MGS_COMMAND.if, [test, block(...steps)]);

const placeOf = (id: string, main: number[], procs?: ReadonlyMap<number, number[]>): MgsPlace => ({ id, parts: [], things: mgsWalk(mgsScript(script.file(main, procs))), placed: [], model: () => undefined, picture: () => undefined });
const early = placeOf('s04b', block(
    when(sum(kept(BACK)), box(1, BOX.ration, 1000, { x: [block(set(TAKEN, kept(0x12000000)))] })),
    when(sum(kept(ONCE), number(0), sign(9)), box(2, BOX.c4, 2000, { e: [proc(0x99)] })),
    command(MGS_COMMAND.if, [sum(kept(SOCOM), number(0), sign(11)), block(box(3, BOX.socom, 3000))], { e: [block(box(4, BOX.ammo, 3000))] }),
    thing(MGS_THING.camera, 5, { p: spot(0, 2000, 0) }),
), new Map([[0x99, block(set(ONCE, number(1)), call(0x98))], [0x98, block()]]));
const late = placeOf('s04c', block(box(6, BOX.chaff, 9000)));

interface Now { room?: string; bag?: string[]; marks?: Readonly<Record<number, number>> }
const stateOf = ({ room = 's04b', bag = [], marks = {} }: Now): GameState => ({
    phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'armory_south', position: null, objectives: {}, flags: { bagRead: true }, inventory: bag,
    counters: { room: mgsRoomOf(room), story: 40 }, flagSets: mgsFlagSets(Array.from({ length: MGS_MARK_BYTES }, (_, i) => marks[i] ?? 0), 1),
});
const pins = mgsPins([late, early], 'armory_south');
const told = (now: Now): string[] => pins.flatMap(({ label, hiddenWhen, collectedBy }: MapLandmark) => {
    if (hiddenWhen && evaluate(hiddenWhen, stateOf(now)) !== 'unmet') return [];
    return [`${label}${collectedBy && evaluate(collectedBy, stateOf(now)) === 'met' ? ' taken' : ''}`];
});

describe('Metal Gear Solid: what a pin says is there', () => {
    it('MGS-16: is what is there now, by the story and by the file he is in', () => {
        expect(told({})).toEqual(['Ration', 'C4', 'SOCOM', 'Camera']);
        expect(told({ bag: ['socom'] })).toEqual(['Ration', 'C4', 'SOCOM ammo', 'Camera']);
        expect(told({ room: 's04c' })).toEqual(['Chaff grenade']);
        /* from elsewhere it may be either */
        expect(told({ room: 's05a' })).toEqual(['Chaff grenade', 'Ration', 'C4', 'SOCOM', 'Camera']);
    });

    it('MGS-17: is ticked by the mark the game leaves, and never by what is in the bag', () => {
        expect(told({ marks: { 0: 140, 0x79: 140 } })).toEqual(['Ration taken', 'C4', 'SOCOM', 'Camera']);
        expect(told({ marks: { 0: 150, 0x79: 140 } })).toEqual(['Ration', 'C4', 'SOCOM', 'Camera']);
        expect(told({ marks: { 0x30: 4 }, bag: ['c4', 'ration'] })).toEqual(['Ration', 'C4 taken', 'SOCOM', 'Camera']);
        expect(pins.filter(pin => pin.collectedBy).map(pin => pin.label)).toEqual(['Ration', 'C4']);
    });

    it('MGS-18: says camera, mine and supplies at every spoiler level, and holds a new weapon back', () => {
        expect(pins.filter(pin => pin.revealWhen).map(pin => pin.label)).toEqual(['Ration', 'SOCOM ammo', 'Camera']);
    });

    it('MGS-16: has a name of its own for each thing at one spot', () => {
        expect(new Set(pins.map(pin => pin.id)).size).toBe(pins.length);
    });
});
