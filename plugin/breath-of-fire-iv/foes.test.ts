import { ActorNotesFileSchema, evaluate, guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { BOF4_PARTS } from './addresses.js';
import { buildBof4Part } from './assets.js';
import { Bof4Disc } from './disc.js';
import { readEmiSome } from './emi.js';
import { discOf, fightBytes, mapBytes, programBytes, type MadeUpFoe, type MadeUpLists } from './files.fixtures.js';
import { bof4FoeNotes, BOF4_BOSSES, BOF4_BOSSES_LEFT_OUT, BOF4_FOES_ASSET, BOF4_MANY_PLACES, BOF4_NOT_KNOWN, BOF4_KINDS_SET } from './foe-notes.js';
import { bof4FightsOf, BOF4_FIGHTS, bof4Harms, BOF4_FIGHT_PART, type BOF4_HARMS, readBof4Fight, type Bof4Foe } from './foes.js';
import { bof4Pack } from './pack.js';
import { BOF4_MENUS_ID, BOF4_PLACES } from './places.js';
import { Bof4Program } from './program.js';
import { BOF4_STEPS } from './story.js';

const moth: MadeUpFoe = { name: 'Moth', kind: 9, hp: 68, zenny: 12, experience: 20, drops: [[0, 1, 5], [1, 1, 2]], takes: { Fire: 1 } };
const fight = (foes: readonly MadeUpFoe[]): Bof4Foe[] => {
    const file = fightBytes(foes);
    const [part] = readEmiSome('made up', (sector, bytes) => file.subarray(sector * 0x800, sector * 0x800 + bytes), ({ to }) => to === BOF4_FIGHT_PART);
    guardNotNull(part, 'no such part');
    return readBof4Fight(part.bytes);
};
const foe = (of: MadeUpFoe): Bof4Foe => {
    const [first] = fight([of]);
    guardNotNull(first, 'nobody there');
    return first;
};

describe('BOF4-24: what the disc says of an enemy', () => {
    it('is its name, its health, what it pays and what it leaves, by its number in the game’s own list', () => {
        expect(fight([moth])).toEqual([{ kind: 9, name: 'Moth', hp: 68, zenny: 12, experience: 20, look: null, drops: [{ list: 0, item: 1, of256: 64 }, { list: 1, item: 1, of256: 4 }], takes: [2, 2, 2, 2, 1, 2, 2, 2, 5, 2, 2, 2] }]);
        /* a name may fill all its letters; the number is one byte; what is never left isn't told */
        expect(foe({ name: 'Mothmoth', kind: 0x109, hp: 70_000, drops: [[0, 1, 0]] })).toMatchObject({ name: 'Mothmoth', kind: 9, hp: 70_000, drops: [] });
    });

    it('is told of everybody in the fight’s file, those who join later too, and of nobody more', () => {
        const other = { ...moth, name: 'Mole', kind: 10 };
        expect(fight([moth, other]).map(f => f.name)).toEqual(['Moth', 'Mole']);
        expect(fight([{ ...moth, name: '' }, other]).map(f => f.name)).toEqual(['Mole']);
        expect(fight([])).toEqual([]);
    });

    /* by bof4-notes: what each number does to a blow, to one of an element, to one that is holy, and to what works by chance */
    it.each<[(typeof BOF4_HARMS)[number], number, string | null]>([
        ['Blades', 0, 'weakTo'], ['Blades', 1, 'weakTo'], ['Blades', 2, null], ['Blades', 3, 'resists'], ['Blades', 5, 'resists'], ['Blades', 6, 'immuneTo'], ['Breath', 7, 'immuneTo'],
        ['Fire', 1, 'weakTo'], ['Fire', 2, null], ['Water', 3, 'resists'], ['Wind', 6, 'immuneTo'], ['Earth', 7, 'absorbs'],
        ['Holy', 0, 'weakTo'], ['Holy', 3, 'weakTo'], ['Holy', 4, null], ['Holy', 5, null], ['Holy', 6, 'resists'], ['Holy', 7, 'immuneTo'],
        ['Mind', 0, null], ['Status', 4, null], ['Death', 7, 'immuneTo'],
    ])('%s at %i is %s', (harm, level, told) => {
        const none = { weakTo: [], resists: [], immuneTo: [], absorbs: [] };
        expect(bof4Harms(foe({ ...moth, takes: { [harm]: level } }))).toEqual(told === null ? none : { ...none, [told]: [harm] });
    });
});

describe('BOF4-24: which fights a map has', () => {
    const fightsIn = (lists: MadeUpLists): number[] => bof4FightsOf(new Bof4Program('made up', programBytes([], lists), BOF4_PARTS.program), BOF4_PARTS.program);
    it('are those its floors name, until a list makes no sense', () => {
        expect(fightsIn({ fights: [[[4, 6], [7, 2]], [[4, 8]]] })).toEqual([4, 7]);
        expect(fightsIn({})).toEqual([]);
        expect([fightsIn({ fights: [[[4, 9]]] }), fightsIn({ fights: [[[200, 8]]] }), fightsIn({ fights: [[[4, 0], [5, 8]]] })]).toEqual([[], [], []]);
    });
});

const stateWith = (kinds: readonly number[], marks: readonly (readonly [number, number])[] = []): GameState => {
    const sets = { [BOF4_KINDS_SET]: new Array<number>(32).fill(0), marks: new Array<number>(0x33 * 4).fill(0) };
    for (const kind of kinds) sets[BOF4_KINDS_SET][kind >> 3] = (sets[BOF4_KINDS_SET][kind >> 3] ?? 0) | (1 << (kind & 7));
    for (const [part, bit] of marks) sets.marks[part * 4 + (bit >> 3)] = (sets.marks[part * 4 + (bit >> 3)] ?? 0) | (1 << (bit & 7));
    return { phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'sarai', position: null, objectives: {}, inventory: [], flags: {}, counters: {}, flagSets: sets };
};

/* in the order the story comes to them; those of no place it goes to are last, the weakest first. The first of a name doesn't tell that there is another */
const ORDER = ['Moth', 'Warden', 'Mole', 'Newt', 'Moth, 200 HP'];

describe('BOF4-24: the list of enemies', () => {
    const thing = (list: number, item: number): string | null => (item === 1 ? `thing ${list}` : null);
    const [WARDEN, ANGLER, GUARD, DREAM] = [3, 31, 9, 5];
    const notes = bof4FoeNotes([
        { foes: [foe(moth)], at: ['E008', 'D000', 'D020'] },
        { foes: [foe({ ...moth, kind: 10, hp: 200 })], at: ['E008'] },
        { foes: [foe({ name: 'Mole', kind: 11, hp: 80 })], at: ['D053', 'D132'] },
        { foes: [foe({ name: 'Newt', kind: 12, hp: 80 })], at: ['D053'] },
        { foes: [foe({ name: '???', kind: 13, hp: 80 }), foe({ name: 'Wall', kind: 14, hp: 1_000_000 }), foe({ name: 'Dummy', kind: 15, hp: 10 })], at: ['D000'] },
    ], [{ file: WARDEN, foes: [foe({ name: 'Warden', kind: 9, hp: 500, takes: { Water: 0 } })] }], thing);
    const { actors } = ActorNotesFileSchema.parse(notes);

    it('has each once, two of a name by their health, and leaves out who has no name and who can’t be beaten', () => {
        expect(Object.values(actors).map(a => a.name)).toEqual(ORDER);
        expect(actors['moth-68']).toMatchObject({ hp: 68, weakTo: ['Fire'], stats: [{ label: 'Zenny', value: '12' }, { label: 'Experience', value: '20' }], filters: { weak: ['fire'] } });
        expect(actors['moth-68']?.drops).toEqual([{ item: 'thing 0', chance: 0.25, itemId: 'item_1' }, { item: 'thing 1', chance: 4 / 256, itemId: 'weapon_1' }]);
        expect(actors['warden-500']).toMatchObject({ weakTo: ['Water'], filters: { weak: ['water'], kind: ['boss'] } });
    });

    const name = (id: string) => BOF4_PLACES.find(p => p.id === id)?.name;
    it('says one place, the first the story goes to or passes', () => {
        expect(actors['moth-68']?.where).toEqual([`${name('cliff')}, and elsewhere`]);
        expect(actors['moth-200']?.where).toEqual(['On the road']);
        expect(actors['newt-80']?.where).toEqual([name('en-jhou')]);
        /* the flats beside Pabpab come before the ruins, though no step sends one to either */
        expect(actors['mole-80']?.where).toEqual([`${name('near-pabpab')}, and elsewhere`]);
        expect(actors['warden-500']?.where).toEqual([name('near-tomb-first')]);
    });

    const whereOf = (at: readonly string[]) => bof4FoeNotes([{ foes: [foe(moth)], at }], [], thing).actors['moth-68']?.where;
    it.each([
        ['a tower the story opens at its second visit', ['D106', 'D171'], `${name('fane')}, and elsewhere`],
        ['the same place at its first', ['D015', 'D171'], `${name('astana')}, and elsewhere`],
        ['two maps of one place', ['D015', 'D106'], name('astana')],
        ['a place that shows on the World Map long before its maps open', ['D030', 'D147'], `${name('sonne')}, and elsewhere`],
        ['a place on the way, and the next one', ['D145', 'E048'], `${name('near-lyp')}, and elsewhere`],
        ['a place nobody knows the turn of, alone', ['D118'], name('near-mt-yogy')],
        ['one of those among others', ['D118', 'D000'], BOF4_MANY_PLACES],
        ['no map at all', [], BOF4_NOT_KNOWN],
    ])('of %s says what is sure', (_, at, told) => { expect(whereOf(at)).toEqual([told]); });

    it('has the same one of two fights once, named by either’s mark', () => {
        const twice = bof4FoeNotes([{ foes: [foe(moth)], at: ['D000'] }, { foes: [foe({ ...moth, kind: 40 })], at: ['D020'] }], [], thing).actors;
        expect(Object.keys(twice)).toEqual(['moth-68']);
        const when = twice['moth-68']?.seenWhen;
        guardNotNull(when, 'no mark');
        expect([[], [9], [40]].map(kinds => evaluate(when, stateWith(kinds)))).toEqual(['unmet', 'met', 'met']);
        /* on the title nothing is read */
        const { flagSets: _, ...title } = stateWith([]);
        expect(evaluate(when, { ...title, locationId: BOF4_MENUS_ID })).toBe('unmet');
    });

    it('names one once the game has its mark, and one of the story’s once that step is over', () => {
        const seen = (id: string, state: GameState) => { const when = actors[id]?.seenWhen; return when && evaluate(when, state); };
        expect([seen('moth-68', stateWith([])), seen('moth-68', stateWith([10])), seen('moth-68', stateWith([9]))]).toEqual(['unmet', 'unmet', 'met']);
        const mark = BOF4_STEPS.find(s => s.id === 'step_burning')?.mark;
        guardNotNull(mark, 'the step has no mark');
        /* the same number as one met by chance says nothing of it */
        expect([seen('warden-500', stateWith([9])), seen('warden-500', stateWith([], [mark]))]).toEqual(['unmet', 'met']);
    });

    it('names one that can be passed by at its own mark, and says of one whose mark is taken back that nothing is tracked', () => {
        const [angler, guard] = [bof4FoeNotes([], [{ file: ANGLER, foes: [foe(moth)] }], thing).actors['moth-68'], bof4FoeNotes([], [{ file: GUARD, foes: [foe(moth)] }], thing).actors['moth-68']];
        guardNotNull(angler?.seenWhen, 'no mark');
        expect([stateWith([9], BOF4_STEPS.map(s => s.mark)), stateWith([], [[42, 159]])].map(state => angler?.seenWhen && evaluate(angler.seenWhen, state))).toEqual(['unmet', 'met']);
        expect(guard).toMatchObject({ name: 'Moth' });
        expect(guard).not.toHaveProperty('seenWhen');
    });

    it('has a step of the story and a map for each of its fights, each once, and a dream’s is where one falls asleep', () => {
        expect(BOF4_BOSSES.filter(({ over }) => over !== null && 'step' in over && !BOF4_STEPS.some(s => s.id === `step_${over.step}`))).toEqual([]);
        const files = [...BOF4_BOSSES.map(b => b.file), ...Object.keys(BOF4_BOSSES_LEFT_OUT).map(Number)];
        expect(new Set(files).size).toBe(files.length);
        for (const { file } of BOF4_BOSSES) expect(bof4FoeNotes([], [{ file, foes: [foe(moth)] }], thing).actors['moth-68']?.where, `fight ${file}`).not.toEqual([BOF4_NOT_KNOWN]);
        expect(bof4FoeNotes([], [{ file: DREAM, foes: [foe(moth)] }], thing).actors['moth-68']?.where).toEqual([name('wychwood')]);
    });

    it('is built from the disc, and is what the pack asks for', () => {
        const empty = mapBytes([], []);
        const maps = Object.fromEntries(BOF4_PLACES.flatMap(p => p.files).map(file => [file, empty]));
        maps.S001 = mapBytes([], [], { fights: [[[4, 8]]] });
        const fights = { ...Object.fromEntries(Array.from({ length: BOF4_FIGHTS }, (_, n) => [`AREAB${String(n).padStart(3, '0')}`, fightBytes([])])), AREAB004: fightBytes([moth]), AREAB005: fightBytes([{ name: 'Mole', kind: 3, hp: 5 }]), ...Object.fromEntries(BOF4_BOSSES.map(({ file }) => [`BOSS${String(file).padStart(3, '0')}`, fightBytes([{ name: `Boss ${file}`, kind: 1, hp: file }])])) };
        const [built] = buildBof4Part(BOF4_FOES_ASSET, new Bof4Disc(discOf(maps, fights)));
        guardNotNull(built?.kind === 'notes' ? built : null, 'no list was built');
        const list = ActorNotesFileSchema.parse(JSON.parse(built?.kind === 'notes' ? built.json : ''));
        expect(list.actors['moth-68']).toMatchObject({ where: ['Sarai'], drops: [{ item: 'thing 1' }, { item: 'weapon 1' }] });
        expect(Object.keys(list.actors)).toHaveLength(2 + BOF4_BOSSES.length);
        expect(list.actors['mole-5']?.where).toEqual([BOF4_NOT_KNOWN]);
        expect(bof4Pack.catalogue.actorNotes?.file).toBe(`notes/${built?.kind === 'notes' ? built.id : ''}.json`);
    });
});
