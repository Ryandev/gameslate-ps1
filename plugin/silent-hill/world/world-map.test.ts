import { cellViewFor, evaluate, guardNotNull, isValidAssetOutput, LocationMetaSchema, meshProblem, parseMesh, type AssetOutput, type GameState, type SpoilerLevel } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { CONSTANTS } from '../decomp-addresses.js';
import { readShMapEvents } from '../map-tables.js';
import { LOADS_ROOM, madeUpMap } from '../maps.fixtures.js';
import { shLocation } from '../sheet-maps.js';
import { SH_PROGRAM_BASE, shProgram } from '../sheets/program.js';
import { li, MADE_UP_STREETS, programBytes, timBytes, word } from '../sheets/sheets.fixtures.js';
import { readShBlock, readShPieces } from './block.js';
import { shSquareId, type ShSet, type ShSquare, type ShWorld } from './block-sets.js';
import { shFloorId } from './floors.js';
import { shSheetAffine } from './placing.js';
import { madeUpBlock, madeUpPieces, room } from './world.fixtures.js';
import { shDrawnWorld } from './world-map.js';
import { SH_SHARED_WORLDS } from './worlds.js';

/*
 * A town of three squares in a row with a yard behind the first, and one square nothing leads to, all made up. A square's
 * ground is one face of 40 m at the height of the road, with a room's floor of 10 m in it.
 */
const UNITS = 256;
const SIDE = 40 * UNITS;
const CORNERS = [[0, 0, 0], [0, 0, SIDE], [SIDE, 0, 0], [SIDE, 0, SIDE]] as const;
const GROUND = { corners: CORNERS, faces: [{ corners: [0, 1, 2, 3], material: 0 }] } as const;
/** The same from below, one with no picture, and one whose picture the disc hasn't. */
const UNSEEN = { corners: CORNERS, faces: [{ corners: [0, 2, 1, 3], material: 0 }, { corners: [0, 1, 2, 3] }, { corners: [0, 1, 2, 3], material: 1 }] } as const;
const shared = readShPieces(madeUpPieces({ materials: ['ROAD', 'GONE'], models: { GROUND: [GROUND], UNSEEN: [UNSEEN] } }));
const square = readShBlock(madeUpBlock({ ...room(5, 5, 15, 15), placed: [{ name: 'GROUND', shared: true }, { name: 'UNSEEN', shared: true }] }));
const SQUARES: readonly ShSquare[] = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 2, z: 0 }, { x: -8, z: 8 }, { x: 2, z: 7 }];
const set: ShSet = { name: 'TWN', squares: SQUARES, block: () => square, shared: () => shared };
/* the café is one spot of the sheet */
const CAFE = [word(0x80067cb4, li(5)), word(0x80067cbc, li(6))];
const program = shProgram([{ address: SH_PROGRAM_BASE, bytes: programBytes([...MADE_UP_STREETS, ...CAFE]) }]);
const world: ShWorld = { program, setOf: () => set, picture: name => (name === 'ROAD' ? timBytes(4, 16, 16, [0, 0x7fff], () => 1) : null) };
/* from (10, 10) in the first square into the yard at (90, 290) */
const maps = new Map([[CONSTANTS.MapIdx_MAP2_S00, readShMapEvents(madeUpMap([{ x: 10, z: 10 }, { x: 90, z: 290 }], [{ state: LOADS_ROOM, point: 0, param: 1 }]))]]);

const [old] = SH_SHARED_WORLDS;
guardNotNull(old, 'the old town is drawn from the world');
const drawn = shDrawnWorld(world, old, maps);
const [floor] = drawn.floors;
guardNotNull(floor, 'it has a floor');
const outputs = drawn.draw(floor);
const place = shLocation('old-town', { floors: drawn.floors, pinsOn: () => [], affineOf: sheet => shSheetAffine(program, sheet), sheets: [{ number: 1, pictureFile: 4, marks: [] }] });
const [layer, paper] = place.map?.layers ?? [];
guardNotNull(layer, 'the floor is on the Map');
guardNotNull(paper, 'so is the paper');

const only = <K extends AssetOutput['kind']>(kind: K): Extract<AssetOutput, { kind: K }> => {
    const found = outputs.find((o): o is Extract<AssetOutput, { kind: K }> => o.kind === kind);
    guardNotNull(found, `a ${kind}`);
    return found;
};
const stateAt = (at: string | null, held = false): GameState => ({
    phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'old-town', position: null, objectives: {}, counters: {},
    flags: { sheet_1: held, ...(at === null ? {} : { [`in_old-town_${at}`]: true }) },
});
const shown = (state: GameState, level: SpoilerLevel = 'found'): string[] => floor.squares.map(s => shSquareId(s.square)).filter(cell => cellViewFor(layer, state, level)(cell) === 'shown');

