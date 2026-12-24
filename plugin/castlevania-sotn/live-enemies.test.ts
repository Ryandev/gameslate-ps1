import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { SOTN_US_BUILD } from './addresses.js';
import { SOTN_BOSSES } from './live-enemies.js';
import { readSotnRaw } from './source.js';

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

    it.skipIf(!decomp)("has the place of the prologue's Dracula in his stage's list", () => {
        const init = fs.readFileSync(path.join(decomp ?? '', 'src/st/st0/e_init.c'), 'utf8');
        const table = /EntityUpdates\[\] = \{([\s\S]*?)\n\};/.exec(init)?.[1] ?? '';
        const names = [...table.matchAll(/^\s+(\w+),/gm)].map(m => m[1]);
        expect(names[(SOTN_BOSSES.ENEMY_DRACULA?.entityId ?? 0) - 1]).toBe('EntityDracula');
    });
});

describe.skipIf(!snapshotsDir)("SOTN-61: a real run's enemies", () => {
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
});
