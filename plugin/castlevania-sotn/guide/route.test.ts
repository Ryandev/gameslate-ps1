import { describe, expect, it } from 'vitest';
import { openSotnDiscFiles, SOTN_ROM_PATH } from '../disc.fixtures.js';
import { SOTN_KEY_GEAR, SOTN_RELICS } from '../items.js';
import { readSotnLayoutEntities, readSotnRoomHeaders, type SotnLayoutEntity } from '../layout.js';
import { SOTN_CELL_PX } from '../stage.js';
import { walkthrough } from './walkthrough.js';

/*
 * SOTN-70: the guide's directions, held to the disc. Each row takes words a step or a Where line
 * uses and says what they claim of the stage's own rooms and objects: one is higher, further left,
 * in the same room. No position is written here, only which is where of the other. An object's
 * number is its place in sotn-decomp's `EntityUpdates` for the stage (`st/<stage>/e_init.c`).
 */

interface Spot {
    readonly x: number;
    readonly y: number;
    readonly room: number;
}

/** A stage's objects and rooms, as its layout places them. */
class Stage {
    private readonly entities: readonly SotnLayoutEntity[];
    readonly rooms: ReturnType<typeof readSotnRoomHeaders>;
    constructor(dir: string, overlay: Uint8Array) {
        this.entities = readSotnLayoutEntities(overlay, dir);
        this.rooms = readSotnRoomHeaders(overlay, dir);
    }

    /** every object of the kind, from the highest down */
    all(entityId: number, params?: number): Spot[] {
        return this.entities
            .filter(e => e.entityId === entityId && (params === undefined || e.params === params))
            .map(e => ({ x: e.castleX, y: e.castleY, room: e.roomIndex }))
            .sort((a, b) => a.y - b.y);
    }

    /** the one object of the kind: none, or two, is a wrong number */
    one(entityId: number, params?: number): Spot {
        const [spot, ...more] = this.all(entityId, params);
        if (!spot || more.length > 0) throw new Error(`${more.length + (spot ? 1 : 0)} objects 0x${entityId.toString(16)}`);
        return spot;
    }

    room(index: number) {
        const room = this.rooms.find(r => r.roomIndex === index);
        if (!room) throw new Error(`no room ${index}`);
        return room;
    }
}

const above = (a: Spot, b: Spot): boolean => a.y < b.y;
const RED_DOOR = 0x05;
const RELIC_ORB = 0x0b;

interface Claim {
    /** a step's id, or an item's for its Where line */
    readonly of: string;
    /** the words that claim it */
    readonly says: string;
    readonly stage: string;
    readonly holds: (s: Stage) => boolean;
}

const relicIndex = (id: string): number => {
    const relic = SOTN_RELICS.find(r => r.id === id);
    if (!relic) throw new Error(`no relic ${id}`);
    return relic.relicIndex;
};

const wolf = (s: Stage): Spot => s.one(RELIC_ORB, relicIndex('relic_soul_of_wolf'));
/* `func_us_801B9BE4` (`st/no1/unk_39184.c`): struck, it turns until NO1_ELEVATOR_ACTIVATED is set */
const wolfLever = (s: Stage): Spot => s.one(0x33);
const ELEVATOR_DOOR = 0x2b;

const CLAIMS: readonly Claim[] = [
    {
        of: 'get_soul_of_wolf',
        says: 'The relic is behind the elevator’s top door',
        stage: 'NO1',
        holds: s => {
            const [top, ...lower] = s.all(ELEVATOR_DOOR);
            return !!top && lower.length === 2 && Math.abs(top.y - wolf(s).y) < SOTN_CELL_PX / 4 && wolf(s).x > top.x;
        },
    },
    {
        of: 'get_soul_of_wolf',
        says: 'keep climbing past it, and past the red door on the left, to the big machine in the tower’s top left corner',
        stage: 'NO1',
        holds: s => {
            const lever = wolfLever(s);
            const tower = s.room(lever.room);
            const [door] = s.all(RED_DOOR).filter(d => d.room === lever.room);
            return (
                lever.room === wolf(s).room &&
                !!door && above(door, wolf(s)) && above(lever, door) &&
                lever.y < (tower.top + 1) * SOTN_CELL_PX &&
                lever.x < (tower.left + 1) * SOTN_CELL_PX
            );
        },
    },
    {
        of: 'relic_soul_of_wolf',
        says: 'the lever on the big machine, higher still, in the tower’s top left corner',
        stage: 'NO1',
        holds: s => above(wolfLever(s), wolf(s)),
    },
];

const TEXTS = new Map<string, string>([
    ...walkthrough.chapters.flatMap(c => c.steps.map(s => [s.id, s.text] as const)),
    ...[...SOTN_RELICS, ...SOTN_KEY_GEAR].map(r => [r.id, r.where] as const),
]);

describe('SOTN-70: the guide’s directions are the disc’s', () => {
    it.each(CLAIMS.map(c => [c.of, c.says] as const))('%s says “%s”', (of, says) => expect(TEXTS.get(of)).toContain(says));

    const read = SOTN_ROM_PATH ? openSotnDiscFiles(SOTN_ROM_PATH) : null;
    it.skipIf(!read).each(CLAIMS)('$of, on the disc: $says', ({ stage, holds }) => {
        if (!read) throw new Error('no disc');
        expect(holds(new Stage(stage, read(`ST/${stage}/${stage}.BIN`)))).toBe(true);
    });
});
