import { namesMatcher } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { shNamedFromStep } from './guide.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { shPack } from './pack.js';
import { shStepOver } from './steps.js';

/* The app switches a plugin off that takes over 3 s to load, and every game of this plugin loads at once. */
const STEPS = WALKTHROUGH.flatMap(c => c.steps);

describe('what is worked out as the plugin loads', () => {
    it('SH1-26: works out what shows a step over once, however many later steps ask', () => {
        for (const { id } of STEPS) expect(shStepOver(id), id).toBe(shStepOver(id));
    });

    it('SH1-26: finds the step that first names a thing as a search of every step would', () => {
        const pages = shPack.catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        const gateOf = (name: string): string => JSON.stringify(shNamedFromStep(name).revealWhen);
        const first = (name: string) => pages.findIndex(step => namesMatcher([name])(`${step.title} ${step.text ?? ''}`));
        const labels = [...shPack.catalogue.items.map(i => i.label), 'the Gas Tank', 'the Axe', 'Kaufmann’s Key', "Kaufmann's Key", 'A nothing'];
        /* by the text of the step it is found in: what is asked of that whole text is found in the same place */
        for (const label of labels) {
            const at = first(label);
            const step = pages[at];
            expect(gateOf(label), label).toBe(step === undefined ? undefined : gateOf(step.title));
        }
        expect(labels.filter(label => first(label) > 0).length).toBeGreaterThan(20);
    });
});
