import fs from 'node:fs';
import path from 'node:path';
import { ActorNotesFileSchema, createEvaluationContext, evaluate, guardNotNull, type ActorFacts, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { CT_RAM } from './addresses.js';
import { CT_BOSS_KINDS } from './battle.js';
import { ctEnemyNotes, readCtDiscFoes } from './enemies.js';
import { CT_ENEMY_TIPS } from './foe-tips.js';
import { CT_FOE_RECORDS, CT_NOT_FOES, ctFoeKey } from './foes.js';
import { ctPack } from './pack.js';
import { CT_SCRIPT_FLAGS_SET } from './pickups.js';
import { CT_FIELD_LOCATIONS, ctLocationName } from './places.js';
import { findCtFoeKinds } from './scripts.js';
import { parseCtDiscMetadata } from './terrain.js';

/* The enemies held to the player's own disc (`CT_ROM`) and to the files on the shared card (`CT_SAVE_RUNS`) */
const [rom = '', saveRuns = ''] = [process.env['CT_ROM'], process.env['CT_SAVE_RUNS']];

function openDisc() {
    const fd = fs.openSync(rom, 'r');
    const disc = openPsxDisc({
        name: path.basename(rom),
        size: fs.fstatSync(fd).size,
        read(offset, length) {
            const buf = Buffer.alloc(length);
            return new Uint8Array(buf.buffer, buf.byteOffset, fs.readSync(fd, buf, 0, length, offset));
        },
    });
    guardNotNull(disc, 'CT_ROM is not a PS1 disc');
    return disc;
}

/* a save's flags are kept from the storyline step on, in two copies: the one with the gold the file list shows,
   and, where both have it, with more chests open, is the later (`save-runs.test.ts`) */
const COPIES = [0xc00, 0x200];
const HEAD_GOLD = 0x104;
const COPY_GOLD = 0x5e0;
const FLAGS_AT = 0x603;
const FLAG_BYTES = 0x200;
const opened = (flags: Buffer) => [...flags.subarray(1, 1 + CT_RAM.chestFlagsBytes)].reduce((n, b) => n + b.toString(2).replace(/0/g, '').length, 0);

/** Every file of every card in `CT_SAVE_RUNS`, once, by its storyline step. */
function savedStates(): { step: number; state: GameState }[] {
    const byFlags = new Map<string, Buffer>();
    for (const run of fs.readdirSync(saveRuns)) {
        const file = path.join(saveRuns, run, 'card.mcr');
        if (!fs.existsSync(file)) continue;
        const card = fs.readFileSync(file);
        for (let slot = 1; slot < 16; slot++) {
            if (!card.subarray(slot * 0x80 + 10, slot * 0x80 + 30).toString('latin1').startsWith('BASLUS-01363')) continue;
            const save = card.subarray(slot * 0x2000, (slot + 1) * 0x2000);
            const [later] = COPIES.filter(c => save[c] !== 0 && save.readUIntLE(c + COPY_GOLD, 3) === save.readUIntLE(HEAD_GOLD, 3))
                .map(c => save.subarray(c + FLAGS_AT, c + FLAGS_AT + FLAG_BYTES))
                .sort((a, b) => opened(b) - opened(a));
            if (later) byFlags.set(later.toString('hex'), later);
        }
    }
    return [...byFlags.values()]
        .map(flags => ({
            step: flags[0] ?? 0,
            state: { counters: { storyline: flags[0] ?? 0 }, flagSets: { [CT_SCRIPT_FLAGS_SET]: [...flags] } } as unknown as GameState,
        }))
        .sort((a, b) => a.step - b.step);
}

/* The storyline step each boss of the story can first be behind the player at, by the walkthrough's order and
   the steps the game titles its chapters by: written from those, not from `foes.ts` */
const NOT_BEFORE: Readonly<Record<string, number>> = {
    Yakra: 0x1b, 'Dragon Tank': 0x2e, Guardian: 0x34, 'R Series': 0x40, Heckran: 0x4e, Zombor: 0x57, Masamune: 0x5d,
    Nizbel: 0x78, Flea: 0x87, Ozzie: 0x87, 'Magus, level 20': 0x89, 'Nizbel II': 0x90, Azala: 0x93, BlackTyrano: 0x93,
    Golem: 0x9f, 'Red Beast': 0xb1, 'Giga Gaia': 0xb1, Dalton: 0xba, 'Golem Boss': 0xcf, 'Dalton Plus': 0xcf,
    'Magus, level 37': 0xd2, 'Lavos Spawn, level 37': 0xd3, 'Lavos Spawn, level 46': 0xd4, 'Son of Sun': 0xd3, Retinite: 0xd3,
    'Rust Tyrano': 0xd3, 'Yakra XIII': 0xd3, MotherBrain: 0xd3, 'Mega Mutant': 0xd4, TerraMutant: 0xd4, 'Zeal, level 50': 0xd4,
};

describe.skipIf(!rom)('CT-28 to CT-30: the enemies off the disc', () => {
    const disc = rom ? openDisc() : null;
    const kinds = disc ? readCtDiscFoes(disc) : [];
    const { actors } = disc ? ctEnemyNotes(kinds, parseCtDiscMetadata(disc).readScript) : { actors: {} };
    const card = (kind: number): ActorFacts | undefined => actors[ctFoeKey(kind)];

    it('gives every boss, but for the last, a card with its record, and every card a record', () => {
        expect(ActorNotesFileSchema.safeParse({ actors }).success).toBe(true);
        const LAVOS = 0xec;
        expect([...CT_BOSS_KINDS].filter(k => !card(k))).toEqual([LAVOS]);
        expect([...CT_FOE_RECORDS.keys()].filter(k => !card(k))).toEqual([]);
        expect(Object.values(actors).filter(a => (a.seenWhen === undefined) === (a.namedWhen === undefined) || !a.where)).toEqual([]);
        expect(Object.values(actors).filter(a => a.seenWhen)).toHaveLength(CT_FOE_RECORDS.size);
        expect([...CT_NOT_FOES].filter(k => card(k))).toEqual([]);
        expect(Object.keys(actors).length).toBeGreaterThan(120);
        const names = Object.values(actors).map(a => a.name);
        expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    });

    it('CT-30: the tips are for the kinds the disc names so', () => {
        for (const [kind, { name }] of CT_ENEMY_TIPS) expect(kinds[kind]?.name).toBe(name);
    });

    /* Guardia's basement, treasury and courtroom open for a quest at the end, but its row counts from the prison on */
    it('CT-29: no foe of Guardia Castle lives only in the rooms of its late quest', () => {
        const LATE_ROOMS = new Set([0x01a, 0x1b6, 0x1b8]);
        const YAKRA_XIII = 0xc7;
        guardNotNull(disc, 'no disc');
        const { readScript } = parseCtDiscMetadata(disc);
        const castle = CT_FIELD_LOCATIONS.find(l => l.id === 'guardia-castle-1000');
        guardNotNull(castle, 'no castle');
        const loadedIn = (rooms: readonly number[]) => new Set(rooms.flatMap(m => findCtFoeKinds(readScript(m))));
        const early = loadedIn(castle.mapIds.filter(m => !LATE_ROOMS.has(m)));
        const onlyLate = [...loadedIn([...LATE_ROOMS])].filter(k => !early.has(k) && card(k)?.where?.includes(ctLocationName(castle.id)));
        expect(onlyLate).toEqual([YAKRA_XIII]);
    });

    /* BradyGames' and the Nintendo guide's tables: what each says the other does too */
    it('reads the elements the guides give', () => {
        const named = (name: string) => Object.values(actors).find(a => a.name === name);
        expect(named('Red Beast')?.weakTo).toEqual(['Water']);
        expect(named('Blue Beast')?.weakTo).toEqual(['Fire']);
        /* the lower half, which carries the name: the guides hit it with fire or lightning, and the top with ice */
        expect(named('Zombor')?.absorbs).toEqual(['Shadow', 'Water']);
        /* his barrier shifts */
        expect(named('Magus, level 20')?.absorbs).toBeUndefined();
    });

    describe.skipIf(!saveRuns)('CT-29: on the shared card’s files', () => {
        const saves = saveRuns ? savedStates() : [];
        const metAt = (state: GameState) =>
            new Set(Object.values(actors).filter(a => [a.seenWhen, a.namedWhen].some(when => when && evaluate(when, state, createEvaluationContext(ctPack.catalogue, state)) === 'met')).map(a => a.name));

        it('names no boss before the story can have reached it', () => {
            expect(saves.length).toBeGreaterThan(8);
            for (const { step, state } of saves)
                for (const [name, from] of Object.entries(NOT_BEFORE))
                    if (step < from) expect(metAt(state).has(name), `${name} at step ${step}`).toBe(false);
        });

        it('has each boss of the story by the end of it, and one once named stays named', () => {
            const last = saves.at(-1);
            guardNotNull(last, 'no save');
            /* the quests at the end come in any order */
            const optional = /level 37|level 46|Son of Sun|Retinite|Rust|XIII|Mother|Mutant|Zeal/;
            for (const name of Object.keys(NOT_BEFORE).filter(n => !optional.test(n))) expect(metAt(last.state).has(name), name).toBe(true);
            for (const [i, { step, state }] of saves.entries())
                for (const later of saves.slice(i + 1).filter(l => l.step > step))
                    expect([...metAt(state)].filter(name => !metAt(later.state).has(name)), `${step} to ${later.step}`).toEqual([]);
        });
    });
});
