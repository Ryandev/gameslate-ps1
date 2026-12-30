import fs from 'node:fs';
import path from 'node:path';
import { GameStateSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    CT_BATTLE,
    CT_CHAR_OFF,
    CT_OVERLAY,
    CT_RAM,
    CT_RESIDENT_SIG_WORD0,
    CT_RESIDENT_SIG_WORD1,
    CT_US_BUILD,
} from './addresses.js';
import { ctSource } from './source.js';

type Psx = ReturnType<typeof consolePsx>;

const [CRONO, LUCCA] = [0, 2];
/* a hero's battle HP and the one their own record keeps, apart so the test tells which was read */
const [HP_IN_FIGHT, HP_ON_RECORD] = [61, 70];

/* made-up kinds at the ids under test, in the order the game's list has them */
const [IMP, UNNAMED, YAKRA, GRINDER] = [0x0d, 0x0b, 0x90, 0x94];
const NAMES: Readonly<Record<number, string>> = { [IMP]: 'Green Imp', [YAKRA]: 'Yakra', [GRINDER]: 'Grinder' };

function writeNames(psx: Psx): void {
    let at = CT_BATTLE.namesBase;
    for (let kind = 0; kind < 0x100; kind++) {
        for (const ch of NAMES[kind] ?? ' ') {
            const code = ch.charCodeAt(0);
            psx.write(at++, 1, ch === ' ' ? 0xff : code >= 97 ? 0x9a + code - 97 : 0x80 + code - 65);
        }
        psx.write(at++, 1, 0);
    }
}

interface Fighter {
    readonly id: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly x: number;
    readonly y: number;
}

function writeFighter(psx: Psx, slot: number, f: Fighter): void {
    const record = CT_BATTLE.recordsBase + slot * CT_BATTLE.recordBytes;
    psx.write(CT_BATTLE.kindsBase + slot, 1, f.id);
    psx.write(CT_BATTLE.rosterBase + slot, 1, f.id);
    psx.write(record + CT_CHAR_OFF.hp, 2, f.hp);
    psx.write(record + CT_CHAR_OFF.maxHp, 2, f.maxHp);
    psx.write(CT_BATTLE.screenXBase + slot, 1, f.x);
    psx.write(CT_BATTLE.screenYBase + slot, 1, f.y);
}

/** Crono and Lucca in a fight, the camera at (99, 212) in the room, against one foe. */
function battle(foe: Partial<Fighter> = {}): Psx {
    const psx = consolePsx(CT_US_BUILD);
    psx.writeU32(CT_RAM.residentSig0, CT_RESIDENT_SIG_WORD0);
    psx.writeU32(CT_RAM.residentSig1, CT_RESIDENT_SIG_WORD1);
    psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.BATTLE_BTL);
    psx.writeU32(CT_RAM.masterMode, 1);
    psx.write(CT_RAM.battleActive, 2, 1);
    psx.write(CT_RAM.mapId, 2, 0x70);
    [CRONO, LUCCA, 0x80].forEach((who, i) => psx.write(CT_RAM.partySlot1 + i, 1, who));
    psx.write(CT_RAM.leadPcSlotOffset, 1, 2);
    psx.write(CT_RAM.pc2SlotOffset, 1, 6);
    for (const who of [CRONO, LUCCA])
        for (const field of [CT_CHAR_OFF.hp, CT_CHAR_OFF.maxHp])
            psx.write(CT_RAM.charStatsBase + who * CT_RAM.charStatsStride + field, 2, HP_ON_RECORD);

    /* 12 tiles and 3 px, 26 tiles and 4 px; scrolled left and up since the room was entered */
    psx.write(CT_BATTLE.cameraTileX, 1, 12);
    psx.write(CT_BATTLE.cameraTileY, 1, 26);
    psx.write(CT_BATTLE.scroll, 2, -77 & 0xffff);
    psx.write(CT_BATTLE.scroll + 2, 2, -12 & 0xffff);
    /* the field's own table put aside: Crono facing left, a pixel off where the fight has him */
    const aside = (at: number) => at - CT_BATTLE.fieldCopyOffset + 2;
    psx.write(aside(CT_RAM.fieldEntityFacingBase), 1, 2);
    psx.write(aside(CT_RAM.fieldEntityX88Base), 2, 227 << 4);
    psx.write(aside(CT_RAM.fieldEntityY88Base), 2, 338 << 4);
    for (let slot = 0; slot < CT_BATTLE.fighters; slot++)
        writeFighter(psx, slot, { id: CT_BATTLE.noFighter, hp: 1, maxHp: 1, x: 0, y: 0 });
    writeFighter(psx, 0, { id: CRONO, hp: HP_IN_FIGHT, maxHp: 70, x: 129, y: 127 });
    writeFighter(psx, 1, { id: LUCCA, hp: HP_IN_FIGHT - 1, maxHp: 70, x: 161, y: 111 });
    writeFighter(psx, 5, { id: IMP, hp: 9, maxHp: 32, x: 83, y: 107, ...foe });
    writeNames(psx);
    return psx;
}

