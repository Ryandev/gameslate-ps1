#!/usr/bin/env node
/*
 * Writes the committed registry entry (`plugin/registry/games/<id>/manifest.json` and an empty
 * `hints.json` when none exists) for every PSX game pack. Kept free of the sdk and of `.js` specifiers so plain
 * `node tools/registry-specs.ts` runs directly under Node's built-in TypeScript stripping.
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { BOF4_REGISTRY_LOCATIONS } from '../plugin/breath-of-fire-iv/reached.ts';
import { SOTN_REGISTRY_LOCATIONS } from '../plugin/castlevania-sotn/places.ts';
import { placeReachedWhen } from '../plugin/chrono-cross/missions.ts';
import { CC_REGISTRY_LOCATIONS } from '../plugin/chrono-cross/places.ts';
import { CT_REGISTRY_LOCATIONS } from '../plugin/chrono-trigger/places.ts';
import { FFT_REGISTRY_LOCATIONS } from '../plugin/final-fantasy-tactics/places.ts';
import { FFIV_PLACES, FFIV_WORLD_NAME, FFIV_WORLDS } from '../plugin/final-fantasy-iv/places.ts';
import { FF7_REGISTRY_LOCATIONS } from '../plugin/final-fantasy-vii/places.ts';
import { LOM_REGISTRY_LOCATIONS } from '../plugin/legend-of-mana/places.ts';
import { MGS_REGISTRY_LOCATIONS } from '../plugin/metal-gear-solid/places.ts';
import { RE1_REGISTRY_LOCATIONS } from '../plugin/resident-evil-1/rooms-named.ts';
import { RE2_REGISTRY_LOCATIONS } from '../plugin/resident-evil-2/place-names.ts';
import { SH_REGISTRY_LOCATIONS } from '../plugin/silent-hill/place-names.ts';
import { SPYRO2_PLACES, spyro2Visited } from '../plugin/spyro-2/places.ts';
import { SR_PLACES, srBeenFlag } from '../plugin/soul-reaver/places.ts';
import { SPYRO1_PLACES, spyro1Visited } from '../plugin/spyro-the-dragon/places.ts';
import { SUIKODEN_PLACES, SUIKODEN_WORLDS } from '../plugin/suikoden/places.ts';
import { SUIKODEN_REACHED } from '../plugin/suikoden/visited.ts';
import { SUIKODEN2_PLACES, SUIKODEN2_WORLDS } from '../plugin/suikoden-ii/places.ts';
import { SUIKODEN2_REACHED } from '../plugin/suikoden-ii/visited.ts';
import { VS_REGISTRY_LOCATIONS } from '../plugin/vagrant-story/places.ts';
import { XG_REGISTRY_LOCATIONS } from '../plugin/xenogears/places.ts';

type Locations = Record<string, { name: string; reachedWhen?: unknown }>;

function named(places: Readonly<Record<string, string>>): Locations {
    return Object.fromEntries(Object.entries(places).map(([id, name]) => [id, { name }]));
}

const CommittedSchema = z.object({ locations: z.record(z.object({ reachedWhen: z.unknown() })) });

/**
 * The places with the committed file's `reachedWhen` kept. It's written there by hand: the pack's
 * rule for it imports what plain Node can't load. Tests hold the two the same:
 * castlevania-sotn/story.test.ts (SOTN-102), vagrant-story/source.test.ts (VS-23),
 * legend-of-mana's manual.test.ts (LOM-23), final-fantasy-vii/guide.test.ts (FF7-07),
 * silent-hill/guide.test.ts (SH1-16), resident-evil-2/map.test.ts (RE2-37),
 * metal-gear-solid/guide.test.ts (MGS-30) and resident-evil-1/pack.test.ts (RE1-32).
 */
function withReached(gameId: string, places: Locations): Locations {
    const file = new URL(`../plugin/registry/games/${gameId}/manifest.json`, import.meta.url);
    const { locations } = CommittedSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
    return Object.fromEntries(
        Object.entries(places).map(([id, place]) => {
            const reachedWhen = locations[id]?.reachedWhen;
            return [id, reachedWhen ? { ...place, reachedWhen } : place];
        }),
    );
}

