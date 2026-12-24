import { describe, expect, it } from 'vitest';
import { openSotnDisc, openSotnDiscFiles, SOTN_ROM_PATH } from '../disc.fixtures.js';
import { SOTN_KEY_GEAR, SOTN_RELICS } from '../items.js';
import { readSotnLayoutEntities, readSotnRoomHeaders, type SotnLayoutEntity } from '../layout.js';
import { parseAllSotnZones, SOTN_CELL_PX } from '../stage.js';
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
/* `EntitySecretCeiling` (`st/no2/e_init.c`) */
const SWORD_CARD_CEILING = 0x25;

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
        says: 'keep climbing past it, then past a red door too, to the big machine in the tower’s top left corner',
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
    {
        of: 'relic_form_of_mist',
        says: 'across the lift shaft that opens at your feet',
        stage: 'ARE',
        holds: s => {
            const mist = s.one(RELIC_ORB, relicIndex('relic_form_of_mist'));
            const edge = s.one(0x1b);
            return edge.room === mist.room && edge.x < mist.x && Math.abs(edge.y - mist.y) < SOTN_CELL_PX / 4;
        },
    },
    {
        of: 'get_form_of_mist',
        says: 'you can now pass the grate beside it',
        stage: 'ARE',
        holds: s => {
            const grate = s.one(0x4d);
            return grate.x > s.one(RELIC_ORB, relicIndex('relic_form_of_mist')).x;
        },
    },
    {
        of: 'relic_sword_card',
        says: 'break the ceiling close to its left end',
        stage: 'NO2',
        holds: s => {
            const card = s.one(RELIC_ORB, relicIndex('relic_sword_card'));
            const ceiling = s.one(SWORD_CARD_CEILING);
            const hall = s.room(ceiling.room);
            return (
                hall.top === s.room(card.room).bottom + 1 &&
                ceiling.x < ((hall.left + hall.right + 1) / 2) * SOTN_CELL_PX
            );
        },
    },
    {
        of: 'get_demon_card',
        says: 'take the tunnel on the left',
        stage: 'CHI',
        holds: s => {
            /* the crossroads is the room with the Warp Room's red door; the way on goes down from it */
            const card = s.one(RELIC_ORB, relicIndex('relic_demon_card'));
            const cross = s.all(RED_DOOR).find(d => d.room !== card.room && Math.abs(d.y - card.y) < SOTN_CELL_PX);
            return !!cross && s.room(card.room).right + 1 === s.room(cross.room).left && s.rooms.some(r => r.top > s.room(card.room).bottom);
        },
    },
    {
        of: 'get_spirit_orb',
        says: 'the Orb is on the left',
        stage: 'NO0',
        holds: s => {
            const orb = s.one(RELIC_ORB, relicIndex('relic_spirit_orb'));
            const room = s.room(orb.room);
            return orb.x < ((room.left + room.right + 1) / 2) * SOTN_CELL_PX && orb.y > room.bottom * SOTN_CELL_PX - SOTN_CELL_PX / 2;
        },
    },
    {
        of: 'break_the_bridge',
        says: 'Fly over it and press the switch on the wall of the room beyond',
        stage: 'NO4',
        /* `st/no4/first_c_file.c`: the switch sets NO4_SKELETON_APE_AND_BRIDGE; the bridge breaks on it */
        holds: s => {
            const lever = s.one(0x5d);
            const bridge = s.all(0x5b);
            return bridge.length > 0 && bridge.every(b => lever.x < b.x && lever.room !== b.room);
        },
    },
    {
        of: 'get_holy_symbol',
        says: 'break the ice in the floor and drop down',
        stage: 'NO4',
        holds: s => {
            const ice = s.one(0x49);
            const relic = s.one(RELIC_ORB, relicIndex('relic_holy_symbol'));
            return above(ice, relic) && relic.x > ice.x;
        },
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

describe('SOTN-72: a boss’s step pins the save room it sends you to', () => {
    const pinned = walkthrough.chapters
        .flatMap(c => c.steps)
        .flatMap(s => (s.pinId?.startsWith('save_') ? [[s.id, s.pinId, s] as const] : []));

    it('has some, each step’s text saying to save', () => {
        expect(pinned.length).toBeGreaterThan(5);
        for (const [id, , s] of pinned) expect(s.text, id).toMatch(/\bsav(e|ing)\b/i);
    });

    it.skipIf(!SOTN_ROM_PATH)('pins a save room of the step’s own zone, by the disc', () => {
        const disc = openSotnDisc(SOTN_ROM_PATH ?? '');
        const zones = parseAllSotnZones(disc, openSotnDiscFiles(SOTN_ROM_PATH ?? '')('DRA.BIN'));
        for (const [id, pinId, step] of pinned) {
            const saves = zones.get(step.locationId ?? '')?.rooms.filter(r => r.isSaveRoom);
            expect(saves?.map(r => `save_${step.locationId}_r${r.roomIndex}`), id).toContain(pinId);
        }
    });
});
