import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { checkCatalogue, createEvaluationContext, createPackViewContext, evaluate, layoutSlotViews, namesMatcher, spoilerProblems, themeProblems, themesTooClose, unseenNames, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import { CLAIRES_DISC, seedRe2Console, type Console } from './console.fixtures.js';
import { RE2_PLAYER, RE2_SAVE, RE2_SYSTEM } from './addresses.js';
import { re2Pack } from './pack.js';
import { readRe2Raw } from './raw.js';
import { readRe2Floors } from './sheets.js';
import { re2State } from './source.js';
import { RE2_ITEMS } from './items.js';
import { RE2_BOX, RE2_NAMED_ANYWAY, re2ItemLabel, re2ThingLabel } from './things.js';

/** One of the build's own checks of the plugin's code: what it finds, or nothing. */
type Finder<Name extends string> = Record<Name, (files: string[], root: string) => string | undefined>;

const { catalogue } = re2Pack;
function stateOf(psx: Console = seedRe2Console()): GameState {
    const raw = readRe2Raw(psx.memory);
    const state = raw && re2State(raw, 1, () => readRe2Floors(psx.memory));
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}
const strip = (state: GameState) => re2Pack.ui?.statusStrip?.(state, createPackViewContext(catalogue, {}, {}));
const drawn = (state: GameState): string[] =>
    catalogue.inventoryLayouts.flatMap(layout =>
        layout.kind === 'slotGrid' ? layoutSlotViews(layout, state, createEvaluationContext(catalogue, state)).map(v => catalogue.items.find(i => i.id === v.id)?.label ?? v.id) : [],
    );

describe('Resident Evil 2’s pages', () => {
    it('RE2-18: is a catalogue the app takes, that names nothing it holds back, and a look of its own', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(spoilerProblems(catalogue, { entryNames: true, allowedNames: RE2_NAMED_ANYWAY })).toEqual([]);
        expect(themeProblems(re2Pack.theme ?? {})).toEqual([]);
        expect(themesTooClose(plugin.packs.map(p => ({ id: p.id, theme: p.theme ?? {} })))).toEqual([]);
    });

    it('RE2-18: gives every value the decoder reads a label', () => {
        const known = new Set([...catalogue.counters, ...catalogue.items].map(c => c.id));
        const state = stateOf();
        const read = [...Object.keys(state.counters ?? {}), ...(state.inventory ?? [])];
        expect(read.length).toBeGreaterThan(8);
        expect(read.filter(id => !known.has(id))).toEqual([]);
        expect(Object.keys(state.flagSets ?? {}).filter(id => !catalogue.flagSets?.includes(id))).toEqual([]);
    });

    it('RE2-18: draws what is carried and nothing else, and names no other thing', () => {
        const state = stateOf();
        expect(drawn(state)).toEqual(['Handgun', 'Shotgun', 'Handgun Bullets', 'Lighter', 'Spade Key']);
        const keys = catalogue.items.filter(i => i.category === 'Keys and other things');
        expect(keys.length).toBeGreaterThan(20);
        expect(keys.filter(i => i.revealWhen === undefined)).toEqual([]);
        const title = seedRe2Console();
        title.setSystem(0);
        expect(drawn(stateOf(title))).toEqual([]);
    });

    const nameOf = (id: string, state: GameState) => {
        const { revealWhen } = catalogue.items.find(i => i.id === id) ?? {};
        return revealWhen && evaluate(revealWhen, state, createEvaluationContext(catalogue, state));
    };
    const bare = { ...stateOf(), inventory: ['handgun-leon'], counters: {} };

    it('RE2-32: names what tells nothing whatever is carried, and a key only once it is carried or put in the box', () => {
        const plain = catalogue.items.filter(i => i.category !== 'Keys and other things' && nameOf(i.id, bare) === 'met').map(i => i.id);
        const herbs = [...RE2_ITEMS.values()].filter(id => id.includes('herb'));
        expect(plain.sort()).toEqual(['knife', 'handgun-leon', 'handgun-claire', 'handgun-bullets', 'handgun-parts', 'ink-ribbon', 'first-aid-spray', ...herbs].sort());
        expect([...new Set(plain.map(re2ThingLabel))].sort()).toEqual([...new Set(RE2_NAMED_ANYWAY)].sort());
        expect(nameOf('diamond-key', bare)).not.toBe('met');
        expect(nameOf('diamond-key', { ...bare, inventory: ['diamond-key'] })).toBe('met');
        expect(nameOf('diamond-key', { ...bare, counters: { [`${RE2_BOX}diamond-key`]: 1 } })).toBe('met');
    });

    it('RE2-40: names no weapon before it, or what is only for it, is carried or in the box, and then with all that goes with it', () => {
        const waiting = catalogue.items.filter(i => i.category !== 'Keys and other things' && !RE2_NAMED_ANYWAY.includes(i.label)).map(i => i.id);
        expect(waiting).toEqual(expect.arrayContaining(['shotgun', 'rocket-launcher', 'gatling-gun', 'magnum-bullets', 'acid-rounds', 'fuel-tank']));
        expect(waiting.filter(id => nameOf(id, bare) === 'met')).toEqual([]);
        for (const id of waiting) for (const state of [{ ...bare, inventory: [id] }, { ...bare, counters: { [`${RE2_BOX}${id}`]: 1 } }]) expect(nameOf(id, state), id).toBe('met');
        const armed = { ...bare, inventory: ['handgun-leon', 'custom-shotgun'] };
        expect(waiting.filter(id => nameOf(id, armed) === 'met').sort()).toEqual(['custom-shotgun', 'shotgun', 'shotgun-parts', 'shotgun-shells']);
    });

    it('RE2-40: gives no weapon’s name away on a pin, in a step or in any words of the Manual but its own', () => {
        const hidden = unseenNames({ catalogue, state: bare, ctx: createEvaluationContext(catalogue, bare), level: 'left', isRevealed: () => false, unvisitedAreas: [] });
        const isHeldBack = namesMatcher(hidden);
        const labels = [...RE2_ITEMS].filter(([, id]) => /shotgun|magnum|grenade|rounds|launcher|bowgun|colt|sparkshot|submachine|flamethrower|gatling|fuel/.test(id)).map(([item]) => re2ItemLabel(item));
        expect(labels.length).toBeGreaterThan(20);
        expect(labels.filter(label => !isHeldBack(label))).toEqual([]);
        const namesOne = namesMatcher([...labels, 'Colt']);
        const steps = catalogue.walkthrough?.chapters.flatMap(c => c.steps.flatMap(s => [s.title, s.text ?? ''])) ?? [];
        const others = (catalogue.reference ?? []).flatMap(s => [s.intro ?? '', ...s.entries.filter(e => !labels.includes(e.title)).flatMap(e => [e.title, e.summary ?? '', ...(e.notes ?? [])])]);
        expect(steps.length).toBeGreaterThan(80);
        expect([...steps, ...others].filter(namesOne)).toEqual([]);
    });

    it('RE2-36: lists a key that is left in the item box, by name, and none that isn’t there', () => {
        const box = catalogue.inventoryLayouts.find(l => l.id === 'item_box');
        if (box?.kind !== 'counters') throw new Error('no item box');
        const psx = seedRe2Console();
        psx.setSlots(RE2_SAVE.box.at, [[89, 1]]);
        const state = stateOf(psx);
        const shown = box.counters.filter(id => state.counters?.[id] !== undefined);
        expect(shown.map(id => catalogue.counters.find(c => c.id === id)?.label)).toContain('Spade Key');
        expect(box.hideMissing).toBe(true);
        const reveal = catalogue.counters.find(c => c.id === `${RE2_BOX}diamond-key`)?.revealWhen;
        expect(reveal && evaluate(reveal, state, createEvaluationContext(catalogue, state))).not.toBe('met');
    });

    it('RE2-33: puts no number on a key, and one on what lies several to a square', () => {
        const counted = catalogue.items.filter(i => i.count !== undefined).map(i => i.id);
        expect(counted).toEqual(expect.arrayContaining(['small-key', 'handgun-leon', 'handgun-bullets', 'green-herb']));
        expect(counted.filter(id => ['spade-key', 'lighter', 'unicorn-medal', 'knife'].includes(id))).toEqual([]);
        expect(catalogue.items.filter(i => i.category === 'Keys and other things' && i.count !== undefined).map(i => i.id)).toEqual(['small-key']);
    });

    it('RE2-35: every file is code the plugin’s build takes', async () => {
        const root = path.resolve(import.meta.dirname, '../..');
        /* asked for, not guessed: a checkout may have no `node_modules` */
        const checks = path.dirname(createRequire(import.meta.url).resolve('@mabelguide/sdk/build'));
        const { findUnboundedCalls } = (await import(path.join(checks, 'spread-limit.mjs'))) as Finder<'findUnboundedCalls'>;
        const { findTypeAssertions } = (await import(path.join(checks, 'type-assertions.mjs'))) as Finder<'findTypeAssertions'>;
        const files = fs.readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts') && !/\.(test|fixtures)\.ts$/.test(f));
        expect(files.length).toBeGreaterThan(20);
        const paths = files.map(f => path.join(import.meta.dirname, f));
        expect([findUnboundedCalls(paths, root), findTypeAssertions(paths, root)]).toEqual([undefined, undefined]);
    });

    it('RE2-18: says the place, the Condition and the story in one line, and warns in Danger', () => {
        expect(strip(stateOf())).toMatchObject({ label: 'Police Station', detail: 'Fine · Leon A', detailShort: 'Fine', tone: 'normal' });
        const hurt = seedRe2Console(CLAIRES_DISC);
        hurt.player(RE2_PLAYER.life, 2, 20);
        expect(strip(stateOf(hurt))).toMatchObject({ detail: 'Danger · Claire A', tone: 'warning' });
        expect(re2Pack.describeState?.(stateOf(hurt))).toEqual(['at the Police Station, in the story the game calls Claire A', 'Condition: Danger']);
        const dead = seedRe2Console();
        dead.setSystem(RE2_SYSTEM.inRoom | RE2_SYSTEM.gameOver);
        expect(strip(stateOf(dead))?.label).toBe('Game over');
        const title = seedRe2Console();
        title.setSystem(0);
        expect(strip(stateOf(title))).toBeNull();
        expect(re2Pack.describeState?.(stateOf(title))).toEqual([]);
    });
});
