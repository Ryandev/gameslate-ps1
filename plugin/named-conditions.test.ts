import { CatalogueSchema, resolveNamedConditions, type Catalogue, type Condition, type GamePack } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { sotnPack } from './castlevania-sotn/pack.js';
import { ff7Pack } from './final-fantasy-vii/pack.js';
import { ff8Pack } from './final-fantasy-viii/pack.js';
import plugin from './live.js';
import { withNamedConditions } from './named-conditions.js';
import { re2Pack } from './resident-evil-2/pack.js';
import { shPack } from './silent-hill/pack.js';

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

    /* the biggest, the one with names of its own, and the two that share long ones */
    it.each([sotnPack, ff7Pack, ff8Pack, shPack, re2Pack].map(p => [p.id, p] as const))('%s: the app reads back just what the game wrote', (id, pack) => {
        const told = plugin.packs.find(p => p.id === id)?.catalogue;
        if (!told) throw new Error(`no pack ${id}`);
        expect(Object.keys(told.conditions ?? {}).length).toBeGreaterThan(Object.keys(pack.catalogue.conditions ?? {}).length);
        expect(CatalogueSchema.safeParse(told).error).toBeUndefined();
        const { conditions: _, ...read } = resolveNamedConditions(told);
        const { conditions: __, ...wrote } = resolveNamedConditions(pack.catalogue);
        expect(read).toEqual(wrote);
    });
});
