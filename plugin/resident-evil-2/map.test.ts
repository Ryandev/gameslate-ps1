import type { MapLayer } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import registry from '../registry/games/resident-evil-2/manifest.json' with { type: 'json' };
import { RE2_SAVE, RE2_STATUS } from './addresses.js';
import { HERE, markOf, PIECES_A_PAGE, seedRe2Console, STAIRS, type Console } from './console.fixtures.js';
import { re2ColourHex } from './drawings.js';
import { RE2_HALVES, RE2_LOOKS, RE2_NARROWED, type Re2Drawn } from './map-rules.js';
import { re2PageOf, RE2_STORY } from './pages.js';
import { re2CellsOf, re2FloorFlag, re2FloorsIn, re2Location, re2LookFlag, re2PlaceName, re2PlaceOf, RE2_PLACE_IDS, re2ShownFlag, RE2_WHOLE_FLAG } from './places.js';
import { readRe2Raw } from './raw.js';
import { readRe2Floors } from './sheets.js';
import { re2State } from './source.js';

function flagsWith(seed: (console: Console) => void = () => undefined): Record<string, boolean> {
    const console = seedRe2Console();
    seed(console);
    const raw = readRe2Raw(console.memory);
    const state = raw && re2State(raw, 1, () => readRe2Floors(console.memory));
    if (!state) throw new Error('no state');
    return state.flags;
}
const lookFlag = (look: Re2Drawn['look'], floor: number, piece: number, isSecond = false): string => re2LookFlag(floor, piece, { look, isSecond });
const OTHER = HERE.piece + 1;
/** The looks a room is told to have. */
const looksOf = (flags: Record<string, boolean>, piece: number): string[] =>
    Object.keys(flags).filter(f => f.startsWith(`${re2ShownFlag(HERE.floor, piece)}_`) && !f.endsWith('_been') && !f.endsWith('_here') && flags[f]);

const at = { stage: 0, room: 0, level: 0, isScenarioB: false, cameFrom: 0, entry: 0, hasHappened: () => false };

describe('Resident Evil 2: the Map, on a made-up console', () => {
    it('RE2-13: a stairway is on the page of the storey the player stands on', () => {
        const { stage, room, upstairs, below } = STAIRS;
        for (const { level, floor, piece } of [upstairs, below]) expect(re2PageOf({ ...at, stage, room, level })).toEqual({ floor, piece });
    });

    it('RE2-13: a room the story moves is on the page it has gone to', () => {
        const train = { ...at, stage: 6, room: 3 };
        const [before, after] = [re2PageOf(train), re2PageOf({ ...train, hasHappened: mark => mark === RE2_STORY.trainLeft })];
        expect(after.floor).toBe(before.floor + 1);
    });

    it('RE2-15: draws the room the player is in in red, one been in in blue, and no other', () => {
        const flags = flagsWith(c => [HERE.piece, OTHER].forEach(piece => c.setMark(RE2_SAVE.roomsSeen.at, markOf(HERE.floor, piece))));
        expect(looksOf(flags, HERE.piece)).toEqual([lookFlag(RE2_LOOKS.here, HERE.floor, HERE.piece)]);
        expect(looksOf(flags, OTHER)).toEqual([lookFlag(RE2_LOOKS.been, HERE.floor, OTHER)]);
        const shown = Array.from({ length: PIECES_A_PAGE }, (_, i) => i).filter(i => flags[re2ShownFlag(HERE.floor, i)]);
        expect(shown).toEqual(expect.arrayContaining([HERE.piece, OTHER]));
        expect(shown).not.toContain(OTHER + 1);
    });

    it('RE2-15: draws the rooms of a floor whose map is held in outline', () => {
        const flags = flagsWith(c => c.setMark(RE2_SAVE.floorMaps.at, HERE.floor));
        expect(flags[re2ShownFlag(HERE.floor, OTHER)]).toBe(true);
        expect(looksOf(flags, OTHER)).toEqual([lookFlag(RE2_LOOKS.outline, HERE.floor, OTHER)]);
        expect(flags[re2ShownFlag(HERE.floor + 1, OTHER)]).toBe(false);
    });

    it('RE2-15: draws the room of two halves by the halves that were been in', () => {
        const { piece, beenFirst, beenSecond } = RE2_HALVES;
        const halves = (...changes: number[]): string[] => looksOf(flagsWith(c => changes.forEach(n => c.setMark(RE2_SAVE.changes.at, n))), piece);
        expect(halves()).toEqual([lookFlag(RE2_LOOKS.outline, HERE.floor, piece)]);
        expect(halves(beenFirst)).toEqual([lookFlag(RE2_LOOKS.otherHalf, HERE.floor, piece)]);
        expect(halves(beenSecond)).toEqual([lookFlag(RE2_LOOKS.otherHalf, HERE.floor, piece, true)]);
        expect(halves(beenFirst, beenSecond)).toEqual([lookFlag(RE2_LOOKS.been, HERE.floor, piece, true)]);
    });

    it('RE2-15: draws the one room that is narrower in the second scenario so', () => {
        expect(flagsWith()[RE2_WHOLE_FLAG]).toBe(true);
        expect(flagsWith(c => c.setStatus(RE2_STATUS.scenarioB))[RE2_WHOLE_FLAG]).toBe(false);
        expect(re2CellsOf(RE2_NARROWED.floor, RE2_NARROWED.piece).filter(c => c.isRest).length).toBeGreaterThan(0);
    });

    it('RE2-14: has every page of the game’s in one place, each room held back until the game would draw it', () => {
        const floors = readRe2Floors(seedRe2Console().memory);
        if (!floors) throw new Error('no floors');
        expect(RE2_PLACE_IDS.flatMap(re2FloorsIn).sort((a, b) => a - b)).toEqual(floors.map((_, i) => i));
        const layers = RE2_PLACE_IDS.flatMap(place => re2Location(place, floors, () => []).map?.layers ?? []);
        expect(layers).toHaveLength(floors.length);
        const open = (layer: MapLayer): string[] => Object.keys(layer.drawnWhen ?? {}).filter(cell => layer.secretWhen?.[cell] === undefined);
        expect(layers.flatMap(open)).toEqual([]);
        expect(layers.every(l => Object.keys(l.drawnWhen ?? {}).length > PIECES_A_PAGE)).toBe(true);
    });

    it('RE2-37: has every area in the registry, named once one of its pages was been on', () => {
        const { menus, ...areas } = registry.locations;
        expect(menus).toEqual({ name: 'Menus' });
        expect(areas).toEqual(Object.fromEntries(RE2_PLACE_IDS.map(id => [id, { name: re2PlaceName(id), reachedWhen: { any: re2FloorsIn(id).map(floor => ({ flag: re2FloorFlag(floor) })) } }])));
    });

    it('RE2-14: has the outside of the station under the station, whichever part of the game its room is in', () => {
        expect(re2PlaceOf({ stage: 0, room: 0x1c }, { floor: 0, piece: 8 })).toBe('police-station');
        expect(re2PlaceOf({ stage: 0, room: 0 }, { floor: 0, piece: 0 })).toBe('city');
    });

    it('RE2-14: shows a colour the game marks as half through at half its strength', () => {
        expect(re2ColourHex(0x001f)).toBe('#ff0000');
        expect(re2ColourHex(0x801f)).toBe('#800000');
        expect(re2ColourHex(0x7c00)).toBe('#0000ff');
    });
});
