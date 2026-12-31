import crypto from 'node:crypto';
import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SUIKODEN2_BUILD } from './addresses.js';
import { buildSuikoden2Part, suikoden2Assets } from './assets.js';
import { openRom, ROM, romInput, wholeGame } from './disc.fixtures.js';
import { suikoden2Path, Suikoden2Disc } from './disc.js';
import { blockedCells } from './ground.js';
import { paintSuikoden2Ground } from './paint.js';
import { SUIKODEN2_PLACES, SUIKODEN2_SCENES, SUIKODEN2_WORLDS } from './places.js';
import { COMMAND2, readSuikoden2Events, readSuikoden2Figures } from './script.js';
import { SUIKODEN2_VISITED } from './visited.js';
import { waysOf } from './ways.js';

/** The hero and his party come before a screen's own figures in a script's count. */
const PARTY = 8;
const FILES = [...SUIKODEN2_PLACES.flatMap(p => p.files), ...SUIKODEN2_SCENES].sort();

const HOUSE = /^(To (a|the)|Out of the) (house|inn|smithy|appraiser|trading post|(item|armor|rune) shop)$/;

describe('Suikoden II’s disc', () => {
    it.runIf(ROM)('SUIKO2-08: is the US release, by its program, and every place on it is one of ours or a scene', () => {
        const disc = openRom();
        expect(disc.buildId).toBe(SUIKODEN2_BUILD);
        const program = disc.findFile('SLUS_009.58');
        guardNotNull(program, 'no program');
        expect(crypto.createHash('sha256').update(disc.readRange(program.lba, program.size)).digest('hex')).toBe('7775119b84e9467a510a62f31543cc346b112a5b788943d535f28179b657f7d1');
        expect(FILES).toHaveLength(233);
        expect(FILES.filter(file => disc.findFile(suikoden2Path(file)) === null)).toEqual([]);
        /* the last of each zone has none after it */
        const last = new Map(FILES.map(file => [file.charAt(1), Number(file.slice(2))]));
        expect([...last].filter(([zone, number]) => disc.findFile(suikoden2Path(`V${zone}${String(number + 1).padStart(2, '0')}`)) !== null)).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('SUIKO2-14: each place has the number the program’s own table gives its town', () => {
        const disc = openRom();
        const program = disc.findFile('SLUS_009.58');
        guardNotNull(program, 'no program');
        const bytes = disc.readRange(program.lba, program.size);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        /* a program's first sector says where the rest goes in memory */
        const [header, from] = [0x800, view.getUint32(0x18, true)];
        const at = (address: number): number => address - from + header;
        const [zones, areaBytes, townAt] = [0x800eba70, 16, 1];
        const townOf = (file: string): number => {
            const zone = view.getUint32(at(zones + 4 * (file.charCodeAt(1) - 'A'.charCodeAt(0))), true);
            return view.getUint8(at(zone + areaBytes * (Number(file.slice(2)) - 1) + townAt));
        };
        const wrong = Object.entries(SUIKODEN2_VISITED).filter(([id, town]) => townOf(id.toUpperCase()) !== town);
        expect(wrong).toEqual([]);
        /* every number the save has a byte for is some place's, but for those that only a later time of a place has */
        const [towns, unknown] = [0x30, 0xff];
        const known = new Set(Object.values(SUIKODEN2_VISITED));
        const left = SUIKODEN2_PLACES.filter(p => !p.name.includes('later') && !(p.id in SUIKODEN2_VISITED)).map(p => [p.name, townOf(p.id.toUpperCase())] as const);
        expect(left.filter(([, town]) => town !== 0 && town < towns && town !== unknown && !known.has(town))).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('SUIKO2-02: every ground on it is painted, and every script on it is read to its end', () => {
        const disc = new Suikoden2Disc(openRom());
        const count = { grounds: 0, events: 0 };
        const empty: string[] = [];
        for (const file of FILES) {
            const area = disc.area(file);
            const seen = new Set<number>();
            for (const screen of area.screens()) {
                count.events += readSuikoden2Events(area, screen).length;
                if (seen.has(screen.ground.at)) continue;
                seen.add(screen.ground.at);
                count.grounds++;
                const { pixels } = paintSuikoden2Ground(screen.ground);
                if (!pixels.some(byte => byte !== 0)) empty.push(`${file} ${screen.number}`);
            }
        }
        expect(empty).toEqual([]);
        expect(count.grounds).toBeGreaterThan(450);
        expect(count.events).toBe(21_613);
    }, wholeGame);

    it.runIf(ROM)('SUIKO2-13: no script on it shows, hides or moves a part of the ground: only somebody, or a thing of its own that the Map doesn’t draw', () => {
        const disc = new Suikoden2Disc(openRom());
        const orders: ReadonlySet<number> = new Set([COMMAND2.show, COMMAND2.hide, COMMAND2.put]);
        const strays: string[] = [];
        let given = 0;
        for (const file of FILES) {
            const area = disc.area(file);
            for (const screen of area.screens()) {
                const last = PARTY + readSuikoden2Figures(area, screen).length;
                for (const { number, commands } of readSuikoden2Events(area, screen)) for (const { kind, args: [whom = -1] } of commands) {
                    if (!orders.has(kind)) continue;
                    given++;
                    if (whom < 0 || whom >= last) strays.push(`${file} ${screen.number} ${number}: ${whom} of ${last}`);
                }
            }
        }
        expect(strays).toEqual([]);
        expect(given).toBeGreaterThan(20_000);
    }, wholeGame);

    it.runIf(ROM)('SUIKO2-03: wherever the party is set down it can stand', () => {
        const disc = new Suikoden2Disc(openRom());
        const missed = new Set<string>();
        let arrivals = 0;
        for (const file of SUIKODEN2_PLACES.flatMap(p => p.files)) {
            const area = disc.area(file);
            const screens = area.screens().map(screen => ({ ...screen, events: readSuikoden2Events(area, screen) }));
            for (const { number, ground } of screens) {
                const [blocked, width] = [blockedCells(ground), ground.width * 2];
                for (const { place, screen, x, y } of screens.flatMap(s => s.events).filter(e => e.commands.length <= 10).flatMap(e => waysOf(e))) {
                    if (place !== null || screen !== number) continue;
                    arrivals++;
                    if (blocked[(y - 1) * width + x - 1] === 1 || blocked[(y - 1) * width + x] === 1) missed.add(`${file} ${number}`);
                }
            }
        }
        expect(arrivals).toBeGreaterThan(1300);
        /* doorways that are half in the wall: of 1,416 arrivals, twelve */
        expect([...missed].sort()).toEqual(['VB12 3', 'VB12 4', 'VC06 1', 'VC10 0', 'VH12 1', 'VI12 0', 'VI12 1', 'VK02 3', 'VK02 4']);
    }, wholeGame);

    it.runIf(ROM)('SUIKO2-04: every way out leads to a named place but two, which go to a scene; every treasure has the disc’s name for it', () => {
        const inputs = [romInput()];
        const layers = suikoden2Assets.listAssets(inputs, 'files').assets.filter(a => !a.id.startsWith('picture-')).flatMap(a => suikoden2Assets.buildAsset(a.id, inputs)).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : []));
        const pins = layers.flatMap(l => l.landmarks);
        expect(new Set(pins.map(p => p.id)).size).toBe(pins.length);
        expect(pins.filter(p => p.label === 'Way out').map(p => p.id)).toHaveLength(2);
        /* the fortress as one first comes to it, and not its later form; from its balcony no way in is told, for the disc doesn't say which */
        const exits = (id: string): string[] => (layers.find(l => l.id === id)?.landmarks ?? []).filter(p => p.kind === 'exit').map(p => p.label);
        expect(exits('vb02-0')).toEqual(['To the World Map', 'To Ground floor']);
        expect(exits('vb13-0').every(label => label === 'To the World Map')).toBe(true);
        expect(pins.filter(p => /something/.test(p.context ?? '')).map(p => p.id)).toEqual([]);
        expect(pins.filter(p => p.id.startsWith('treasure') && !p.id.endsWith('_taken')).length).toBeGreaterThan(150);
    }, wholeGame);

    it.runIf(ROM)('SUIKO2-04: a door within a place names a floor that is on the place’s list', () => {
        const inputs = [romInput()];
        const places = suikoden2Assets.listAssets(inputs, 'files').assets.filter(a => !a.id.startsWith('picture-')).flatMap(a => suikoden2Assets.buildAsset(a.id, inputs)).flatMap(o => (o.kind === 'location' ? [o] : []));
        let within = 0;
        const unknown = places.flatMap(({ id, location }) => {
            const layers = location.map?.layers ?? [];
            const names = new Set(['To another part', ...layers.map(l => `To ${l.name}`)]);
            const doors = layers.flatMap(l => l.landmarks).filter(p => p.kind === 'exit' && p.area === id && !HOUSE.test(p.label));
            within += doors.length;
            return doors.filter(p => !names.has(p.label)).map(p => `${p.id}: ${p.label}`);
        });
        expect(within).toBeGreaterThan(200);
        expect(unknown).toEqual([]);
        /* where many houses stand on one floor, its own name would tell none of its doors apart */
        const exits = places.flatMap(({ location }) => (location.map?.layers ?? []).flatMap(l => l.landmarks.filter(p => p.kind === 'exit').map(p => ({ floor: `${location.name}, ${l.name}`, label: p.label }))));
        expect(exits.filter(e => /^To (.* district, i|I)ndoors(?!, upstairs)/.test(e.label))).toEqual([]);
        const on = (floor: string): string[] => exits.filter(e => e.floor === floor).map(e => e.label).sort();
        expect(on('Forest Village, Outside')).toEqual(['To a house', 'To a house', 'To a house', 'To the World Map', 'To the armor shop', 'To the inn', 'To the trading post']);
        expect(on('Headquarters, outside, Outside, grown again')).toEqual(expect.arrayContaining(['To Shops', 'To Tavern, inn and kitchen']));
        expect(exits.filter(e => e.floor.startsWith('Headquarters, outside') && e.label === 'To Headquarters')).toEqual([]);
        /* seven houses with a screen each on one ground: two of their ways out have the same number */
        expect(on('Kobold Village, Indoors')).toEqual(['house', 'house', 'house', 'house', 'inn', 'item shop', 'trading post'].map(house => `Out of the ${house}`));
        expect(on('Muse, Indoors')).toEqual(['house', 'smithy', 'inn', 'rune shop', 'item shop', 'armor shop', 'appraiser'].map(house => `Out of the ${house}`).sort());
    }, wholeGame);

    it.runIf(ROM)('SUIKO2-09: the World Map’s parts are whole pictures, each with the places that are gone into from it', () => {
        const disc = new Suikoden2Disc(openRom());
        const names = (id: string): string[] => buildSuikoden2Part(id, disc).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : [])).flatMap(l => l.landmarks).filter(p => p.kind === 'exit').map(p => p.label).sort();
        expect(names('world-b')).toEqual(['Mercenary Fortress', 'North Sparrow Pass', 'Radat', 'Ryube', 'Toto']);
        /* the way into a big town has the longest script, and the lake's far shore gets its place ready a long way off */
        expect(names('world-c')).toEqual(['Coronet', 'Muse', 'Muse-Greenhill Checkpoint', 'Muse-Highland Checkpoint', 'Muse-Matilda Checkpoint', 'Toto', 'White Deer Inn']);
        expect(names('world-i')).toEqual(['Highway Village', 'Muse-Matilda Checkpoint', 'Path to Matilda', 'Rakutei Mountain', 'Rockaxe']);
        expect(names('world-k')).toEqual(['Coronet', 'Headquarters', 'Kuskus', 'Lakewest']);
        expect(SUIKODEN2_WORLDS.filter(w => names(w.id).length < 3).map(w => w.id)).toEqual([]);
        for (const { id } of SUIKODEN2_WORLDS) {
            const image = buildSuikoden2Part(`picture-${id}`, disc).find(o => o.kind === 'image');
            guardNotNull(image?.kind === 'image' ? image : null, `no picture of ${id}`);
            const { pixels } = image?.kind === 'image' ? image : { pixels: new Uint8Array() };
            expect(pixels.every((byte, i) => i % 4 !== 3 || byte === 255)).toBe(true);
        }
    }, wholeGame);
});
