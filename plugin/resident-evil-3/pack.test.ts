import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { checkCatalogue, createEvaluationContext, createPackViewContext, evaluate, layoutSlotViews, namesMatcher, spoilerProblems, themeProblems, themesTooClose, unseenNames, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import registry from '../registry/games/resident-evil-3/manifest.json' with { type: 'json' };
import { RE3_PLAYER } from './addresses.js';
import { seedRe3Console, type Console } from './console.fixtures.js';
import { RE3_ITEMS } from './items.js';
import { re3Pack } from './pack.js';
import { RE3_PLACES } from './place-names.js';
import { re3AreaFlag, RE3_AREAS, re3BeenFlag, re3HaveFlag, re3Location } from './places.js';
import { re3PlacesReader } from './program.js';
import { readRe3Raw } from './raw.js';
import { RE3_BOX, re3State } from './source.js';
import { RE3_NAMED_ANYWAY, RE3_WITHIN_ANOTHER, re3ItemLabel, re3ThingLabel } from './things.js';

/** One of the build's own checks of the plugin's code: what it finds, or nothing. */
type Finder<Name extends string> = Record<Name, (files: string[], root: string) => string | undefined>;

const { catalogue } = re3Pack;
function stateOf(psx: Console = seedRe3Console()): GameState {
    const raw = readRe3Raw(psx.memory);
    const state = raw && re3State(raw, 1, re3PlacesReader(psx.memory));
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}
const onTitle = (): Console => {
    const psx = seedRe3Console();
    psx.setSystem(0);
    return psx;
};
const strip = (state: GameState) => re3Pack.ui?.statusStrip?.(state, createPackViewContext(catalogue, {}, {}));
const drawn = (state: GameState): string[] =>
    catalogue.inventoryLayouts.flatMap(layout => (layout.kind === 'slotGrid' ? layoutSlotViews(layout, state, createEvaluationContext(catalogue, state)).map(v => catalogue.items.find(i => i.id === v.id)?.label ?? v.id) : []));

describe('Resident Evil 3’s pages', () => {
    it('RE3-29: is a catalogue the app takes, that names nothing it holds back, and a look of its own', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(spoilerProblems(catalogue, { entryNames: true, allowedNames: [...RE3_NAMED_ANYWAY, ...RE3_WITHIN_ANOTHER] })).toEqual([]);
        expect(themeProblems(re3Pack.theme ?? {})).toEqual([]);
        expect(themesTooClose(plugin.packs.map(p => ({ id: p.id, theme: p.theme ?? {} })))).toEqual([]);
    });

    it('RE3-29: gives every value the decoder reads a label', () => {
        const known = new Set([...catalogue.counters, ...catalogue.items].map(c => c.id));
        const state = stateOf();
        const read = [...Object.keys(state.counters ?? {}), ...(state.inventory ?? [])];
        expect(read.length).toBeGreaterThan(6);
        expect(read.filter(id => !known.has(id))).toEqual([]);
        expect(Object.keys(state.flagSets ?? {}).filter(id => !catalogue.flagSets?.includes(id))).toEqual([]);
    });

    it('RE3-29: draws what is carried and nothing else, and nothing on the title screen', () => {
        expect(drawn(stateOf())).toEqual(['Hand Gun', 'Hand Gun Bullets', 'Ink Ribbon', 'Lockpick']);
        expect(drawn(stateOf(onTitle()))).toEqual([]);
    });

    const nameOf = (id: string, state: GameState) => {
        const { revealWhen } = catalogue.items.find(i => i.id === id) ?? {};
        return revealWhen && evaluate(revealWhen, state, createEvaluationContext(catalogue, state));
    };
    const without = Object.fromEntries(Object.entries(stateOf().flags).map(([id, on]) => [id, id.startsWith('have_') ? false : on]));
    const bare: GameState = { ...stateOf(), inventory: ['handgun'], counters: {}, flags: { ...without, [re3HaveFlag('handgun')]: true }, flagSets: Object.fromEntries((catalogue.flagSets ?? []).map(id => [id, Array.from({ length: 32 }, () => 0)])) };
    const having = (id: string): GameState => ({ ...bare, flags: { ...bare.flags, [re3HaveFlag(id)]: true } });

    it('RE3-30: names what tells nothing whatever is carried, and any other thing only once it is carried, put in the box, or named by a step', () => {
        const named = catalogue.items.filter(i => nameOf(i.id, bare) === 'met').map(i => i.id);
        /* the first step names its key */
        expect(named.filter(id => !RE3_NAMED_ANYWAY.includes(re3ThingLabel(id)))).toEqual(['warehouse-key', 'backdoor-key']);
        expect(RE3_NAMED_ANYWAY.filter(label => !named.map(re3ThingLabel).includes(label))).toEqual([]);
        const waiting = catalogue.items.filter(i => !named.includes(i.id)).map(i => i.id);
        expect(waiting.length).toBeGreaterThan(60);
        for (const id of waiting) expect(nameOf(id, having(id)), id).toBe('met');
        expect(waiting.filter(id => nameOf(id, having('m37-parts-a')) === 'met').sort()).toEqual(['m37-parts-a', 'm37-parts-b', 'western-custom']);
    });

    it('RE3-30: goes on naming a thing that was used up, by what came of it', () => {
        const flags = { ...bare.flags, [re3BeenFlag(2, 12)]: true };
        expect([nameOf('clock-tower-key-bezel', bare), nameOf('clock-tower-key-bezel', { ...bare, flags })]).toEqual(['unmet', 'met']);
    });

    it('RE3-30: a name that is part of a longer one is told with that', () => {
        for (const [longer, name] of [['lighter-oil', 'lighter'], ['rusted-crank', 'crank'], ['vaccine-base', 'vaccine'], ['coded-facility-key', 'facility-key']] as const) {
            expect(RE3_WITHIN_ANOTHER).toContain(re3ThingLabel(name));
            expect(nameOf(name, bare), name).not.toBe('met');
            expect(nameOf(name, having(longer)), name).toBe('met');
        }
    });

    it('RE3-30: gives no weapon’s name away on a pin, in a step or in any words of the Manual but its own', () => {
        const hidden = unseenNames({ catalogue, state: bare, ctx: createEvaluationContext(catalogue, bare), level: 'left', isRevealed: () => false, unvisitedAreas: [] });
        const isHeldBack = namesMatcher(hidden);
        const labels = [...RE3_ITEMS].filter(([, id]) => /shotgun|magnum|launcher|rifle|gatling|thrower|eagle$|western/.test(id)).map(([item]) => re3ItemLabel(item));
        expect(labels.length).toBeGreaterThan(12);
        expect(labels.filter(label => !isHeldBack(label))).toEqual([]);
        const steps = catalogue.walkthrough?.chapters.flatMap(c => c.steps.flatMap(s => [s.title, s.text ?? ''])) ?? [];
        expect(steps.length).toBeGreaterThan(100);
        expect(steps.filter(namesMatcher(labels))).toEqual([]);
    });

    it('RE3-29: lists what is in the item box, a key by its name, and nothing that isn’t there', () => {
        const box = catalogue.inventoryLayouts.find(l => l.id === 'item_box');
        if (box?.kind !== 'counters') throw new Error('no item box');
        const psx = seedRe3Console();
        psx.setSlot('box', 0, 1, [60, 1]);
        const state = stateOf(psx);
        const shown = box.counters.filter(id => state.counters?.[id] !== undefined);
        expect(shown.map(id => catalogue.counters.find(c => c.id === id)?.label).sort()).toEqual(['Green Herb', 'Shotgun Shells', 'Wrench']);
        expect(box.hideMissing).toBe(true);
        const reveal = catalogue.counters.find(c => c.id === `${RE3_BOX}battery`)?.revealWhen;
        expect(reveal && evaluate(reveal, state, createEvaluationContext(catalogue, state))).not.toBe('met');
    });

    it('RE3-29: puts no number on a key, and one on what lies several to a square', () => {
        const counted = catalogue.items.filter(i => i.count !== undefined).map(i => i.id);
        expect(counted).toEqual(expect.arrayContaining(['handgun', 'handgun-bullets', 'green-herb', 'first-aid-box', 'ink-ribbon']));
        expect(counted.filter(id => ['lockpick', 'lighter', 'knife', 'reloading-tool'].includes(id))).toEqual([]);
        expect(catalogue.items.filter(i => i.category === 'Keys and other things' && i.count !== undefined)).toEqual([]);
    });

    it('RE3-29: every file is code the plugin’s build takes', async () => {
        const root = path.resolve(import.meta.dirname, '../..');
        const checks = path.dirname(createRequire(import.meta.url).resolve('@mabelguide/sdk/build'));
        const { findUnboundedCalls } = (await import(path.join(checks, 'spread-limit.mjs'))) as Finder<'findUnboundedCalls'>;
        const { findTypeAssertions } = (await import(path.join(checks, 'type-assertions.mjs'))) as Finder<'findTypeAssertions'>;
        const files = fs.readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts') && !/\.(test|fixtures)\.ts$/.test(f));
        expect(files.length).toBeGreaterThan(20);
        const paths = files.map(f => path.join(import.meta.dirname, f));
        expect([findUnboundedCalls(paths, root), findTypeAssertions(paths, root)]).toEqual([undefined, undefined]);
    });

    it('RE3-36: has every area in the registry, named once a room of it is on the Map', () => {
        const { menus, ...areas } = registry.locations;
        expect(menus).toEqual({ name: 'Menus' });
        expect(areas).toEqual(Object.fromEntries(RE3_AREAS.map(id => [id, { name: RE3_PLACES[id].name, reachedWhen: { flag: re3AreaFlag(id) } }])));
        /* the Map as built says the same */
        for (const id of RE3_AREAS) expect(re3Location(id, [], { x: 0, y: 0, width: 1, height: 1 }, { pins: () => [], shifts: () => ({}) }).reachedWhen, id).toEqual({ flag: re3AreaFlag(id) });
    });

    it('RE3-29: says the place and the Condition in one line, and warns in Danger', () => {
        expect(strip(stateOf())).toMatchObject({ label: 'Police Station', detail: 'Fine', detailShort: 'Fine', tone: 'normal' });
        const hurt = seedRe3Console();
        hurt.player(RE3_PLAYER.life, 2, 10);
        expect(strip(stateOf(hurt))).toMatchObject({ detail: 'Danger', tone: 'warning' });
        expect(re3Pack.describeState?.(stateOf(hurt))).toEqual(['at: Police Station', 'Condition: Danger']);
        expect(strip({ ...stateOf(), flags: { gameOver: true } })?.label).toBe('Game over');
        expect(strip(stateOf(onTitle()))).toBeNull();
        expect(re3Pack.describeState?.(stateOf(onTitle()))).toEqual([]);
    });
});
