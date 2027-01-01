import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { Ff8Archive } from './archive.js';
import { ff8DiscsOf } from './assets.js';
import { DISCS, openDisc } from './disc.fixtures.js';
import { readFf8Field } from './field-file.js';
import { FF8_BOSSES, FF8_BOSS_FOES, type Ff8Boss } from './bosses.js';
import { ff8ScriptedFights } from './finds.js';
import { ff8SeenIn } from './foe-notes.js';
import { FF8_FOE_TIPS } from './foe-tips.js';
import { FF8_ELEMENTS, FF8_ILLS, ff8FightsOn } from './foes.js';
import { FF8_CARDS, FF8_GUARDIANS, FF8_SPELLS } from './names.js';
import { ff8AskedFirst, ff8LinesThatSet, FF8_NEEDS_BY_GUIDES_ALONE } from './needs.fixtures.js';
import { ff8CanReach, FF8_PUSHES } from './script-ways.js';
import { runFf8ScriptThrough, scanFf8Script, type Ff8Told } from './script-run.js';
import { ff8CountsAfter, POPS } from './story-walk.fixtures.js';
import { OP, readFf8Script, type Ff8Instruction, type Ff8Thing } from './script.js';
import { FF8_SIDE_SECTIONS, FF8_SIDES, type Ff8Mark } from './side-quests.js';
import { FF8_STEPS, FF8_STORY_END, FF8_TOWNS_SHUT } from './steps.js';
import { FF8_WORLD_REDRAWN_AT } from './places.js';
import { Ff8WorldFiles } from './world-files.js';
import { readFf8Text } from './text.js';
import { FF8_WAYS, readFf8WayFields } from './world-ways.js';

/* The guide against what the scripts of a player's own four discs do. */
const SWEEP_MS = 900_000;
const STORY = 256;
const isSetTo = ({ op, value, stack }: Ff8Told, variable: number, is: (put: number | null) => boolean): boolean => POPS.includes(op) && value === variable && is(stack.at(-1) ?? null);

