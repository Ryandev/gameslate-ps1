import { ActorNotesFileSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { fightsFile, madeEnemy as enemy, sceneOf } from './enemies.fixtures.js';
import { ff7EnemyNotes, readFf7Enemies } from './enemies.js';

describe('Final Fantasy VII: the cards of its enemies', () => {
    it('FF7-26: reads every kind of every fight in every block, and nothing where a fight has fewer', () => {
        const file = fightsFile([[sceneOf([enemy('Aa', 1), enemy('Bb', 2)]), sceneOf([enemy('Cc', 3)])], [sceneOf([enemy('Dd', 4, [[1, 2]])])]]);
        const found = readFf7Enemies(file);
        expect(found.map(({ name, level, hp }) => [name, level, hp])).toEqual([['Aa', 1, 70_001], ['Bb', 2, 70_002], ['Cc', 3, 70_003], ['Dd', 4, 70_004]]);
        expect(found[3]?.affinities[0]).toEqual({ what: 1, how: 2 });
    });

    it('FF7-26: says what an enemy is weak to, resists, shrugs off and is healed by, and leaves states out', () => {
        const file = ff7EnemyNotes([enemy('Aa·Bb', 7, [[1, 2], [8, 2], [0, 4], [3, 5], [4, 6], [38, 2]])]);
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
        const { actors } = ff7EnemyNotes([
            enemy('Aa', 1, [[0, 2]]), enemy('Aa', 2, [[1, 2]]),
            enemy('Bb', 1, [[0, 5], [1, 5]]), { ...enemy('Bb', 1, [[1, 5], [2, 2]]), hp: 9 },
        ]);
        expect(actors['aa-level-1']?.weakTo).toEqual(['Fire']);
        expect(actors['aa-level-2']?.weakTo).toEqual(['Ice']);
        expect(actors['bb-level-1']).toEqual({ name: 'Bb', stats: [{ label: 'Level', value: '1' }], immuneTo: ['Ice'] });
    });

    it('FF7-36: says what an enemy leaves behind, has to steal and becomes, and of two alike only what both carry', () => {
        const both = [enemy('Aa', 1, [], { drops: [0, 7], steals: [128], morphs: [71] }), enemy('Aa', 1, [], { drops: [7], steals: [128, 1], morphs: [] })];
        const { actors } = ff7EnemyNotes(readFf7Enemies(fightsFile([[sceneOf([...both, enemy('Bb', 2, [], { drops: [0, 0], morphs: [319] })])]])));
        expect(actors['aa-level-1']).toMatchObject({ drops: [{ item: 'Phoenix Down', itemId: 'item_7' }], stats: [{ label: 'Level', value: '1' }, { label: 'To steal', value: 'Buster Sword' }] });
        expect(actors['bb-level-2']?.drops).toEqual([{ item: 'Potion', itemId: 'item_0' }]);
        expect(actors['bb-level-2']?.stats?.at(-1)).toEqual({ label: 'By Morph', value: 'HypnoCrown' });
        expect(() => ff7EnemyNotes([enemy('Cc', 3, [], { drops: [900] })])).toThrow('an enemy carries 900');
    });
});
