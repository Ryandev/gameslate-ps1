import fs from 'node:fs';
import path from 'node:path';
import { CatalogueSchema, resolveNamedConditions, type Catalogue, type Condition, type GamePack } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { ff8Pack } from './final-fantasy-viii/pack.js';
import plugin from './live.js';
import { withNamedConditions } from './named-conditions.js';
import { shPack } from './silent-hill/pack.js';

/** Not a budget: room to read every game's pack twice on a busy machine. */
const EVERY_GAME_MS = 180_000;

const packOf = (revealWhens: readonly Condition[], conditions?: Record<string, Condition>): GamePack => ({
    ...shPack,
    catalogue: {
        ...shPack.catalogue,
        walkthrough: undefined,
        reference: [],
        items: revealWhens.map((revealWhen, i) => ({ id: `item_${i}`, label: `Item ${i}`, revealWhen })),
        inventoryLayouts: [],
        counters: [],
        chips: [],
        ...(conditions ? { conditions } : {}),
    },
});
const gatesOf = ({ items }: Catalogue) => items.map(i => i.revealWhen);

const [a, b, c]: readonly Condition[] = [{ flag: 'a' }, { flag: 'bellRung' }, { flag: 'gateOpen' }];
const later: Condition = { any: [b as Condition, c as Condition] };