describe.skipIf(DISCS.length < 4)('Final Fantasy VIII’s guide, on the four discs', () => {
    const discs = DISCS.map(({ number, path }) => ({ number, disc: openDisc(path) })).map(({ number, disc }) => ({ number, disc, archive: new Ff8Archive(disc) }));
    const told = new Map<number, Ff8Told[][]>();
    const discsWith = (field: number): number[] => discs.filter(d => d.archive.fields.has(field)).map(d => d.number);
    const toldIn = (field: number): Ff8Told[] => scriptsIn(field).flat();
    const scriptsIn = (field: number): Ff8Told[][] => {
        const known = told.get(field);
        if (known) return known;
        const archive = discs.find(d => d.archive.fields.has(field))?.archive;
        const files = archive?.fields.get(field);
        const list = archive && files ? readFf8Script(readFf8Field(archive.unpack(files.data)).script).flatMap(t => t.scripts.map(scanFf8Script)) : [];
        told.set(field, list);
        return list;
    };

    const codeIn = (field: number): Ff8Instruction[][] => {
        const archive = discs.find(d => d.archive.fields.has(field))?.archive;
        const files = archive?.fields.get(field);
        return archive && files ? readFf8Script(readFf8Field(archive.unpack(files.data)).script).flatMap(t => t.scripts.map(s => [...s])) : [];
    };

    it('FF8-15: a step is over at a count some script sets', { timeout: SWEEP_MS }, () => {
        const counts = new Set([...ff8DiscsOf(discs.map(d => d.disc)).fields.keys()].flatMap(field => toldIn(field).flatMap(t => (isSetTo(t, STORY, () => true) ? [t.stack.at(-1)] : []))));
        expect(counts.size).toBeGreaterThan(FF8_STEPS.length);
        expect(FF8_STEPS.filter(s => s.until !== FF8_STORY_END && !counts.has(s.until)).map(s => s.id)).toEqual([]);
    });

    it('FF8-09: the World Map is drawn anew where a script changes its ground beside that count of the story', { timeout: SWEEP_MS }, () => {
        /* the field that does it, and the variable for which ground it is */
        const [CHANGED_IN, GROUND] = [[776, 258, 549], 266];
        FF8_WORLD_REDRAWN_AT.forEach((count, i) => {
            const script = toldIn(CHANGED_IN[i] ?? -1);
            expect(script.some(t => isSetTo(t, GROUND, put => put === i + 1)), `${count}`).toBe(true);
            expect(script.some(t => isSetTo(t, STORY, put => put === count)), `${count}`).toBe(true);
        });
    });

    const thingsIn = (field: number): Ff8Thing[] => {
        const archive = discs.find(d => d.archive.fields.has(field))?.archive;
        const files = archive?.fields.get(field);
        return archive && files ? readFf8Script(readFf8Field(archive.unpack(files.data)).script) : [];
    };
    type Bit = Pick<Ff8Mark, 'variable' | 'bit'>;
    /** Every line of a field that sets a bit. */
    const settersOf = (field: number, { variable, bit }: Bit): { code: readonly Ff8Instruction[]; line: number }[] => codeIn(field).flatMap(code => ff8LinesThatSet(code, variable, bit).map(line => ({ code, line })));
    /** What the disc asks before it gives a bit. What is only said first in the same place is followed back to what that asks. */
    const askedFor = (field: number, own: Bit, story: number, been: readonly string[] = []): string[] => {
        const ways = settersOf(field, own).filter(({ code, line }) => ff8CanReach(code, line, new Map([[STORY, story]]))).map(({ code, line }) =>
            ff8AskedFirst(code, line, story, own).flatMap(asks => {
                const [variable = -1, bit = 0] = asks.split(' & ').map(Number);
                if (been.includes(asks)) return [];
                return bit === 0 || settersOf(field, { variable, bit }).length === 0 ? [asks] : askedFor(field, { variable, bit }, story, [...been, asks]);
            }));
        /* asked only if every way to it asks */
        return [...new Set(ways[0]?.filter(asks => ways.every(way => way.includes(asks))))].sort();
    };
    const asking = FF8_SIDES.filter(s => s.needs !== undefined);
    /** What somebody of the club asks for that isn't a member's own mark, where the disc gives it, and our word for it. */
    const WON = 477;
    const ELSEWHERE: Readonly<Record<string, { field: number; bit: Bit; says: RegExp }>> = {
        '460 & 1': { field: 251, bit: { variable: 460, bit: 1 }, says: /the Battle Meter/ }, '475 & 2': { field: 179, bit: { variable: 475, bit: 2 }, says: /a game asked of Dr\. Kadowaki/ },
    };
    const MEMBERS = /Jack|Joker|Club\b|Diamonds|Spade|Heart|King/g;

    it('FF8-38: what each of the card club asks for first is what its own script asks, and no more', { timeout: SWEEP_MS }, () => {
        const club = FF8_SIDES.filter(s => s.id.startsWith('club_') && s.id !== 'club_first_cards');
        const memberOf = (bit: number): string => { const id = club.find(s => s.marks?.some(m => m.variable === WON && m.bit === bit))?.id; guardNotNull(id, `nobody of the club sets ${bit}`); return id.replace('club_', ''); };
        const seen = club.map(({ id, needs = '', marks = [], from }) => {
            const [own] = marks;
            guardNotNull(own, id);
            const first = askedFor(own.field, own, from);
            /* and what is given elsewhere may itself be given only to some */
            const all = [...new Set(first.flatMap(asks => { const given = ELSEWHERE[asks]; return given === undefined ? [asks] : [asks, ...askedFor(given.field, given.bit, from)]; }))];
            const members = all.flatMap(asks => { const bit = Number(/^477 & (\d+)$/.exec(asks)?.[1] ?? 0); return bit === 0 ? [] : [memberOf(bit)]; });
            expect([...needs.matchAll(MEMBERS)].map(([name]) => name.toLowerCase().replace(/s$/, '')), `${id}: ${needs}`).toEqual(members);
            expect(/Any member/.test(needs), id).toBe(all.includes(`${WON}`));
            for (const [asks, { field, bit, says }] of Object.entries(ELSEWHERE)) {
                expect(says.test(needs), `${id}: ${asks}`).toBe(all.includes(asks));
                expect(settersOf(field, bit).length, `field ${field}`).toBeGreaterThan(0);
            }
            return [id, ...all];
        });
        expect(seen).toEqual([
            ['club_jack', '478'], ['club_joker', '460 & 1', '477'], ['club_club', '477 & 1'], ['club_diamond', '477 & 2'], ['club_spade', '477 & 16'], ['club_heart', '477 & 4'], ['club_king', '475 & 2', '477 & 4'],
        ]);
    });

    it('FF8-38: a side quest whose script asks for something first says so, and the rest that say so are listed', { timeout: SWEEP_MS }, () => {
        /* the quest's own count, begun by whoever asks for it: nothing to have beforehand */
        const ITS_OWN = ['forest_beginners', 'forest_basics', 'forest_roaming', 'forest_solitude', 'forest_fun', 'forest_enclosed', 'shumi_statue'];
        const asked = FF8_SIDES.filter(({ marks = [], from, needsAll }) => { const all = marks.map(m => askedFor(m.field, m, from).length > 0); return all.length > 0 && (needsAll ? all.some(Boolean) : all.every(Boolean)); }).map(s => s.id);
        expect(asked.filter(id => !asking.some(s => s.id === id))).toEqual(ITS_OWN);
        const [first] = discs;
        const fights = first && ff8FightsOn(first.archive);
        guardNotNull(fights, 'no disc');
        /* to be drawn from whoever is fought there, by the enemies' own tables */
        const drawn = FF8_SIDES.filter(({ boss, reward = '' }) => {
            const fight = FF8_BOSSES.find(b => b.id === boss?.id)?.fight;
            const inField = boss === undefined || fight === undefined ? [] : ff8ScriptedFights(toldIn(boss.field)).flatMap(f => [...fights.enemiesIn(f), ...fights.laterIn(f)]);
            const guardian = FF8_GUARDIANS.findIndex(name => name === reward);
            return inField.some(enemy => fights.foe(enemy)?.guardians.includes(guardian));
        });
        const isDrawn = (id: string): boolean => drawn.some(s => s.id === id);
        expect(asking.filter(s => s.needs === 'Somebody with the Draw command').map(s => s.id)).toEqual(drawn.map(s => s.id));
        /* the castle's are in the test of its doors */
        const BY_ITS_DOOR = ['krysta', 'gargantua', 'catoblepas'];
        expect(asking.filter(({ id }) => !asked.includes(id) && !isDrawn(id) && !BY_ITS_DOOR.includes(id)).map(s => s.id)).toEqual(FF8_NEEDS_BY_GUIDES_ALONE);
    });

    it('FF8-38: what the headmaster gives is told while he can still be asked, and what needs it later says that it is too late', { timeout: SWEEP_MS }, () => {
        const [OFFICE, LANDING, LIFT, DOORS, HALL_AFTER, HALL, METER, LAMP] = [251, 249, 172, 163, 167, 176, { variable: 460, bit: 1 }, { variable: 450, bit: 1 }];
        const [RESULTS, AGAIN, FIRST_TRAIN, BACK_HOME, MOVES] = [145, 196, 216, 490, 556];
        /* the lift keeps which ride it gives in the field's own first variable, which begins at 0 */
        const at = (count: number): Map<number, number> => new Map([[STORY, count], [1024, 0]]);
        /** Whether a script of the field leads to another at this count. */
        const leads = (field: number, to: number, count: number): boolean => codeIn(field).some(code => code.some(({ op }, i) => (op === OP.mapJump3 || op === OP.mapJump0) && code.slice(Math.max(0, i - 7), i).some(c => c.op === OP.push && c.value === to) && ff8CanReach(code, i, at(count))));
        /** Whether a script of the field takes the story on by itself when somebody comes in. */
        const goesOn = (field: number, count: number): boolean => thingsIn(field).filter(t => t.kind === 'other').some(t => t.scripts[1]?.some(({ op, value }, i) => POPS.includes(op) && value === STORY && ff8CanReach(t.scripts[1] ?? [], i, at(count))));
        /* on the second disc the front doors open into another hall, whose scene one walks into before the lift */
        const isStopped = (count: number): boolean => leads(DOORS, HALL_AFTER, count) && goesOn(HALL, count);
        const can = (bit: Bit, count: number): boolean => settersOf(OFFICE, bit).some(({ code, line }) => ff8CanReach(code, line, at(count))) && leads(LANDING, OFFICE, count) && leads(LIFT, LANDING, count) && !goesOn(LANDING, count) && !isStopped(count);
        const side = (id: string) => { const found = FF8_SIDES.find(s => s.id === id); guardNotNull(found, `no ${id}`); return found; };
        const meter = side('battle_meter');
        /* the evening of the results, which a step tells, and the morning of the first job */
        const counts = Array.from({ length: FIRST_TRAIN }, (_, count) => count).filter(count => can(METER, count));
        expect(counts).toEqual([RESULTS, ...Array.from({ length: FIRST_TRAIN - AGAIN }, (_, i) => AGAIN + i)]);
        expect([meter.from, meter.lostFrom]).toEqual([AGAIN, FIRST_TRAIN]);
        expect(FF8_STEPS.find(s => s.until > RESULTS)?.text).toMatch(/Battle Meter/);
        /* back at the Garden, no count that a script sets lets anybody up to him while he still gives it; then the office is shut */
        const everyField = [...ff8DiscsOf(discs.map(d => d.disc)).fields.keys()];
        const set = [...new Set(everyField.flatMap(field => toldIn(field).flatMap(t => (isSetTo(t, STORY, put => put !== null && put >= BACK_HOME && put < MOVES) ? [t.stack.at(-1) ?? 0] : []))))].sort((a, b) => a - b);
        expect(set.length).toBeGreaterThan(10);
        /* from 525 on they are far below, and the lift up comes after */
        expect(set.filter(count => count < 525 && (can(METER, count) || can(LAMP, count)))).toEqual([]);
        expect(leads(LANDING, OFFICE, MOVES)).toBe(false);
        expect(everyField.filter(field => settersOf(field, METER).length > 0)).toEqual([OFFICE]);
        expect(side('club_joker').needs).toMatch(/Battle Meter, had only before your first ride on a train/);
        expect(side('diablos').needs).toMatch(/lamp, had only before your first ride on a train/);
        /* a game with him counts for nothing without it */
        const wins = settersOf(217, { variable: 460, bit: 4 });
        expect(wins.map(({ code, line }) => [0, 1].map(held => ff8CanReach(code, line, new Map([[STORY, 600], [460, held]]))))).toEqual([[false, true]]);
    });

    it('FF8-38: what is found only in a dream or on the moon is told as over, where it is asked for later', () => {
        /* the first key's caves are on the first disc alone, and the door is on the last two */
        expect(settersOf(354, { variable: 537, bit: 1 })).not.toHaveLength(0);
        expect([354, 395].map(discsWith)).toEqual([[1], [3, 4]]);
        const say = (id: string): string => { const s = FF8_SIDES.find(one => one.id === id); guardNotNull(s, `no ${id}`); return `${s.needs ?? ''} ${s.detail ?? ''}`; };
        expect(say('combat_5')).toMatch(/only in the dream.*disc 1.*Esthar’s book shop/);
        expect([861, 862].map(discsWith)).toEqual([[3], [3]]);
        expect(say('card_doomtrain')).toMatch(/Alexander Card, won only in Lunar Base/);
        expect(say('card_alexander')).toMatch(/Nobody comes back here later/);
    });

    it('FF8-38: the four chests open when they are touched as their hint says, by their own scripts', () => {
        const [ROOM, CHESTS, OPEN, SOLVED] = [587, 333, 15, { variable: 375, bit: 16 }];
        const chests = thingsIn(ROOM).filter(t => t.kind === 'line');
        expect(chests).toHaveLength(4);
        /* how they stand as the castle is entered */
        const [start] = codeIn(596).flatMap(code => code.flatMap(({ op, value }, i) => (POPS.includes(op) && value === CHESTS ? [code[i - 1]?.value ?? -1] : [])));
        guardNotNull(start, 'nothing says how the chests stand');
        const TOUCHED = 5;
        const touch = (was: number, n: number): number => {
            const chest = chests[n - 1];
            guardNotNull(chest, `no chest ${n}`);
            /* the one thing only the running game knows is the press itself */
            const press = (chest.scripts[TOUCHED] ?? []).map(i => (i.op === OP.pushRegister ? { op: OP.push, value: 1 } : i));
            const { calls, held } = runFf8ScriptThrough(press, new Map([[CHESTS, was]]));
            const asked = calls.filter(c => c.op === OP.ask).flatMap(c => chests.flatMap(t => t.scripts.filter((_, k) => t.first + k === c.stack.at(-1))));
            return asked.reduce((now, code) => runFf8ScriptThrough(code, new Map([[CHESTS, now]])).held.get(CHESTS) ?? now, held.get(CHESTS) ?? was);
        };
        const after = (order: readonly number[]): number => order.reduce(touch, start);
        const [opens] = settersOf(ROOM, SOLVED);
        guardNotNull(opens, 'nothing opens');
        expect(Array.from({ length: 16 }, (_, held) => held).filter(held => ff8CanReach(opens.code, opens.line, new Map([[CHESTS, held]])))).toEqual([OPEN]);
        expect(FF8_SIDES.find(s => s.id === 'catoblepas')?.detail).toMatch(/touch each of the four once/);
        expect([[1, 2, 3, 4], [4, 3, 2, 1], [2, 4, 1, 3]].map(after)).toEqual([OPEN, OPEN, OPEN]);
        /* and with any one left out, or touched twice, they don't */
        expect([[1, 4], [2, 3, 4], [1, 2, 3, 4, 2]].map(after)).not.toContain(OPEN);
    });

    it('FF8-38: what opens the way to three of the last castle’s guardians is what their side quests ask for', () => {
        /* the lamp falls with whoever crosses it, unless the other party stands on sign 8 */
        const [LAMP, STANDS_ON, SIGN] = [577, 370, 8];
        const falls = thingsIn(LAMP).filter(t => t.kind === 'line').flatMap(t => t.scripts.flatMap(code => code.flatMap(({ op }, at) => (op === OP.mapJump0 ? [{ code, at }] : []))));
        expect(falls.length).toBeGreaterThan(0);
        for (const { code, at } of falls) expect([1, SIGN].map(sign => ff8CanReach(code, at, new Map([[STANDS_ON, sign]])))).toEqual([true, false]);
        /* each lock, by the bit it sets as it opens, asks for a key that is given in another place */
        const LOCKS = { catoblepas: { field: 578, opened: { variable: 374, bit: 1 }, key: { variable: 373, bit: 2 }, lies: 595 }, gargantua: { field: 568, opened: { variable: 374, bit: 8 }, key: { variable: 373, bit: 4 }, lies: 561 } };
        for (const [id, { field, opened, key, lies }] of Object.entries(LOCKS)) {
            const ways = settersOf(field, opened);
            expect(ways.length, id).toBeGreaterThan(0);
            for (const { code, line } of ways) expect(ff8AskedFirst(code, line, 4050, opened), id).toEqual([`${key.variable} & ${key.bit}`]);
            expect(settersOf(lies, key).length, id).toBeGreaterThan(0);
        }
        const needs = (id: string): string | undefined => FF8_SIDES.find(s => s.id === id)?.needs;
        expect([needs('krysta'), needs('catoblepas'), needs('gargantua')]).toEqual(['Two parties', 'The key in the courtyard', 'The key on the bridge in the clock tower']);
    });

    it('FF8-38: every guardian of the last castle that the way to its master leads past is a side quest', { timeout: SWEEP_MS }, () => {
        const [HALL, CHAPEL, HAND, CLOCK, MASTER, INSIDE] = [569, 593, 566, 583, 573, 4050];
        const castle = FF8_BOSSES.filter(b => b.since >= 4020 && b.field !== MASTER && b.field !== CHAPEL);
        const shunned = new Set(castle.map(b => b.field));
        const gatesOf = (field: number): number[] => {
            const files = discs.flatMap(d => { const of = d.archive.fields.get(field); return of ? [d.archive.unpack(of.data)] : []; }).at(-1);
            return files ? readFf8Field(files).gateways.map(g => g.toField) : [];
        };
        /* on foot from the hall, through no field where a guardian stands; the chapel is on the way, but nobody is in it until the bell is rung */
        const way = new Set([HALL]);
        for (const field of way) for (const to of gatesOf(field)) if (!shunned.has(to) && to >= 550 && to < 600) way.add(to);
        expect(way.has(HAND)).toBe(true);
        /* the clock's hand carries whoever stands on it, and nothing in the save is asked */
        const rides = codeIn(HAND).flatMap(code => code.flatMap(({ op }, at) => (op === OP.mapJump3 && code.slice(at - 6, at).some(c => c.op === OP.push && c.value === CLOCK) ? [{ code, at }] : [])));
        expect(rides.length).toBeGreaterThan(0);
        for (const { code, at } of rides) expect(ff8AskedFirst(code, at, INSIDE, { variable: -1, bit: 0 })).toEqual([]);
        expect(gatesOf(CLOCK)).toContain(MASTER);
        /* whose marks the places on that way ask after: the one whose body bars the hall */
        const bitsOf = (b: Ff8Boss): Bit[] => [...JSON.stringify(b.beaten ?? {}).matchAll(/"index":(\d+),"mask":(\d+)/g)].map(m => ({ variable: Number(m[1]), bit: Number(m[2]) }));
        const onTheWay = [...way, CLOCK];
        const isAsked = (b: Ff8Boss): boolean => onTheWay.some(field => codeIn(field).some(code => code.some(({ op, value }, at) => FF8_PUSHES.has(op) && code[at + 2]?.op === OP.calculate && code[at + 2]?.value === 12 && bitsOf(b).some(m => m.variable === value && m.bit === code[at + 1]?.value))));
        expect(castle.filter(isAsked).map(b => b.id)).toEqual(['sphinxaur']);
        expect(castle.filter(b => !isAsked(b)).map(b => `${b.id} in ${b.field}`).sort()).toEqual(FF8_SIDES.flatMap(s => (s.boss && s.boss.field !== CHAPEL && s.where.startsWith('The last castle') ? [`${s.boss.id} in ${s.boss.field}`] : [])).sort());
    });

    it('FF8-17: a side quest can be done from the count it is told at until the one it is lost at, by the script that ticks it', { timeout: SWEEP_MS }, () => {
        const shutAt = FF8_SIDES.flatMap(({ id, marks = [], from, lostFrom = FF8_STORY_END }) => {
            if (marks.length === 0) return [];
            const ways = marks.flatMap(m => settersOf(m.field, m));
            /* a script that asks for the count can change only beside one it names */
            const named = ways.flatMap(({ code }) => code.flatMap(({ op, value }, i) => { const next = code[i + 1]; return op === OP.pushWord && value === STORY && next?.op === OP.push ? [next.value, next.value + 1] : []; }));
            return [from, lostFrom - 1, ...named.filter(c => c > from && c < lostFrom)].filter(count => !ways.some(({ code, line }) => ff8CanReach(code, line, new Map([[STORY, count]])))).map(count => `${id} at ${count}`);
        });
        expect(shutAt).toEqual([]);
    });

    it('FF8-17: a side quest ticks by a mark that a script of the field named for it sets', { timeout: SWEEP_MS }, () => {
        const marks = FF8_SIDES.flatMap(({ id, marks: own = [] }) => own.map(m => ({ id, ...m })));
        expect(marks.length).toBeGreaterThan(40);
        const unset = marks.filter(({ variable, bit, field }) => !toldIn(field).some(t => t.marks === 8 * variable + Math.log2(bit) || isSetTo(t, variable, put => put !== null && (put & bit) !== 0)));
        expect(unset.map(m => `${m.id}: ${m.variable} bit ${m.bit} in ${m.field}`)).toEqual([]);
    });

    it('FF8-16, FF8-17: a way in is shut for good when its place is on no fourth disc, and what is behind it is missed', { timeout: SWEEP_MS }, () => {
        const fields = readFf8WayFields(discs[0]?.archive.worldEntrances() ?? new Uint8Array(0));
        const isLast = (way: number): boolean => discsWith(FF8_WAYS.find(w => w.way === way)?.field ?? fields[way] ?? -1).includes(4);
        expect(FF8_WAYS.filter(w => (w.gone === FF8_TOWNS_SHUT) === isLast(w.way)).filter(w => !(w.gone !== undefined && w.gone < FF8_TOWNS_SHUT)).map(w => w.way)).toEqual([]);
        const wrong = FF8_SIDES.filter(({ marks = [], lostFrom }) => marks.length > 0 && marks.every(m => !discsWith(m.field).includes(4)) !== (lostFrom !== undefined));
        expect(wrong.map(s => `${s.id}: ${s.lostFrom}, ${JSON.stringify(s.marks?.map(m => [m.field, discsWith(m.field)]))}`)).toEqual([]);
    });

    it('FF8-23: no script takes the story back over the end of a step once it has put it past', { timeout: SWEEP_MS }, () => {
        const fields = [...ff8DiscsOf(discs.map(d => d.disc)).fields.keys()];
        const putting = fields.flatMap(field => codeIn(field).filter(code => code.some(i => POPS.includes(i.op) && i.value === STORY)).map(code => ({ field, code })));
        expect(putting.length).toBeGreaterThan(300);
        const counts = [0, ...new Set(putting.flatMap(({ code }) => code.flatMap((i, at) => { const put = code[at - 1]; return POPS.includes(i.op) && i.value === STORY && put?.op === OP.push ? [put.value] : []; })))];
        const back = putting.flatMap(({ field, code }) => counts.flatMap(count => ff8CountsAfter(code, STORY, count).map(({ from, to }) => ({ field, from, to }))));
        /* the walk does see one going back: a talk on the ship, inside one step */
        expect(new Set(back.map(({ field, from, to }) => `${field}: ${from} to ${to}`))).toEqual(new Set(['827: 3410 to 3400']));
        expect(back.filter(({ from, to }) => FF8_STEPS.some(s => s.until > to && s.until <= from))).toEqual([]);
    });

    /** Fights whose count is set in the place they lead to. */
    const COUNTED_IN: Readonly<Record<string, number>> = { auditorium: 689, adel: 976, before_last: 597 };
    it('FF8-24: a boss’s mark is in the field whose script begins that fight, and is ticked by what a script there sets', { timeout: SWEEP_MS }, () => {
        const [first] = discs;
        const fights = first && ff8FightsOn(first.archive);
        guardNotNull(fights, 'no disc');
        /* written "it is what it was, and this bit" or "but this bit", or set to it whole */
        const setsOrClears = (field: number, { variable, bit }: { variable: number; bit: number }): boolean =>
            codeIn(field).some(code => code.some(({ op, value }, at) => POPS.includes(op) && value === variable && [code[at - 1], code[at - 2]].some(i => i?.op === OP.push && (i.value === bit || i.value === -1 - bit))));
        const inIt = (fight: number): number[] => [...fights.enemiesIn(fight), ...fights.laterIn(fight)];
        const wrong = FF8_BOSSES.flatMap(({ id, field, fight, foes, beaten }) => {
            const told = toldIn(field);
            const says = JSON.stringify(beaten ?? {});
            const count = Number(/"gte":(\d+)/.exec(says)?.[1] ?? NaN);
            const bits = [...says.matchAll(/"index":(\d+),"mask":(\d+)/g)].map(m => ({ variable: Number(m[1]), bit: Number(m[2]) }));
            return [
                ...(ff8ScriptedFights(told).includes(fight) ? [] : [`${id}: no fight ${fight} in ${field}`]),
                ...foes.filter(f => !inIt(fight).includes(f) && !told.some(t => ff8ScriptedFights([t]).some(other => inIt(other).includes(f)))).map(f => `${id}: enemy ${f} isn't in it`),
                ...(Number.isNaN(count) || toldIn(COUNTED_IN[id] ?? field).some(t => isSetTo(t, STORY, put => put === count)) ? [] : [`${id}: ${count} isn't set in ${field}`]),
                /* the painting that lets one of them out is in another room */
                ...bits.filter(b => b.variable !== 375 && !setsOrClears(field, b)).map(b => `${id}: ${b.variable} bit ${b.bit} isn't set in ${field}`),
            ];
        });
        expect(wrong).toEqual([]);
    });

    it('FF8-25: what a tip says of an enemy is what its own table on the disc says', () => {
        const [first] = discs;
        const fights = first && ff8FightsOn(first.archive);
        guardNotNull(fights, 'no disc');
        const everybody = new Set(ff8DiscsOf(discs.map(d => d.disc)).everyEnemy());
        expect(FF8_FOE_TIPS.filter(t => fights.foe(t.enemy)?.name !== t.name).map(t => `${t.enemy} isn't ${t.name}`)).toEqual([]);
        expect([...everybody].filter(e => !FF8_FOE_TIPS.some(t => t.enemy === e)).map(e => `${e} ${fights.foe(e)?.name}: no tip`)).toEqual([]);
        const wrong = FF8_FOE_TIPS.flatMap(({ enemy, name, tip }) => {
            const foe = fights.foe(enemy);
            guardNotNull(foe, name);
            const harm = (element: string): number => foe.elements[FF8_ELEMENTS.findIndex(e => e.toLowerCase() === element.toLowerCase())] ?? NaN;
            const takes = (ill: string): boolean => (foe.ills[FF8_ILLS.findIndex(i => i === ill)] ?? NaN) <= 60;
            const [WORD, ALL] = ['(fire|ice|thunder|earth|poison|wind|water|holy)', '(?:,| or| and)?'];
            const said = (pattern: string): string[] => [...tip.matchAll(new RegExp(pattern, 'gi'))].flatMap(m => m.slice(1).flatMap(w => (w ? [w] : [])));
            const three = `${WORD}${ALL} ?${WORD}?${ALL} ?${WORD}?(?: magic)?`;
            const check = (words: readonly string[], is: (h: number) => boolean, what: string): string[] => words.filter(w => !is(harm(w))).map(w => `${name} (${enemy}): ${w} ${what}`);
            /* "draw Regen from it", and "has Double, Pain and Holy to draw", which names several */
            const lists = [.../\b(?:have|has) ([^.]*?) to draw/g[Symbol.matchAll](tip)].map(m => m[1] ?? '').join(' ');
            const isSaidToHave = (spell: string): boolean => new RegExp(`[Dd]raw ${spell}\\b`).test(tip) || new RegExp(`\\b${spell}\\b`).test(lists);
            const ills = ([['silenc(?:e|ing) (?:it|him)', 'Silence'], ['blind(?:ing)? (?:it|him)', 'Blind'], ['(?:put it to|be put to) sleep', 'Sleep']] as const).filter(([words, ill]) => new RegExp(words, 'i').test(tip) && !takes(ill));
            return [
                ...check([...said(`${three} (?:still )?(?:hurts?|ends|breaks|works)`), ...said(`(?:use|with|and use) ${three}[.:, ]`)].filter(w => !/never use/.test(tip) || w.toLowerCase() !== 'fire'), h => h > 100, 'doesn’t hurt it'),
                ...check(said(`${three} heals?`), h => h < 0, 'doesn’t heal it'),
                ...check(said(`${three} (?:does|do) nothing`), h => h === 0, 'does something'),
                ...ills.map(([, ill]) => `${name} (${enemy}): ${ill} never takes`),
                ...FF8_GUARDIANS.filter(g => new RegExp(`Draw ${g}\\b`).test(tip) && !foe.guardians.includes(FF8_GUARDIANS.indexOf(g))).map(g => `${name} (${enemy}): ${g} can’t be drawn`),
                ...FF8_SPELLS.filter(s => s !== '' && isSaidToHave(s) && !foe.draws.includes(FF8_SPELLS.indexOf(s))).map(s => `${name} (${enemy}): ${s} can’t be drawn`),
                ...(/undead/.test(tip) && !/other half/.test(tip) !== foe.isUndead ? [`${name} (${enemy}): undead or not`] : []),
            ];
        });
        expect(wrong).toEqual([]);
        expect(FF8_FOE_TIPS.filter(t => /ha(?:s|ve) [^.]* to draw/.test(t.tip)).length).toBeGreaterThan(3);
    });

    it('FF8-24: nobody else marked as a boss in a fight is met by chance, but for the eight the README names', { timeout: SWEEP_MS }, () => {
        const [first] = discs;
        guardNotNull(first, 'no first disc');
        const fights = ff8FightsOn(first.archive);
        const byChance = [...ff8DiscsOf(discs.map(d => d.disc)).fieldFights().flatMap(room => room.random), ...new Ff8WorldFiles(first.archive).fights().flatMap(part => part.numbers)];
        const met = new Set(byChance.flatMap(fight => [...fights.enemiesIn(fight), ...fights.laterIn(fight)]));
        expect(met.size).toBeGreaterThan(50);
        expect([...FF8_BOSS_FOES].filter(enemy => met.has(enemy)).map(enemy => fights.foe(enemy)?.name).sort()).toEqual(['Anacondaur', 'Elite Soldier', 'GIM52A', 'Granaldo', 'Oilboyle', 'Raldo', 'Ruby Dragon', 'Vysage']);
        expect(FF8_BOSSES.flatMap(b => b.also ?? []).filter(enemy => met.has(enemy))).toEqual([]);
    });

    it('FF8-19: an enemy of a set fight is named no sooner than the count its own script sets after it, but for a boss with a mark on the Map', { timeout: SWEEP_MS }, () => {
        const rooms = ff8DiscsOf(discs.map(d => d.disc)).fieldFights();
        const seen = ff8SeenIn(rooms);
        const fought = rooms.flatMap(room => scriptsIn(room.field).flatMap(script => {
            const at = script.findIndex(t => ff8ScriptedFights([t]).length > 0);
            const counts = script.slice(at + 1).filter(t => isSetTo(t, STORY, put => put !== null)).map(t => t.stack.at(-1) ?? 0);
            return at < 0 || counts.length === 0 ? [] : ff8ScriptedFights(script).map(fight => ({ fight, room, over: Math.min(...counts) }));
        }));
        expect(fought.length).toBeGreaterThan(15);
        const isMarked = (fight: number): boolean => FF8_BOSSES.some(b => b.fight === fight && b.foes.length > 0);
        expect(fought.filter(({ fight, room, over }) => !isMarked(fight) && seen(room, fight) < over).map(({ fight, room, over }) => `fight ${fight} in ${room.field}: named at ${seen(room, fight)}, over at ${over}`)).toEqual([]);
    });

    it('FF8-15, FF8-17: what is said to hurt an enemy, to heal it or to do nothing is what its own table says', () => {
        const [HURTS, HEALS, NOTHING] = [(h: number) => h > 100, (h: number) => h < 0, (h: number) => h === 0];
        const SAID: Readonly<Record<string, readonly (readonly [element: (typeof FF8_ELEMENTS)[number], foe: string, is: (harm: number) => boolean])[]>> = {
            step_cavern: [['Ice', 'Ifrit', HURTS], ['Fire', 'Ifrit', HEALS]], step_dollet_hill: [['Ice', 'Anacondaur', HURTS]], step_dollet_run: [['Thunder', 'X-ATM092', HURTS]],
            step_prison_top: [['Thunder', 'GIM52A', HURTS]], step_base_blow: [['Thunder', 'BGH251F2', HURTS]], step_md_level: [['Fire', 'Oilboyle', HURTS]], step_fh_soldiers: [['Thunder', 'BGH251F2', HURTS]],
            step_balamb_hotel: [['Wind', 'Fujin', HEALS], ['Thunder', 'Raijin', HEALS]], step_canyon: [['Ice', 'Ruby Dragon', HURTS], ['Holy', 'Ruby Dragon', HURTS]], step_pandora_first: [['Thunder', 'Mobile Type 8', HURTS]],
            diablos: [['Wind', 'Diablos', HURTS]], brothers: [['Earth', 'Minotaur', HEALS]], cactuar: [['Water', 'Jumbo Cactuar', HURTS]],
            bahamut: [['Ice', 'Ruby Dragon', HURTS], ['Holy', 'Ruby Dragon', HURTS], ['Thunder', 'Bahamut', NOTHING], ['Wind', 'Bahamut', NOTHING]],
        };
        const [first] = discs;
        const fights = first && ff8FightsOn(first.archive);
        guardNotNull(fights, 'no disc');
        const foes = Array.from({ length: 144 }, (_, n) => fights.foe(n)).filter(f => f !== null);
        const wrong = Object.entries(SAID).flatMap(([id, rows]) => rows.filter(([element, name, is]) => {
            const them = foes.filter(f => f.name === name);
            return them.length === 0 || !them.every(f => is(f.elements[FF8_ELEMENTS.indexOf(element)] ?? NaN));
        }).map(([element, name]) => `${id}: ${element}, ${name}`));
        expect(wrong).toEqual([]);
        /* and every advice that speaks of an element is in that table, with each it names */
        const advice = [...FF8_STEPS.map(s => ({ id: s.id, words: s.fight?.tip ?? '' })), ...FF8_SIDE_SECTIONS.filter(s => s.section === 'Finding Guardian Forces' || s.section === 'Extra fights').flatMap(s => s.sides.map(({ id, detail = '' }) => ({ id, words: detail })))];
        const spoken = advice.flatMap(({ id, words }) => FF8_ELEMENTS.filter(e => new RegExp(`\\b${e}\\b`, 'i').test(words.replaceAll('Fire Cavern', ''))).map(e => `${id}: ${e}`));
        expect(spoken.sort()).toEqual(Object.entries(SAID).flatMap(([id, rows]) => rows.map(([element]) => `${id}: ${element}`)).sort());
    });

    it('FF8-05: the pillar’s own rooms are the pillar, and the caves the dream was in are the caves', () => {
        const rooms = ff8DiscsOf(discs.map(d => d.disc)).fieldFights().filter(f => f.code.startsWith('eb')).map(({ field, place }) => ({ isEarly: discsWith(field).includes(1), name: place }));
        expect(rooms.length).toBeGreaterThan(50);
        expect(new Set(rooms.filter(r => !r.isEarly).map(r => r.name))).toEqual(new Set(['Lunatic Pandora']));
        expect(new Set(rooms.filter(r => r.isEarly).map(r => r.name))).toEqual(new Set(['Centra- Excavation Site']));
        /* a step that sends the player inside shows a room, not the view of the thing from afar */
        expect(FF8_STEPS.filter(s => s.place === 487).map(s => s.id)).toEqual([]);
    });

    it('FF8-18: calls the cards what the boot program does, in its order', () => {
        const [first] = discs;
        const boot = first?.disc.listDir('').find(f => f.name.startsWith('SLUS_'));
        const program = boot && first ? first.disc.readRange(boot.lba, boot.size) : new Uint8Array(0);
        let at = 0x4f51a;
        const names = FF8_CARDS.map(() => {
            const name = readFf8Text(program, at);
            at = program.indexOf(0, at) + 1;
            return name;
        });
        expect(names).toEqual(FF8_CARDS);
    });
});