describe('a floor of the game’s own world', () => {
    it('SH1-29: has the squares he walks on into and the yard at the door to it, and none nothing leads to', () => {
        expect(shFloorId(floor)).toBe('old-town-1');
        expect(floor.squares.filter(s => s.yard === null).map(s => shSquareId(s.square))).toEqual(['0:0', '1:0', '2:0']);
        expect(floor.squares.find(s => s.yard)).toMatchObject({ square: { x: 2, z: 7 }, placing: { x: -80, z: -280 }, yard: [{ x: 2, z: 7 }] });
        expect(floor.squares).toHaveLength(4);
    });

    it('SH1-29: draws each face that is seen from above where it lies, in its own square, and no other', () => {
        expect(outputs.map(o => [o.kind, o.id])).toEqual([['image', 'old-town-1'], ['floorplan', 'old-town-1'], ['mesh', 'old-town-1']]);
        for (const output of outputs) expect(isValidAssetOutput(output), output.kind).toBe(true);
        const { data } = only('mesh');
        expect(meshProblem(data)).toBeFalsy();
        const mesh = parseMesh(data);
        const view = new DataView(mesh.vertices.buffer, mesh.vertices.byteOffset);
        const corners = Array.from(mesh.indices ?? [], (corner, i) => ({
            cell: mesh.triangleCells?.[Math.floor(i / 3)] ?? '',
            x: view.getFloat32(corner * 36, true), y: view.getFloat32(corner * 36 + 4, true), z: view.getFloat32(corner * 36 + 8, true),
        }));
        /* the plain grey of the houses lies lower; the streets are a hair under the yard put on them */
        const ground = corners.filter(c => c.y > -0.1);
        expect(ground).toHaveLength(floor.squares.length * 6);
        const boxOf = (cell: string): number[] => {
            const own = ground.filter(c => c.cell === cell);
            const [xs, zs] = [own.map(c => c.x), own.map(c => c.z)];
            return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
        };
        expect(boxOf('1:0')).toEqual([40, 0, 80, 40]);
        /* its 40 m from (80, 280) are moved by the door on to the first square's */
        expect(boxOf('2:7')).toEqual([0, 0, 40, 40]);
    });

    it('SH1-29: is framed by what is in it, and its drawing, its place and its corners go by that frame', () => {
        const [a, b, x, c, d, y] = floor.affine;
        const at = (east: number, north: number): number[] => [a * east + b * north + x, c * east + d * north + y];
        const { width, height } = floor.frame;
        /* 120 m by 40 m, the longer side as many dots on every floor there is, as clear of one side as of the other */
        const [left = 0, top = 0] = at(0, 40);
        const [right = 0, bottom = 0] = at(120, 0);
        expect([right - left, bottom - top]).toEqual([480, 160]);
        expect(left).toBeGreaterThan(0);
        expect([Math.abs(width - right - left), Math.abs(height - bottom - top)].every(off => off <= 1)).toBe(true);
        expect(layer.viewBox).toEqual([width, height]);
        expect([only('floorplan').drawing.width, only('floorplan').drawing.height]).toEqual([width, height]);
        /* the paper keeps the sheet's own */
        expect(paper.viewBox).toBeUndefined();
        expect(place.map?.viewBox).toEqual([640, 480]);
    });

    it('SH1-30: until he has the sheet, shows the streets round him and no more', () => {
        expect(shown(stateAt('0_0'))).toEqual(['0:0', '1:0']);
        expect(shown(stateAt('1_0'))).toEqual(['0:0', '1:0', '2:0']);
        expect(shown(stateAt(null))).toEqual([]);
        const { revealWhen } = layer;
        guardNotNull(revealWhen, 'the floor waits');
        expect([stateAt(null), stateAt('0_0'), stateAt(null, true)].map(state => evaluate(revealWhen, state) === 'met')).toEqual([false, true, true]);
    });

    it('SH1-30: shows all the streets with the sheet, and a yard only while he is in it, whatever may be shown', () => {
        expect(shown(stateAt('0_0', true))).toEqual(['0:0', '1:0', '2:0']);
        expect(shown(stateAt('0_0', true), 'all')).toEqual(['0:0', '1:0', '2:0']);
        expect(shown(stateAt('2_7'))).toEqual(['2:7']);
    });

    it('SH1-32: has the paper map as a floor beside it, that no room is on', () => {
        expect(LocationMetaSchema.safeParse(place).success).toBe(true);
        expect([layer, paper].map(l => [l.id, l.name, l.rooms])).toEqual([['old-town-1', 'Old Silent Hill', [1]], ['sheet-1', 'Paper map', []]]);
        expect(layer.priority).toBeGreaterThan(paper.priority);
    });

    it('SH1-33: draws the amusement park and the changed resort as their Outline alone, and every other place in both views', () => {
        const kindsOf = (id: string): string[] => {
            const shared = SH_SHARED_WORLDS.find(w => w.id === id);
            guardNotNull(shared, `there is ${id}`);
            const of = shDrawnWorld(world, shared, new Map());
            return of.floors.flatMap(f => of.draw(f).map(o => o.kind));
        };
        expect(new Set(kindsOf('amusement-park'))).toEqual(new Set(['floorplan']));
        expect(outputs.map(o => o.kind)).toEqual(['image', 'floorplan', 'mesh']);
        expect(SH_SHARED_WORLDS.filter(w => w.isOutlineOnly).map(w => w.id)).toEqual(['resort-other', 'amusement-park']);
    });

    it('SH1-31: draws the Outline from what he can walk on, each square’s own', () => {
        const cells = new Set(only('floorplan').drawing.layers.flatMap(l => l.cells ?? []));
        for (const cell of ['0:0', '1:0', '2:0', '2:7']) expect(cells).toContain(cell);
    });
});
