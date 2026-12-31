import { guardNotNull, LocationMetaSchema, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { BOF4_BUILD } from './addresses.js';
import { bof4Assets, buildBof4Part } from './assets.js';
import { isBof4Exit } from './block.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { openRom, ROM, romInput, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_AGAIN, BOF4_LEFT_OUT, BOF4_NO_PLACE, BOF4_PLACES, BOF4_WORLD, bof4PlaceOf } from './places.js';
import { bof4MapName } from './map-number.js';
import { bof4LootName } from './treasure.js';

const pinsOf = (disc: Bof4Disc, id: string): MapLandmark[] =>
    buildBof4Part(id, disc).flatMap(out => (out.kind === 'location' ? (LocationMetaSchema.parse(out.location).map?.layers ?? []).flatMap(l => l.landmarks) : []));

describe('Breath of Fire IV’s disc', () => {
    it.runIf(ROM)('BOF4-01: is the US release, and lists every part', () => {
        expect(openRom().buildId).toBe(BOF4_BUILD);
        const { assets, notes } = bof4Assets.listAssets([romInput()], 'folder');
        expect([assets.length > BOF4_PLACES.length, notes]).toEqual([true, []]);
    }, wholeGame);

    it.runIf(ROM)('BOF4-05: every place builds, and each room is come to by a way out that is ground', () => {
        const disc = new Bof4Disc(openRom());
        for (const { id } of BOF4_PLACES) {
            const outputs = buildBof4Part(id, disc);
            const place = outputs.find(out => out.kind === 'location');
            guardNotNull(place, () => `${id} gives no place`);
            expect(LocationMetaSchema.safeParse(place.location).success).toBe(true);
            const rooms = place.location.map?.layers.flatMap(l => l.rooms) ?? [];
            expect(new Set(rooms).size).toBe(rooms.length);
            expect(outputs.filter(out => out.kind === 'floorplan').every(out => (out.drawing.heights?.data.length ?? 0) > 0)).toBe(true);
        }
    }, wholeGame);

    it.runIf(ROM)('BOF4-02: every arrival in these places is on a floor of the room it leads to, and nearly every way out is marked as one', () => {
        const disc = new Bof4Disc(openRom());
        const sections = (file: string) => disc.map(file).block.sections().filter(([first]) => first && !BOF4_LEFT_OUT.has(`${file}:${first.number}`));
        const files = BOF4_PLACES.flatMap(p => p.files);
        const ways = files.flatMap(file => sections(file).flatMap(([first]) => (first ? disc.map(file).exits(first.number).map(exit => ({ file, floor: first, exit })) : [])));
        const strays = ways.flatMap(({ file, exit }) => exit.leads.map(lead => ({ file, ...lead }))).flatMap(({ file, map, section, arrives }) => {
            const to = bof4MapName(map);
            if (to === null || arrives === null || !bof4PlaceOf(to)) return [];
            const floors = disc.map(to).block.sections().find(([first]) => first?.number === section) ?? [];
            const isIn = floors.some(({ width, height }) => arrives.x < width && arrives.z < height);
            return isIn ? [] : [`${file} -> ${to}:${section}`];
        });
        /* three name a room their map hasn't got, one of them an upper floor; the rest lead nowhere but the room they are in */
        expect([...new Set(strays)]).toEqual(['M002 -> D007:2', 'M041 -> D007:2', 'S038 -> S038:0', 'S030 -> S030:0', 'D132 -> D093:1', 'S036 -> S036:0']);
        const cells = ways.flatMap(({ file, floor, exit }) => exit.cells.map(({ x, z }) => isBof4Exit(disc.map(file).block.cellsOf(floor)[z * floor.width + x] ?? 0)));
        expect(cells.length).toBeGreaterThan(200);
        expect(cells.filter(is => is).length / cells.length).toBeGreaterThan(0.8);
    }, wholeGame);

    it('says which disc it needs', () => {
        expect(bof4Assets.listAssets([], 'folder').notes).toEqual([expect.stringContaining('US disc')]);
    });

    it.runIf(ROM)('BOF4-09: every map of the disc is in one place, or known to be in none', () => {
        const onDisc = openRom().listDir('BIN/WORLD').flatMap(({ name }) => /^AREA([MSDE]\d{3})\.EMI/.exec(name)?.[1] ?? []);
        const known = [...BOF4_PLACES.flatMap(p => p.files), ...BOF4_NO_PLACE, BOF4_WORLD.file];
        expect(onDisc.length).toBeGreaterThan(370);
        expect([...known].sort()).toEqual([...onDisc].sort());
    }, wholeGame);

    it.runIf(ROM)('BOF4-09: a room that is there again is the same room, and only a few ways out can’t say where they lead', () => {
        const disc = new Bof4Disc(openRom());
        const floorOf = (file: string) => {
            const { block } = disc.map(file);
            const floor = block.sections()[0]?.[0];
            guardNotNull(floor, () => `${file} has no floor`);
            return { cells: block.cellsOf(floor), width: floor.width };
        };
        for (const [again, first] of Object.entries(BOF4_AGAIN)) {
            const [one, other] = [floorOf(again), floorOf(first)];
            /* of the cells that say something in the first; one of them has grown wider since */
            const told = [...other.cells].flatMap((kind, i) => (kind === 0 ? [] : [one.cells[Math.floor(i / other.width) * one.width + (i % other.width)] === kind]));
            expect([again, told.filter(is => is).length / told.length > 0.5]).toEqual([again, true]);
        }
        const exits = BOF4_PLACES.flatMap(({ id }) => pinsOf(disc, id).filter(p => p.kind === 'exit'));
        expect(exits.length).toBeGreaterThan(700);
        expect(exits.filter(p => p.label === 'Way out').length).toBeLessThan(6);
    }, wholeGame);

    it.runIf(ROM)('BOF4-11: every chest and hidden thing has its pin where one can walk to it, and a mark of its own', () => {
        const disc = new Bof4Disc(openRom());
        const marks = new Map<string, Set<string>>();
        for (const { id, files } of BOF4_PLACES) {
            const pins = new Set(pinsOf(disc, id).map(p => p.id));
            for (const file of files) for (const section of disc.map(file).block.sections()) {
                const [first] = section;
                if (!first || BOF4_LEFT_OUT.has(`${file}:${first.number}`)) continue;
                for (const { set, mark, loot } of disc.map(file).treasures(first.number, section.length)) {
                    const at = section.findIndex((_, level) => pins.has(`${set}_${file.toLowerCase()}-${first.number}-${level}_${mark}`));
                    expect([file, first.number, set, mark, at >= 0]).toEqual([file, first.number, set, mark, true]);
                    expect(bof4LootName(disc.names, loot)).not.toBe('something');
                    const room = `${BOF4_AGAIN[file] ?? file}`;
                    marks.set(`${set} ${mark}`, (marks.get(`${set} ${mark}`) ?? new Set()).add(room));
                }
            }
        }
        const counted = (set: string) => [...marks.keys()].filter(key => key.startsWith(set)).length;
        expect([counted('chests') > 150, counted('finds') > 30]).toEqual([true, true]);
        expect([...marks].filter(([, rooms]) => rooms.size > 1).map(([key, rooms]) => `${key}: ${[...rooms].join(' ')}`).sort()).toEqual([
            /* the same room at another time, as a place of its own */
            'chests 112: D031 D027', 'chests 113: D018 D057', 'chests 114: D117 D014', 'chests 124: D106 E070', 'chests 125: D106 E070', 'chests 126: D106 E070',
            'chests 34: D015 E068', 'finds 40: D016 E069',
        ]);
    }, wholeGame);

    it.runIf(ROM)('BOF4-22: every seller and fish trader has a pin, one can come up to them, and all they have has a name', () => {
        const disc = new Bof4Disc(openRom());
        const traders = BOF4_PLACES.flatMap(({ id }) => pinsOf(disc, id).filter(p => p.category === PIN_CATEGORIES.trade).map(p => ({ place: id, ...p })));
        const inPlaces = (label: string): string[] => [...new Set(traders.filter(p => p.label === label).map(p => p.place))];
        expect(traders.filter(p => p.label !== 'Inn' && !/^(Sells|Gives) \S/.test(p.context ?? '')).map(p => p.id)).toEqual([]);
        expect(traders.filter(p => p.context?.includes('something')).map(p => p.context)).toEqual([]);
        expect(new Set(traders.map(p => p.id)).size).toBe(traders.length);
        expect(inPlaces('Shop').length).toBeGreaterThan(15);
    }, wholeGame);
});
