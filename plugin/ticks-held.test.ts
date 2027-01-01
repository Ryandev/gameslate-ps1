import { evaluate, type ActorFacts, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { ctEnemyNotes } from './chrono-trigger/enemies.js';
import { CT_BOSSES_WITHOUT_BAR, CT_FOE_PLACES, CT_FOE_RECORDS, CT_OTHER_BOSSES, ctFoeKey } from './chrono-trigger/foes.js';
import { CT_BOSS_KINDS } from './chrono-trigger/battle.js';
import { CT_SCRIPT_FLAGS_SET } from './chrono-trigger/pickups.js';
import { FF7_BOSS_FIGHTS } from './final-fantasy-vii/boss-fights.js';
import { ff7BossTold } from './final-fantasy-vii/bosses.js';
import { ff7EnemyKey } from './final-fantasy-vii/enemy-names.js';
import { FF7_ENEMY_PLACES } from './final-fantasy-vii/enemy-places.js';
import { FF7_IN_FIGHT } from './final-fantasy-vii/enemy-tips.js';
import { ff7EnemyNotes } from './final-fantasy-vii/enemies.js';
import { madeEnemy } from './final-fantasy-vii/enemies.fixtures.js';
import { stateAt } from './final-fantasy-vii/guide.fixtures.js';
import { FF7_MARKS_SET, ff7FieldLocation } from './final-fantasy-vii/places.js';
import { FF7_STORY_POINTS } from './final-fantasy-vii/story.js';
import { FF8_BOSSES, ff8In } from './final-fantasy-viii/bosses.js';
import { ff8FoeBook } from './final-fantasy-viii/foe-notes.js';
import { FF8_STEPS } from './final-fantasy-viii/steps.js';

/*
 * A green tick says that the game itself has the win. So each boss with a card is walked through the story with no win in the save,
 * where none may be ticked that could have been passed by, and then looked at on a finished save, where each is ticked or has its
 * reason here. Why: 0.26.0's first build ticked Midgar Zolom for whoever crossed the marsh, and the last fights before they began,
 * while seven of Final Fantasy VIII lost theirs; every test of the time passed (2027-01-01).
 */
const isMet = (condition: Condition | undefined, state: GameState): boolean => condition !== undefined && evaluate(condition, state, {}) === 'met';
const everyBit = (bytes: number): number[] => Array.from({ length: bytes }, () => 0xff);

describe('FF7-42, FF7-38: Final Fantasy VII ticks no boss the save doesn’t have beaten', () => {
    const facts = (name: string): ActorFacts | undefined => {
        const [, bare = name, level = '0'] = /^(.+)-(\d+)$/.exec(name) ?? [];
        return ff7EnemyNotes([madeEnemy(bare, Number(level))]).actors[ff7EnemyKey(bare, Number(level))];
    };
    const bosses = FF7_ENEMY_PLACES.flatMap(p => Object.keys(p.bosses)).map(name => ({ name, card: facts(name) }));
    const first = stateAt(1);
    const withStory = (storyProgress: number, field: number, marks: readonly number[]): GameState =>
        ({ ...first, locationId: ff7FieldLocation(field), counters: { ...first.counters, storyProgress }, flagSets: { [FF7_MARKS_SET]: [...marks] } });
    const NO_MARKS = Array.from({ length: 1280 }, () => 0);
    const noWins = (story: number, field: number): GameState => withStory(story, field, NO_MARKS);
    /* of a finished save: nothing in it says that these were won */
    const NO_TICK: Readonly<Record<string, string>> = {
        'Midgar Zolom': 'comes back to its marsh, and can be ridden past',
        'Turks:Elena': 'lets whoever helped Yuffie go by, and its script leaves the same mark',
        'Turks:Reno-50': 'is there with Elena',
        'Turks:Rude-51': 'is there with Elena',
        'Jenova·SYNTHESIS': 'comes after the last save',
        'Bizarro·Sephiroth': 'comes after the last save',
        'Safer·Sephiroth': 'comes after the last save',
        Sephiroth: 'comes after the last save',
    };
    /* with no pin: won where the story says so, as nobody gets past them */
    const ON_THE_ROAD: Readonly<Record<string, number>> = { 'Motor Ball': 335, 'Diamond Weapon': 1580 };

    it('ticks none before its mark on the Map is beaten, at any point of the story with no win in the save', () => {
        const pinOf = new Map(FF7_BOSS_FIGHTS.flatMap(fight => (FF7_IN_FIGHT[fight.id] ?? []).map(name => [name, fight] as const)));
        const early: string[] = [];
        for (const { name, card } of bosses) {
            const fight = pinOf.get(name);
            const over = fight && ff7BossTold(fight).over;
            for (const story of FF7_STORY_POINTS) {
                const state = noWins(story, fight?.field ?? 0);
                const isOver = fight ? isMet(over, state) : story >= (ON_THE_ROAD[name] ?? Infinity);
                if (isMet(card?.seenWhen, state) && !isOver) early.push(`${name} at ${story}`);
            }
        }
        expect(early).toEqual([]);
    });

    it('has every fight of the Map open as the player comes to it, in its own field', () => {
        const beaten = FF7_BOSS_FIGHTS.filter(fight => {
            const { from, over } = ff7BossTold(fight);
            const reached = [...FF7_STORY_POINTS].find(story => from === undefined || isMet(from, noWins(story, fight.field)));
            return reached === undefined || isMet(over, noWins(reached, fight.field));
        });
        expect(beaten.map(fight => fight.id)).toEqual([]);
    });

    it('ticks each on a finished save, but for those nothing is kept of', () => {
        const done = withStory(1999, 0, everyBit(1280));
        expect(bosses.filter(({ card }) => !isMet(card?.seenWhen, done)).map(b => b.name).sort()).toEqual(Object.keys(NO_TICK).sort());
        expect(bosses.filter(({ name, card }) => name in NO_TICK && card?.seenWhen !== undefined).map(b => b.name)).toEqual([]);
    });

    it('names the last ones at no point of the story, and the one before them once the next field is come to', () => {
        const named = (name: string, field: number) => [...FF7_STORY_POINTS].filter(story => isMet(facts(name)?.namedWhen, noWins(story, field))).length > 0;
        expect(['Bizarro·Sephiroth', 'Safer·Sephiroth', 'Sephiroth'].filter(name => [0, 767, 768, 777].some(field => named(name, field)))).toEqual([]);
        expect([0, 767, 768].map(field => named('Jenova·SYNTHESIS', field))).toEqual([false, false, true]);
    });
});

describe('FF8-19, FF8-24: Final Fantasy VIII ticks no boss the save doesn’t have beaten', () => {
    const everyFoe = Array.from({ length: 144 }, (_, n) => n);
    const { notes } = ff8FoeBook({
        fights: {
            enemiesIn: n => (n < 144 ? [n] : []), laterIn: () => [],
            foe: n => ({ name: `Foe ${n}`, health: [1, 0, 0, 1], isHpHidden: false, draws: [1], mugs: [], drops: [], elements: [], ills: [], isUndead: false, guardians: [] }),
        },
        world: [], fields: [{ field: 131, code: 'bdin1', place: 'Cavern', random: [], scripted: everyFoe }],
    });
    const cardOf = (enemy: number) => notes.actors[`foe_${enemy}`];
    const at = (story: number, marks: readonly number[], inventory: readonly string[] = []): GameState => ({
        phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'field-1', position: null, objectives: {}, flags: {}, inventory: [...inventory], counters: { story }, flagSets: { marks: [...marks] },
    });
    const NOTHING = Array.from({ length: 1024 }, () => 0);

    /* the fight's own script moves the story on, and the step goes on after it (`guide.disc.test.ts` holds both to the disc) */
    const WON_IN_ITS_STEP: Readonly<Record<string, number>> = { base_gate: 480, fh_gate: 650 };

    it('ticks none on the story’s count alone before the step it is fought in is over', () => {
        /* every number the story is told by, and the one before each */
        const counts = [...new Set([...FF8_STEPS.map(s => s.until), ...FF8_BOSSES.map(b => b.since)])].flatMap(count => [count - 1, count]).sort((a, b) => a - b);
        const early = FF8_BOSSES.flatMap(boss => {
            /* the fight of a place the story sends the player to ends that step; of any other it comes after the step before */
            const own = WON_IN_ITS_STEP[boss.id] ?? FF8_STEPS.find(s => s.place === boss.field && s.until > boss.since && s.fight !== undefined)?.until ?? boss.since + 1;
            return ff8In(boss).flatMap(enemy => {
                const isInAnother = (count: number) => FF8_BOSSES.some(b => b !== boss && ff8In(b).includes(enemy) && isMet(b.beaten, at(count, NOTHING)));
                const count = counts.find(c => c < own && isMet(cardOf(enemy)?.seenWhen, at(c, NOTHING)) && !isInAnother(c));
                return count === undefined ? [] : [`${boss.id} ${enemy} at ${count}, and its step ends at ${own}`];
            });
        });
        expect(early).toEqual([]);
    });

    it('ticks everybody of each fight on a finished save, but for the machine that can be left behind and the last', () => {
        /* of two the bit that they fell counts only with the other bit gone */
        const marks = NOTHING.map((_, i) => (i === 372 ? 0xff & ~0x50 : 0xff));
        const done = at(5000, marks, Array.from({ length: 16 }, (_, i) => `guardian_${i}`));
        const open = FF8_BOSSES.filter(b => ff8In(b).some(enemy => !isMet(cardOf(enemy)?.seenWhen, done)));
        expect(open.map(b => b.id)).toEqual(['machine', 'ultimecia']);
    });

    it('opens no card from a fight whose names would tell, and lists its people as bosses all the same', () => {
        const told = FF8_BOSSES.filter(b => b.foes.length === 0);
        expect(told.map(b => b.id)).toEqual(['president', 'parade', 'master', 'balamb']);
        for (const boss of told) {
            expect(boss.also?.length, boss.id).toBeGreaterThan(0);
            for (const enemy of ff8In(boss)) expect(cardOf(enemy), `${boss.id} ${enemy}`).toMatchObject({ absentUntilNamed: true, filters: { kind: ['boss'] } });
        }
    });
});

describe('CT-29: Chrono Trigger ticks no boss the save doesn’t have beaten', () => {
    const kinds = Array.from({ length: 251 }, (_, kind) => ({ kind, name: `Foe ${kind}`, hp: 1, level: 1, elements: [4, 4, 4, 4] }));
    /* every room loads everybody: who is listed where is another test's */
    const everybody = Uint8Array.from([1, ...Array.from({ length: 16 }, () => [32, 0]).flat(), ...kinds.flatMap(({ kind }) => [0x83, kind, 0]), 0]);
    const { actors } = ctEnemyNotes(kinds, () => everybody);
    const at = (storyline: number, flags: readonly number[]): GameState => ({
        phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'leenes-bell', position: null, objectives: {}, flags: {}, inventory: [], counters: { storyline }, flagSets: { [CT_SCRIPT_FLAGS_SET]: [...flags] },
    });
    const bosses = [...CT_BOSS_KINDS, ...CT_BOSSES_WITHOUT_BAR, ...CT_OTHER_BOSSES];
    const LAVOS = 0xec;

    it('ticks each at its own record and nowhere else, with no flag set and at every step of the story', () => {
        const none = Array.from({ length: 512 }, () => 0);
        for (let storyline = 0; storyline < 256; storyline++) for (const [kind, record] of CT_FOE_RECORDS) {
            const state = at(storyline, none);
            expect(isMet(actors[ctFoeKey(kind)]?.seenWhen, state), `${kind} at ${storyline}`).toBe(isMet(record, state));
        }
    });

    it('ticks each on a finished save but the last, and says of none that it is to come', () => {
        const done = at(255, everyBit(512));
        expect(bosses.filter(kind => !isMet(actors[ctFoeKey(kind)]?.seenWhen, done))).toEqual([LAVOS]);
        expect(Object.values(actors).filter(card => (card.seenWhen === undefined) === (card.absentUntilNamed === true))).toEqual([]);
        expect(CT_FOE_PLACES.length).toBeGreaterThan(20);
    });
});
