import { ActorNotesFileSchema, guard, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { Bof4Disc } from './disc.js';
import { bof4FaceIcons, BOF4_SPEAKERS } from './faces.js';
import { BLUE, discOf, faceParts, fightBytes, GREEN, lookParts, mapBytes, RED, type MadeUpFoe } from './files.fixtures.js';
import { BOF4_BOSSES, bof4FoeKey, BOF4_FOES_ASSET } from './foe-notes.js';
import { BOF4_FIGHTS } from './foes.js';
import { bof4LooksIn } from './looks.js';
import { BOF4_FACE, BOF4_WHO } from './manual-text.js';
import { BOF4_MANUAL_SECTIONS } from './manual.js';
import { BOF4_PLACES } from './places.js';

const LETTERS: Readonly<Record<string, string>> = { '0,0,0,0': '.', '255,0,0,255': 'r', '0,255,0,255': 'g', '0,0,255,255': 'b' };
/** A picture's rows, a letter for each pixel, as many times smaller as it was drawn larger. */
function rowsOf(out: AssetOutput, times: number): string[] {
    guard(out.kind === 'image', 'no picture');
    const { width, height, pixels } = out;
    return Array.from({ length: height / times }, (_, y) => Array.from({ length: width / times }, (__, x) => {
        const at = (y * width + x) * times * 4;
        return LETTERS[[...pixels.subarray(at, at + 4)].join()] ?? '?';
    }).join(''));
}

describe('BOF4-35: the picture of an enemy', () => {
    const draw = bof4LooksIn(lookParts());
    it('is how it stands there: the frame its first pose begins with, each piece over the one before, seen through where it has no colour', () => {
        expect(rowsOf(draw(5, 'mole'), 4)).toEqual(['rrrr', 'rrgg', '..g.']);
        expect(draw(5, 'mole')).toMatchObject({ id: 'mole', purpose: 'actor', encoding: { format: 'webp', lossless: true } });
    });
    it('takes a byte for each pixel where it has more colours than sixteen', () => {
        expect(rowsOf(draw(9, 'moth'), 4)).toEqual(['bb']);
    });
    it('isn’t made for a number that nobody there has', () => {
        expect(() => draw(6, 'x')).toThrow('nobody has the look 6');
        expect(() => bof4LooksIn([])).toThrow('no table of looks');
    });

    const [mole, moth]: MadeUpFoe[] = [{ name: 'Mole', kind: 1, hp: 30, look: 5 }, { name: 'Moth', kind: 2, hp: 68 }];
    it('is made once for each in the list that has one, and named on its card; one that is a model has neither', () => {
        guardNotNull(mole, 'no mole');
        guardNotNull(moth, 'no moth');
        const file = (letters: string, number: number): string => `${letters}${String(number).padStart(3, '0')}`;
        const fights: Readonly<Record<string, Uint8Array>> = Object.fromEntries([...Array.from({ length: BOF4_FIGHTS }, (_, n) => [file('AREAB', n), fightBytes([mole, moth])]), ...BOF4_BOSSES.map(b => [file('BOSS', b.file), fightBytes([{ ...moth, name: `Boss ${b.file}`.slice(0, 8) }])])]);
        const empty = mapBytes([], []);
        const disc = new Bof4Disc(discOf(Object.fromEntries(BOF4_PLACES.flatMap(p => p.files).map(name => [name, empty] as const)), fights));
        const [key, noKey] = [bof4FoeKey('Mole', 30), bof4FoeKey('Moth', 68)];
        expect(buildBof4Part('enemy-pictures', disc).map(out => out.id)).toEqual([key]);
        const [notes] = buildBof4Part(BOF4_FOES_ASSET, disc);
        const { actors } = ActorNotesFileSchema.parse(JSON.parse(notes?.kind === 'notes' ? notes.json : ''));
        /* the picture has the name of its card, which is what an enemy on the Map has */
        expect([actors[key]?.name, actors[key]?.picture, actors[noKey]?.name, actors[noKey]?.picture]).toEqual(['Mole', key, 'Moth', undefined]);
    });
});

describe('BOF4-35: the face of a person', () => {
    const talks = new Map(Object.values(BOF4_SPEAKERS).map(({ file }) => [file, faceParts('talk', Object.values(BOF4_SPEAKERS).filter(s => s.file === file).map(({ face, colours }) => ({ face, colours, is: BLUE })))]));
    const menu = faceParts('menu', [0, 1, 2, 3, 4, 5].map(n => ({ face: n, colours: n, is: n === 4 ? GREEN : RED })));
    const icons = bof4FaceIcons(menu, file => talks.get(file) ?? []);
    it('is there for everybody in Who is who and for nobody else, and each page names one', () => {
        const pages = BOF4_MANUAL_SECTIONS.find(({ id }) => id === 'who')?.entries ?? [];
        expect(new Set(pages.map(({ icon }) => icon))).toEqual(new Set(icons.map(out => out.id)));
        expect(icons.map(out => out.id).sort()).toEqual(BOF4_WHO.map(({ id }) => `${BOF4_FACE}${id}`).sort());
        expect(BOF4_MANUAL_SECTIONS.filter(({ id }) => id !== 'who').flatMap(({ entries }) => entries).filter(({ icon }) => icon !== undefined)).toEqual([]);
    });
    it('is cut from the menu’s sheet for the party and from a talk’s for the others, each in its own row of colours', () => {
        const corner = (id: string): string | undefined => {
            const icon = icons.find(out => out.id === `${BOF4_FACE}${id}`);
            return icon && rowsOf(icon, 2)[0]?.slice(0, 2);
        };
        expect(['ryu', 'ershin', 'ursula', 'zig', 'elina'].map(corner)).toEqual(['r.', 'r.', 'g.', 'b.', 'b.']);
    });
});
