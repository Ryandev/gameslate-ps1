import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GameStateSchema, type EnemyActor } from '@mabelguide/sdk';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    LOM_ACTOR_HIDDEN,
    LOM_ADDR_FIELD_ACTIVE_GROUP,
    LOM_ADDR_FIELD_ACTORS,
    LOM_ADDR_FIELD_BATTLE_ENTRY,
    LOM_ADDR_FIELD_OBJECT_STATES,
    LOM_CONTACT_ANIMATION_HIDDEN,
    LOM_FIELD_ACTOR,
    LOM_FIELD_ACTOR_SLOTS,
    LOM_FIELD_ACTOR_STRIDE,
    LOM_FIELD_STATE,
    LOM_FIELD_STATE_STRIDE,
    LOM_OBJECT_FROZEN,
    LOM_OBJECT_KNOCKED_OUT,
    LOM_US_BUILD,
} from './addresses.js';
import { LOM_TRACKED } from './evidence.js';
import { mustState, seedReadyHero, writeAscii } from './source.fixtures.js';
import { lomSource } from './source.js';

const LABEL = 0x80120000;
/* the gauge the game draws, which trails the HP it's falling to; and the bit of its boss panel */
const GAUGE = 25;
const BOSS_PANEL = 0x80000000;

interface Monster {
    readonly hp?: number;
    readonly maxHp?: number;
    readonly group?: number;
    readonly fighting?: number;
    readonly entry?: number;
    readonly boss?: boolean;
    readonly flags?: number;
    readonly presence?: number;
    readonly contact?: number;
}

/** A room with one monster in it, on 9 of 24 in the fight that's on, but for what a row changes. */
function consoleWith(m: Monster) {
    const psx = consolePsx(LOM_US_BUILD);
    seedReadyHero(psx);
    const actor = LOM_ADDR_FIELD_ACTORS + 3 * LOM_FIELD_ACTOR_STRIDE;
    const state = LOM_ADDR_FIELD_OBJECT_STATES + 3 * LOM_FIELD_STATE_STRIDE;
    psx.writeU32(LOM_ADDR_FIELD_ACTIVE_GROUP, m.fighting ?? 2);
    psx.writeU32(LOM_ADDR_FIELD_BATTLE_ENTRY, m.entry ?? 0);
    psx.write(actor + LOM_FIELD_ACTOR.PRESENCE, 1, m.presence ?? 0);
    psx.write(actor + LOM_FIELD_ACTOR.X, 4, 300 * 256);
    psx.write(actor + LOM_FIELD_ACTOR.Z, 4, 250 * 256);
    writeAscii(psx, LABEL, 'STINGER BUG');
    psx.writeU32(state + LOM_FIELD_STATE.LABEL, LABEL);
    psx.writeU32(state + LOM_FIELD_STATE.MAXIMUM_HP, m.maxHp ?? 24);
    psx.writeU32(state + LOM_FIELD_STATE.CURRENT_HP, m.hp ?? 9);
    psx.writeU32(state + LOM_FIELD_STATE.HP_DISPLAY, (GAUGE | (m.boss ? BOSS_PANEL : 0)) >>> 0);
    psx.writeU32(state + LOM_FIELD_STATE.FLAGS, m.flags ?? 0);
    /* the byte above the group is the monster's kind */
    psx.writeU32(state + LOM_FIELD_STATE.GROUP, 0x0a10 | (m.group ?? 2));
    psx.writeU32(state + LOM_FIELD_STATE.CONTACT, m.contact ?? 0);
    return psx;
}

function monstersOf(m: Monster): EnemyActor[] {
    const state = mustState(consoleWith(m), 1, LOM_TRACKED);
    expect(GameStateSchema.safeParse(state).success).toBe(true);
    expect(state.counters?.enemiesInRoom).toBe(state.enemies?.length);
    if (!state.enemies) throw new Error('expected the monsters');
    return state.enemies;
}

