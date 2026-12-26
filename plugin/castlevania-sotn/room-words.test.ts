import { createEvaluationContext, namesMatcher, SPOILER_LEVELS, unseenNames, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { castleCellId } from './castle-map.js';
import { openSotnDisc, openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { sotnPack } from './pack.js';
import { isZoneOnCastleMap, SOTN_ZONES } from './places.js';
import { sotnRoomWords } from './room-words.js';
import { sotnRoomName, sotnRoomsFile } from './rooms.js';
import { markOffMapRooms, markSealedRooms } from './sealed-rooms.js';
import { secondCastleBlueprint } from './second-castle-map.js';
import { parseAllSotnZones, parseSotnCastleBlueprint, type SotnCastleBlueprintCell, type SotnParsedZone } from './stage.js';

/* the drawing's top left square, so a column or a row read as an offset shows */
const [LEFT, TOP] = [10, 20];

/**
 * An area drawn by hand: a square a letter (S a save room, W a warp room, E a square past an exit, o any
 * other), "-" and "|" the doors between them. An E is on the castle's map and none of the area's rooms.
 */
function areaOf(drawing: readonly string[], id = 'outer-wall') {
    const spec = SOTN_ZONES.find(z => z.id === id);
    if (!spec) throw new Error(`no zone ${id}`);
    const at = (row: number, col: number): string => drawing[row]?.[col] ?? ' ';
    const drawn = drawing.flatMap((line, row) =>
        [...line].flatMap((letter, col) => {
            if (row % 2 === 1 || col % 2 === 1 || letter === ' ') return [];
            const cell: SotnCastleBlueprintCell = {
                tileX: LEFT + col / 2,
                tileY: TOP + row / 2,
                kind: letter === 'S' ? 4 : letter === 'W' ? 5 : 1,
                openLeft: at(row, col - 1) === '-',
                openRight: at(row, col + 1) === '-',
                openTop: at(row - 1, col) === '|',
                openBottom: at(row + 1, col) === '|',
            };
            return [{ letter, cell }];
        }),
    );
    const cells = drawn.filter(d => d.letter !== 'E').map(d => d.cell);
    const zone = {
        spec,
        rooms: cells.map((c, roomIndex) => ({
            roomIndex, stageDir: spec.stageDir, left: c.tileX, right: c.tileX, top: c.tileY, bottom: c.tileY, isTransitionRoom: false,
        })),
        exits: drawn
            .filter(d => d.letter === 'E')
            .map(({ cell }) => ({ castleX: cell.tileX * 256 + 128, castleY: cell.tileY * 256 + 128 })),
    } as unknown as SotnParsedZone;
    return { zone, cells, map: drawn.map(d => d.cell) };
}

/* each square's words, laid out as the area is drawn */
function wordsOf(drawing: readonly string[], id?: string): string[] {
    const { zone, cells, map } = areaOf(drawing, id);
    const words = sotnRoomWords(zone, cells, map);
    return cells.map(c => words.get(castleCellId({ ...c, inverted: zone.spec.inverted })) ?? '-');
}

describe('SOTN-117: a room not entered, by what is near it', () => {
    it.each(['outer-wall', 'reverse-outer-wall'])('says how many squares it is from the save room, as the map draws them (%s)', id => {
        expect(wordsOf(['o-o-o-o', '|   |  ', 'o-o-S-o', '    |  ', '  o-o  ', '    |  ', '    o  '], id)).toEqual([
            '2 squares left, 1 up from the save room',
            '1 square left, 1 up from the save room',
            'Just above the save room',
            '1 square right, 1 up from the save room',
            '2 squares left of the save room',
            'Just left of the save room',
            'The save room',
            'Just right of the save room',
            '1 square left, 1 down from the save room',
            'Just below the save room',
            '2 squares below the save room',
        ]);
    });

    it('takes the nearest by the doors, not the one through a wall', () => {
        /* the second row's first square is under the exit, and five doors from it */
        expect(wordsOf(['E-o-o', '    |', 'S-o-o'])).toEqual([
            'Just right of the exit',
            '2 squares right of the exit',
            'The save room',
            'Just right of the save room',
            '2 squares right of the save room',
        ]);
        expect(wordsOf(['S o-W'])).toEqual(['The save room', 'Just left of the warp room', 'The warp room']);
    });

    it('takes one much nearer on the map over a long way round by the doors', () => {
        /* the last square: six doors and six squares from the exit, and over a wall from the save room */
        const round = (gap: string): string => wordsOf(['E-o-o-o-o-o', '          |', `${gap}o`]).at(-1) ?? '';
        expect(round('        S ')).toBe('Just right of the save room');
        /* three squares nearer isn't enough to leave the way the doors go */
        expect(round('    S     ')).toBe('5 squares right, 1 down from the exit');
    });

    it('takes the nearest on the map where the map draws no way in', () => {
        expect(wordsOf(['S-o-o o-E', '         ', '      o  '])).toEqual([
            'The save room',
            'Just right of the save room',
            '2 squares right of the save room',
            'Just left of the exit',
            '1 square left, 1 down from the exit',
        ]);
    });

    it('of two as near, says the save room, then the warp room, then the exit', () => {
        expect(wordsOf(['E-o-S'])[0]).toBe('Just left of the save room');
        expect(wordsOf(['E-o-W'])[0]).toBe('Just left of the warp room');
    });

    it('counts a warp room past an exit as the warp room', () => {
        const { zone, cells, map } = areaOf(['E-o-o']);
        const words = sotnRoomWords(zone, cells, map.map(c => (c.tileX === LEFT ? { ...c, kind: 5 } : c)));
        expect([...words.values()]).toEqual(['Just right of the warp room', '2 squares right of the warp room']);
    });

    it('tells two save rooms apart by the way they are furthest apart, and a third between them', () => {
        expect(wordsOf(['S-o-o-S']).slice(0, 2)).toEqual(['The left-hand save room', 'Just right of the left-hand save room']);
        /* a square further left than the other, and three further up */
        expect(wordsOf(['S    ', '|    ', 'o-o  ', '  |  ', '  o  ', '  |  ', '  S  ']).filter(w => w.startsWith('The'))).toEqual([
            'The top save room',
            'The bottom save room',
        ]);
        expect(
            wordsOf(['S      ', '       ', '       ', '       ', '  S    ', '       ', '      S']).filter(w => w.startsWith('The')),
        ).toEqual(['The top save room', 'The middle save room', 'The right-hand save room']);
    });

    it('says nothing of a save room no word tells from the next, and never gives two rooms the same words', () => {
        /* side by side: neither is "the left-hand one" to somebody looking at the map */
        expect(wordsOf(['E-S-S-o'])).toEqual([
            'Just right of the exit',
            '2 squares right of the exit',
            '3 squares right of the exit',
        ]);
        const drawing = ['S-o-o-o-S', '|   |   |', 'o-o-o-o-o', '|   |   |', 'E   S   E'];
        const words = wordsOf(drawing);
        expect(new Set(words).size).toBe(words.length);
    });

    it('counts an exit the castle’s map gives no door to among the exits, and says no room by it', () => {
        /* a scene's way out: the zone's map pins it too, so the real one isn't "the exit" */
        expect(wordsOf(['E-o-o-o E'])).toEqual([
            'Just right of the left-hand exit',
            '2 squares right of the left-hand exit',
            '3 squares right of the left-hand exit',
        ]);
    });

    it('a row is named by its words and opens to its column and row; with nothing near, it keeps them as its name', () => {
        const near = areaOf(['S-o']);
        const [, row] = sotnRoomsFile([near.zone], near.map, []).rooms;
        expect(row).toMatchObject({
            name: 'Just right of the save room',
            where: 'Column 11, row 20 of the castle’s map, counted from its top left.',
            mapCell: 'n11_20',
        });
        /* its Map button is the one way to the map it needs */
        expect(row?.pinId).toBeUndefined();
        const bare = areaOf(['o-o']);
        const rows = sotnRoomsFile([bare.zone], bare.map, []).rooms;
        expect(rows.map(r => r.name)).toEqual([sotnRoomName(10, 20), sotnRoomName(11, 20)]);
        expect(rows.every(r => r.where === undefined)).toBe(true);
    });
});

/* what each level keeps back on a save that has found nothing and been nowhere */
const NEW_GAME = { flags: {}, flagSets: {}, inventory: [], counters: {} } as unknown as GameState;
const namesUnseenAt = (level: (typeof SPOILER_LEVELS)[number]) =>
    namesMatcher(
        unseenNames({
            catalogue: sotnPack.catalogue,
            state: NEW_GAME,
            ctx: createEvaluationContext(sotnPack.catalogue, NEW_GAME),
            level,
            isRevealed: () => false,
            unvisitedAreas: SOTN_ZONES.map(z => z.name),
        }),
    );

/* every sentence a row may be */
const WORDS =
    /^(?:The|Just (?<side>left of|right of|above|below) the|(?<n>\d+) squares? (?<way>left of|right of|above|below) the|(?<across>\d+) squares? (?<x>left|right), (?<along>\d+) (?<y>up|down) from the)(?: (?<word>left-hand|right-hand|top|bottom|middle|upper left|upper right|lower left|lower right))? (?<kind>save room|warp room|exit)$/;
const STEP: Readonly<Record<string, readonly [number, number]>> = {
    'left of': [-1, 0], 'right of': [1, 0], above: [0, -1], below: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1],
};

/* the square the words lead to from the landmark, read back out of them */
function offsetOf(name: string): { dx: number; dy: number; landmark: string } {
    const g = WORDS.exec(name)?.groups;
    if (!g) throw new Error(`not a room's words: ${name}`);
    const steps: Array<[string | undefined, number]> = [
        [g.side, 1], [g.way, Number(g.n)], [g.x, Number(g.across)], [g.y, Number(g.along)],
    ];
    const [dx, dy] = steps.reduce<[number, number]>(([x, y], [way, n]) => {
        const step = way === undefined ? undefined : STEP[way];
        return step ? [x + step[0] * n, y + step[1] * n] : [x, y];
    }, [0, 0]);
    return { dx, dy, landmark: [g.word, g.kind].filter(Boolean).join(' ') };
}

describe('SOTN-117: spoilers', () => {
    it.each(SPOILER_LEVELS)('names nothing a new game keeps back (%s)', level => {
        const namesUnseen = namesUnseenAt(level);
        /* the matcher has names to match, but at Everything */
        expect(namesUnseen('To Outer Wall')).toBe(level !== 'all');
        for (const kind of ['save room', 'warp room', 'exit']) expect(namesUnseen(`Just left of the ${kind}`)).toBe(false);
    });
});

describe.skipIf(!SOTN_ROM_PATH)('SOTN-117: every room of both castles, from the disc', () => {
    it('has words of its own that lead to it on the map, from a place the map pins, and names nothing kept back', () => {
        const file = SOTN_ROM_PATH ?? '';
        const read = openSotnDiscFiles(file);
        const [dra, fmap] = [read('DRA.BIN'), read('F_MAP.BIN')];
        const normal = parseSotnCastleBlueprint(fmap, false);
        const inverted = parseSotnCastleBlueprint(secondCastleBlueprint(fmap, dra), true);
        const zones = markOffMapRooms(markSealedRooms(parseAllSotnZones(openSotnDisc(file), dra)), { normal, inverted });
        const { rooms } = sotnRoomsFile([...zones.values()], normal, inverted);
        const namesUnseen = namesUnseenAt('found');
        const mapOf = new Map([
            ...normal.map(c => [castleCellId({ ...c, inverted: false }), c] as const),
            ...inverted.map(c => [castleCellId({ ...c, inverted: true }), c] as const),
        ]);

        const said = new Set<string>();
        const landmarks = new Map<string, string>();
        for (const row of rooms) {
            const cell = mapOf.get(row.id);
            const zone = zones.get(row.locationId ?? '');
            if (!cell || !zone) throw new Error(`${row.id} is no square of a zone`);
            const { dx, dy, landmark } = offsetOf(row.name);
            expect(namesUnseen(row.name) || namesUnseen(row.where ?? ''), row.name).toBe(false);
            expect(row.where).toContain(sotnRoomName(cell.tileX, cell.tileY));

            const key = `${zone.spec.id}: ${row.name}`;
            expect(said.has(key), key).toBe(false);
            said.add(key);

            /* back from the room by its own words: one square a landmark, whichever room says it */
            const from = { tileX: cell.tileX - dx, tileY: cell.tileY - dy, inverted: zone.spec.inverted };
            const name = `${zone.spec.id}: ${landmark}`;
            expect(landmarks.get(name) ?? castleCellId(from), name).toBe(castleCellId(from));
            landmarks.set(name, castleCellId(from));
            const kind = mapOf.get(castleCellId(from))?.kind;
            const isExit = zone.exits.some(e => Math.floor(e.castleX / 256) === from.tileX && Math.floor(e.castleY / 256) === from.tileY);
            expect([kind === 4 ? 'save room' : kind === 5 ? 'warp room' : isExit ? 'exit' : 'nothing'], name).toEqual([
                landmark.replace(/^.*?(save room|warp room|exit)$/, '$1'),
            ]);
        }
        expect(new Set(rooms.map(r => r.locationId))).toEqual(new Set(SOTN_ZONES.map(z => z.id).filter(isZoneOnCastleMap)));

        /* and each landmark's word is true of it beside the others of its kind the words use */
        const FURTHEST: Readonly<Record<string, (c: SotnCastleBlueprintCell) => number>> = {
            'left-hand': c => -c.tileX, 'right-hand': c => c.tileX, top: c => -c.tileY, bottom: c => c.tileY,
            'upper left': c => -c.tileX - c.tileY, 'lower right': c => c.tileX + c.tileY,
        };
        for (const [name, id] of landmarks) {
            const [, area, word, kind] = /^(.*): (?:(.*) )?(save room|warp room|exit)$/.exec(name) ?? [];
            const others = [...landmarks].filter(([o, at]) => at !== id && o.startsWith(`${area}: `) && o.endsWith(kind ?? ''));
            const far = word === undefined || word === 'middle' ? undefined : FURTHEST[word];
            const at = mapOf.get(id);
            if (word === undefined) expect(others, name).toEqual([]);
            else if (word !== 'middle') {
                if (!far || !at) throw new Error(`no rule for ${name}`);
                for (const [, o] of others) expect(far(at), name).toBeGreaterThan(far(mapOf.get(o) ?? at));
            }
        }
    }, 60_000);
});
