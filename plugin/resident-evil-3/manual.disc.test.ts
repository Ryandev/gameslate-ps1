import { isValidAssetOutput, type Condition } from '@mabelguide/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { fileAt } from '../resident-evil-2/discs.fixtures.js';
import { RE3_PICTURES_ASSET, re3ItemPictures, re3PictureFile } from './item-pictures.js';
import { RE3_BANK } from './addresses.js';
import { re3Extractor } from './assets.js';
import { RE3_FLAG_SETS, re3TakenSet } from './flag-sets.js';
import { RE3_ITEMS, RE3_PAPERS } from './items.js';
import { RE3_CREATURES } from './notes/manual-creatures.js';
import { RE3_PAPER_NOTES } from './notes/manual-papers.js';
import { RE3_FIGHTS } from './notes/manual-puzzles.js';
import { RE3_KEY_NOTES } from './notes/manual-things.js';
import { readRe3Disc, type Re3Disc } from './rooms-disc.js';
import { re3HaveFlag } from './places.js';
import { re3StageOf } from './rooms-named.js';
import { re3NameOf } from './rooms-on-map.js';
import { re3WasHad } from './steps.js';

/* What the Manual says of a creature, a key and a paper, against the scripts of the rooms on the player's disc. */
const DISC = process.env.RE3_DISC;
/** From the third stage on, what is taken is marked in a row of its own. */
const LATE_STAGE = 2;

/** In no room: joined from others, in the bag from the start, or given for something else. */
const NEVER_LYING: Readonly<Record<string, string>> = {
    'game-inst-a': 'in the bag from the first minute', 'game-inst-b': 'in the bag from the first minute', lighter: 'the empty one with the oil in it', 'mixed-oil': 'two oils joined',
    'boutique-key': 'given for finishing the game', 'chronos-key': 'a key and a chain joined', 'chronos-gear': 'two wheels joined', vaccine: 'the medium and the base joined',
};
/** Taken back out of where the player put it: they had it before, by its own mark. */
const TAKEN_BACK: readonly string[] = ['battery 203:62', 'bronze-book 205:68'];
/** The fountain and the statue take back what they gave. The shop's is in a script that sets the shop's story back, and every save past the shop has kept the mark (RE3-38). */
const PUT_BACK: readonly string[] = ['205 67', '208 66', '20D 34'];
/** From here on the numbers are the names that some things have once they have been looked at. */
const LOOKED_AT = 176;

interface Way {
    readonly id: string;
    readonly room: string;
    readonly mark: number | null;
    readonly isLate: boolean;
}
const NOTED_KEYS = RE3_KEY_NOTES.flatMap(n => [n.item, ...(n.also ?? [])]);
const isOnlyLookedAt = (id: string): boolean => [...RE3_ITEMS].every(([number, name]) => name !== id || number >= LOOKED_AT);
/** The marks of being taken that a tick asks of. */
const marksAsked = (conditions: readonly Condition[]): number[] =>
    conditions.flatMap(c => ('bit' in c && c.bit.set === RE3_FLAG_SETS.pickups ? [8 * c.bit.index + Math.log2(c.bit.mask)] : []));