describe('LOAD-04: a condition several places share is told once', () => {
    it('names it in every place, and leaves what is used once as it is', () => {
        const once: Condition = { all: [a as Condition, b as Condition] };
        const { catalogue } = withNamedConditions(packOf([later, once, later]));
        expect(gatesOf(catalogue)).toEqual([{ ref: 'c0' }, once, { ref: 'c0' }]);
        expect(catalogue.conditions).toEqual({ c0: later });
    });

    it('names one that says the same in another object', () => {
        const { catalogue } = withNamedConditions(packOf([later, structuredClone(later)]));
        expect(gatesOf(catalogue)).toEqual([{ ref: 'c0' }, { ref: 'c0' }]);
        expect(catalogue.conditions).toEqual({ c0: later });
    });

    it('names a single test too, and only where the names are shorter than what they stand for', () => {
        const single: Condition = { flag: 'theBellHasRung' };
        const twice = packOf([single, single]);
        expect(withNamedConditions(twice)).toBe(twice);
        const four = packOf([single, { not: single }, single, single]);
        const { catalogue } = withNamedConditions(four);
        expect(gatesOf(catalogue)).toEqual([{ ref: 'c0' }, { not: { ref: 'c0' } }, { ref: 'c0' }, { ref: 'c0' }]);
        expect(JSON.stringify(catalogue).length).toBeLessThan(JSON.stringify(four.catalogue).length);
        /* a name as long as the test saves nothing, however often it is asked */
        const short = packOf(Array.from({ length: 9 }, () => a as Condition));
        expect(withNamedConditions(short)).toBe(short);
    });

    it('names one a step of the walkthrough shows for', () => {
        const pack = packOf([later]);
        const walkthrough: Catalogue['walkthrough'] = { chapters: [{ id: 'one', title: 'One', steps: [{ id: 's', title: 'Ring it', text: 'By the rope.', when: later }, { id: 't', title: 'Go in', text: 'By the gate.', done: later }] }] };
        const { catalogue } = withNamedConditions({ ...pack, catalogue: { ...pack.catalogue, walkthrough } });
        expect(catalogue.walkthrough?.chapters[0]?.steps).toEqual([{ id: 's', title: 'Ring it', text: 'By the rope.', when: { ref: 'c0' } }, { id: 't', title: 'Go in', text: 'By the gate.', done: { ref: 'c0' } }]);
    });

    it('names one inside another, in the table too', () => {
        const outer: Condition = { any: [a as Condition, later] };
        const { catalogue } = withNamedConditions(packOf([outer, later, outer]));
        const [first, second, third] = gatesOf(catalogue);
        expect(first).toEqual(third);
        expect(second).not.toEqual(first);
        expect(Object.values(catalogue.conditions ?? {})).toContainEqual({ any: [a, second] });
    });

    it('names one a thing’s card asks for in its places and its pins', () => {
        const pack = packOf([later]);
        const itemGuide = [{ id: 'about', title: 'Rope', summary: 'Long.', rows: [{ label: 'Attic', detail: 'Lies there.', revealWhen: later }], pins: [{ pinId: 'p', locationId: 'l', when: later }, { pinId: 'q', locationId: 'l' }] }];
        const { catalogue } = withNamedConditions({ ...pack, catalogue: { ...pack.catalogue, itemGuide } });
        expect(catalogue.itemGuide?.[0]).toMatchObject({ rows: [{ revealWhen: { ref: 'c0' } }], pins: [{ pinId: 'p', when: { ref: 'c0' } }, { pinId: 'q' }] });
    });

    it('names one a mission’s “Show on Map” asks for', () => {
        const pack = packOf([later]);
        const [mission] = ff8Pack.catalogue.missions;
        if (!mission) throw new Error('no mission');
        const { catalogue } = withNamedConditions({ ...pack, catalogue: { ...pack.catalogue, missions: [{ ...mission, pins: [{ pinId: 'p', locationId: 'l', when: later }, { pinId: 'q', locationId: 'l' }] }] } });
        expect(catalogue.missions[0]?.pins).toEqual([{ pinId: 'p', locationId: 'l', when: { ref: 'c0' } }, { pinId: 'q', locationId: 'l' }]);
    });

    it('names one a quest is missed by, and one a thing of a set is had or waits by; one asked once stays as it is', () => {
        const once: Condition = { all: [b as Condition, { not: c as Condition }] };
        const pack = packOf([]);
        const [mission] = ff8Pack.catalogue.missions;
        if (!mission) throw new Error('no mission');
        const missions = [later, once].map((failed, i) => ({ id: `quest_${i}`, title: mission.title, group: mission.group, done: { flag: 'over' } as const, failed }));
        const entries = [{ id: 'rope', name: 'Rope', collectedBy: later, revealWhen: later }, { id: 'bell', name: 'Bell', collectedBy: { has: 'bell' } }];
        const { catalogue } = withNamedConditions({ ...pack, catalogue: { ...pack.catalogue, missions, collectibles: [{ id: 'set', title: 'Set', noun: 'thing', entries }, { id: 'bare', title: 'Bare', noun: 'thing' }] } });
        expect(catalogue.conditions).toEqual({ c0: later });
        expect(catalogue.missions.map(m => m.failed)).toEqual([{ ref: 'c0' }, once]);
        expect(catalogue.collectibles).toEqual([{ id: 'set', title: 'Set', noun: 'thing', entries: [{ ...entries[0], collectedBy: { ref: 'c0' }, revealWhen: { ref: 'c0' } }, entries[1]] }, { id: 'bare', title: 'Bare', noun: 'thing' }]);
    });

    it('leaves the pack it is given alone, and hands on one that shares nothing', () => {
        const pack = packOf([later, later]);
        const before = structuredClone(pack.catalogue);
        withNamedConditions(pack);
        expect(pack.catalogue).toEqual(before);
        const plain = packOf([later]);
        expect(withNamedConditions(plain)).toBe(plain);
    });

    it('keeps the names a pack has of its own, and refuses to write over one', () => {
        expect(withNamedConditions(packOf([later, later], { own: a as Condition })).catalogue.conditions).toEqual({ own: a, c0: later });
        expect(() => withNamedConditions(packOf([later, later], { c0: a as Condition }))).toThrow('a condition of its own called c0');
    });

    it('keeps apart what differs by a number, by what is asked, or by a number and its digits', () => {
        const alike: Condition[] = [
            { counter: 'bellsRung', gte: 1 }, { counter: 'bellsRung', gte: 2 }, { counter: 'bellsRung', lte: 1 },
            { has: 'theOldBell' }, { flag: 'theOldBell' },
            { difficulty: '1' }, { difficulty: 1 as unknown as string },
        ];
        const places = Array.from({ length: 30 }, () => alike).flat();
        const { catalogue } = withNamedConditions(packOf(places));
        expect(Object.values(catalogue.conditions ?? {})).toEqual(alike);
        expect(gatesOf(resolveNamedConditions(catalogue))).toEqual(places);
    });

    /* every game there is, as its own folder writes it: a new one is held to this by being there */
    it('the app reads back just what each game wrote', async () => {
        const written = new Map<string, GamePack>();
        for (const folder of fs.readdirSync(import.meta.dirname).filter(name => fs.existsSync(path.join(import.meta.dirname, name, 'pack.ts')))) {
            const exported: Record<string, unknown> = await import(`./${folder}/pack.ts`);
            for (const one of Object.values(exported)) if (typeof one === 'object' && one !== null && 'catalogue' in one) written.set((one as GamePack).id, one as GamePack);
        }
        expect(plugin.packs.length).toBeGreaterThan(20);
        let named = 0;
        for (const { id, catalogue: told } of plugin.packs) {
            const pack = written.get(id);
            if (!pack) throw new Error(`no pack ${id}`);
            if (Object.keys(told.conditions ?? {}).length > Object.keys(pack.catalogue.conditions ?? {}).length) named++;
            expect(CatalogueSchema.safeParse(told).error, id).toBeUndefined();
            const { conditions: _, ...read } = resolveNamedConditions(told);
            const { conditions: __, ...wrote } = resolveNamedConditions(pack.catalogue);
            expect(read, id).toEqual(wrote);
        }
        /* a game may share nothing that a name would shorten; most do */
        expect(named).toBeGreaterThan(plugin.packs.length / 2);
    }, EVERY_GAME_MS);
});