const SPECS = [
    {
        id: 'chrono-cross',
        title: 'Chrono Cross',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: Object.fromEntries(
            Object.entries(CC_REGISTRY_LOCATIONS).map(([id, name]) => {
                const reachedWhen = placeReachedWhen(id);
                return [id, reachedWhen ? { name, reachedWhen } : { name }];
            }),
        ),
    },
    {
        id: 'vagrant-story',
        title: 'Vagrant Story',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: withReached('vagrant-story', named(VS_REGISTRY_LOCATIONS)),
    },
    {
        id: 'legend-of-mana',
        title: 'Legend of Mana',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: withReached('legend-of-mana', named(LOM_REGISTRY_LOCATIONS)),
    },
    {
        id: 'castlevania-sotn',
        title: 'Castlevania: Symphony of the Night',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: withReached('castlevania-sotn', named(SOTN_REGISTRY_LOCATIONS)),
    },
    {
        id: 'final-fantasy-tactics',
        title: 'Final Fantasy Tactics',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: named(FFT_REGISTRY_LOCATIONS),
    },
    {
        id: 'chrono-trigger',
        title: 'Chrono Trigger',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: named(CT_REGISTRY_LOCATIONS),
    },
    {
        id: 'xenogears',
        title: 'Xenogears',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: named(XG_REGISTRY_LOCATIONS),
    },
    {
        id: 'final-fantasy-vii',
        title: 'Final Fantasy VII',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: withReached('final-fantasy-vii', named(FF7_REGISTRY_LOCATIONS)),
    },
    {
        id: 'silent-hill',
        title: 'Silent Hill',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: withReached('silent-hill', named(SH_REGISTRY_LOCATIONS)),
    },
    {
        id: 'resident-evil-2',
        title: 'Resident Evil 2',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: withReached('resident-evil-2', named(RE2_REGISTRY_LOCATIONS)),
    },
    {
        /* a field's name comes with its map, from the player's disc */
        id: 'final-fantasy-ix',
        title: 'Final Fantasy IX',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: { 'world-map': { name: 'World Map' }, 'world-map-later': { name: 'World Map' }, 'world-map-last': { name: 'World Map' } },
    },
    {
        /* a field's name comes with its map, from the player's disc */
        id: 'final-fantasy-viii',
        title: 'Final Fantasy VIII',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: { 'world-map': { name: 'World Map' }, 'world-map-1': { name: 'World Map' }, 'world-map-2': { name: 'World Map' }, 'world-map-3': { name: 'World Map' } },
    },
    {
        id: 'metal-gear-solid',
        title: 'Metal Gear Solid',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: withReached('metal-gear-solid', named(MGS_REGISTRY_LOCATIONS)),
    },
    {
        id: 'resident-evil-1',
        title: 'Resident Evil: Director’s Cut',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: withReached('resident-evil-1', named(RE1_REGISTRY_LOCATIONS)),
    },
    {
        id: 'suikoden',
        title: 'Suikoden',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: Object.fromEntries(
            [...SUIKODEN_PLACES, ...SUIKODEN_WORLDS].map(({ id, name }) => {
                const reachedWhen = SUIKODEN_REACHED.get(id);
                return [id, reachedWhen ? { name, reachedWhen } : { name }];
            }),
        ),
    },
    {
        id: 'breath-of-fire-iv',
        title: 'Breath of Fire IV',
        capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
        locations: BOF4_REGISTRY_LOCATIONS,
    },
    {
        id: 'spyro-the-dragon',
        title: 'Spyro the Dragon',
        capabilities: ['location', 'map_2d', 'objectives', 'stats', 'chat_chips'],
        locations: Object.fromEntries(SPYRO1_PLACES.map(place => [place.id, { name: place.name, reachedWhen: { flag: spyro1Visited(place) } }])),
    },
    {
        id: 'suikoden-ii',
        title: 'Suikoden II',
        capabilities: ['location', 'map_2d', 'objectives', 'stats', 'chat_chips'],
        locations: Object.fromEntries(
            [...SUIKODEN2_PLACES, ...SUIKODEN2_WORLDS].map(({ id, name }) => {
                const reachedWhen = SUIKODEN2_REACHED.get(id);
                return [id, reachedWhen ? { name, reachedWhen } : { name }];
            }),
        ),
    },
    {
        id: 'final-fantasy-iv',
        title: 'Final Fantasy IV',
        capabilities: ['location', 'map_2d', 'inventory', 'stats', 'chat_chips'],
        locations: Object.fromEntries([...FFIV_PLACES, ...FFIV_WORLDS.map(({ id }) => ({ id, name: FFIV_WORLD_NAME }))].map(({ id, name }) => [id, { name }])),
    },
    {
        id: 'spyro-2',
        title: 'Spyro 2: Ripto’s Rage!',
        capabilities: ['location', 'map_2d', 'objectives', 'stats', 'chat_chips'],
        locations: Object.fromEntries(SPYRO2_PLACES.map(place => [place.id, { name: place.name, reachedWhen: { flag: spyro2Visited(place) } }])),
    },
    {
        id: 'soul-reaver',
        title: 'Legacy of Kain: Soul Reaver',
        capabilities: ['location', 'map_2d', 'objectives', 'stats', 'chat_chips'],
        locations: Object.fromEntries(SR_PLACES.map(({ id, name }) => [id, { name, reachedWhen: { flag: srBeenFlag(id) } }])),
    },
];

const out = process.argv[2] ?? 'plugin/registry';
for (const spec of SPECS) {
    const dir = path.join(out, 'games', spec.id);
    fs.mkdirSync(dir, { recursive: true });
    const manifest = {
        schemaVersion: 1,
        gameId: spec.id,
        requiresStateSchema: 2,
        title: spec.title,
        capabilities: spec.capabilities,
        locations: { ...spec.locations, menus: { name: 'Menus' } },
        items: {},
    };
    fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    const hints = path.join(dir, 'hints.json');
    if (!fs.existsSync(hints)) {
        fs.writeFileSync(
            hints,
            `${JSON.stringify({ schemaVersion: 1, gameId: spec.id, hints: [] }, null, 2)}\n`,
        );
    }
}
console.log(`wrote ${SPECS.length} registry entries to ${out}`);
