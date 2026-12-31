import { ActorNotesFileSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { fightsFile, madeEnemy as enemy, sceneOf } from './enemies.fixtures.js';
import { ff7EnemyNotes, readFf7Enemies } from './enemies.js';
import { FF7_ENEMY_NAMES, ff7EnemyKey } from './enemy-names.js';
import { FF7_ENEMY_PLACES } from './enemy-places.js';
import { ff7EnemyTip } from './enemy-tips.js';

/** Made-up kinds are met in no place of the game's. */
const NO_WEAKNESS = { label: 'Weak to', value: 'No element' };
const notesOf = (records: Parameters<typeof ff7EnemyNotes>[0]) => ff7EnemyNotes(records, () => ({}));

const seenFrom = (gte: number): unknown => ({ all: [{ not: { at: 'menus' } }, { counter: 'storyProgress', gte }] });

describe('Final Fantasy VII: the cards of its enemies', () => {
    it('FF7-26: reads every kind of every fight in every block, and nothing where a fight has fewer', () => {
        const file = fightsFile([[sceneOf([enemy('Aa', 1), enemy('Bb', 2)]), sceneOf([enemy('Cc', 3)])], [sceneOf([enemy('Dd', 4, [[1, 2]])])]]);
        const found = readFf7Enemies(file);
        expect(found.map(({ name, level, hp }) => [name, level, hp])).toEqual([['Aa', 1, 70_001], ['Bb', 2, 70_002], ['Cc', 3, 70_003], ['Dd', 4, 70_004]]);
        expect(found[3]?.affinities[0]).toEqual({ what: 1, how: 2 });
    });

    it('FF7-26: says what an enemy is weak to, resists, shrugs off and is healed by, and leaves states out', () => {
        const file = notesOf([enemy('Aa·Bb', 7, [[1, 2], [8, 2], [0, 4], [3, 5], [4, 6], [38, 2]])]);
        expect(ActorNotesFileSchema.parse(file)).toEqual({
            actors: {
                'aa_bb-level-7': {
                    name: 'Aa·Bb', hp: 70_007, stats: [{ label: 'Level', value: '7' }],
                    weakTo: ['Ice', 'Holy'], resists: ['Fire'], immuneTo: ['Earth'], absorbs: ['Poison'],
                },
            },
        });
    });

    it('FF7-26: keeps two levels of one name apart, and of two records with both alike says what holds for each', () => {
        const { actors } = notesOf([
            enemy('Aa', 1, [[0, 2]]), enemy('Aa', 2, [[1, 2]]),
            enemy('Bb', 1, [[0, 5], [1, 5]]), { ...enemy('Bb', 1, [[1, 5], [2, 2]]), hp: 9 },
        ]);
        expect(actors['aa-level-1']?.weakTo).toEqual(['Fire']);
        expect(actors['aa-level-2']?.weakTo).toEqual(['Ice']);
        expect(actors['bb-level-1']).toEqual({ name: 'Bb', stats: [{ label: 'Level', value: '1' }], immuneTo: ['Ice'] });
    });

    it('FF7-36: says what an enemy leaves behind, has to steal and becomes, and of two alike only what both carry', () => {
        const both = [enemy('Aa', 1, [], { drops: [0, 7], steals: [128], morphs: [71] }), enemy('Aa', 1, [], { drops: [7], steals: [128, 1], morphs: [] })];
        const { actors } = notesOf(readFf7Enemies(fightsFile([[sceneOf([...both, enemy('Bb', 2, [], { drops: [0, 0], morphs: [319] })])]])));
        expect(actors['aa-level-1']).toMatchObject({ drops: [{ item: 'Phoenix Down', itemId: 'item_7' }], stats: [{ label: 'Level', value: '1' }, NO_WEAKNESS, { label: 'To steal', value: 'Buster Sword' }] });
        expect(actors['bb-level-2']?.drops).toEqual([{ item: 'Potion', itemId: 'item_0' }]);
        expect(actors['bb-level-2']?.stats?.at(-1)).toEqual({ label: 'By Morph', value: 'HypnoCrown' });
        expect(() => notesOf([enemy('Cc', 3, [], { drops: [900] })])).toThrow('an enemy carries 900');
    });
    it('FF7-42: says where a kind is met, from when it may be named, and of a great one how to win', () => {
        const kind = (name: string, level: number) => ff7EnemyNotes([enemy(name, level)]).actors[ff7EnemyKey(name, level)];
        expect(kind('Vice', 7)).toMatchObject({ where: ['Midgar’s slums'], seenWhen: seenFrom(140), filters: { area: ['slums'] } });
        /* two of one name, each where its own level is fought */
        expect(kind('Turks:Reno', 17)?.filters).toEqual({ area: ['slums'], kind: ['boss'] });
        expect(kind('Turks:Reno', 50)?.where).toEqual(['Midgar, the second time']);
        expect(kind('Turks:Reno', 50)?.tip).not.toBe(kind('Turks:Reno', 17)?.tip);
        /* met twice: named from the first time */
        expect(kind('Malboro', 44)).toMatchObject({ where: ['The snow and Gaea’s Cliff', 'Northern Crater'], seenWhen: seenFrom(677) });
        expect(kind('Aa', 1)).toBeUndefined();
    });

    it('FF7-42: lists them as they are met, a place’s great ones after its others', () => {
        const mixed = [enemy('Malboro', 44), enemy('Aps', 18), enemy('Vice', 7), enemy('Guard Scorpion', 12), enemy('MP', 2), enemy('Hedgehog Pie', 6)];
        expect(Object.values(ff7EnemyNotes(mixed).actors).map(a => a.name)).toEqual(['MP', 'Guard Scorpion', 'Hedgehog Pie', 'Vice', 'Aps', 'Malboro']);
    });

    it('FF7-42: has a place for every kind with a name, and a way to win for every great one', () => {
        const levels = FF7_ENEMY_PLACES.flatMap(({ foes, bosses }) => [...foes, ...Object.keys(bosses)]);
        const plain = new Set(levels.map(name => name.replace(/-\d+$/, '')));
        expect([...plain].sort()).toEqual([...FF7_ENEMY_NAMES].sort());
        const great = FF7_ENEMY_PLACES.flatMap(({ bosses }) => Object.keys(bosses)).filter(name => !ff7EnemyTip(name, 0));
        expect(great).toEqual(['Sephiroth']);
        /* a fight is named in the list once it is won, never while the story leads up to it */
        for (const { id, from, bosses } of FF7_ENEMY_PLACES) for (const [name, won] of Object.entries(bosses)) expect(won, `${name} in ${id}`).toBeGreaterThanOrEqual(name === 'Diamond Weapon' ? 1580 : from);
    });
});
