import { ActorNotesFileSchema, guard, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { Ff8Archive } from './archive.js';
import { DISCS, openDisc } from './disc.fixtures.js';
import { FF8_LEVEL, FF8_SAVE } from './addresses.js';
import { readFf8Field, type Ff8Field } from './field-file.js';
import { ff8DiscsOf } from './assets.js';
import { ff8CountsAsked, ff8Finds, type Ff8Finds } from './finds.js';
import { FF8_FIRST_PLACE } from './places.js';
import { FF8_QUEST_MARKS, type Ff8QuestMark } from './quest-marks.js';
import { FF8_SIDES } from './side-quests.js';
import { FF8_STEPS, FF8_TOWNS_SHUT } from './steps.js';
import { FF8_GUARDIAN_WORDS, FF8_ITEM_GUIDE } from './item-guide.js';
import { ff8FightsOn } from './foes.js';
import { FF8_ITEM_WORDS, FF8_NO_ENEMY_HAS, FF8_ONLY_MUGGED } from './item-words.js';
import { FF8_DUEL } from './manual-text.js';
import { FF8_CARDS, FF8_GUARDIANS, FF8_ITEMS, FF8_PEOPLE, FF8_WEAPONS, ff8WeaponsOf } from './names.js';
import { OP, readFf8Script, type Ff8Thing } from './script.js';
import { ff8Opening, runFf8Script, scanFf8Script } from './script-run.js';
import { FF8_ENEMY_NAMES } from './enemy-names.js';
import { readFf8Text } from './text.js';
import { ff8ShopPinId, FF8_SHOP_PINS, ff8ShopWords } from './shops.js';

/* What the item pages say, against a player's own disc. */
const SWEEP_MS = 900_000;
const SECTOR = 2048;
/** What a script puts down for a game of cards: who it is against comes first. */
const CARD_GAME_VALUES = 7;
/** The instructions that take a thing out of its field, hide it, and show it again. */
const [UNUSE, SHOW, HIDE] = [0x1a, 0x60, 0x61];
const PUSHES: readonly number[] = [OP.pushByte, OP.pushWord, OP.pushLong, OP.pushSignedByte, OP.pushSignedWord, OP.pushSignedLong];
/** In the disc's big file: what the menu does with each thing, four bytes each, and what the program knows of the Guardian Forces. */
const LISTED = { menuItems: 0x48, kernel: 0x400 } as const;
const ITEMS_AT = 0x4f0c;
const KIND = { heals: 0, teaches: 17, quistis: 19, liked: 16 } as const;
const GUARDIANS = { at: 0xf78, bytes: 132, learns: 0x1e, abilities: 21 } as const;
const DUEL = { at: 0x48b8, bytes: 32, buttons: 0x10, presses: 5, none: 0xffff } as const;
/** The two bits between are the press itself, not a button. */
const PRESSED = 0xf0ff;
const BUTTONS: Readonly<Record<number, string>> = { 4: 'L1', 8: 'R1', 0x10: 'Triangle', 0x20: 'Circle', 0x40: 'Cross', 0x80: 'Square', 0x1000: 'Up', 0x2000: 'Right', 0x4000: 'Down', 0x8000: 'Left' };
const WEAPONS = { at: 0x35b8, bytes: 12, blows: 2, holder: 4 } as const;
/** Where the program's list of its own parts has the place of the weapons' names. */
const WEAPON_NAMES = 4 + 4 * 35;
/** How the EXP for a level is made, for each person: where the list of parts has them, and where in each. */
const CURVES = { listed: 4 + 4 * 6, bytes: 36, each: 6 } as const;
const ENEMIES = 160;
/** So many of them have a file. */
const ENEMY_FILES = 144;
/** The disc's numbers for the abilities the pages name; a lesson's own are beside its words. */
const ABILITIES: Readonly<Record<string, number>> = {
    ...Object.fromEntries(FF8_ITEM_WORDS.flatMap(w => { const name = /Force (?:the )?(.*?)(?: command)?:/.exec(w.does)?.[1]; return w.teaches === undefined || name === undefined ? [] : [[name, w.teaches]]; })),
    'Hit-J': 8, 'Abilityx3': 0x12, 'Doom': 0x1a, 'Mad Rush': 0x1b, 'Defend': 0x1d, 'Darkside': 0x1e, 'Absorb': 0x20, 'LV Down': 0x22, 'LV Up': 0x23, 'Mug': 0x3a, 'Initiative': 0x3f, 'HP Bonus': 0x41, 'Str Bonus': 0x42,
    'Auto Potion': 0x4a, 'Expendx2-1': 0x4b, 'Move-Find': 0x4f, 'Enc-None': 0x51, 'Rare Item': 0x52, 'Haggle': 0x5c, 'Familiar': 0x5e, 'Call Shop': 0x5f, 'Junk Shop': 0x60, 'T Mag-RF': 0x61, 'I Mag-RF': 0x62, 'F Mag-RF': 0x63,
    'L Mag-RF': 0x64, 'Time Mag-RF': 0x65, 'Supt Mag-RF': 0x67, 'Forbid Mag-RF': 0x68, 'Recov Med-RF': 0x69, 'Ammo-RF': 0x6b, 'Tool-RF': 0x6c, 'Forbid Med-RF': 0x6d, 'GFRecov Med-RF': 0x6e, 'GFAbl Med-RF': 0x6f, 'Mid Mag-RF': 0x70, 'High Mag-RF': 0x71, 'Card Mod': 0x73,
};

describe.skipIf(DISCS.length < 4)('Final Fantasy VIII’s things, on the four discs', () => {
    /* opened by the tests, for a skipped suite's own lines still run where there are no discs */
    const discs = () => DISCS.map(({ path }) => openDisc(path));
    const firstDisc = () => {
        const [disc] = discs();
        guardNotNull(disc, 'there is a first disc');
        return disc;
    };
    const file = (at: number): Uint8Array => {
        const disc = firstDisc();
        const big = disc.listDir('').find(f => /^FF8DISC\d\.IMG$/.test(f.name));
        guardNotNull(big, 'the disc has its big file');
        const list = new DataView(disc.readRange(big.lba, SECTOR).slice().buffer);
        return disc.readRange(list.getUint32(at, true), list.getUint32(at + 4, true));
    };

    it('FF8-26: does what its line says: what it teaches, whom it gives a move, who likes it', () => {
        const table = file(LISTED.menuItems);
        const row = (item: number): number[] => [...table.subarray(ITEMS_AT + 4 * item, ITEMS_AT + 4 * item + 4)];
        const wrong = FF8_ITEM_WORDS.flatMap(({ name, does, teaches, limit }, i) => {
            const [kind, , first, second] = row(i + 1);
            if (teaches !== undefined || kind === KIND.teaches) return kind === KIND.teaches && first === teaches ? [] : [name];
            if (limit !== undefined || kind === KIND.quistis) return kind === KIND.quistis && first === limit ? [] : [name];
            const fond = /^(?:The )?(\w+) grows? fonder/.exec(does)?.[1];
            if (fond !== undefined || (kind === KIND.liked && first !== 255)) return kind === KIND.liked && FF8_GUARDIANS[first ?? -1] === fond ? [] : [name];
            const heals = /([\d,]+) HP\.$/.exec(does)?.[1];
            return kind !== KIND.heals || second !== 0 || (heals === undefined ? first === 255 : first === Number(heals.replace(',', '')) / 50) ? [] : [name];
        });
        expect(wrong).toEqual([]);
        expect(FF8_ITEM_WORDS.filter(w => w.teaches !== undefined)).toHaveLength(59);
    });
    it('FF8-26: a Guardian Force can learn what its page names', () => {
        const kernel = file(LISTED.kernel);
        const learns = (g: number): Set<number> => new Set(Array.from({ length: GUARDIANS.abilities }, (_, n) => kernel[GUARDIANS.at + GUARDIANS.bytes * g + GUARDIANS.learns + 4 * n] ?? 0));
        const wrong = FF8_GUARDIANS.flatMap((name, g) => (FF8_GUARDIAN_WORDS[name]?.[1] ?? []).filter(a => { const id = ABILITIES[a]; return id === undefined || !learns(g).has(id); }).map(a => `${name}: ${a}`));
        expect(wrong).toEqual([]);
    });
    it('FF8-26: is sold where its page says, and only with Familiar where it says so', () => {
        const sold = new Ff8Archive(firstDisc()).shops();
        const TOWNS = [1, 2, 3, 4, 5, 6];
        const has = (shop: number, item: number, isFamiliar: boolean): boolean => (sold[shop] ?? []).some(w => w.item === item && w.isFamiliar === isFamiliar);
        const wrong = FF8_ITEM_WORDS.flatMap(({ name, where = '' }, i) => {
            const item = i + 1;
            const says: [RegExp, () => boolean][] = [
                [/^The shop in any town\./, () => TOWNS.every(s => has(s, item, false))],
                [/^The shop in any town, once/, () => TOWNS.every(s => has(s, item, true))],
                [/^The pet shop in Timber\./, () => has(0, item, false)],
                [/^The pet shop in Timber, once/, () => has(0, item, true) && has(17, item, false)],
                [/A shop in a city later in the story\./, () => has(8, item, false)],
                [/A pet shop later in the story, once/, () => has(17, item, true)],
                [/A book shop later in the story sells it too, once/, () => has(18, item, true)],
                [/A shop in a city later in the story, once/, () => [8, 19].some(s => has(s, item, true))],
                [/A pet shop later in the story\./, () => has(17, item, false)],
                [/A book shop later in the story sells it too\./, () => has(18, item, false)],
            ];
            return says.filter(([says_, holds]) => says_.test(where) && !holds()).map(([says_]) => `${name}: ${says_.source}`);
        });
        expect(wrong).toEqual([]);
        expect(sold.flat().filter(w => FF8_ITEMS[w.item] === undefined)).toEqual([]);
        /* and the other way round: whatever a shop sells, its page says so */
        expect([...new Set(sold.flat().map(w => w.item))].filter(item => !/shop/i.test(FF8_ITEM_WORDS[item - 1]?.where ?? '')).map(item => FF8_ITEMS[item])).toEqual([]);
        /* and “Show on map” is at a shop that has it */
        const pinned = FF8_ITEM_GUIDE.flatMap(({ title, item, pins = [] }) => pins.flatMap(({ pinId }) => { const shop = /^shop_.*_(\d+)$/.exec(pinId)?.[1]; return shop === undefined ? [] : [{ title, item: Number(item?.replace('item_', '')), shop: Number(shop) }]; }));
        expect(pinned.length).toBeGreaterThan(60);
        expect(pinned.filter(({ item, shop }) => !(sold[shop] ?? []).some(w => w.item === item))).toEqual([]);
    });
    it('FF8-27: no shop’s list is longer than a card shows', () => {
        const sold = new Ff8Archive(firstDisc()).shops();
        expect(sold.map((wares, shop) => ff8ShopWords(shop, wares).context.length).filter(n => n < 100)).toEqual([]);
        expect(sold).toHaveLength(20);
    });
    it('FF8-26: a rare card is played for where its page says: a player there has the number of whoever holds that card as the game begins', { timeout: SWEEP_MS }, () => {
        const FIRST_HOLDER = 123;
        const HELD_IN: Readonly<Record<string, number>> = {
            'Quistis': 156, 'MiniMog': 165, 'Zell': 114, 'Seifer': 251, 'Siren': 337, 'Rinoa': 721, 'Quezacotl': 637, 'Selphie': 886, 'Edea': 499, 'Laguna': 865, 'Alexander': 862, 'Ward': 524, 'Squall': 834, 'Gilgamesh': 257, 'Angelo': 892,
        };
        const archives = discs().map(d => new Ff8Archive(d));
        const holders = (field: number): (number | null | undefined)[] => {
            const archive = archives.find(a => a.fields.has(field));
            const files = archive?.fields.get(field);
            guardNotNull(archive, `no field ${field}`);
            guardNotNull(files, `no field ${field}`);
            return readFf8Script(readFf8Field(archive.unpack(files.data)).script).flatMap(t => t.scripts.flatMap(scanFf8Script)).filter(t => t.op === OP.cardGame).map(t => t.stack.at(0 - CARD_GAME_VALUES));
        };
        expect(Object.entries(HELD_IN).filter(([name, field]) => !holders(field).includes(FF8_CARDS.indexOf(name) + FIRST_HOLDER)).map(([name]) => name)).toEqual([]);
        expect(holders(156)).not.toContain(FF8_CARDS.indexOf('Zell') + FIRST_HOLDER);
    });
    it('FF8-29: Zell’s moves have the buttons the disc has for them', () => {
        const kernel = file(LISTED.kernel);
        const view = new DataView(kernel.buffer, kernel.byteOffset, kernel.byteLength);
        const buttonsOf = (move: number): string[] => Array.from({ length: DUEL.presses }, (_, n) => view.getUint16(DUEL.at + DUEL.bytes * move + DUEL.buttons + 2 * n, true)).filter(b => b !== DUEL.none).map(b => b & PRESSED).map(b => BUTTONS[b] ?? `${b}`);
        expect(FF8_DUEL.map((_, i) => buttonsOf(i))).toEqual(FF8_DUEL.map(m => m.buttons));
    });
    it('FF8-35: a weapon has the disc’s name for its number, and is somebody’s', () => {
        const kernel = file(LISTED.kernel);
        const view = new DataView(kernel.buffer, kernel.byteOffset, kernel.byteLength);
        const names = view.getUint32(WEAPON_NAMES, true);
        const nameOf = (weapon: number) => readFf8Text(kernel, names + view.getUint16(WEAPONS.at + WEAPONS.bytes * weapon, true));
        /* Edea has none, and the disc says so in a word */
        expect(FF8_WEAPONS.map((_, i) => nameOf(i))).toEqual(FF8_WEAPONS.map(name => name || 'None'));
        const holder = (weapon: number) => kernel[WEAPONS.at + WEAPONS.bytes * weapon + WEAPONS.holder];
        expect(new Set(FF8_WEAPONS.map((_, i) => holder(i))).size).toBe(FF8_PEOPLE.length);
        /* each person's are one holder's, all of them, and nobody else's */
        for (const [who, name] of FF8_PEOPLE.entries()) {
            const own = ff8WeaponsOf(who);
            if (own.length > 0) expect(FF8_WEAPONS.flatMap((_, i) => (holder(i) === who ? [i] : [])), name).toEqual(own);
        }
        expect(FF8_PEOPLE.filter((_, who) => ff8WeaponsOf(who).length === 0)).toEqual(['Edea']);
        expect([8, 9, 10].map(who => `${FF8_PEOPLE[who] ?? ''}: ${ff8WeaponsOf(who).map(i => FF8_WEAPONS[i] ?? '').join()}`)).toEqual(['Laguna: Machine Gun', 'Kiros: Katal', 'Ward: Harpoon']);
    });
    it('FF8-35: a level is a thousand EXP for everybody', () => {
        const kernel = file(LISTED.kernel);
        const people = new DataView(kernel.buffer, kernel.byteOffset, kernel.byteLength).getUint32(CURVES.listed, true);
        /* ten times the first for a level, and more each time by the second */
        const curves = FF8_PEOPLE.map((_, who) => [kernel[people + CURVES.bytes * who + CURVES.each], kernel[people + CURVES.bytes * who + CURVES.each + 1]]);
        expect(curves).toEqual(FF8_PEOPLE.map(() => [FF8_LEVEL.exp / 10, 0]));
    });
    it('FF8-36: an enemy in a fight has the name of its own page', { timeout: SWEEP_MS }, () => {
        const all = ff8DiscsOf(discs());
        expect(Array.from({ length: ENEMIES }, (_, i) => FF8_ENEMY_NAMES[i] ?? null)).toEqual(Array.from({ length: ENEMIES }, (_, i) => all.foeOf(i)?.name ?? null));
    });
    it('FF8-26: a page speaks of enemies only where one has the thing', () => {
        const fights = ff8FightsOn(new Ff8Archive(firstDisc()));
        /* the one the makers tried things with is never met */
        const foes = Array.from({ length: ENEMY_FILES }, (_, i) => fights.foe(i)).flatMap(f => (f === null || f.name === 'Dummy' ? [] : [f]));
        expect(foes.length).toBeGreaterThan(120);
        const [dropped, mugged] = [new Set(foes.flatMap(f => f.drops)), new Set(foes.flatMap(f => f.mugs))];
        const undropped = FF8_ITEMS.flatMap((name, n) => (n === 0 || dropped.has(n) ? [] : [{ name, isMugged: mugged.has(n) }]));
        expect([...FF8_ONLY_MUGGED]).toEqual(undropped.filter(t => t.isMugged).map(t => t.name));
        expect([...FF8_NO_ENEMY_HAS]).toEqual(undropped.filter(t => !t.isMugged).map(t => t.name));
    });
    it('FF8-26: whoever a page says to look for is in the list of enemies, with the thing named', { timeout: SWEEP_MS }, () => {
        const [list] = ff8DiscsOf(discs()).enemies();
        guard(list?.kind === 'notes', 'no list of enemies');
        const actors = Object.values(ActorNotesFileSchema.parse(JSON.parse(list.json)).actors);
        const left = new Set(actors.flatMap(a => (a.drops ?? []).map(d => d.item)));
        expect(FF8_ITEM_GUIDE.filter(e => e.droppedBy === 'No enemy you have met yet.' && !left.has(e.title)).map(e => e.title)).toEqual([]);
        /* four colours share a name and a page, and each leaves its own */
        const colours = actors.find(a => a.name === 'Propagator')?.stats?.filter(s => s.label.endsWith(' one leaves'));
        const fights = ff8FightsOn(new Ff8Archive(firstDisc()));
        expect(colours).toEqual(([['Purple', 89], ['Green', 97], ['Yellow', 98], ['Red', 111]] as const).map(([colour, enemy]) => ({ label: `${colour} one leaves`, value: fights.foe(enemy)?.drops.map(n => FF8_ITEMS[n]).join(', ') })));
    });
    it('FF8-29: a gunblade adds the last blows its line says', () => {
        const kernel = file(LISTED.kernel);
        /* Rough Divide, Fated Circle, Blasting Zone and Lion Heart, a bit each */
        expect(Array.from({ length: 7 }, (_, blade) => kernel[WEAPONS.at + WEAPONS.bytes * blade + WEAPONS.blows])).toEqual([1, 3, 3, 7, 7, 7, 15]);
    });
    it('FF8-30, FF8-31: whoever plays for a card, does a side quest or ends a step is found in the place named for it', { timeout: SWEEP_MS }, () => {
        const archives = discs().map(d => new Ff8Archive(d));
        const known = new Map<number, Ff8Finds>();
        const findsIn = (field: number): Ff8Finds => {
            const seen = known.get(field);
            if (seen) return seen;
            const archive = archives.find(a => a.fields.has(field));
            const files = archive?.fields.get(field);
            guardNotNull(archive, `no field ${field}`);
            guardNotNull(files, `no field ${field}`);
            const data = readFf8Field(archive.unpack(files.data));
            const finds = ff8Finds(data, readFf8Script(data.script));
            known.set(field, finds);
            return finds;
        };
        expect(FF8_QUEST_MARKS.filter(({ field, isHere }) => !findsIn(field).spots.some(isHere)).map(m => m.pin.id)).toEqual([]);
        /* and that place is the one its words name */
        const discsHere = ff8DiscsOf(discs());
        const FULL: readonly (readonly [string, string])[] = [['B-Garden', 'Balamb Garden'], ['T-Garden', 'Trabia Garden'], ['FH', 'Fishermans Horizon'], ['Ragnarok', 'the ship']];
        const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^a-z’]+/).filter(w => w.length > 3);
        const elsewhere = FF8_QUEST_MARKS.filter(({ field, pin }) => {
            const side = FF8_SIDES.find(s => [`quest_${s.id}_f${field}`, `who_${s.id}_f${field}`, `who_${s.id}_later_f${field}`].includes(pin.id));
            const where = (pin.id.includes('_later_') ? side?.later?.where : side?.where) ?? '';
            const named = FULL.reduce((name, [short, full]) => name.replace(short, full), discsHere.nameOf(field));
            return !wordsOf(where).some(w => wordsOf(named).includes(w));
        });
        expect(elsewhere.map(m => `${m.pin.id}: ${discsHere.nameOf(m.field)}`)).toEqual([]);
        const sides = FF8_SIDES.flatMap(s => (s.find === undefined ? [] : [{ id: s.id, ...s.find }]));
        expect(sides.filter(({ field, key }) => !findsIn(field).finds.some(f => f.key === key)).map(s => s.id)).toEqual([]);
        /* the steps that go on by themselves have their mark in the middle of the place */
        const exact = FF8_STEPS.filter(({ place, until }) => place !== 'world' && findsIn(place).spots.some(s => s.counts.includes(until)));
        expect(exact.length).toBeGreaterThan(15);
    });
    it('FF8-30: whoever has a mark is there from its first count to its last, and the way in leads there', { timeout: SWEEP_MS }, () => {
        const things = new Map<number, { field: Ff8Field; things: Ff8Thing[] }>();
        const archives = discs().map(d => new Ff8Archive(d));
        const lastDisc = archives.at(-1);
        guardNotNull(lastDisc, 'no disc 4');
        for (const archive of archives) {
            for (const [id, files] of archive.fields) {
                if (id < FF8_FIRST_PLACE || things.has(id)) continue;
                const field = readFf8Field(archive.unpack(files.data));
                things.set(id, { field, things: readFf8Script(field.script) });
            }
        }
        const THE_FIELDS_OWN = 1024;
        /* past every variable there is */
        const REGISTERS = 100_000;
        const COMPARES: readonly number[] = [6, 7, 8, 9, 10, 11];
        const ENDS = FF8_STEPS.at(-1)?.until ?? 0;
        /* a field's own numbers and an instruction's answer are chance, and where the party came from: there in one of those ways is there */
        const isThere = ({ scripts: [first = [], loop = []] }: Ff8Thing, story: number): boolean => {
            const opening = first.map(o => (o.op === OP.pushRegister ? { op: OP.pushLong, value: REGISTERS + o.value } : o));
            const own = new Map<number, Set<number>>();
            opening.forEach(({ op, value }, at) => {
                const [asked, compares] = [opening[at + 1], opening[at + 2]];
                if (!PUSHES.includes(op) || value < THE_FIELDS_OWN || asked?.op !== OP.push || compares?.op !== OP.calculate || !COMPARES.includes(compares.value)) return;
                own.set(value, new Set([...(own.get(value) ?? [-1, 0]), asked.value, asked.value + 1]));
            });
            const ways = [...own].reduce<[number, number][][]>((all, [variable, values]) => all.flatMap(way => [...values].map((v): [number, number][] => [...way, [variable, v]])), [[]]);
            const shows = (code: Ff8Thing['scripts'][number], way: [number, number][]): number[] => runFf8Script(code, new Map([[FF8_SAVE.story, story], ...way])).map(({ op }) => op).filter(op => op === UNUSE || op === HIDE || op === SHOW);
            const then = shows(loop, []);
            /* one who walks past is hidden until their own loop brings them on */
            const comesOn = loop.some(({ op }) => op === SHOW);
            return !then.includes(UNUSE) && ways.some(way => { const seen = [...shows(opening, way), ...then]; return !seen.includes(UNUSE) && (seen.at(-1) !== HIDE || comesOn); });
        };
        const GOES: ReadonlyMap<number, number> = new Map([[OP.mapJump, 4], [OP.mapJump3, 5], [OP.mapJump0, 2]]);
        const leadsTo = (code: Ff8Thing['scripts'][number], field: number, story?: number): boolean =>
            (story === undefined ? scanFf8Script(code) : runFf8Script(code, new Map([[FF8_SAVE.story, story]]))).some(({ op, stack }) => stack.at(0 - (GOES.get(op) ?? 0)) === field && GOES.has(op));
        /* the lines that lead one way or another by the story's count; a room only they lead into is shut while none does */
        const choosing = [...things].flatMap(([from, { things: all }]) => all.filter(t => t.kind === 'line').flatMap(t => t.scripts.slice(2)).filter(code => code.some(({ op, value }) => PUSHES.includes(op) && value === FF8_SAVE.story)).map(code => ({ from, code })));
        const isOpen = (field: number, story: number): boolean => {
            const ways = choosing.filter(({ code }) => leadsTo(code, field));
            const plain = [...things].some(([from, { field: { gateways } }]) => gateways.some(g => g.toField === field) && !ways.some(w => w.from === from));
            return plain || ways.length === 0 || ways.some(({ code }) => leadsTo(code, field, story));
        };
        const lookedAt: string[] = [];
        const wrong = (marks: readonly Pick<Ff8QuestMark, 'field' | 'isHere' | 'stays' | 'pin'>[]): string[] => marks.flatMap(({ field, isHere, stays, pin }) => {
            const place = things.get(field);
            const spot = place && ff8Finds(place.field, place.things).spots.find(isHere);
            const thing = place?.things.find(t => `${t.kind}_${t.index}` === spot?.key);
            guardNotNull(thing, `nobody for ${pin.id}`);
            return stays.flatMap(({ from, until = ENDS }) => [from, ...ff8CountsAsked(thing).filter(c => c > from && c < until), until - 1].flatMap(story => {
                lookedAt.push(pin.id);
                return [...(story >= FF8_TOWNS_SHUT && !lastDisc.fields.has(field) ? [`${pin.id} isn’t on disc 4 at ${story}`] : []), ...(isThere(thing, story) ? [] : [`${pin.id} is away at ${story}`]), ...(isOpen(field, story) ? [] : [`${pin.id} is shut at ${story}`])];
            }));
        });
        expect(wrong(FF8_QUEST_MARKS)).toEqual([]);
        expect(new Set(lookedAt).size).toBe(FF8_QUEST_MARKS.length);
        /* it finds those who had left when their marks were still up */
        const longer = (id: string, from: number, until: number) => FF8_QUEST_MARKS.filter(m => m.pin.id === id).map(m => ({ ...m, stays: [{ from, until }] }));
        expect(wrong([...longer('who_card_alexander_f861', 2502, 2560), ...longer('who_card_seifer_f251', 180, 912), ...longer('who_card_minimog_f165', 0, 700), ...longer('quest_maniacs_balamb_hotel_f104', 40, 3855), ...longer('who_card_zell_f114', 175, 5000)]).map(w => w.replace(/ at \d+$/, '')))
            .toEqual(expect.arrayContaining(['who_card_alexander_f861 is away', 'who_card_seifer_f251 is shut', 'who_card_minimog_f165 is shut', 'quest_maniacs_balamb_hotel_f104 is away', 'who_card_zell_f114 isn’t on disc 4']));
    });
    it('FF8-32: the two copies in Balamb are one: each is gone once either is had', () => {
        const archives = discs().map(d => new Ff8Archive(d));
        const isThere = (field: number, index: number, bits: number): boolean => {
            const archive = archives.find(a => a.fields.has(field));
            const files = archive?.fields.get(field);
            guardNotNull(archive, `no field ${field}`);
            guardNotNull(files, `no field ${field}`);
            const thing = readFf8Script(readFf8Field(archive.unpack(files.data)).script).find(t => t.kind === 'other' && t.index === index);
            guardNotNull(thing, `nothing in ${field}`);
            return !ff8Opening(thing, new Map([[FF8_SAVE.story, 100], [304, bits]])).some(({ op }) => op === UNUSE);
        };
        expect([0, 1, 2].map(bits => [isThere(110, 11, bits), isThere(104, 16, bits)])).toEqual([[true, true], [false, false], [false, false]]);
    });
    it('FF8-27: “Show on map” opens a counter that a script of that place opens', { timeout: SWEEP_MS }, () => {
        const archives = discs().map(d => new Ff8Archive(d));
        const pinsIn = (field: number): string[] => archives.flatMap(a => { const files = a.fields.get(field); if (!files) return []; const data = readFf8Field(a.unpack(files.data)); return ff8Finds(data, readFf8Script(data.script)).counters.flatMap(c => c.shops.map(shop => ff8ShopPinId(field, c.key, shop))); });
        const missing = Object.values(FF8_SHOP_PINS).flat().filter(p => !pinsIn(Number(p.locationId.replace('field-', ''))).includes(p.pinId));
        expect(missing).toEqual([]);
    });
});
