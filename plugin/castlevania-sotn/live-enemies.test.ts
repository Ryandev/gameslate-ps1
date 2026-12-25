import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { SOTN_US_BUILD } from './addresses.js';
import { SOTN_BOSSES, SOTN_OWN_FULL_HIT_POINTS } from './live-enemies.js';
import { sotnZoneForStageId } from './places.js';
import { readSotnRaw } from './source.js';

/** `g_StageId`'s bit for the second castle */
const INVERTED = 0x20;
/** rows breakable walls and furniture are made from */
const NO_ENEMY = new Set(['ENEMY_BREAKABLE', 'ENEMY_INTERACTABLE', 'ENEMY_ENVIRONMENT', 'ENEMY_COMMON']);
const decomp = process.env.SOTN_DECOMP;
const snapshotsDir = process.env.SOTN_SNAPSHOTS;

describe("SOTN-61: the bosses, held to the decomp's enemy ids", () => {
    it('names each once', () => {
        const ids = Object.values(SOTN_BOSSES).map(b => b.enemyId);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it.skipIf(!decomp)('has the id `enemies.h` gives each name', () => {
        const header = fs.readFileSync(path.join(decomp ?? '', 'include/enemies.h'), 'utf8');
        const ids = new Map([...header.matchAll(/(ENEMY_\w+) = (0x[0-9A-F]+),/g)].map(m => [m[1], Number(m[2])]));
        for (const [name, { enemyId }] of Object.entries(SOTN_BOSSES)) expect(ids.get(name), name).toBe(enemyId);
    });

    it.skipIf(!decomp)("each stage where one is an ordinary enemy is a stage whose list has it", () => {
        const game = fs.readFileSync(path.join(decomp ?? '', 'include/game.h'), 'utf8');
        const stageDir = (stageId: number): string => {
            const id = stageId & ~INVERTED;
            const name = [...game.matchAll(/STAGE_(\w+) = (0x[0-9A-F]+),/g)].find(m => Number(m[2]) === id)?.[1];
            if (!name) throw new Error(`no stage ${stageId}`);
            return `${id === stageId ? '' : 'r'}${name.toLowerCase()}`;
        };
        for (const [name, { ordinaryIn = [] }] of Object.entries(SOTN_BOSSES))
            for (const stageId of ordinaryIn) {
                const init = fs.readFileSync(path.join(decomp ?? '', 'src/st', stageDir(stageId), 'e_init.c'), 'utf8');
                expect(init, `${name} in ${stageDir(stageId)}`).toMatch(new RegExp(`\\b${name}\\}`));
                expect(sotnZoneForStageId(stageId), name).not.toBeNull();
            }
    });

    it.skipIf(!decomp)("no other enemy's code gives it a full amount of its own", () => {
        const found: string[] = [];
        const st = path.join(decomp ?? '', 'src');
        for (const top of ['st', 'boss'])
            for (const dir of fs.readdirSync(path.join(st, top)).filter(d => !d.endsWith('_psp'))) {
                const at = path.join(st, top, dir);
                if (!fs.existsSync(path.join(at, 'e_init.c'))) continue;
                const init = fs.readFileSync(path.join(at, 'e_init.c'), 'utf8');
                const rows = new Map([...init.matchAll(/EInit (\w+) = \{[^}]*\b(ENEMY_\w+)\}/g)].map(m => [m[1], m[2]]));
                const own = fs.readdirSync(at).filter(f => f.endsWith('.c')).map(f => path.join(at, f));
                const shared = own.flatMap(f =>
                    [...fs.readFileSync(f, 'utf8').matchAll(/#include "(\.\.\/[\w/.]+\.h)"/g)].map(m => path.join(at, m[1] ?? '')),
                );
                for (const file of new Set([...own, ...shared.filter(f => fs.existsSync(f))]))
                    for (const m of fs.readFileSync(file, 'utf8').matchAll(
                        /InitializeEntity\((\w+)\);((?:(?!InitializeEntity|\n\s*break;|\n\s*case )[\s\S])*?)self->hitPoints = (0x[0-9A-F]+|\d+);/g,
                    )) {
                        const row = rows.get(m[1]);
                        /* what can't be hurt, what has nothing left, and what is no enemy (walls, coffins) */
                        if (!row || Number(m[3]) >= 0x7000 || Number(m[3]) === 0 || NO_ENEMY.has(row)) continue;
                        found.push(`${row} ${Number(m[3])}`);
                    }
            }
        const known = Object.entries(SOTN_OWN_FULL_HIT_POINTS).map(([name, o]) => `${name} ${o.hitPoints}`);
        expect([...new Set(found)]).toEqual(known);
    });

    it.skipIf(!decomp).each([
        ['ENEMY_SUCCUBUS', 'src/st/dre/e_succubus.c', 'SUCCUBUS_CS_4'],
        ['ENEMY_DRACULA_LV98', 'src/boss/rbo6/e_dracula.c', 'DRAC_COME_FROM_BACK'],
    ])('SOTN-64: %s is shown from the step its own routine shows it at', (name, file, step) => {
        const source = fs.readFileSync(path.join(decomp ?? '', file), 'utf8').replace(/\/\*.*?\*\//g, '');
        const steps = [...source.matchAll(/typedef enum \{([^}]*)\}/g)].find(m => m[1]?.includes(step))?.[1] ?? '';
        const names = steps.split(',').map(s => s.trim());
        /* none before it has a number of its own */
        expect(names.slice(0, names.indexOf(step) + 1).join()).not.toContain('=');
        expect(SOTN_BOSSES[name]?.shownFromStep).toBe(names.indexOf(step));
    });

    it.skipIf(!decomp)("has the place of the prologue's Dracula in his stage's list", () => {
        const init = fs.readFileSync(path.join(decomp ?? '', 'src/st/st0/e_init.c'), 'utf8');
        const table = /EntityUpdates\[\] = \{([\s\S]*?)\n\};/.exec(init)?.[1] ?? '';
        const names = [...table.matchAll(/^\s+(\w+),/gm)].map(m => m[1]);
        expect(names[(SOTN_BOSSES.ENEMY_DRACULA?.entityId ?? 0) - 1]).toBe('EntityDracula');
    });
});

/** Room to read hundreds of RAM images from a cold disk on a loaded machine; not a budget. */
const SWEEP_TIMEOUT_MS = 60_000;

describe.skipIf(!snapshotsDir)("SOTN-61: a real run's enemies", { timeout: SWEEP_TIMEOUT_MS }, () => {
    it('each has what its row starts it with, or less, and one not yet hit has all of it', () => {
        let unhurt = 0;
        for (const frame of fs.readdirSync(snapshotsDir ?? '')) {
            const ram = path.join(snapshotsDir ?? '', frame, 'ram.bin');
            if (!fs.existsSync(ram)) continue;
            const psx = consolePsx(SOTN_US_BUILD);
            psx.ram.set(fs.readFileSync(ram));
            for (const { kind, health, name } of readSotnRaw(psx.memory)?.actors ?? []) {
                if (kind !== 'enemy' || !health) continue;
                expect(health.full, `${frame} ${name}`).toBeGreaterThanOrEqual(health.left);
                if (health.left === health.full) unhurt++;
            }
        }
        expect(unhurt).toBeGreaterThan(0);
    });

    /* needs the frames of a boss's fight: the README's "Enemy health in a fight" row names them */
    it('a boss fought hit by hit only loses health, from all of it down to his death', () => {
        const fights = new Map<string, { left: number; full: number | undefined }[]>();
        const lastSeen = new Map<string, number>();
        const kills: { frame: number; count: number }[] = [];
        const frames = fs.readdirSync(snapshotsDir ?? '').filter(f => /^\d+$/.test(f));
        for (const frame of frames.sort((a, b) => Number(a) - Number(b))) {
            const psx = consolePsx(SOTN_US_BUILD);
            psx.ram.set(fs.readFileSync(path.join(snapshotsDir ?? '', frame, 'ram.bin')));
            const raw = readSotnRaw(psx.memory);
            if (raw) kills.push({ frame: Number(frame), count: raw.kills });
            for (const { boss, health, name } of raw?.actors ?? []) {
                /* a boss the game gives no hit points of his own (Olrox's second form) has no health */
                if (!boss || !health) continue;
                lastSeen.set(name, Number(frame));
                fights.set(name, [...(fights.get(name) ?? []), { left: health.left, full: health.full }]);
            }
        }
        const hurt = [...fights].filter(([, seen]) => new Set(seen.map(h => h.left)).size > 1);
        expect(hurt.length, 'bosses hit at least once').toBeGreaterThan(0);
        for (const [name, seen] of hurt) {
            const left = seen.map(h => h.left);
            expect(seen[0]?.left, `${name} before the first hit`).toBe(seen[0]?.full);
            expect(new Set(seen.map(h => h.full)).size, `${name}'s full amount`).toBe(1);
            expect(left, name).toEqual([...left].sort((a, b) => b - a));
            /* he goes as the game counts the kill: not before it, and not held on after it */
            const last = kills.findIndex(k => k.frame === lastSeen.get(name));
            expect(kills[last + 1]?.count, `${name} killed`).toBe((kills[last]?.count ?? NaN) + 1);
        }
    });
});