describe('Legend of Mana: the monsters of a battle', () => {
    it('LOM-12: a monster has what it has left and its full amount', () => {
        expect(monstersOf({})).toEqual([
            expect.objectContaining({ id: 'actor-3', label: 'STINGER BUG', x: 300, z: 250, health: { left: 9, full: 24 } }),
        ]);
        expect(monstersOf({ hp: 24 })[0]?.health).toEqual({ left: 24, full: 24 });
    });

    it.each<[string, Monster]>([
        ['an animation stands in for it', { contact: LOM_CONTACT_ANIMATION_HIDDEN }],
        ['it is frozen', { flags: LOM_OBJECT_FROZEN }],
        ['its script hides it, for a boss', { boss: true }],
    ])('LOM-12: it keeps its dot while %s', (_, monster) => {
        const [one] = monstersOf({ ...monster, presence: LOM_ACTOR_HIDDEN });
        expect(one?.health).toEqual({ left: 9, full: 24 });
    });

    it.each<[string, Monster]>([
        ['with none left', { hp: 0 }],
        ['knocked out', { flags: LOM_OBJECT_KNOCKED_OUT }],
        ['of a group further down the road', { group: 1 }],
        ['before its battle', { fighting: 0, group: 0, hp: 0, maxHp: 0 }],
        ['still holding the last fight\'s health while its own is set up', { entry: 4, hp: 1620, maxHp: 1620, boss: true }],
        ['once the battle is over', { fighting: 0 }],
        ['its scene hides', { presence: LOM_ACTOR_HIDDEN }],
        ['whose slot is free', { presence: 0xff }],
        ['that has no full amount', { hp: 5, maxHp: 0 }],
    ])('LOM-12: no dot for one %s', (_, monster) => {
        expect(monstersOf(monster)).toEqual([]);
    });

    it('LOM-12: the battle is the group being fought', () => {
        expect(mustState(consoleWith({}), 1, LOM_TRACKED).flags.inBattle).toBe(true);
        expect(mustState(consoleWith({ fighting: 0 }), 1, LOM_TRACKED).flags.inBattle).toBe(false);
    });

    it('LOM-12: a read of the monsters that fails stops the sample', () => {
        const reads = readsThatDontAbort(
            consoleWith({}).memory,
            m => lomSource.createSession(m)?.poll() ?? null,
        );
        for (const at of [LOM_ADDR_FIELD_ACTIVE_GROUP, LOM_ADDR_FIELD_BATTLE_ENTRY, LOM_ADDR_FIELD_ACTORS, LOM_ADDR_FIELD_OBJECT_STATES, LABEL])
            expect(reads.reads).toContain(at);
        expect(reads.survivors).toEqual([]);
    });

    it('LOM-13: a boss is one the game gives its boss panel, in its fight', () => {
        expect(monstersOf({ boss: true })[0]).toMatchObject({ boss: true, health: { left: 9, full: 24 } });
        expect(monstersOf({})[0]).not.toHaveProperty('boss');
        expect(monstersOf({ boss: true, fighting: 0 })).toEqual([]);
    });

    const snapshots = process.env.LOM_SNAPSHOTS ?? '';
    it.runIf(snapshots !== '')(
        'LOM-12, LOM-13: in the recorded runs each hit takes health down, a boss is marked only in its fight, and a battle ends',
        () => {
            const runs = path.dirname(path.resolve(snapshots));
            const bosses = new Set<string>();
            let [falls, bossFalls, ordinary, animated, victories] = [0, 0, 0, 0, 0];
            for (const run of fs.readdirSync(runs)) {
                let last: { room: number | undefined; battle: boolean; left: Map<string, number> } | undefined;
                for (const frame of fs.readdirSync(path.join(runs, run)).sort()) {
                    const ram = path.join(runs, run, frame, 'ram.bin');
                    if (!fs.existsSync(ram)) continue;
                    const psx = consolePsx(LOM_US_BUILD);
                    psx.ram.set(fs.readFileSync(ram));
                    const state = lomSource.createSession(psx.memory)?.poll();
                    if (!state) continue;
                    const at = `${run} ${frame}`;
                    expect(GameStateSchema.safeParse(state).success, at).toBe(true);
                    const battle = state.flags.inBattle === true;
                    const room = state.position?.roomId;
                    const left = new Map<string, number>();
                    if (!battle) expect(state.enemies ?? [], at).toEqual([]);
                    for (const e of state.enemies ?? []) {
                        if (e.health?.full === undefined) throw new Error(`${at}: a monster with no health`);
                        expect(e.health.left, at).toBeLessThanOrEqual(e.health.full);
                        const was = last?.room === room ? last?.left.get(e.id) : undefined;
                        if (was !== undefined && e.health.left < was) {
                            falls += 1;
                            if (e.boss) bossFalls += 1;
                        }
                        left.set(e.id, e.health.left);
                        if (e.boss) bosses.add(e.label ?? '');
                        else ordinary += 1;
                        const slot = Number(e.id.replace('actor-', ''));
                        expect(slot).toBeLessThan(LOM_FIELD_ACTOR_SLOTS);
                        const presence = LOM_ADDR_FIELD_ACTORS + slot * LOM_FIELD_ACTOR_STRIDE + LOM_FIELD_ACTOR.PRESENCE;
                        if (psx.ram[presence & 0x1fffff] === LOM_ACTOR_HIDDEN) animated += 1;
                    }
                    if (last?.battle && !battle && last.room === room) victories += 1;
                    last = { room, battle, left };
                }
            }
            expect([...bosses]).toEqual(['MACHINE GOLEM']);
            expect(bossFalls).toBeGreaterThan(3);
            expect(falls).toBeGreaterThanOrEqual(bossFalls);
            expect(ordinary).toBeGreaterThan(5);
            expect(animated).toBeGreaterThan(0);
            expect(victories).toBeGreaterThan(0);
        },
        /* not a budget: hundreds of 2 MiB snapshots */
        300_000,
    );
});
