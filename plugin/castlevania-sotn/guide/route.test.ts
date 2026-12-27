import { describe, expect, it } from 'vitest';
import { openSotnDisc, openSotnDiscFiles, SOTN_ROM_PATH } from '../disc.fixtures.js';
import { SOTN_KEY_GEAR, SOTN_RELICS } from '../items.js';
import { readSotnLayoutEntities, readSotnRoomHeaders, type SotnLayoutEntity } from '../layout.js';
import { parseAllSotnZones, SOTN_CELL_PX } from '../stage.js';
import { walkthrough } from './walkthrough.js';
import { findBossPinId, SOTN_BOSSES } from '../bosses.js';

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
/* the castle cell a spot is in */
const row = (a: Spot): number => Math.floor(a.y / SOTN_CELL_PX);
const column = (a: Spot): number => Math.floor(a.x / SOTN_CELL_PX);
const RED_DOOR = 0x05;
const PERSISTENT_DROP = 0x0c;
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
    /* the second castle's (SOTN-75) */
    {
        of: 'ring_of_vlad',
        says: 'the opening in the left wall under the broken stair. On the shaft’s left side the lower door leads to a save room; take the red door above it',
        stage: 'RTOP',
        holds: s => {
            /* the shaft beside the hall, whose opening is its bottom cell, level with the save room */
            const door = s.one(RED_DOOR, 1);
            const [shaft, save, hall] = [s.room(door.room), s.room(9), s.room(2)];
            return shaft.right + 1 === hall.left && save.right + 1 === shaft.left && save.top === shaft.bottom && row(door) < save.top;
        },
    },
    {
        of: 'relic_ring_of_vlad',
        says: 'at the tower’s bottom right, just inside the red door from the Reverse Keep',
        stage: 'RNZ1',
        holds: s => {
            const door = s.one(RED_DOOR, 0x100);
            const arena = s.room(door.room);
            /* nothing is further right but the passage behind the door */
            return arena.left === arena.right && s.rooms.every(r => r.right <= arena.right || (r.top === arena.top && r.bottom === arena.top));
        },
    },
    {
        of: 'heart_of_vlad',
        says: 'left at its top to save, right along the corridor to Medusa',
        stage: 'RDAI',
        holds: s => {
            const door = s.one(RED_DOOR, 1);
            const save = s.room(16);
            const heart = s.one(RELIC_ORB, relicIndex('relic_heart_of_vlad'));
            return save.bottom < row(door) && save.left <= column(door) && row(heart) === save.top && heart.x > door.x;
        },
    },
    {
        of: 'rib_of_vlad',
        says: 'Fly up it and out by the red door on its left',
        stage: 'RDAI',
        holds: s => {
            /* the very tall tower: the room the stage's tallest room is */
            const tower = s.rooms.reduce((a, b) => (b.bottom - b.top > a.bottom - a.top ? b : a));
            const door = s.all(RED_DOOR, 0).find(d => row(d) >= tower.top); /* the other is the far end's */
            return !!door && door.x < (tower.left + 1) * SOTN_CELL_PX && row(door) < (tower.top + tower.bottom) / 2;
        },
    },
    {
        of: 'relic_rib_of_vlad',
        says: 'past the hall at the bottom right of the open ruins',
        stage: 'RNO2',
        holds: s => {
            const rib = s.one(RELIC_ORB, relicIndex('relic_rib_of_vlad'));
            const [ruins, hall, arena] = [s.room(8), s.room(11), s.room(rib.room)];
            return hall.left === ruins.right + 1 && hall.bottom === ruins.bottom && arena.left === hall.right + 1;
        },
    },
    {
        of: 'tooth_of_vlad',
        says: 'drop one floor and go right until the way splits: right to save, lower left to the arena',
        stage: 'RNO1',
        holds: s => {
            const door = s.one(RED_DOOR, 0x100);
            const tooth = s.one(RELIC_ORB, relicIndex('relic_tooth_of_vlad'));
            const [fork, save, arena] = [s.room(10), s.room(17), s.room(tooth.room)];
            return (
                fork.top === row(door) + 1 && fork.left > column(door) &&
                save.left === fork.right + 1 && save.top === fork.top &&
                arena.right + 1 === fork.left && arena.top === fork.bottom
            );
        },
    },
    {
        of: 'eye_of_vlad',
        says: 'down to the lower floor. Keep right until its ceiling opens, fly up, then go left and up to the red door on the right',
        stage: 'RNO0',
        holds: s => {
            const door = s.one(RED_DOOR, 0x101);
            const [hall, opening, above] = [s.room(7), s.room(23), s.room(door.room)];
            return hall.top === s.room(8).bottom + 1 && hall.left > s.room(8).right && opening.bottom + 1 === hall.top && opening.left > hall.left && above.right + 1 === opening.left && door.x > (above.left + 0.5) * SOTN_CELL_PX;
        },
    },
    {
        of: 'eye_of_vlad',
        says: 'Climb to the wolf’s maw on the left: the door above it is a save room',
        stage: 'RCHI',
        holds: s => {
            const door = s.one(RED_DOOR, 0);
            const eye = s.one(RELIC_ORB, relicIndex('relic_eye_of_vlad'));
            const save = s.room(15);
            return eye.x < door.x && row(eye) < row(door) && save.bottom < row(eye) && save.right + 1 === s.room(door.room).left;
        },
    },
    {
        of: 'beelzebub',
        says: 'the middle door on the left is for saving, and the one at the top right opens on the arena',
        stage: 'RNZ0',
        holds: s => {
            /* the arena has the room of the globe (`EntityRingOfArcana`'s table) at its lower left */
            const [shaft, save, arena, globe] = [s.room(19), s.room(24), s.room(16), s.room(0)];
            return (
                save.right + 1 === shaft.left && save.top > shaft.top && save.bottom < shaft.bottom && arena.left === shaft.right + 1 && arena.top === shaft.top &&
                globe.right + 1 === arena.left && globe.bottom === arena.bottom
            );
        },
    },
    {
        of: 'trevor_grant_sypha',
        says: 'To save, go up the first shaft and right. The arena is straight left along the hall you came in by',
        stage: 'RARE',
        holds: s => {
            const door = s.one(RED_DOOR, 0x101);
            const [hall, arena, save] = [s.room(door.room), s.room(5), s.room(16)];
            return arena.right + 1 === hall.left && arena.top === hall.top && save.bottom + 1 === hall.top && save.right === hall.right;
        },
    },
    {
        of: 'doppleganger40',
        says: 'Two doors on the left, one over the other: the lower is a save room, the upper the arena',
        stage: 'RNO4',
        holds: s => {
            const [cave, save, arena] = [s.room(1), s.room(35), s.room(28)];
            return save.right + 1 === cave.left && arena.right + 1 === cave.left && arena.bottom < save.top && save.bottom <= cave.bottom;
        },
    },
    {
        of: 'get_force_of_echo',
        says: 'strike the blue crystal in the ceiling on the right until it breaks',
        stage: 'RNO4',
        holds: s => {
            const crystal = s.one(0x50);
            const cave = s.room(1);
            const echo = s.one(RELIC_ORB, relicIndex('relic_force_of_echo'));
            return crystal.room === 1 && row(crystal) === cave.top && crystal.x > (cave.left + 0.5) * SOTN_CELL_PX && above(echo, crystal) && echo.x < crystal.x;
        },
    },
    {
        of: 'galamoth',
        says: 'the door on its left is a save room. The arena is on the right, one small room further',
        stage: 'RCAT',
        holds: s => {
            const [tall, save, small, arena] = [s.room(6), s.room(7), s.room(4), s.room(3)];
            return save.right + 1 === tall.left && save.top === tall.bottom && small.left === tall.right + 1 && arena.left === small.right + 1;
        },
    },
    {
        of: 'get_gas_cloud',
        says: 'Cross one room, drop down in the next and go left: the relic is right under the room you crossed',
        stage: 'RCAT',
        holds: s => {
            const gas = s.one(RELIC_ORB, relicIndex('relic_gas_cloud'));
            const [arena, crossed, next, under] = [s.room(3), s.room(2), s.room(0), s.room(gas.room)];
            return (
                crossed.left === arena.right + 1 && next.left === crossed.right + 1 && next.bottom === under.bottom &&
                under.left === crossed.left && under.top === crossed.bottom + 1
            );
        },
    },
    /* an heirloom's drop is numbered by its bit (sotn-decomp `castle_flags.h`, `RCHI_ALUCARD_SWORD` and on) */
    {
        of: 'gear_alucard_sword',
        says: 'at the far right of the hall where the tunnels cross, level with the Warp Room',
        stage: 'RCHI',
        holds: s => {
            const sword = s.one(PERSISTENT_DROP, 2);
            const warp = s.one(RED_DOOR, 2);
            return row(sword) === row(warp) && sword.x > warp.x && s.rooms.every(r => r.top !== row(sword) || r.right <= column(sword));
        },
    },
    {
        of: 'gear_alucard_shield',
        says: 'in the last cave at the far right of the top level',
        stage: 'RNO4',
        holds: s => s.rooms.every(r => r.right <= column(s.one(PERSISTENT_DROP, 0))),
    },
    {
        of: 'gear_alucard_mail',
        says: 'in the last room left of the open ruins, through the passage above their save room',
        stage: 'RNO2',
        holds: s => {
            const mail = s.one(PERSISTENT_DROP, 7);
            const [ruins, save] = [s.room(8), s.room(16)];
            return mail.x < ruins.left * SOTN_CELL_PX && row(mail) === save.top - 1 && save.right + 1 === ruins.left;
        },
    },
    {
        of: 'gear_dragon_helm',
        says: 'in the little room off the open-air hall’s bottom left corner',
        stage: 'RNZ1',
        holds: s => {
            const helm = s.one(PERSISTENT_DROP, 5);
            const hall = s.room(10);
            return s.room(helm.room).right + 1 === hall.left && row(helm) === hall.bottom;
        },
    },
];

