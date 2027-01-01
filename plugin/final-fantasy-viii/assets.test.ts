import { ActorNotesFileSchema, evaluate, guardNotNull, LocationMetaSchema, type ActorFacts, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF8_BOSSES, FF8_BOSS_FOES, ff8In } from './bosses.js';
import { FF8_FOES_REFERENCE, ff8FoeBook, ff8SeenIn } from './foe-notes.js';
import { seenThrough } from '../painted-room.js';
import { FF8_BUILDS, FF8_SAVE } from './addresses.js';
import { buildFf8Part, ff8DiscsOf, ff8ExtractorFor, ff8Parts, type Ff8Discs } from './assets.js';
import { CHANGED, discOf, END, gives, leaves, leavesForWorld, menuPictureBytes, pieceBytes, push, stands, watches, type Line, type MadeUpDisc, type MadeUpThing } from './files.fixtures.js';
import { FF8_CARDS } from './names.js';
import { stateWith } from './pack.fixtures.js';
import { ff8CardId, FF8_WORLD_ID } from './places.js';
import { OP } from './script.js';
import { ff8HolderOf } from './quest-marks.js';

const NOTHING = [END];
const names: MadeUpDisc['names'] = [['Nowhere'], [0, '- Inn'], [0, '- Mill'], [0, '- Inn'], ['Harbor'], ['Deleted']];
const [INN, MILL, INN_AGAIN, HARBOR, DELETED] = [1, 2, 3, 4, 5];
const [POTION, FIRST_SPELL_FIRE] = [1, 0xc1];

/** Something lying at the middle, taken by its third script. */
const potion: MadeUpThing = { kind: 'other', scripts: [[...stands(10, 20), END], NOTHING, gives(POTION, 450, 2)] };
const drawPoint: MadeUpThing = { kind: 'other', scripts: [[...stands(-10, 0), ...push(5), [OP.setDrawPointId], END], NOTHING] };
const savePoint: MadeUpThing = { kind: 'line', scripts: [[...watches([0, -20, 0], [0, -40, 0]), END], NOTHING, [...push(1), [OP.saveEnable], END]] };
const wayOnto = (landing: number, ride: number): MadeUpThing => ({ kind: 'line', scripts: [[...watches([-30, 0, 0], [-30, 10, 0]), END], NOTHING, leavesForWorld(landing, ride)] });

const inn: MadeUpDisc['fields'][number] = {
    code: 'inn1', place: INN, things: [potion, drawPoint, savePoint],
    gateways: [{ line: [[30, 0, 0], [30, 10, 0]], to: 111 }, { line: [[-30, -30, 0], [-20, -30, 0]], to: 112 }, { line: [[0, 28, 0], [4, 28, 0]], to: 113 }, { line: [[-30, 30, 0], [-30, 28, 0]], to: 3 }],
};
const made = (fields: MadeUpDisc['fields'], more: Omit<MadeUpDisc, 'fields'> = {}): Ff8Discs => ff8DiscsOf([discOf({ names, fields, spells: { 5: FIRST_SPELL_FIRE }, ...more })]);
const town = made({ 110: inn, 111: { code: 'mill1', place: MILL }, 112: { code: 'inn2', place: INN_AGAIN }, 113: { code: 'hb1', place: HARBOR } });

function placeOf(outputs: readonly AssetOutput[]) {
    const found = outputs.find(o => o.kind === 'location');
    guardNotNull(found, 'no place was built');
    const location = LocationMetaSchema.parse(found.location);
    const [layer] = location.map?.layers ?? [];
    guardNotNull(layer, 'the place has no floor');
    return { name: location.name, reachedWhen: location.reachedWhen, layer };
}
function pictureOf(outputs: readonly AssetOutput[]) {
    const found = outputs.find(o => o.kind === 'image');
    guardNotNull(found, 'no picture was built');
    return found;
}

