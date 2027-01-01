import fs from 'node:fs';
import { guard, guardNotNull, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { ccExtractor } from './chrono-cross/assets.js';
import { ctExtractor } from './chrono-trigger/assets.js';
import { CT_ERA_WORLDS, getCtPlaceForMapId } from './chrono-trigger/places.js';
import { parseCtDiscMetadata } from './chrono-trigger/terrain.js';
import { lomExtractor } from './legend-of-mana/assets.js';
import { vsExtractor } from './vagrant-story/assets.js';
import { openPsxDisc } from './psx-iso.js';
import { XG_DISC_DIRS, openXgDiscFs } from './xenogears/addresses.js';
import { xgExtractor } from './xenogears/assets.js';
import { XG_FIELD_LOCATIONS, XG_LATE_BEYOND, XG_LATE_WAYS_IN, XG_MENUS_ID, XG_WORLD_MAP_ID, findXgLocationForField, xgFieldIdsForLocation } from './xenogears/places.js';
import { extractXgWorldMapData, parseXgFieldRoom } from './xenogears/walkmesh.js';

function discFile(filePath: string): InputFile {
    const fd = fs.openSync(filePath, 'r');
    return {
        name: filePath,
        size: fs.fstatSync(fd).size,
        read(offset, length) {
            const buf = new Uint8Array(length);
            return buf.subarray(0, fs.readSync(fd, buf, 0, length, offset));
        },
    };
}

/** What the ways out on each spot of these maps say, by the place and room they are in. */
function waysOutBySpot(outputs: readonly AssetOutput[]): Array<readonly [string, string[]]> {
    return outputs.flatMap(out => {
        if (out.kind !== 'location') return [];
        return (out.location.map?.layers ?? []).flatMap(layer => {
            const spots = new Map<string, string[]>();
            /* one whose name waits for the story (XG-32) can't share the pin of one that is named from the start */
            for (const pin of layer.landmarks.filter(p => p.kind === 'exit' && p.revealWhen === undefined))
                spots.set(pin.world.join(), [...(spots.get(pin.world.join()) ?? []), pin.label]);
            return [...spots.values()].map(labels => [`${out.id} ${layer.rooms.join()}`, labels] as const);
        });
    });
}

/** Each link of a pin that no pin of its own floor answers, and each way out that opens what has no map. */
function leadsNowhere(outputs: readonly AssetOutput[]): string[] {
    const places = outputs.flatMap(out => (out.kind === 'location' ? [{ id: out.id, layers: out.location.map?.layers ?? [] }] : []));
    const drawn = new Set(places.filter(p => p.layers.length > 0).map(p => p.id));
    return places.flatMap(({ id, layers }) =>
        layers.flatMap(({ landmarks }) => {
            const pins = new Set(landmarks.map(p => p.id));
            return landmarks.flatMap(p => [
                ...(p.links ?? []).filter(l => !pins.has(l.to)).map(l => `${id} ${p.id}: link to ${l.to}`),
                ...(p.kind === 'exit' ? [p.opensPlace, p.area] : []).filter(to => to !== undefined && !drawn.has(to)).map(to => `${id} ${p.id}: opens ${to}`),
            ]);
        }),
    );
}

/** Each way in on a world map that opens another room than its own: the app opens the nth way in on the floor of the nth way back. */
function opensAnotherRoom(outputs: readonly AssetOutput[], worlds: readonly string[]): string[] {
    const layersOf = (id: string) => outputs.flatMap(out => (out.kind === 'location' && out.id === id ? (out.location.map?.layers ?? []) : []));
    const waysTo = (from: string, to: string) => layersOf(from).flatMap(l => l.landmarks.filter(p => p.kind === 'exit' && (p.opensPlace ?? p.area) === to).map(p => ({ pin: p.label, room: l.name.replace(/^.*? — /, '') })));
    return worlds.flatMap(world => {
        const places = new Set(layersOf(world).flatMap(l => l.landmarks.flatMap(p => (p.kind === 'exit' ? (p.opensPlace ?? p.area ?? []) : []))));
        return [...places].flatMap(place => {
            const rooms = layersOf(place).map(l => l.name.replace(/^.*? — /, ''));
            const back = waysTo(place, world);
            return waysTo(world, place).flatMap(({ pin }, n) => {
                const room = back[Math.min(n, back.length - 1)]?.room ?? '';
                /* a way in with no room of its name goes by its place's */
                return rooms.some(r => r.startsWith(pin)) && !room.startsWith(pin) ? [`${world}: ${pin} > ${room}`] : [];
            });
        });
    });
}

type Behind = ReadonlyMap<string, ReadonlySet<string>>;

/** What the disc's own lists of exits have behind each way out, by its pin's id. A place of `''` is the one the way out is in. */
function ctBehind(file: string): Behind {
    const disc = openPsxDisc(discFile(file));
    guard(disc !== null, 'no PlayStation disc');
    const meta = parseCtDiscMetadata(disc);
    return new Map([
        ...[...meta.exitsByMap].flatMap(([room, exits]) => exits.map(e => [`m${room}_exit_${e.exitIndex}`, new Set([e.toLocationId === getCtPlaceForMapId(room).id ? '' : e.toLocationId])] as const)),
        ...[...meta.overworldEntrances].flatMap(([era, ways]) => ways.map(w => [`ow_${era}_${w.index}`, new Set([w.toLocationId])] as const)),
    ]);
}

/** The exits of one Xenogears map by the spot they are on; one that waits for the story is by itself. */
function xgSpots(pin: string, exits: ReadonlyArray<{ readonly at: string; readonly to: string; readonly late: boolean }>): Array<readonly [string, Set<string>]> {
    return exits.map((exit, n) => [`${pin}_exit_${n}`, new Set(exits.filter(e => (exit.late ? e === exit : e.at === exit.at && !e.late)).map(e => e.to))] as const);
}

function xgBehind(file: string): Behind {
    const disc = openPsxDisc(discFile(file));
    guard(disc !== null, 'no PlayStation disc');
    const files = openXgDiscFs(disc);
    const rooms = XG_FIELD_LOCATIONS.flatMap(place =>
        xgFieldIdsForLocation(place).flatMap(field => {
            /* a field's own file: two to a field, its pictures the other */
            const bytes = files.readFile(XG_DISC_DIRS.field, 184 + field * 2);
            const room = bytes && bytes.byteLength > 64 ? parseXgFieldRoom(field, bytes) : null;
            return xgSpots(`f${field}`, (room?.doorways ?? []).map(({ destField, position: [x, , z] }) => {
                const to = destField === -1 ? XG_WORLD_MAP_ID : findXgLocationForField(destField);
                return { at: `${x},${z}`, to: to === undefined || to === place.id || to === XG_MENUS_ID ? '' : to, late: to !== undefined && to !== place.id && to in XG_LATE_BEYOND };
            }));
        }),
    );
    const world = extractXgWorldMapData(files)?.exits ?? [];
    return new Map([...rooms, ...xgSpots('wm', world.map(e => ({ at: `${e.wx},${e.wz}`, to: findXgLocationForField(e.destField) ?? '', late: e.label in XG_LATE_WAYS_IN })))]);
}

const WAYS: ReadonlyArray<{ name: string; extractor: () => AssetExtractor; disc: string; behind: (file: string) => Behind; worlds: readonly string[]; another: readonly string[] }> = [
    {
        name: 'Chrono Trigger', extractor: ctExtractor, disc: 'CT_ROM', behind: ctBehind, worlds: CT_ERA_WORLDS.map(w => w.id),
        another: [
            '1000-ad: Forest Ruins > Medina Market',
            '600-ad: Sun Keep > Zenan Bridge',
            "600-ad: Magus's Castle > Magic Cave, outside, once open",
            '65000000-bc: Reptite Lair > Forest Maze',
            '12000-bc-antiquity: North Cape > Sun Keep',
        ],
    },
    { name: 'Xenogears', extractor: xgExtractor, disc: 'XG_CD1_ROM', behind: xgBehind, worlds: [], another: [] },
];

describe('a way out leads somewhere', () => {
    for (const { name, extractor, disc, behind, worlds, another } of WAYS) {
        const file = process.env[disc];
        it.runIf(file)(
            `WAYS-01, WAYS-02, WAYS-03, WAYS-04: ${name}`,
            () => {
                const inputs = [discFile(file ?? '')];
                const game = extractor();
                const outputs = game.listAssets(inputs, 'folder').assets.filter(a => !a.id.startsWith('picture')).flatMap(a => game.buildAsset(a.id, inputs));
                const ways = outputs.flatMap(out => (out.kind === 'location' ? (out.location.map?.layers ?? []) : [])).flatMap(l => l.landmarks.filter(p => p.kind === 'exit'));
                /* one other place behind it, and it opens that; several, or its own, and it opens none */
                const listed = behind(file ?? '');
                const opened = ways.map(p => [p.id, p.opensPlace ?? p.area] as const);
                const wanted = ways.map(({ id }) => {
                    const found = listed.get(id);
                    guardNotNull(found, `no exit of the disc is ${id}`);
                    const places = [...found];
                    return [id, places.length === 1 ? places[0] || undefined : undefined] as const;
                });
                expect(opened).toEqual(wanted);
                expect(new Set(wanted.map(([, to]) => to)).size).toBeGreaterThan(20);
                expect(leadsNowhere(outputs)).toEqual([]);
                expect(opensAnotherRoom(outputs, worlds)).toEqual(another);
            },
            /* every place of a game: room for a loaded machine, not a budget */
            300_000,
        );
    }

    it('WAYS-03: the check finds a link to a place, and a place with no map', () => {
        const world = [0, 0, 0] as [number, number, number];
        const layer = { id: 'a', name: 'A', rooms: [], affine: [1, 0, 0, 0, 1, 0] as [number, number, number, number, number, number] };
        const place = (id: string, landmarks: Array<Record<string, unknown>>) =>
            ({ kind: 'location', id, location: { name: id, map: { viewBox: [1, 1], layers: [{ ...layer, landmarks: landmarks.map(l => ({ world, label: 'x', kind: 'exit', ...l })) }] } } }) as unknown as AssetOutput;
        expect(leadsNowhere([place('a', [{ id: 'x', links: [{ label: 'To b', to: 'b' }, { label: 'y', to: 'y' }] }, { id: 'y', opensPlace: 'c' }]), place('b', [{ id: 'z', area: 'a' }])])).toEqual(['a x: link to b', 'a y: opens c']);
    });
});

const GAMES: ReadonlyArray<{ name: string; extractor: () => AssetExtractor; discs: readonly string[] }> = [
    { name: 'XG-31: Xenogears, disc 1', extractor: xgExtractor, discs: ['XG_CD1_ROM'] },
    { name: 'XG-31: Xenogears, disc 2', extractor: xgExtractor, discs: ['XG_CD2_ROM'] },
    { name: 'CC-31: Chrono Cross, both discs', extractor: ccExtractor, discs: ['CC_CD1_ROM', 'CC_CD2_ROM'] },
    { name: 'VS-28: Vagrant Story', extractor: vsExtractor, discs: ['VS_ROM'] },
];

describe('one door, one pin', () => {
    for (const { name, extractor, discs } of GAMES) {
        const paths = discs.flatMap(v => process.env[v] || []);
        it.runIf(paths.length === discs.length)(
            `${name}: no two ways out of any room are pinned on one spot`,
            () => {
                const inputs = paths.map(discFile);
                const game = extractor();
                const places = game.listAssets(inputs, 'folder').assets.filter(a => !a.id.startsWith('picture-'));
                const spots = waysOutBySpot(places.flatMap(a => game.buildAsset(a.id, inputs)));
                expect(spots.length).toBeGreaterThan(100);
                expect(spots.filter(([, labels]) => labels.length > 1).map(([at, labels]) => `${at}: ${labels.join(' | ')}`)).toEqual([]);
            },
            /* every place of a game: room for a loaded machine, not a budget */
            300_000,
        );
    }
});

/** Each way out that names another place, once: "from > to", by name. */
function namedWays(outputs: readonly AssetOutput[]): string[] {
    const places = outputs.flatMap(out => (out.kind === 'location' ? [out.location] : []));
    const names = new Set(places.map(p => p.name));
    const ways = places.flatMap(({ name, map }) =>
        (map?.layers ?? []).flatMap(layer =>
            layer.landmarks
                .filter(p => p.kind === 'exit' && p.label.startsWith('To '))
                .flatMap(p => [p.label, p.label.replace(/ \([^()]*\)$/, '')].flatMap(l => l.slice(3).split(' or ')))
                .filter(to => names.has(to) && to !== name)
                .map(to => `${name} > ${to}`),
        ),
    );
    return [...new Set(ways)].sort();
}

const back = (way: string) => way.split(' > ').reverse().join(' > ');

/*
 * A door named for the wrong place, or for one a scene carries the player to, is one no door leads back from.
 * Each that is right is listed; one no longer needed fails. A World Map marks its ways in by their own names,
 * so what joins one is left out. Castlevania's two one-way doors are held back already, and its rooms take a minute.
 */
const ONE_WAY: ReadonlyArray<{ name: string; extractor: () => AssetExtractor; discs: readonly string[]; outside: RegExp; right: readonly string[] }> = [
    {
        name: 'XG-34: Xenogears',
        extractor: xgExtractor,
        discs: ['XG_CD1_ROM'],
        /* no player gets into the debug rooms, which open on everything */
        outside: /World of|Scenario & Debug Chambers/,
        /* boarding the ship, or leaving it or a town by a scene: all places known by then */
        right: [
            "'Ethos' Dig Site & Zeboim Lighthouse > Sand Cruiser Yggdrasil",
            'Aveh-Kislev Border & Mountain Fleet > Sand Cruiser Yggdrasil',
            'Babel Tower > Nortune (Kislev Capital)',
            'Babel Tower > Sand Cruiser Yggdrasil',
            "Bart's Lair > Sand Cruiser Yggdrasil",
            "Hermit's Hole, Sargasso & Gate Caves > Sand Cruiser Yggdrasil",
            'Kislev Gear Dock & Goliath Factory > Sand Cruiser Yggdrasil',
            'Nisan & Road to Nisan > Sand Cruiser Yggdrasil',
            'Nortune (Kislev Capital) > Kislev Gear Dock & Goliath Factory',
            'Nortune D-Block Sewers > Kislev Gear Dock & Goliath Factory',
            'Sand Cruiser Yggdrasil > Dazil, Aveh Desert & Duneman Isle',
            'Snowfield Hideout & Mass Driver > Sand Cruiser Yggdrasil',
            'Snowfield Hideout & Mass Driver > Thames (Sea Supply Ship)',
            /* the lift between them (field 554), which goes either way by what the player picks, not by a door */
            "Soylent System & Krelian's Lab > Etrenank (Solaris Capital)",
            'Thames (Sea Supply Ship) > Sand Cruiser Yggdrasil',
            "The 'Ethos' H.Q. > Sand Cruiser Yggdrasil",
        ],
    },
    { name: 'CC-34: Chrono Cross', extractor: ccExtractor, discs: ['CC_CD1_ROM', 'CC_CD2_ROM'], outside: /World Map/, right: ["Death's Door > The Dead Sea"] },
    { name: 'LOM-27: Legend of Mana', extractor: lomExtractor, discs: ['LOM_ROM'], outside: /World Map/, right: [] },
    {
        name: 'VS-29: Vagrant Story',
        extractor: vsExtractor,
        discs: ['VS_ROM'],
        outside: /^$/,
        /* a room of the mines has an area's name for its title; the Iron Maiden's last room lets the player out */
        right: ['Abandoned Mines B1 > Escapeway', 'Iron Maiden B3 > The Keep'],
    },
    /* an era is Chrono Trigger's World Map */
    { name: 'Chrono Trigger', extractor: ctExtractor, discs: ['CT_ROM'], outside: / (A\.D\.|B\.C\.) — /, right: [] },
];

describe('a door that names a place has a door back from it', () => {
    for (const { name, extractor, discs, outside, right } of ONE_WAY) {
        const paths = discs.flatMap(v => process.env[v] || []);
        it.runIf(paths.length === discs.length)(
            name,
            () => {
                const inputs = paths.map(discFile);
                const game = extractor();
                const places = game.listAssets(inputs, 'folder').assets.filter(a => !a.id.startsWith('picture'));
                const ways = namedWays(places.flatMap(a => game.buildAsset(a.id, inputs)));
                expect(ways.length).toBeGreaterThan(1);
                expect(ways.filter(way => !outside.test(way) && !ways.includes(back(way)))).toEqual(right);
            },
            /* every place of a game: room for a loaded machine, not a budget */
            300_000,
        );
    }
});
