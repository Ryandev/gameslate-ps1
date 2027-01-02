import { findPinPicture, isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF7_BOSS_FIGHTS, FF7_UNNAMED, ff7BossPinId } from './boss-fights.js';
import { madeEnemy } from './enemies.fixtures.js';
import { ff7EnemyNotes } from './enemies.js';
import { FF7_PICTURE_SHARES, ff7EnemyPictures, ff7ModelFile } from './enemy-pictures.js';
import { FF7_ENEMY_PLACES } from './enemy-places.js';
import { MADE_FIGURE } from './figures.fixtures.js';
import { ff7Pack } from './pack.js';
import { ff7FieldLocation } from './places.js';

const shares = Array.from({ length: FF7_PICTURE_SHARES }, (_, i) => i);
/** One of each name, with the level after its dash where it has one. */
const everybody = [...new Set(FF7_ENEMY_PLACES.flatMap(({ foes, bosses }) => [...Object.values(foes).flat(), ...Object.keys(bosses)]))].map((named, i) => {
    const [, name = named, level = '1'] = /^(.+)-(\d+)$/.exec(named) ?? [];
    return { ...madeEnemy(name, Number(level)), model: 100 + i };
});

describe('Final Fantasy VII: the enemies’ own pictures', () => {
    it('FF7-48: every card has a picture under its own key, from the shape of its first fight, in one share alone', () => {
        const opened: string[] = [];
        const again = { ...madeEnemy('MP', 1), model: 99 };
        const outputs = shares.flatMap(share => ff7EnemyPictures(share, [...everybody, again], file => { opened.push(file); return MADE_FIGURE; }));
        const { actors } = ff7EnemyNotes(everybody);
        const pictures = outputs.flatMap(o => (o.kind === 'image' && o.purpose === 'actor' ? [o.id] : []));
        expect(pictures).toEqual(Object.keys(actors));
        expect(Object.entries(actors).filter(([key, { picture }]) => picture !== key)).toEqual([]);
        expect(outputs.filter(o => !isValidAssetOutput(o))).toEqual([]);
        expect(opened).not.toContain(ff7ModelFile(99));
        expect([0, 59, 60, 359, 369].map(ff7ModelFile)).toEqual(['ENEMY1/ENEMY000.LZS', 'ENEMY1/ENEMY059.LZS', 'ENEMY2/ENEMY060.LZS', 'ENEMY6/ENEMY359.LZS', 'ENEMY6/ENEMY369.LZS']);
    });

    it('FF7-48: the one shape with nothing to draw has a card with no picture, and any other stops the build', () => {
        const eye = { ...madeEnemy('Eye', 50), model: 15 };
        expect(ff7EnemyNotes([eye]).actors['eye-level-50']).not.toHaveProperty('picture');
        expect(shares.flatMap(share => ff7EnemyPictures(share, [eye], () => MADE_FIGURE))).toEqual([]);
        expect(() => ff7EnemyPictures(0, [madeEnemy('MP', 1)], () => new Uint8Array(600))).toThrow('no enemy’s shape');
    });

    it('FF7-49: a great fight’s pin has the picture of who is fought, and one that says only “Boss” has none', () => {
        const outputs = shares.flatMap(share => ff7EnemyPictures(share, everybody, () => MADE_FIGURE));
        const icons = new Set(outputs.flatMap(o => (o.kind === 'image' && o.purpose === 'icon' ? [o.id] : [])));
        const actors = new Set(outputs.flatMap(o => (o.kind === 'image' && o.purpose === 'actor' ? [o.id] : [])));
        const built = { icons, actors, actorNotes: ff7EnemyNotes(everybody).actors };
        const { pinRules } = ff7Pack.catalogue;
        for (const { id, label, field } of FF7_BOSS_FIGHTS) {
            const picture = findPinPicture({ id: ff7BossPinId(id), label, kind: 'poi' }, built, { pinRules, locationId: ff7FieldLocation(field) });
            expect(picture, id).toEqual(label === FF7_UNNAMED ? undefined : { folder: 'icons', id: ff7BossPinId(id) });
        }
        expect(icons).toContain(ff7BossPinId('midgar_zolom'));
        /* nor has anyone else of that name, who may only be there to talk to */
        expect(findPinPicture({ id: 'person', label: 'Rufus', kind: 'npc' }, built, { pinRules, locationId: 'field-1' })).toBeUndefined();
    });
});
