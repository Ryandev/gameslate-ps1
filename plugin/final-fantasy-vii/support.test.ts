import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ff7Pack } from './pack.js';

const here = new URL('./', import.meta.url);
const RecordSchema = z.object({ features: z.record(z.string(), z.object({ state: z.string(), note: z.string().optional(), seen: z.string().optional() })) });
/** What the app gives every game alike: its tests are the core's. */
const THE_APPS_OWN = ['map.notes', 'map.routes'];

const { catalogue } = ff7Pack;
const share = <T,>(all: readonly T[], has: (one: T) => boolean): number => all.filter(has).length / all.length;
/** The part of a thing the game has that makes a yes of it. */
const MOST = 0.8;

describe('Final Fantasy VII: its support record', () => {
    it('FF7-46: every yes and half names a test that is there', () => {
        const { features } = RecordSchema.parse(JSON.parse(fs.readFileSync(new URL('support.json', here), 'utf8')));
        const claimed = Object.entries(features).filter(([id, { state }]) => ['yes', 'partial'].includes(state) && !THE_APPS_OWN.includes(id));
        const files = [...fs.readdirSync(here).filter(name => name.endsWith('.test.ts')), '../how-to-pads.test.ts'];
        const tests = files.map(name => fs.readFileSync(new URL(name, here), 'utf8')).join('\n');
        /* a test's own name, whatever ids stand before it, ending where the name ends */
        const isThere = (name: string | undefined): boolean => name !== undefined && (tests.includes(`: ${name}',`) || tests.includes(` it('${name}',`));
        /* each place is painted from an angle, and the app turns no such map */
        expect(features['map.rotate']?.state).toBe('no');
        /* the app's straight line to a pin; a way one can walk would be this game's own, and need a test here */
        expect(features['map.routes']?.state).toBe('partial');
        expect(claimed.length).toBeGreaterThan(40);
        expect(claimed.filter(([, { seen }]) => !isThere(/“(.+)”\.$/.exec(seen ?? '')?.[1])).map(([id]) => id)).toEqual([]);
    });

    it('FF7-46: four steps of the story in five tick by themselves', () => {
        const steps = (catalogue.walkthrough?.chapters ?? []).flatMap(chapter => chapter.steps);
        expect(steps.length).toBeGreaterThan(100);
        expect(share(steps, step => step.done !== undefined)).toBeGreaterThan(MOST);
    });

    it('FF7-46: four in five of the fights one can choose have a tick in Missions', () => {
        const told = catalogue.reference.find(section => section.id === 'optional-bosses')?.entries ?? [];
        const ticked = new Set(catalogue.missions.filter(mission => mission.done).map(mission => mission.id));
        expect(told.length).toBeGreaterThan(5);
        expect(share(told, entry => ticked.has(entry.id.replaceAll('-', '_')))).toBeGreaterThan(MOST);
    });

    it('FF7-46: How to Play has four pages of rules beside the buttons', () => {
        const pages = catalogue.reference.find(section => section.id === 'how_to_play')?.entries ?? [];
        expect(pages.filter(page => !(page.rows ?? []).some(row => row.buttons)).length).toBeGreaterThanOrEqual(4);
    });

    it('FF7-46: counts the things whose card opens the Map as the record does', () => {
        const { features } = RecordSchema.parse(JSON.parse(fs.readFileSync(new URL('support.json', here), 'utf8')));
        const cards = catalogue.itemGuide ?? [];
        const onMap = cards.filter(card => (card.pins ?? []).length > 0 || card.pinId !== undefined).length;
        expect(features['items.showOnMap']?.note).toContain(`${onMap} of ${cards.length} things`);
    });
});
