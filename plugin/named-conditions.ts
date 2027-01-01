import { guard, guardNotNull, type Catalogue, type Condition, type GamePack } from '@mabelguide/sdk';

/*
 * A pack is written with a condition wherever one goes, and hands the app each one that several places share only once, long or short,
 * where a name takes fewer letters: in the catalogue's `conditions`, with `{ ref }` in every place. The app puts it back as it reads the
 * pack, so nothing asks anything else.
 * Shared means it says the same, word for word, whatever object says it. Only where a thing waits or is over is looked at, and each
 * wording once: a walk of the whole of every catalogue took more of the load than all the rest of it (LOAD-01).
 */

interface Gated {
    readonly revealWhen?: Condition | undefined;
    readonly done?: Condition | undefined;
}

type Entry = NonNullable<Catalogue['itemGuide']>[number];
type Step = NonNullable<Catalogue['walkthrough']>['chapters'][number]['steps'][number];
type Mission = Catalogue['missions'][number];
type Collection = NonNullable<Catalogue['collectibles']>[number];
type Pinned = Pick<Entry, 'pins'>;
const gatesOfPins = ({ pins = [] }: Pinned): Gated[] => pins.map(({ when }) => ({ revealWhen: when }));
/** A thing's card asks in its later places and its pins too: a shop's pin waits for the same on each of its goods. */
const gatesOfCard = (entry: Entry): Gated[] => [...(entry.rows ?? []), ...gatesOfPins(entry)];

/** A quest is over for good by one too, and a thing of a set is had by one. */
const gatesOfMission = (mission: Mission): Gated[] => [...gatesOfPins(mission), { done: mission.failed }];
const gatesOfSet = ({ entries = [] }: Collection): Gated[] => entries.map(({ revealWhen, collectedBy }) => ({ revealWhen, done: collectedBy }));

function gatesIn({ items, counters = [], missions, walkthrough, reference, itemGuide = [], collectibles = [] }: Catalogue): Gated[] {
    const chapters = walkthrough?.chapters ?? [];
    const steps = chapters.flatMap(c => c.steps);
    return [...items, ...counters, ...missions, ...missions.flatMap(gatesOfMission), ...chapters, ...steps, ...steps.map(({ when }) => ({ done: when })), ...reference.flatMap(s => s.entries), ...itemGuide, ...itemGuide.flatMap(gatesOfCard), ...collectibles.flatMap(gatesOfSet)];
}

/** The conditions a condition is made of; none for a single test. */
function partsOf(condition: Condition): readonly Condition[] {
    if ('any' in condition) return condition.any;
    if ('all' in condition) return condition.all;
    return 'not' in condition ? [condition.not] : [];
}

/** Letters of `{"ref":"c123"}`, what a place holds in a named condition's stead. */
const REF_LETTERS = 14;
/** Letters a name takes in the catalogue's list of them, round what it names. */
const ENTRY_LETTERS = 8;

/** A condition as the places say it: one for each wording, however many objects say it. */
interface Told {
    readonly condition: Condition;
    readonly letters: number;
    readonly parts: readonly Told[];
    times: number;
    /** what a place holds: the condition itself, one with names in it, or its own name. Worked out once all places are counted. */
    inPlace?: Condition;
}

/** Whether names are shorter than writing it out in every place. */
const isWorthAName = ({ letters, times }: Told): boolean => (times - 1) * letters > times * REF_LETTERS + ENTRY_LETTERS;

/** Counts what the places say. A condition said before isn't looked into again: its parts are written where it is. */
function counting(): { said: Map<string, Told>; meet: (condition: Condition) => Told } {
    const said = new Map<string, Told>();
    const meet = (condition: Condition): Told => {
        const text = JSON.stringify(condition);
        const known = said.get(text);
        if (known) {
            known.times += 1;
            return known;
        }
        const told: Told = { condition, letters: text.length, parts: partsOf(condition).map(meet), times: 1 };
        said.set(text, told);
        return told;
    };
    return { said, meet };
}

/** The condition with the names of its parts in it; the same object when none has one. */
function withNamesIn({ condition, parts }: Told): Condition {
    if (parts.length === 0) return condition;
    const held = parts.map(inPlaceOf);
    if (held.every((part, i) => part === parts[i]?.condition)) return condition;
    if ('any' in condition) return { any: held };
    if ('all' in condition) return { all: held };
    const [only] = held;
    guardNotNull(only, 'a condition of one part has none');
    return { not: only };
}
const inPlaceOf = (told: Told): Condition => (told.inPlace ??= withNamesIn(told));

/** The pack with each condition its places share told once. The pack given stays as it is. */
export function withNamedConditions(pack: GamePack): GamePack {
    const { catalogue } = pack;
    const { said, meet } = counting();
    for (const { revealWhen, done } of gatesIn(catalogue)) {
        if (revealWhen) meet(revealWhen);
        if (done) meet(done);
    }
    const shared = [...said.values()].filter(isWorthAName);
    if (shared.length === 0) return pack;
    shared.forEach((one, i) => { one.inPlace = { ref: `c${i}` }; });
    const told = (condition: Condition): Condition => {
        const one = said.get(JSON.stringify(condition));
        guardNotNull(one, 'a place whose condition was not counted');
        return inPlaceOf(one);
    };
    const gated = <T extends Gated>(place: T): T => {
        const { revealWhen, done } = place;
        if (!revealWhen && !done) return place;
        return { ...place, ...(revealWhen ? { revealWhen: told(revealWhen) } : {}), ...(done ? { done: told(done) } : {}) };
    };
    const pinned = <T extends Pinned & Gated>(place: T): T => ({ ...gated(place), ...(place.pins ? { pins: place.pins.map(pin => (pin.when ? { ...pin, when: told(pin.when) } : pin)) } : {}) });
    const card = (entry: Entry): Entry => ({
        ...pinned(entry),
        ...(entry.rows ? { rows: entry.rows.map(gated) } : {}),
    });
    const stepped = (step: Step): Step => (step.when ? { ...gated(step), when: told(step.when) } : gated(step));
    const quest = (mission: Mission): Mission => ({ ...pinned(mission), ...(mission.failed ? { failed: told(mission.failed) } : {}) });
    const collection = (set: Collection): Collection => (set.entries ? { ...set, entries: set.entries.map(e => ({ ...gated(e), ...(e.collectedBy ? { collectedBy: told(e.collectedBy) } : {}) })) } : set);
    const { items, counters, missions, walkthrough, reference, itemGuide, collectibles, conditions = {} } = catalogue;
    const named = shared.map((one, i): [string, Condition] => {
        const name = `c${i}`;
        guard(!Object.hasOwn(conditions, name), () => `${pack.id} has a condition of its own called ${name}`);
        return [name, withNamesIn(one)];
    });
    return {
        ...pack,
        catalogue: {
            ...catalogue,
            conditions: { ...conditions, ...Object.fromEntries(named) },
            items: items.map(gated),
            ...(counters ? { counters: counters.map(gated) } : {}),
            missions: missions.map(quest),
            ...(walkthrough ? { walkthrough: { ...walkthrough, chapters: walkthrough.chapters.map(c => ({ ...gated(c), steps: c.steps.map(stepped) })) } } : {}),
            reference: reference.map(section => ({ ...section, entries: section.entries.map(gated) })),
            ...(itemGuide ? { itemGuide: itemGuide.map(card) } : {}),
            ...(collectibles ? { collectibles: collectibles.map(collection) } : {}),
        },
    };
}
