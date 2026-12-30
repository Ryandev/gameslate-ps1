import fs from 'node:fs';
import type { AssetOutput, InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { ccExtractor } from './chrono-cross/assets.js';
import { ctExtractor } from './chrono-trigger/assets.js';
import { lomExtractor } from './legend-of-mana/assets.js';
import { vsExtractor } from './vagrant-story/assets.js';
import { xgExtractor } from './xenogears/assets.js';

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
