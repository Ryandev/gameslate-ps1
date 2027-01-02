import { describe, expect, it } from 'vitest';
import { unpackLzs } from '../lzs.js';
import type { PsxDisc } from '../psx-iso.js';
import { Ff7Discs } from './assets.js';
import { FF7_FIGHTS_FILE, ff7EnemyNotes, readFf7Enemies } from './enemies.js';
import { ff7EnemyKey } from './enemy-names.js';
import { FF7_BOSS_PICTURES, FF7_PICTURE_SHARES, ff7ModelFile } from './enemy-pictures.js';
import { ff7Figure } from './figures.js';
import { withFf7Disc } from './player-disc.fixtures.js';

/* The enemies' pictures, held to the shapes of the player's own disc. */

const file = process.env.FF7_CD1_ROM;
const withDisc = (use: (disc: PsxDisc) => void): void => withFf7Disc(file ?? '', use);
const SLOW = { timeout: 180_000 };

describe.skipIf(!file)('Final Fantasy VII: the enemies’ pictures on the disc', () => {
    it('FF7-48: 317 of the 318 cards have a picture with something in it, and the Eye has no shape to draw', SLOW, () => withDisc(disc => {
        const discs = new Ff7Discs([disc]);
        const cards = Object.entries(ff7EnemyNotes(readFf7Enemies(discs.file(FF7_FIGHTS_FILE))).actors);
        expect(cards).toHaveLength(318);
        expect(cards.filter(([, { picture }]) => picture === undefined).map(([, { name }]) => name)).toEqual(['Eye']);
        const images = Array.from({ length: FF7_PICTURE_SHARES }, (_, share) => discs.enemyPictures(share)).flat().flatMap(out => (out.kind === 'image' ? [out] : []));
        expect(images.filter(({ purpose }) => purpose === 'actor').map(({ id }) => id)).toEqual(cards.flatMap(([, { picture }]) => picture ?? []));
        /* a chain hangs edge-on and is the least to see: 85 dots */
        expect(images.filter(({ pixels }) => pixels.filter((dot, i) => i % 4 === 3 && dot > 200).length < 80).map(({ id }) => id)).toEqual([]);
        expect(images.filter(({ purpose }) => purpose === 'icon').map(({ id }) => id).sort()).toEqual((FF7_BOSS_PICTURES ?? []).flatMap(({ icon }) => icon ?? []).sort());
    }));

    it('FF7-48: they are 282 figures, for the game has one for several enemies', SLOW, () => withDisc(disc => {
        const discs = new Ff7Discs([disc]);
        const records = readFf7Enemies(discs.file(FF7_FIGHTS_FILE));
        const figures: { readonly names: string[]; readonly faces: readonly string[] }[] = [];
        for (const [key, { name = '', picture }] of Object.entries(ff7EnemyNotes(records).actors)) {
            const record = records.find(r => ff7EnemyKey(r.name, r.level) === key);
            if (!record || !picture) continue;
            /* the colours at the corners of each face, which are the same however an enemy stands */
            const faces = ff7Figure(unpackLzs(discs.file(ff7ModelFile(record.model)))).map(({ corners, texel }) => JSON.stringify(corners.map(({ u, v, light }) => [texel(u, v), light])));
            const same = figures.find(other => other.faces.length === faces.length && faces.filter((face, i) => face === other.faces[i]).length > 0.9 * faces.length);
            if (same) same.names.push(name);
            else figures.push({ names: [name], faces });
        }
        expect(figures).toHaveLength(282);
        expect(figures.filter(({ names }) => new Set(names).size > 1)).toHaveLength(12);
    }));
});