const TEXTS = new Map<string, string>([
    ...walkthrough.chapters.flatMap(c => c.steps.map(s => [s.id, s.text] as const)),
    ...[...SOTN_RELICS, ...SOTN_KEY_GEAR].map(r => [r.id, r.where] as const),
]);

describe('SOTN-70, SOTN-75: the guide’s directions are the disc’s', () => {
    it.each(CLAIMS.map(c => [c.of, c.says] as const))('%s says “%s”', (of, says) => expect(TEXTS.get(of)).toContain(says));

    const read = SOTN_ROM_PATH ? openSotnDiscFiles(SOTN_ROM_PATH) : null;
    it.skipIf(!read).each(CLAIMS)('$of, on the disc: $says', ({ stage, holds }) => {
        if (!read) throw new Error('no disc');
        expect(holds(new Stage(stage, read(`ST/${stage}/${stage}.BIN`)))).toBe(true);
    });
});

describe('SOTN-72: a boss’s step goes to its fight, and names a save room of its own zone', () => {
    const fights = walkthrough.chapters.flatMap(c => c.steps).filter(s => s.pinId?.startsWith('pin_boss_'));

    it('pins the fight, never the save room', () => {
        /* but the Succubus's, whose scene hides who she is: its step goes to the coffin room (SOTN-64) */
        const open = SOTN_BOSSES.filter(b => !b.unmaskedBy);
        expect(open).toHaveLength(SOTN_BOSSES.length - 1);
        expect(fights.map(s => s.pinId).sort()).toEqual(open.map(b => findBossPinId(b.eventIndex)).sort());
    });

    /* the save room each step's text sends the player to first, by the disc's room number */
    const SAVES: Record<string, number> = {
        slogra_gaibon: 23,
        doppleganger10: 17,
        hippogryph: 18,
        minotaur_werewolf: 16,
        lesser_demon: 14,
        scylla: 35,
        cerberus: 15,
        granfaloon: 7,
        heart_of_vlad: 16,
        rib_of_vlad: 16,
        tooth_of_vlad: 17,
        eye_of_vlad: 15,
        beelzebub: 24,
        trevor_grant_sypha: 16,
        doppleganger40: 35,
        galamoth: 7,
    };

    it.each(Object.keys(SAVES))('%s says to save first', id => {
        expect(fights.find(s => s.id === id)?.text).toMatch(/\bsav(e|ing)\b/i);
    });

    it.skipIf(!SOTN_ROM_PATH)('means a save room of the step’s own zone, by the disc, as a step that pins one does', () => {
        const disc = openSotnDisc(SOTN_ROM_PATH ?? '');
        const zones = parseAllSotnZones(disc, openSotnDiscFiles(SOTN_ROM_PATH ?? '')('DRA.BIN'));
        const pinned = walkthrough.chapters.flatMap(c => c.steps).filter(s => s.pinId?.startsWith('save_'));
        expect(pinned.length).toBeGreaterThan(0);
        for (const s of pinned) {
            const saves = zones.get(s.locationId ?? '')?.rooms.filter(r => r.isSaveRoom);
            expect(saves?.map(r => `save_${s.locationId}_r${r.roomIndex}`), s.id).toContain(s.pinId);
        }
        for (const [id, room] of Object.entries(SAVES)) {
            const zone = zones.get(fights.find(s => s.id === id)?.locationId ?? '');
            expect(zone?.rooms.filter(r => r.isSaveRoom).map(r => r.roomIndex), id).toContain(room);
        }
    });
});