describe.runIf(DISC)('Resident Evil 3: the Manual, against the player’s disc', { timeout: 120_000 }, () => {
    let disc: PsxDisc;
    let read: Re3Disc;
    beforeAll(() => {
        const opened = openPsxDisc(fileAt(DISC ?? ''));
        if (!opened) throw new Error('no disc');
        disc = opened;
        read = readRe3Disc(opened);
    });
    const creaturesIn = (name: string): readonly number[] => read.rooms.find(r => re3NameOf(r) === name)?.creatures ?? [];

    it('RE3-34: every creature is in the rooms that have the player know it, and no kind in none', () => {
        const everywhere = new Set(read.rooms.flatMap(r => r.creatures));
        const wrong = RE3_CREATURES.flatMap(({ id, kinds, metIn }) => [
            ...metIn.filter(room => !kinds.some(k => creaturesIn(room).includes(k))).map(room => `${id} in ${room}`),
            ...kinds.filter(k => !everywhere.has(k)).map(k => `${id} ${k}`),
        ]);
        expect(wrong).toEqual([]);
        expect(RE3_FIGHTS.filter(f => !f.kinds.every(k => creaturesIn(f.room).includes(k))).map(f => f.id)).toEqual([]);
    });

    it('RE3-34: each paper is in its room, by its own mark in the row of its stage, and none is left out', () => {
        for (const { number, room, taken } of RE3_PAPER_NOTES) {
            const lies = read.rooms.flatMap(r => [...r.things, ...r.gives].filter(t => t.item === number).map(t => ({ room: re3NameOf(r), mark: t.mark, stage: r.stage })));
            expect(lies.map(l => l.room), String(number)).toContain(room);
            expect(lies.filter(l => l.mark !== taken || re3TakenSet(l.stage) !== re3TakenSet(re3StageOf(room))), String(number)).toEqual([]);
        }
        const known = RE3_PAPER_NOTES.map(p => p.number);
        const lying = new Set(read.rooms.flatMap(r => [...r.things, ...r.gives].map(t => t.item)));
        expect([...RE3_PAPERS.keys()].filter(n => lying.has(n) && !known.includes(n))).toEqual([]);
    });

    it('RE3-34: every key a door of the disc wants has its note', () => {
        const noted = new Set(RE3_KEY_NOTES.flatMap(n => [n.item, ...(n.also ?? [])]));
        const wanted = new Set(read.rooms.flatMap(r => r.doors.flatMap(d => (d.lock ? (RE3_ITEMS.get(d.lock.key) ?? []) : []))));
        expect(wanted.size).toBeGreaterThan(8);
        expect([...wanted].filter(id => !noted.has(id))).toEqual([]);
    });

    /** Every way to have a thing: it lies there, or a scene hands it over. */
    const ways = (): Way[] => read.rooms.flatMap(r => [...r.things, ...r.gives].flatMap(({ item, mark }) => {
        const id = RE3_ITEMS.get(item);
        return id === undefined ? [] : [{ id, room: re3NameOf(r), mark, isLate: r.stage >= LATE_STAGE }];
    }));

    it('RE3-39: every key has a way of being had, and is ticked by the marks of its own and no other’s', () => {
        const had = ways().filter(w => NOTED_KEYS.includes(w.id));
        const noWay = NOTED_KEYS.filter(id => !isOnlyLookedAt(id) && !had.some(w => w.id === id));
        expect(noWay.sort()).toEqual(Object.keys(NEVER_LYING).sort());
        expect(had.filter(w => w.mark === null)).toEqual([]);
        /* in the later stages the steps end by what comes of a thing, which stands in for its mark */
        const told = had.filter(w => !w.isLate);
        expect(told.length).toBeGreaterThan(20);
        const unasked = told.filter(w => w.mark !== null && !marksAsked(re3WasHad(w.id)).includes(w.mark)).map(w => `${w.id} ${w.room}:${w.mark}`);
        expect([...new Set(unasked)].sort()).toEqual(TAKEN_BACK);
        const notItsOwn = NOTED_KEYS.flatMap(id => marksAsked(re3WasHad(id)).filter(mark => !told.some(w => w.id === id && w.mark === mark)).map(mark => `${id} ${mark}`));
        expect(notItsOwn).toEqual([]);
    });

    it('RE3-39: a key that a scene takes away, or a door does, has a sign that stays', () => {
        const gone = new Set(read.rooms.flatMap(r => [...r.takesAway, ...r.doors.flatMap(d => (d.lock ? [d.lock.key] : []))]).flatMap(item => RE3_ITEMS.get(item) ?? []).filter(id => NOTED_KEYS.includes(id)));
        expect(gone.size).toBeGreaterThan(25);
        /* to have another thing says so only while that one is never taken away */
        const passing = new Set([...gone].map(re3HaveFlag));
        const stays = (c: Condition): boolean => !('flag' in c) || !passing.has(c.flag);
        expect([...gone].filter(id => !re3WasHad(id).some(stays)).sort()).toEqual([]);
    });

    it('RE3-39: the game takes a mark back only where the thing is put back', () => {
        const asked = new Set(NOTED_KEYS.flatMap(id => marksAsked(re3WasHad(id))));
        const back = read.rooms.flatMap(r => r.sets.filter(s => s.bank === RE3_BANK.pickups && s.value === 0 && asked.has(s.mark)).map(s => `${re3NameOf(r)} ${s.mark}`));
        expect([...new Set(back)].sort()).toEqual(PUT_BACK);
    });

    it('RE3-37: every thing has its picture, of the thing alone', () => {
        const pictures = re3ItemPictures(re3PictureFile(disc));
        expect(pictures.map(p => p.id).sort()).toEqual([...new Set(RE3_ITEMS.values())].sort());
        expect(pictures.filter(p => !isValidAssetOutput(p))).toEqual([]);
        const shown = pictures.map(p => {
            if (p.kind !== 'image') throw new Error(`${p.id} is no picture`);
            const { width, height, pixels } = p;
            const all = Array.from({ length: width * height }, (_, i) => i);
            const isClear = (i: number): boolean => pixels[4 * i + 3] === 0;
            const edge = all.filter(i => i < width || i >= width * (height - 1) || i % width === 0 || i % width === width - 1);
            return { id: p.id, edge: edge.filter(isClear).length / edge.length, drawn: all.filter(i => !isClear(i)).length / all.length };
        });
        expect(shown.filter(s => s.edge < 0.7 || s.drawn < 0.05 || s.drawn > 0.9)).toEqual([]);
        const extractor = re3Extractor();
        const files = [fileAt(DISC ?? '')];
        expect(extractor.listAssets(files, 'files').assets.map(a => a.id)).toContain(RE3_PICTURES_ASSET);
        expect(extractor.buildAsset(RE3_PICTURES_ASSET, files)).toEqual(pictures);
    });
});