describe('FF8-04: a field is its own painted picture, and all is placed through its camera', () => {
    it('puts a place where the game’s camera sees it', () => {
        const { layer } = placeOf(town.fieldMap(110));
        guardNotNull(layer.camera, 'no camera');
        /* the camera looks straight down from 1000 up: 2 units are a pixel, on a picture 32 wide drawn 1000 wide */
        expect(layer.viewBox).toEqual([1000, 1000]);
        expect(seenThrough(layer.camera, [0, 0, 0])).toEqual([500, 500]);
        const [x = 0, y = 0] = seenThrough(layer.camera, [8, 0, 16]) ?? [];
        expect(x).toBeCloseTo(625);
        expect(y).toBeCloseTo(250);
        expect(layer.rooms).toEqual([110]);
    });

    it('builds the same place with its picture as without, at the game’s own size', () => {
        const picture = town.fieldPicture(110);
        expect(pictureOf(picture)).toMatchObject({ id: 'field-110', width: 32, height: 32 });
        expect([...pictureOf(picture).pixels.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
        expect(placeOf(picture)).toEqual(placeOf(town.fieldMap(110)));
    });
});

describe('FF8-24: a boss’s mark comes with the story', () => {
    const begins = (fight: number): MadeUpThing => ({ kind: 'other', scripts: [[...stands(0, 0), ...push(fight, 0), [OP.battle], END]] });
    /* the made-up disc's list of fields has room for one and its twin */
    const fieldOf = ({ field, twin }: (typeof FF8_BOSSES)[number]) =>
        made({ ...(twin === undefined ? {} : { [twin]: { place: MILL } }), [field]: { place: INN, things: FF8_BOSSES.filter(b => b.field === field).map(b => begins(b.fight)) } }).fieldMap(field);

    it.each(FF8_BOSSES.map(b => [b.id, b] as const))('%s has none, named or not, until the player is on the way there', (id, boss) => {
        const { since, gone } = boss;
        const mark = placeOf(fieldOf(boss)).layer.landmarks.find(p => p.id === `boss_${id}`);
        guardNotNull(mark?.hiddenWhen, `no mark of ${id} that can be out`);
        const isOut = (story: number) => mark.hiddenWhen && evaluate(mark.hiddenWhen, stateWith(story)) === 'met';
        expect([0, since - 1, since].map(isOut)).toEqual([true, true, false]);
        expect(isOut(4100)).toBe(gone !== undefined);
        if (gone !== undefined) expect([gone - 1, gone].map(isOut)).toEqual([false, true]);
    });
});

describe('FF8-07: what a field has, from its own files', () => {
    const { name, layer } = placeOf(town.fieldMap(110));
    const pins = (category: string) => layer.landmarks.filter(p => p.category === category);

    it('names each way out by the part within a town, whole outside it, and holds the name to its place', () => {
        expect(name).toBe('Town- Inn');
        expect(layer.landmarks.filter(p => p.kind === 'exit').map(p => [p.label, p.area])).toEqual([
            ['To Mill', 'field-111'], ['Another part of Inn', 'field-112'], ['To Harbor', 'field-113'], ['To the World Map', FF8_WORLD_ID],
        ]);
    });

    it('has a pin that says a thing lies there, and which only once its bit of the save is set', () => {
        expect(pins('items').map(p => p.label)).toEqual(['Item', 'Item: Potion']);
        const taken = { bit: { set: 'marks', index: 450, mask: 2 } };
        expect(pins('items')[0]).toMatchObject({ world: [10, 0, 20], collectedBy: taken, context: 'Holds Potion.', contextRevealWhen: taken });
    });

    it('has the draw points by the boot program’s own list, their spell kept back, and where saving is allowed', () => {
        expect(pins('draw')).toMatchObject([{ label: 'Draw point', world: [-10, 0, 0], context: 'Holds Fire.', contextRevealWhen: { all: [] } }].map(({ contextRevealWhen: _, ...p }) => p));
        expect(pins('draw')[0]?.contextRevealWhen).toBeDefined();
        expect(pins('save').map(p => [p.label, p.world])).toEqual([['Save point', [0, 0, -30]]]);
    });

    it('leaves out a thing with no bit of its own, and one given with two', () => {
        const [noBit, twoBits] = [gives(POTION, 450, 2).slice(4), [...gives(POTION, 450, 2).slice(0, 4), ...gives(POTION, 451, 4)]];
        for (const script of [noBit, twoBits]) {
            const built = placeOf(made({ 110: { place: INN, things: [{ kind: 'other', scripts: [[...stands(0, 0), END], NOTHING, script] }] } }).fieldMap(110));
            expect(built.layer.landmarks.filter(p => p.category === 'items')).toEqual([]);
        }
    });

    it('brings a pin that is past the picture’s edge to the nearest ground on it', () => {
        const far = made({ 110: { place: INN, gateways: [{ line: [[500, 0, 0], [500, 10, 0]], to: 111 }] } });
        const [exit] = placeOf(far.fieldMap(110)).layer.landmarks;
        expect(exit?.world).toEqual([20, 0, -20]);
    });

    it('follows the script of a line that leads somewhere', () => {
        const led = made({ 110: { place: INN, things: [{ kind: 'line', scripts: [[...watches([0, 0, 0], [10, 0, 0]), END], NOTHING, leaves(111)] }] }, 111: { code: 'mill1', place: MILL } });
        expect(placeOf(led.fieldMap(110)).layer.landmarks.filter(p => p.kind === 'exit').map(p => [p.label, p.world])).toEqual([['To Mill', [5, 0, 0]]]);
    });

    const [SAYS, CHOOSES, TAKES]: [Line[], Line[], Line[]] = [[[OP.sayAndWait]], [[OP.chooseIn]], [[OP.takeControls]]];
    const exitsWith = (things: readonly MadeUpThing[], gateways: MadeUpDisc['fields'][number]['gateways'] = []) =>
        placeOf(made({ 110: { place: INN, things, gateways }, 111: { code: 'mill1', place: MILL } }).fieldMap(110)).layer.landmarks.filter(p => p.kind === 'exit').map(p => [p.label, p.world]);
    const [ladder, itsMiddle] = [watches([0, 0, 0], [10, 0, 0]), ['To Mill', [5, 0, 0]]];
    /* a field's lines are counted first, so somebody's third script is the sixth of all, after the line's three */
    const askedToLeave = (...before: Line[]): MadeUpThing[] => [
        { kind: 'line', scripts: [[...ladder, END], NOTHING, [...push(1, 5), [OP.askAndWait], END]] },
        { kind: 'other', scripts: [NOTHING, NOTHING, [...before, ...leaves(111)]] },
    ];
    const movesTheStory: Line[] = [...push(12), [OP.popWord, FF8_SAVE.story]];
    it.each([
        ['a line that has somebody climb', askedToLeave(), true],
        ['one that says a word first', askedToLeave(...SAYS), true],
        ['one where people talk', askedToLeave(...SAYS, ...SAYS), false],
        ['one that moves the story on', askedToLeave(...movesTheStory), false],
        ['a lift that asks where to, and tells the story you used it', askedToLeave(...CHOOSES, ...movesTheStory), true],
    ])('FF8-07: marks the way out of %s, unless it is a scene', (_, things, isMarked) => {
        expect(exitsWith(things)).toEqual(isMarked ? [itsMiddle] : []);
    });
    const door = (...before: Line[]): MadeUpThing => ({ kind: 'other', scripts: [[...stands(10, 20), END], NOTHING, [...before, ...leaves(111)]] });
    it.each([
        ['a door that is used', [door(...TAKES)], true],
        ['somebody who talks and takes the player along', [door(...TAKES, ...SAYS)], false],
        ['what begins a scene, the controls still in hand', [door()], false],
        ['what only another script asks for', [{ kind: 'other' as const, scripts: [[...stands(10, 20), END], NOTHING, NOTHING, NOTHING, [...TAKES, ...leaves(111)]] }], false],
    ])('FF8-07: takes %s for a way out, or not', (_, things, isMarked) => {
        expect(exitsWith(things).map(([label]) => label)).toEqual(isMarked ? ['To Mill'] : []);
    });
    /* "if this byte of the save is at least so much, or has all of it": what hangs on it is jumped over */
    const asks = (variable: number, value: number, how: number, skips: number): Line[] => [[OP.pushByte, variable], ...push(value), [OP.calculate, how], [OP.jumpUnless, skips]];
    const [EQUAL, AT_LEAST] = [6, 8];
    const bit = (index: number, mask: number) => ({ bit: { set: 'marks', index, mask } });
    it.each([
        ['a lift that needs every bit of a byte', [door(...asks(446, 255, EQUAL, 99), ...TAKES)], { not: { all: [1, 2, 4, 8, 16, 32, 64, 128].map(b => bit(446, b)) } }],
        ['a hatch that needs a count', [door(...asks(614, 64, AT_LEAST, 99), ...TAKES)], { not: { all: [bit(614, 192)] } }],
        ['a line whose climber is asked only then', askedToLeave().map((t): MadeUpThing => (t.kind === 'line' ? { kind: 'line', scripts: [[...ladder, END], NOTHING, [...asks(614, 64, AT_LEAST, 99), ...push(1, 5), [OP.askAndWait], END]] } : t)), { not: { all: [bit(614, 192)] } }],
        ['a line walked over', [{ kind: 'line' as const, scripts: [[...ladder, END], NOTHING, [...asks(373, 16, AT_LEAST, 99), ...leaves(111)]] }], { not: { all: [bit(373, 240)] } }],
        ['a door that does more once a bit is set, but leads away either way', [door(...asks(446, 255, EQUAL, 1), ...TAKES)], undefined],
        ['one that asks a variable of the field’s own', [door(...asks(1030, 1, EQUAL, 99), ...TAKES)], undefined],
    ])('FF8-07: holds back %s until the save says it opens', (_, things, hiddenWhen) => {
        const exits = placeOf(made({ 110: { place: INN, things }, 111: { code: 'mill1', place: MILL } }).fieldMap(110)).layer.landmarks.filter(p => p.kind === 'exit');
        expect(exits.map(p => [p.label, p.hiddenWhen])).toEqual([['To Mill', hiddenWhen]]);
    });
    it('FF8-07: has a door only where nothing the player walks over leads to the same place', () => {
        expect(exitsWith([door(...TAKES)], [{ line: [[-30, 0, 0], [-30, 10, 0]], to: 111 }])).toEqual([['To Mill', [-30, 0, 5]]]);
    });
});

describe('FF8-05: a place has the disc’s own name', () => {
    it('or that of the rooms named alike, or else its town’s, or its number', () => {
        const fields = { 110: { code: 'inn1', place: INN }, 111: { code: 'inn2' }, 112: { code: 'inside' }, 113: { code: 'zz1' }, 114: { code: 'yy1', place: DELETED } };
        const discs = made(fields);
        expect(Object.keys(fields).map(f => placeOf(discs.fieldMap(Number(f))).name)).toEqual(['Town- Inn', 'Town- Inn', 'Town', 'Field 113', 'Field 114']);
    });

    it('and what a place has become by the disc it is on: rooms made for a later time have its later name', () => {
        /* the first disc calls them the mill, the second the harbour; two rooms there have no name, one of them with the mill's own stem */
        const first = discOf({ names, fields: { 110: { code: 'ebroad1', place: MILL }, 111: { code: 'ebroad2' } } });
        const second = discOf({ names, fields: { 112: { code: 'ebgate1', place: HARBOR }, 113: { code: 'ebroad3' }, 114: { code: 'ebin1' } } });
        const discs = ff8DiscsOf([first, second]);
        expect([111, 113, 114].map(f => placeOf(discs.fieldMap(f)).name)).toEqual(['Town- Mill', 'Harbor', 'Harbor']);
    });
});

describe('FF8-08: the World Map is the game’s own ground', () => {
    const [EAST, SOUTH] = [8192, 2048];
    const world = made(
        { 110: { place: INN, things: [wayOnto(1, 0)] }, 111: { place: HARBOR, things: [wayOnto(2, 22)] }, 112: { place: INN, things: [wayOnto(3, 0)] } },
        { world: { landings: [[0, 0], [EAST, SOUTH], [100, 100], [-EAST, -SOUTH]], pieceAt: piece => pieceBytes({ picture: piece === CHANGED.before ? 16 : 0 }) } },
    );

    it('is north up, the whole world on one picture, with a name wherever a place lets one out', () => {
        const { layer, reachedWhen } = placeOf(world.world(0, false));
        expect(reachedWhen).toBeUndefined();
        expect(layer.viewBox).toEqual([1000, 750]);
        const [a, , c, , e, f] = layer.affine;
        expect([a * -0x20000 + c, e * -0x18000 + f, c, f]).toEqual([0, 0, 500, 375]);
        /* one who leaves by train is put down where the train starts, which is no way in; a second way out of a place comes last */
        expect(layer.placeNames).toEqual([{ label: 'Town', world: [EAST, 7, SOUTH], area: 'field-110' }, { label: 'Town', world: [-EAST, 7, -SOUTH], area: 'field-112' }]);
    });

    it('FF8-09: has a place as it was until the story changes it, and one map for each time it does', { timeout: 120_000 }, () => {
        const colourAt = (stage: number, column: number, row: number): number[] => {
            const { width, pixels } = pictureOf(world.world(stage, true));
            const at = 4 * ((row * 96 + 2) * width + column * 96 + 2);
            return [...pixels.subarray(at, at + 3)];
        };
        const [GREEN, RED] = [[0, 255, 0], [255, 0, 0]];
        const [column, row] = [CHANGED.place % 32, Math.floor(CHANGED.place / 32)];
        expect([colourAt(0, column, row), colourAt(0, column + 3, row), colourAt(3, column, row)]).toEqual([RED, GREEN, GREEN]);
        expect(placeOf(world.world(3, false))).toMatchObject({ reachedWhen: { counter: 'story', gte: 1750 }, layer: { id: 'world-map-3' } });
    });
});

describe('FF8-16: the ways into places from the World Map', () => {
    const [BALAMB, TOMB, FOREST, RUINS] = [106, 792, 822, 286];
    const NAMED: MadeUpDisc['names'] = [['Nowhere'], [0, '- Square'], ['Tomb'], ['Forest'], ['Ruins']];
    const landings = Array.from({ length: 40 }, (_, i): [number, number] => [100 * i, 200]);
    const discs = made(
        { [BALAMB]: { place: 1 }, [TOMB]: { place: 2 }, [FOREST]: { place: 3 }, 273: { place: 3 }, [RUINS]: { place: 4 } },
        { names: NAMED, world: { landings, entrances: { 1: BALAMB, 5: FOREST, 9: TOMB, 16: RUINS, 19: 891 } } },
    );
    const { layer } = placeOf(discs.world(0, false));
    const pin = (way: number) => layer.landmarks.find(p => p.id === `way_in_${way}`);

    it('have the disc’s own spot and name, and open the place', () => {
        expect(pin(1)).toMatchObject({ label: 'Town', kind: 'exit', world: [100, 7, 200], opensPlace: 'field-106', revealWhen: { counter: 'story', gte: 40 } });
        /* a place these discs don't have gets no pin */
        expect(pin(19)).toBeUndefined();
    });

    it('go once the story has shut the place, and stay where it doesn’t', () => {
        expect(pin(1)?.hiddenWhen).toEqual({ counter: 'story', gte: 3855 });
        expect([pin(9), pin(16)].map(p => p && p.hiddenWhen)).toEqual([undefined, undefined]);
    });

    it('stand for the other places the story goes to by them', () => {
        expect(pin(5)?.standsFor).toEqual(['field-273']);
        expect(layer.placeNames?.map(p => p.label) ?? []).not.toContain('Town');
    });
});

describe('FF8-19: the enemies, from the player’s own discs', () => {
    const [RANDOM, SCRIPTED, WILD, LATER, LAMP] = [10, 11, 12, 13, 811];
    const fight = (n: number): MadeUpThing => ({ kind: 'other', scripts: [[...stands(0, 0), END], NOTHING, [...push(n, 0), [OP.battle], END]] });
    const discs = made(
        /* the cavern's deepest room is where a step is over at 30; the first is by its entrance */
        { 131: { code: 'bdin1', place: INN, fights: [RANDOM] }, 130: { code: 'bdifrit1', place: MILL, things: [fight(SCRIPTED)] }, 136: { code: 'bdview1' } },
        {
            fights: { [RANDOM]: [0, 1], [SCRIPTED]: [2], [WILD]: [0], [LATER]: [3], [LAMP]: [4] },
            /* one comes into the fight in the cavern later; the same on the World Map is a leftover */
            joining: { [SCRIPTED]: [5], [WILD]: [6] },
            foes: [{ name: 'Bomb', draws: [1, 1, 2], mugs: [1], drops: [1, 2], elements: { 0: 100, 1: 60, 2: 90, 4: 85 }, ills: { 0: 161, 3: 120, 7: 100, 8: 100 }, isUndead: true }, { name: 'Dummy', drops: [1] }, { name: 'Ifrit', isHpHidden: true, drops: [1] }, { name: 'Imp', drops: [1] }, { name: 'Nobody' }, { name: 'Whelp', drops: [1] }, { name: 'Leftover', drops: [1] }],
            world: { fights: { 0: [WILD], 10: [WILD] }, laterFights: [LATER] }, menuPictures: menuPictureBytes(),
        },
    );
    const outputs = discs.enemies();
    const notes = outputs.find(o => o.kind === 'notes');
    guardNotNull(notes, 'no list of enemies');
    const { actors } = ActorNotesFileSchema.parse(JSON.parse(notes.json));

    it('are listed once each with where they live, what harms them and what they carry', () => {
        expect(Object.values(actors).map(a => a.name)).toEqual(['Bomb', 'Ifrit', 'Whelp', 'Imp']);
        expect(actors.bomb).toMatchObject({
            where: ['Town- Inn', 'World Map: Balamb'], weakTo: ['Ice'], absorbs: ['Fire'], immuneTo: ['Thunder'], resists: ['Poison'],
            drops: [{ item: 'Potion', itemId: 'item_1' }, { item: 'Potion+', itemId: 'item_2' }],
        });
        /* by the wiki's sum: 1 x 20 x 20 / 20 + 1 x 20 + 10 x 2 + 100 x 3 x 20 + 1000 x 4 */
        expect(actors.bomb?.stats).toEqual([{ label: 'HP at level 20', value: '10060' }, { label: 'HP at level 100', value: '34620' }, { label: 'Draw', value: 'Fire, Fira' }, { label: 'Mug', value: 'Potion' }, { label: 'Can be hit by', value: 'Sleep, Blind' }, { label: 'Undead', value: 'Healing magic and Phoenix Downs harm it' }]);
        expect(actors.ifrit?.stats).toEqual([]);
    });

    it('say where only as far as the story has come when they are first named, and not how often one comes back', () => {
        const { notes } = ff8FoeBook({
            fights: { enemiesIn: n => (n < 100 ? [n % 10] : []), laterIn: () => [], foe: n => ({ name: n < 2 ? 'Soldier' : 'Bat', health: [n, 0, 0, 1], isHpHidden: false, draws: [1], mugs: [], drops: [], elements: [], ills: [], isUndead: false, guardians: [] }) },
            /* the story's step in the cavern is in its last room */
            fields: [{ field: 130, code: 'bdifrit1', place: 'Cavern', random: [], scripted: [] }, { field: 131, code: 'bdin1', place: 'Cavern', random: [2], scripted: [] }, { field: 595, code: 'fe1', place: 'Last Castle', random: [2, 10], scripted: [] }, { field: 166, code: 'bghall1a', place: 'Hall', random: [1], scripted: [] }],
            world: [{ region: 'Trabia', from: 750, numbers: [2] }, { region: 'Esthar', from: 2000, numbers: [2] }],
        });
        expect(Object.values(notes.actors).map(({ name, where }) => ({ name, where }))).toEqual([
            { name: 'Bat', where: ['Cavern', 'World Map: Trabia'] }, { name: 'Soldier', where: ['Hall'] }, { name: 'Soldier 2', where: ['Last Castle'] },
        ]);
    });

    it('are named only once the story is past where they are, and never on the title', () => {
        const seen = Object.values(actors).map(a => JSON.stringify(a.namedWhen));
        expect(seen.map(s => Number(/"gte":(\d+)/.exec(s)?.[1]))).toEqual([20, 30, 30, 3167]);
        expect(seen.every(s => s.includes('"not"'))).toBe(true);
    });

    it('are named after their own fight, not after the first or the last thing that happens there', () => {
        /* rooms where the story comes more than once, by the makers' names for them */
        const rooms = [
            { field: 160, code: 'bggate_2', place: 'Gate' }, { field: 219, code: 'bgmon_6', place: 'Center' }, { field: 209, code: 'bgmd4_3', place: 'Below' }, { field: 205, code: 'bgmd2_5', place: 'Below' },
            { field: 322, code: 'domt2_1', place: 'Hill' }, { field: 339, code: 'dosea_2', place: 'Beach' }, { field: 767, code: 'glwitch1', place: 'Residence' }, { field: 689, code: 'ggkodo4', place: 'Auditorium' },
            { field: 880, code: 'tgcourt5', place: 'Court' }, { field: 881, code: 'tgcourt2', place: 'Court' }, { field: 350, code: 'ebadele3', place: 'Lunatic Pandora' }, { field: 376, code: 'ebinmid3', place: 'Lunatic Pandora' },
        ];
        const seen = ff8SeenIn(rooms);
        const at = (field: number, fight: number | null): number => seen(rooms.find(r => r.field === field) ?? { field, code: 'zz', place: '' }, fight);
        /* by the fight itself: the school's divided, the machine on the way back; and a boss from the step it is met in */
        expect([[219, 840], [160, 833], [322, 28], [767, 147], [205, 79], [350, 795], [350, 796]].map(([field = 0, fight = 0]) => at(field, fight))).toEqual([498, 498, 135, 384, 522, 3810, 3855]);
        /* by the room's own last step, then by the town's last for a set fight and its first for one by chance */
        expect(at(689, 1)).toBe(900);
        const other = { field: 882, code: 'tgcourt3', place: 'Court' };
        expect([seen(other, 1), seen(other, null)]).toEqual([800, 774]);
        /* from when one can board the pillar, not from its last step's or the caves' first */
        expect(at(376, null)).toBe(2502);
    });

    it('count whoever comes into a fight in a place later, and nobody left in an unused place on the World Map', () => {
        const foe = (n: number) => ({ name: `Foe ${n}`, health: [1, 0, 0, 1] as const, isHpHidden: false, draws: [1], mugs: [], drops: [], elements: [], ills: [], isUndead: false, guardians: [] });
        const { notes: { actors: all } } = ff8FoeBook({
            fights: { enemiesIn: n => (n < 100 ? [n] : []), laterIn: n => (n < 100 ? [n + 50] : []), foe },
            fields: [{ field: 131, code: 'bdin1', place: 'Cavern', random: [1], scripted: [2] }], world: [{ region: 'Balamb', from: 20, numbers: [3] }],
        });
        expect(Object.values(all).map(a => a.name).sort()).toEqual(['Foe 1', 'Foe 2', 'Foe 3', 'Foe 51', 'Foe 52']);
    });

    it('FF8-19: “Bosses” leaves each boss of the Map’s marks and nobody met only by chance', () => {
        const foe = (n: number) => ({ name: `Foe ${n}`, health: [1, 0, 0, 1] as const, isHpHidden: false, draws: [1], mugs: [], drops: [], elements: [], ills: [], isUndead: false, guardians: [] });
        const everyFoe = Array.from({ length: 144 }, (_, n) => n);
        const { notes: { actors: all } } = ff8FoeBook({
            fights: { enemiesIn: n => (n < 144 ? [n] : []), laterIn: () => [], foe }, world: [],
            fields: [{ field: 131, code: 'bdin1', place: 'Cavern', random: [], scripted: everyFoe }],
        });
        const [filter] = FF8_FOES_REFERENCE.filters ?? [];
        const [choice] = filter?.choices ?? [];
        expect([filter?.label, choice?.label]).toEqual(['Kind', 'Bosses']);
        const left = Object.values(all).filter(a => a.filters?.[filter?.id ?? '']?.includes(choice?.id ?? '')).map(a => a.name);
        expect(Object.keys(all)).toHaveLength(everyFoe.length);
        expect(left.sort()).toEqual([...FF8_BOSS_FOES].map(n => `Foe ${n}`).sort());
        /* Ifrit, Ultima Weapon and Adel are; a Geezard and a Bite Bug aren't */
        expect(left).toEqual(expect.arrayContaining(['Foe 61', 'Foe 90', 'Foe 112']));
        expect(left).not.toEqual(expect.arrayContaining(['Foe 4']));
        expect(left).not.toEqual(expect.arrayContaining(['Foe 28']));
    });

    it('FF8-19: are ticked only where the save keeps the win, as the boss’s mark on the Map is, and no boss is said to be to come', () => {
        const foe = (n: number) => ({ name: `Foe ${n}`, health: [1, 0, 0, 1] as const, isHpHidden: false, draws: [1], mugs: [], drops: [], elements: [], ills: [], isUndead: false, guardians: [] });
        const { notes: { actors: all } } = ff8FoeBook({
            fights: { enemiesIn: n => (n < 144 ? [n] : []), laterIn: () => [], foe }, world: [],
            fields: [{ field: 131, code: 'bdin1', place: 'Cavern', random: [], scripted: Array.from({ length: 144 }, (_, n) => n) }],
        });
        const numbers = (has: (facts: ActorFacts) => boolean) => Object.values(all).filter(has).map(a => Number(a.name?.slice(4))).sort((a, b) => a - b);
        const won = FF8_BOSSES.filter(b => b.beaten !== undefined).flatMap(ff8In);
        expect(numbers(a => a.seenWhen !== undefined)).toEqual([...new Set(won)].sort((a, b) => a - b));
        expect(numbers(a => a.absentUntilNamed === true)).toEqual([...FF8_BOSS_FOES].sort((a, b) => a - b));
        /* Ifrit by the story, the machine that can be left behind never, and one of several fights by any of them */
        const says = (n: number) => JSON.stringify(all[`foe_${n}`]?.seenWhen ?? null);
        expect([says(61).includes('"gte":30'), says(92), says(52).includes('"any"')]).toEqual([true, 'null', true]);
    });

    it('have their card’s picture', () => {
        const pictures = outputs.flatMap(o => (o.kind === 'image' ? [o] : []));
        expect(pictures.map(p => p.id).sort()).toEqual(Object.values(actors).flatMap(a => a.picture ?? []).sort());
        expect(pictures).toHaveLength(3);
        expect(pictures[0]).toMatchObject({ purpose: 'actor', width: 64, height: 64 });
    });
});

describe('FF8-01, FF8-06: what the player’s files give', () => {
    it('lists every map before every picture, and builds what it lists', () => {
        const parts = ff8Parts(town.fields.keys());
        expect(parts.map(p => p.id).filter(id => !id.includes('world'))).toEqual(['icons', ...['', 'picture-'].flatMap(p => [110, 111, 112, 113].map(f => `${p}field-${f}`)), 'enemies']);
        expect(buildFf8Part('field-111', town).map(o => o.kind)).toEqual(['floorplan', 'location']);
        expect(() => buildFf8Part('field-', town)).toThrow(/unknown/);
        expect(() => buildFf8Part('field-900', town)).toThrow(/no field 900/);
    });

    it('takes a field from the first disc that has it', () => {
        const both = ff8DiscsOf([discOf({ names, fields: { 110: { place: INN } } }), discOf({ names, fields: { 110: { place: MILL }, 120: { place: HARBOR } } })]);
        expect([110, 120].map(f => placeOf(both.fieldMap(f)).name)).toEqual(['Town- Inn', 'Harbor']);
    });

    it('stops one map with the reason when its file isn’t laid out as documented', () => {
        const wrong = made({ 110: inn, 111: { tiles: [{ x: 0, y: 0 }], place: MILL, ground: [] } });
        expect(() => wrong.fieldMap(110)).not.toThrow();
        const cut = discOf({ names, fields: { 110: inn } });
        expect(() => ff8DiscsOf([{ ...cut, listDir: () => [] }])).toThrow(/no FF8DISC file/);
        expect(() => ff8DiscsOf([{ ...cut, readRange: (lba, size) => (lba === 100 ? cut.readRange(lba, size) : new Uint8Array(size)) }])).toThrow(/no list of fields/);
    });

    it('says so when no disc of the game’s is among the files', () => {
        expect(ff8ExtractorFor(FF8_BUILDS).listAssets([], 'files')).toMatchObject({ assets: [], notes: [expect.stringContaining('No Final Fantasy VIII disc found')] });
    });
});

describe('FF8-27: the shops on the Map', () => {
    const counter = (...shops: number[]): MadeUpThing => ({ kind: 'line', scripts: [[...watches([0, -20, 0], [0, -40, 0]), END], NOTHING, [...shops.flatMap(shop => [...push(shop), [OP.openShop] as [number]]), END]] });
    /* nobody stands there as the place opens: the script puts them there later */
    const unplaced: MadeUpThing = { kind: 'other', scripts: [NOTHING, NOTHING, [...push(1), [OP.openShop], END]] };
    const shops = { 0: [34, -42], 1: [1, 7] };
    const pinsOf = (thing: MadeUpThing) => placeOf(made({ 110: { code: 'inn1', place: INN, things: [thing] } }, { shops }).fieldMap(110)).layer.landmarks.filter(l => l.category === 'shops');
    it('stand at their counter, with what this disc’s list has them sell', () => {
        expect(pinsOf(counter(1))).toMatchObject([{ id: 'shop_f110_line_0_1', label: 'Shop', context: 'Potion, Phoenix Down.', world: [0, 0, -30] }]);
    });
    it('are a mark each where a counter opens several, side by side', () => {
        const [left, right] = pinsOf(counter(0, 39)).map(l => l.world);
        expect(left?.slice(1)).toEqual(right?.slice(1));
        expect((right?.[0] ?? 0) - (left?.[0] ?? 0)).toBeGreaterThan(1);
        expect(pinsOf(counter(0, 39))).toMatchObject([{ id: 'shop_f110_line_0_0', label: 'Pet shop', context: 'Pet House. With Familiar: HP-J Scroll.' }, { id: 'shop_f110_line_0_39', label: 'Junk shop', context: 'Makes better weapons out of parts you find.' }]);
    });
    it('FF8-30: share a spot with whoever plays cards there, side by side, and leave room for the last one’s name', () => {
        const zell = ff8HolderOf('Zell');
        const both: MadeUpThing = { kind: 'line', scripts: [[...watches([0, -20, 0], [0, -40, 0]), END], NOTHING, [...push(1), [OP.openShop], ...push(zell, 0, 0, 0, 0, 0, 0), [OP.cardGame], END]] };
        const { layer } = placeOf(made({ 114: { code: 'inn1', place: INN, things: [both] } }, { shops }).fieldMap(114));
        const [shop, player] = ['shop_f114_line_0_1', 'who_card_zell_f114'].map(id => layer.landmarks.find(l => l.id === id));
        expect(player).toMatchObject({ label: 'Zell’s mother', category: 'people', collectedBy: { has: ff8CardId(FF8_CARDS.indexOf('Zell')) } });
        expect(player?.world.slice(1)).toEqual(shop?.world.slice(1));
        expect(Math.abs((player?.world[0] ?? 0) - (shop?.world[0] ?? 0))).toBeGreaterThan(1);
    });
    it('are in the middle of the ground where the script puts nobody', () => {
        expect(pinsOf(unplaced)).toHaveLength(1);
    });
});
