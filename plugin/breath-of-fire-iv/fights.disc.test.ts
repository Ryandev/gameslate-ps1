import fs from 'node:fs';
import path from 'node:path';
import { ActorNotesFileSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { buildBof4Part } from './assets.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_FOES_ASSET } from './foe-notes.js';
import { readBof4Raw } from './raw.js';
import { bof4State } from './source.js';

/* The console's memory as it was in runs, so the health read in a fight is held to what the disc says of its enemies (BOF4_RUNS, .env.local). */
const RUNS = process.env.BOF4_RUNS;
const RAM_BYTES = 0x200000;

describe.runIf(ROM && RUNS)('BOF4-27: the enemies of a fight, in the runs', () => {
    it('are each on a card of the disc’s, with the health it says at the most, and lose health as the fight goes on', () => {
        const [built] = buildBof4Part(BOF4_FOES_ASSET, new Bof4Disc(openRom()));
        const { actors } = ActorNotesFileSchema.parse(JSON.parse(built?.kind === 'notes' ? built.json : ''));
        const files = fs.readdirSync(RUNS ?? '', { recursive: true }).map(String).filter(name => name.endsWith('.ram')).sort();
        const wrong: string[] = [];
        const [met, hurt] = [new Set<string>(), new Set<string>()];
        for (const file of files) {
            const ram = fs.readFileSync(path.join(RUNS ?? '', file));
            if (ram.length !== RAM_BYTES) continue;
            const psx = consolePsx('run');
            psx.ram.set(ram);
            const raw = readBof4Raw(psx.memory);
            if (raw === null || raw === 'title') continue;
            const state = bof4State(raw, 1, BOF4_ALL_GROUPS);
            if (!state?.flags.inBattle && state?.enemies !== undefined) wrong.push(`${file}: enemies and no fight`);
            for (const { slot, name, hp, maxHp, ownHp } of raw.foes) {
                const card = state?.enemies?.find(e => e.id === `foe_${slot}`)?.notes ?? '';
                met.add(card);
                if (hp < maxHp) hurt.add(card);
                if (state?.position && (actors[card]?.hp !== ownHp || !actors[card]?.name?.startsWith(name))) wrong.push(`${file}: ${name} ${hp} of ${maxHp}`);
                if (maxHp > ownHp) wrong.push(`${file}: ${name} has more than its kind`);
            }
        }
        expect(wrong).toEqual([]);
        expect(met.size).toBeGreaterThan(5);
        expect(hurt.size).toBeGreaterThan(3);
    }, wholeGame);
});