function poll(psx: Psx) {
    const state = ctSource.createSession(psx.memory)?.poll();
    if (!state) throw new Error('expected a state');
    expect(GameStateSchema.safeParse(state).success).toBe(true);
    return state;
}

describe('Chrono Trigger: a battle on the map', () => {
    it('CT-12: a foe stands where it does in the room, named as the game names it, with its health', () => {
        expect(poll(battle()).enemies).toEqual([
            { id: 'foe_5', label: 'Green Imp', x: 182, y: 0, z: -319, roomId: 0x70, notes: 'foe-0d', health: { left: 9, full: 32 } },
        ]);
        expect(poll(battle({ hp: 32 })).enemies?.[0]?.health).toEqual({ left: 32, full: 32 });
    });

    it("CT-12: the party keeps its dots, with the HP the fight has left them, not their record's", () => {
        const state = poll(battle());
        expect(state.position).toEqual({ x: 228, y: 0, z: -339, headingDeg: 270, roomId: 0x70 });
        expect(state.counters?.hp).toBe(HP_IN_FIGHT);
        expect(state.npcs).toEqual([
            { id: 'pc2_6', label: expect.stringContaining(`(HP ${HP_IN_FIGHT - 1}/70)`), x: 260, y: 0, z: -323, roomId: 0x70 },
        ]);
    });

    it('CT-12: a hero who falls keeps their dot and shows none left, with the whole party down too', () => {
        const down = (...slots: number[]) => {
            const psx = battle();
            for (const slot of slots) {
                psx.write(CT_BATTLE.kindsBase + slot, 1, CT_BATTLE.noFighter);
                psx.write(CT_BATTLE.recordsBase + slot * CT_BATTLE.recordBytes + CT_CHAR_OFF.hp, 2, 0);
            }
            return poll(psx);
        };
        const leader = down(0);
        expect(leader.counters?.hp).toBe(0);
        expect(leader.position).toMatchObject({ x: 228, z: -339 });
        expect(down(1).npcs).toEqual([
            expect.objectContaining({ id: 'pc2_6', label: expect.stringContaining('(HP 0/70)'), x: 260 }),
        ]);
        expect(down(0, 1).counters?.hp).toBe(0);
        expect(down(0, 1).enemies).toHaveLength(1);
    });

    it('CT-12: no dot for a foe with none left, or one the battle has taken off', () => {
        expect(poll(battle({ hp: 0 })).enemies).toEqual([]);
        const fallen = battle();
        fallen.write(CT_BATTLE.kindsBase + 5, 1, CT_BATTLE.noFighter);
        expect(poll(fallen).enemies).toEqual([]);
    });

    it.each<[string, Partial<Fighter>, string]>([
        ["a boss's part", { id: GRINDER }, 'Grinder'],
        ['a helper the game leaves unnamed', { id: UNNAMED }, 'Foe'],
    ])('CT-12: a dot but no health for %s', (_, foe, label) => {
        const [one] = poll(battle(foe)).enemies ?? [];
        expect(one?.label).toBe(label);
        expect(one).not.toHaveProperty('health');
        expect(one).not.toHaveProperty('boss');
    });

    it('CT-12: nothing until the battle has set its fighters out, nor on the field after it', () => {
        const starting = battle({ hp: 16447, maxHp: 52685, y: 0 });
        const state = poll(starting);
        expect(state.flags.inBattle).toBe(true);
        expect(state.enemies).toBeUndefined();
        /* where the field put them, until then */
        expect(state.position).toMatchObject({ x: 227, z: -338, headingDeg: 270 });
        expect(state.counters?.hp).toBe(HP_ON_RECORD);

        /* a hero's row not yet filled in, the foe's already so */
        const half = battle();
        half.write(CT_BATTLE.screenYBase + 1, 1, 0);
        expect(poll(half).enemies).toBeUndefined();

        const over = battle();
        over.writeU32(CT_RAM.overlayId, CT_OVERLAY.FIELD_KOK);
        expect(poll(over).enemies).toBeUndefined();
        expect(poll(over).counters?.hp).toBe(HP_ON_RECORD);
        /* the field is back before its table is */
        expect(poll(over).position).toMatchObject({ x: 227, z: -338 });
        over.write(CT_RAM.battleActive, 2, 0);
        expect(poll(over).position).toBeNull();
        over.write(CT_RAM.battleActive, 2, 1);
        over.write(CT_RAM.fieldEntityX88Base + 2, 2, 50 << 4);
        over.write(CT_RAM.fieldEntityY88Base + 2, 2, 60 << 4);
        expect(poll(over).position).toMatchObject({ x: 50, z: -60 });
    });

    it('CT-13: a boss is marked in its fight, and an ordinary foe never', () => {
        expect(poll(battle({ id: YAKRA })).enemies).toEqual([
            expect.objectContaining({ label: 'Yakra', boss: true, health: { left: 9, full: 32 } }),
        ]);
        expect(poll(battle()).enemies?.[0]).not.toHaveProperty('boss');
        expect(poll(battle({ id: YAKRA, y: 0 })).enemies).toBeUndefined();
    });

    it('CT-12: a read of the battle that fails stops the sample', () => {
        const { reads, survivors } = readsThatDontAbort(
            battle().memory,
            m => ctSource.createSession(m)?.poll() ?? null,
        );
        const table = 0x8002ef00 - CT_BATTLE.fieldCopyOffset;
        const { recordsBase, kindsBase, rosterBase, screenXBase, screenYBase, cameraTileX, cameraTileY, scroll, namesBase } = CT_BATTLE;
        for (const at of [table, recordsBase, kindsBase, rosterBase, screenXBase, screenYBase, cameraTileX, cameraTileY, scroll, namesBase])
            expect(reads).toContain(at);
        expect(survivors).toEqual([]);
    });

    const runs = process.env['CT_BATTLE_RUNS'] ?? '';
    it.runIf(runs !== '')(
        'CT-12, CT-13: in the recorded battles the fighters start where the field had them, and health only falls',
        () => {
            const names = new Set<string>();
            const bosses = new Set<string>();
            let [battles, partial, heroFalls, knockOuts] = [0, 0, 0, 0];
            for (const run of fs.readdirSync(runs)) {
                let onField: ReturnType<typeof poll> | undefined;
                let last: ReturnType<typeof poll> | undefined;
                for (const frame of fs.readdirSync(path.join(runs, run)).sort()) {
                    const ram = path.join(runs, run, frame, 'ram.bin');
                    if (!fs.existsSync(ram)) continue;
                    const psx = consolePsx(CT_US_BUILD);
                    psx.ram.set(fs.readFileSync(ram));
                    const state = ctSource.createSession(psx.memory)?.poll();
                    if (!state) continue;
                    const at = `${run} ${frame}`;
                    expect(GameStateSchema.safeParse(state).success, at).toBe(true);
                    if (state.flags.inBattle) expect(state.position, at).not.toBeNull();
                    if (!state.enemies) {
                        if (state.position) onField = state;
                        last = undefined;
                        continue;
                    }
                    if (!last) {
                        battles += 1;
                        const [was, is] = [onField?.position, state.position];
                        if (!was || !is) throw new Error(`${at}: the leader is nowhere`);
                        expect(Math.hypot(is.x - was.x, is.z - was.z), at).toBeLessThan(3);
                    }
                    for (const foe of state.enemies) {
                        names.add(foe.label ?? '');
                        if (foe.boss) bosses.add(foe.label ?? '');
                        const before = last?.enemies?.find(e => e.id === foe.id)?.health?.left;
                        /* a run may raise one's HP by a poke, full and left alike */
                        if (before === undefined || !foe.health || foe.health.left === foe.health.full) continue;
                        expect(foe.health.left, at).toBeLessThanOrEqual(before);
                        if (foe.health.left < before) partial += 1;
                    }
                    const party = (s: typeof state | undefined) => (s?.npcs ?? []).map(n => n.label).join();
                    if (last && party(last) !== party(state)) heroFalls += 1;
                    if (state.enemies.length > 0 && party(state).includes('(HP 0/')) knockOuts += 1;
                    last = state;
                }
            }
            expect(battles).toBeGreaterThan(1);
            expect(names.size).toBeGreaterThan(1);
            expect(partial).toBeGreaterThan(1);
            expect(heroFalls).toBeGreaterThan(0);
            expect(knockOuts).toBeGreaterThan(0);
            expect([...bosses]).toEqual(['Yakra']);
        },
        /* not a budget: hundreds of 2 MiB snapshots */
        300_000,
    );
});
