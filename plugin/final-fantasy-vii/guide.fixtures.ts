import { createEvaluationContext, findNextStep, GameManifestSchema, namesMatcher, reachedAreas, unseenNames, type Catalogue, type GameState, type LocationMeta } from '@mabelguide/sdk';
import registry from '../registry/games/final-fantasy-vii/manifest.json';
import { seedFf7Console } from './console.fixtures.js';
import { FF7_ALL_GROUPS } from './evidence.js';
import { ff7NextFlag, withFf7Next } from './next-flag.js';
import { ff7Pack } from './pack.js';
import { readFf7Raw } from './raw.js';
import { ff7State } from './source.js';
import { ff7FieldLocation, FF7_MARKS_SET } from './places.js';
import type { Ff7Mark } from './field-finds.js';
import { PEOPLE } from './notes/story.js';
import { FF7_STEP_SHOWN } from './steps.js';
import { FF7_PEOPLE, FF7_SAFE_TO_NAME } from './things.js';

/* The guide as the app reads it, over the made-up console. */

const { catalogue } = ff7Pack;

/** The made-up console's state with the story at `story`, in `field` or on the World Map, holding only `inventory`. */
export function stateAt(story: number, locationId = ff7FieldLocation(0), inventory: readonly string[] = [], flags: GameState['flags'] = {}): GameState {
    const raw = readFf7Raw(seedFf7Console().memory);
    const state = raw && ff7State(raw, 1, FF7_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    const own = Object.entries(state.flags).filter(([flag]) => !flag.startsWith(ff7NextFlag('')));
    return withFf7Next({ ...state, locationId, inventory: [...inventory], flags: { ...Object.fromEntries(own), ...flags }, counters: { ...state.counters, storyProgress: story } });
}

/** The same state with these bits of the save set too. */
export function withMarks(state: GameState, ...marks: readonly Ff7Mark[]): GameState {
    const banks = [...(state.flagSets?.[FF7_MARKS_SET] ?? [])];
    for (const { index, bit } of marks) banks[index] = (banks[index] ?? 0) | (1 << bit);
    return { ...state, flagSets: { ...state.flagSets, [FF7_MARKS_SET]: banks } };
}

export const nextIn = (state: GameState): string | undefined =>
    catalogue.walkthrough && findNextStep(catalogue.walkthrough, state, createEvaluationContext(catalogue, state))?.step.id;

type Places = Readonly<Record<string, Pick<LocationMeta, 'name' | 'reachedWhen'>>>;

/**
 * What the app would hold back of each step while the player is on it, at the spoiler level it starts with:
 * a title, a text or a place that names something it takes for unseen. `fields` are the places a disc gives.
 */
export function heldBack(fields: Places = {}): string[] {
    const places: Places = { ...fields, ...GameManifestSchema.parse(registry).locations };
    let story = 1;
    return (catalogue.walkthrough?.chapters ?? []).flatMap(c => c.steps).flatMap(step => {
        const shown = FF7_STEP_SHOWN[step.id];
        const state = stateAt(Math.max(story, shown?.from ?? 0), step.locationId);
        story = Math.max(story, shown?.story ?? 0);
        const ctx = createEvaluationContext(catalogue, state);
        const seen = new Set([state.locationId, ...reachedAreas(places, state, ctx)]);
        const unvisitedAreas = Object.entries(places).flatMap(([id, { name }]) => (seen.has(id) ? [] : [name]));
        const names = unseenNames({ catalogue, state, ctx, level: 'left', isRevealed: () => false, unvisitedAreas });
        const texts = [step.title, step.text ?? '', places[state.locationId]?.name ?? ''];
        return names.filter(name => texts.some(namesMatcher([name]))).map(name => `${step.id}: ${name}`);
    });
}

/** The catalogue for the sdk's check of what gives a held name away: what is only marked safe to name holds none. */
export function withoutSafeNames(cat: Catalogue): Catalogue {
    const safe = JSON.stringify(FF7_SAFE_TO_NAME);
    return { ...cat, items: cat.items.map(({ revealWhen, ...item }) => (revealWhen === undefined || JSON.stringify(revealWhen) === safe ? item : { ...item, revealWhen })) };
}

/**
 * Names that check may find: a person's own cards bear their name, and the app draws none of someone who isn't
 * there, and the Manual's story and people name each other (`manual.test.ts` holds who is named when). The five key items are in the titles of the steps to get them, which the app holds back until then.
 */
export const FF7_NAMED_ANYWAY: readonly string[] = [...FF7_PEOPLE, ...PEOPLE.map(({ name }) => name), 'Wig', 'PHS', 'Keystone', 'Lunar Harp', 'Huge Materia'];
