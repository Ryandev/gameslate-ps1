import { ActorNotesFileSchema, evaluate, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { fightsFile, madeEnemy as enemy, sceneOf } from './enemies.fixtures.js';
import { ff7EnemyNotes, readFf7Enemies } from './enemies.js';
import { FF7_ENEMY_NAMES, ff7EnemyKey } from './enemy-names.js';
import { FF7_ENEMY_FILTERS, FF7_ENEMY_PLACES, ff7EnemyMet } from './enemy-places.js';
import { ff7EnemyTip } from './enemy-tips.js';
import { stateAt } from './guide.fixtures.js';
import { FF7_ITEM_PLACES } from './item-places.js';
import { FF7_MARKS_SET } from './places.js';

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
                    name: 'Aa·Bb', picture: 'aa_bb-level-7', hp: 70_007, stats: [{ label: 'Level', value: '7' }],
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
        expect(actors['bb-level-1']).toEqual({ name: 'Bb', picture: 'bb-level-1', stats: [{ label: 'Level', value: '1' }], immuneTo: ['Ice'] });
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
        expect(kind('Vice', 7)).toMatchObject({ where: ['Midgar’s slums'], namedWhen: seenFrom(158), filters: { area: ['midgar'] } });
        /* two of one name, each where its own level is fought */
        expect(kind('Turks:Reno', 17)?.filters).toEqual({ area: ['midgar'], kind: ['boss'] });
        expect(kind('Turks:Reno', 50)?.where).toEqual(['Midgar, the second time']);
        expect(kind('Turks:Reno', 50)?.tip).not.toBe(kind('Turks:Reno', 17)?.tip);
        /* one part of the world, and a later place in it */
        expect(kind('Ceasar', 8)?.namedWhen).toEqual(seenFrom(206));
        expect(kind('Hard Attacker', 32)).toMatchObject({ where: ['Underwater Reactor'], namedWhen: seenFrom(1253) });
        expect(kind('Roulette Cannon', 38)).toMatchObject({ where: ['Junon, the second time'], namedWhen: seenFrom(1010) });
        /* met twice: named from the first time */
        expect(kind('Malboro', 44)).toMatchObject({ where: ['The snow and Gaea’s Cliff', 'Northern Crater'], namedWhen: seenFrom(677) });
        expect(kind('Aa', 1)).toBeUndefined();
    });

    it('FF7-50: has few choices above it, each offered once a place in it is come to, and every kind is in one', () => {
        const [kinds, areas] = FF7_ENEMY_FILTERS;
        expect([kinds, areas].flatMap(filter => filter?.choices.map(({ label }) => label))).toEqual(['Bosses', 'Midgar', 'The east', 'The west', 'The islands and the sea', 'The north']);
        const offeredAt = (story: number) => areas?.choices.filter(({ revealWhen }) => revealWhen !== undefined && evaluate(revealWhen, stateAt(story), {}) === 'met').map(({ id }) => id);
        expect([1, 334, 335, 422, 566, 652].map(offeredAt)).toEqual([['midgar'], ['midgar'], ['midgar', 'east'], ['midgar', 'east', 'west'], ['midgar', 'east', 'west', 'islands'], ['midgar', 'east', 'west', 'islands', 'north']]);
        const nowhere = FF7_ENEMY_PLACES.flatMap(({ foes, bosses }) => [...Object.values(foes).flat(), ...Object.keys(bosses)]).filter(named => {
            const [, name = named, level = '0'] = /^(.+)-(\d+)$/.exec(named) ?? [];
            return !ff7EnemyMet(name, Number(level))?.filters.area?.length;
        });
        expect(nowhere).toEqual([]);
        /* met in two parts of the world, and in two places of one */
        expect([ff7EnemyMet('Malboro', 44)?.filters.area, ff7EnemyMet('MP', 2)?.filters.area]).toEqual([['north'], ['midgar']]);
    });

    it('FF7-50: has no place’s name on a choice before that place may be named', () => {
        /* The app shows a choice's label as it is. Midgar is where the game opens: the place of that name here is its return. */
        const places = FF7_ITEM_PLACES.filter(({ name }) => name !== 'Midgar');
        const areas = FF7_ENEMY_FILTERS.flatMap(({ choices }) => choices);
        expect(places.map(({ name }) => name)).toEqual(expect.arrayContaining(['Kalm', 'Junon', 'Costa del Sol', 'Rocket Town']));
        const tooSoon = areas.flatMap(({ label, revealWhen }) =>
            places.filter(({ name, from }) => label.includes(name) && (revealWhen === undefined || evaluate(revealWhen, stateAt(from - 1), {}) === 'met')).map(({ name }) => `${label}: ${name}`),
        );
        expect(tooSoon).toEqual([]);
    });

    it('FF7-42: ticks nobody the save keeps no win of, and says of no great one that it is to come', () => {
        const names = FF7_ENEMY_PLACES.flatMap(({ foes, bosses }) => [...Object.values(foes).flat(), ...Object.keys(bosses)]);
        const great = new Set(FF7_ENEMY_PLACES.flatMap(({ bosses }) => Object.keys(bosses)));
        /* where kinds of one name are told apart, the table has the level after a dash */
        const cards = [...new Set(names)].map(name => {
            const [, bare = name, level = '0'] = /^(.+)-(\d+)$/.exec(name) ?? [];
            return { name, card: ff7EnemyNotes([enemy(bare, Number(level))]).actors[ff7EnemyKey(bare, Number(level))] };
        });
        expect(cards.filter(({ card }) => card === undefined)).toEqual([]);
        /* a great one is ticked but where the save keeps nothing of the win: `ticks-held.test.ts` has each with its reason */
        expect(cards.filter(({ name, card }) => card?.seenWhen !== undefined && !great.has(name)).map(c => c.name)).toEqual([]);
        expect(cards.filter(({ name, card }) => (card?.absentUntilNamed === true) !== great.has(name)).map(c => c.name)).toEqual([]);
        expect(cards.filter(({ card }) => card?.seenWhen === undefined && card?.namedWhen === undefined)).toEqual([]);
    });

    it('FF7-42: names one that can be gone past only once the save has it beaten', () => {
        const seen = (name: string, level: number) => ff7EnemyNotes([enemy(name, level)]).actors[ff7EnemyKey(name, level)]?.seenWhen;
        const at = (story: number, marks: Readonly<Record<number, number>> = {}): GameState => ({ ...stateAt(story), flagSets: { [FF7_MARKS_SET]: Array.from({ length: 1280 }, (_, i) => marks[i] ?? 0) } });
        const told = (condition: Condition | undefined, state: GameState) => (condition === undefined ? 'none' : evaluate(condition, state, {}));
        for (const [name, level, index, bit] of [
            ['Lost Number', 35, 1058, 4], ['Rapps', 39, 1160, 7], ['Godo', 41, 1166, 1], ['Turks:Reno', 22, 385, 3], ['Schizo(Left)', 43, 134, 2],
            ['Turks:Reno', 42, 391, 4], ['Ultimate Weapon', 61, 123, 0], ['Ruby Weapon', 90, 123, 3], ['Emerald Weapon', 99, 123, 4],
        ] as const) {
            expect(told(seen(name, level), at(1998)), name).toBe('unmet');
            expect(told(seen(name, level), at(1998, { [index]: 1 << bit })), name).toBe('met');
        }
        /* the story itself says it of the others */
        expect(told(seen('Aps', 18), at(1998))).toBe('met');
    });

    it('FF7-42: lists them as they are met, a place’s great ones after its others', () => {
        const mixed = [enemy('Malboro', 44), enemy('Aps', 18), enemy('Vice', 7), enemy('Guard Scorpion', 12), enemy('MP', 2), enemy('Hedgehog Pie', 6)];
        expect(Object.values(ff7EnemyNotes(mixed).actors).map(a => a.name)).toEqual(['MP', 'Guard Scorpion', 'Hedgehog Pie', 'Vice', 'Aps', 'Malboro']);
    });

    it('FF7-42: has a place for every kind with a name, and a way to win for every great one', () => {
        const levels = FF7_ENEMY_PLACES.flatMap(({ foes, bosses }) => [...Object.values(foes).flat(), ...Object.keys(bosses)]);
        const plain = new Set(levels.map(name => name.replace(/-\d+$/, '')));
        expect([...plain].sort()).toEqual([...FF7_ENEMY_NAMES].sort());
        const great = FF7_ENEMY_PLACES.flatMap(({ bosses }) => Object.keys(bosses)).filter(name => !ff7EnemyTip(name, 0));
        expect(great).toEqual(['Sephiroth']);
        /* a fight is named in the list once it is won, never while the story leads up to it */
        for (const { id, from, bosses } of FF7_ENEMY_PLACES) for (const [name, won] of Object.entries(bosses)) expect(won, `${name} in ${id}`).toBeGreaterThanOrEqual(name === 'Diamond Weapon' ? 1580 : from);
    });
});
