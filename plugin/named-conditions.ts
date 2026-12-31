import { guard, type Catalogue, type Condition, type GamePack } from '@mabelguide/sdk';

/*
 * A pack is written with a condition wherever one goes, and hands the app each long one that several places share only once: in the
 * catalogue's `conditions`, with `{ ref }` in every place. The app puts it back as it reads the pack, so nothing asks anything else.
 * Shared means the same object: a game that repeats a long condition makes it once. Only where a thing waits or is over is looked at:
 * a walk of the whole of every catalogue took more of the load than all the rest of it (LOAD-01).
 */

interface Gated {
    readonly revealWhen?: Condition | undefined;
    readonly done?: Condition | undefined;
}

type Entry = NonNullable<Catalogue['itemGuide']>[number];
type Pinned = Pick<Entry, 'pins'>;
const gatesOfPins = ({ pins = [] }: Pinned): Gated[] => pins.map(({ when }) => ({ revealWhen: when }));
/** A thing's card asks in its later places and its pins too: a shop's pin waits for the same on each of its goods. */
const gatesOfCard = (entry: Entry): Gated[] => [...(entry.rows ?? []), ...gatesOfPins(entry)];

function gatesIn({ items, counters = [], missions, walkthrough, reference, itemGuide = [] }: Catalogue): Gated[] {
    const chapters = walkthrough?.chapters ?? [];
    return [...items, ...counters, ...missions, ...missions.flatMap(gatesOfPins), ...chapters, ...chapters.flatMap(c => c.steps), ...reference.flatMap(s => s.entries), ...itemGuide, ...itemGuide.flatMap(gatesOfCard)];
}

/** The conditions a condition is made of; none for a single test, which is no longer than a name. */
function partsOf(condition: Condition): readonly Condition[] {
    if ('any' in condition) return condition.any;
    if ('all' in condition) return condition.all;
    return 'not' in condition ? [condition.not] : [];
}

/** The long conditions met in more than one place, in the order they are met again. */
function sharedIn(gates: readonly Gated[]): Condition[] {
    const met = new Set<Condition>();
    const shared = new Set<Condition>();
    const look = (condition: Condition): void => {
        const parts = partsOf(condition);
        if (parts.length === 0 || 'not' in condition) return parts.forEach(look);
        if (met.has(condition)) {
            shared.add(condition);
            return;
        }
        met.add(condition);
        for (const part of parts) look(part);
    };
    for (const { revealWhen, done } of gates) {
        if (revealWhen) look(revealWhen);
        if (done) look(done);
    }
    return [...shared];
}

/** The pack with each condition its places share told once. The pack given stays as it is. */
export function withNamedConditions(pack: GamePack): GamePack {
    const { catalogue } = pack;
    const names = new Map(sharedIn(gatesIn(catalogue)).map((condition, i) => [condition, `c${i}`]));
    if (names.size === 0) return pack;
    const told = (condition: Condition): Condition => {
        const name = names.get(condition);
        return name === undefined ? writtenOut(condition) : { ref: name };
    };
    const writtenOut = (condition: Condition): Condition => {
        if ('any' in condition) return { any: condition.any.map(told) };
        if ('all' in condition) return { all: condition.all.map(told) };
        return 'not' in condition ? { not: told(condition.not) } : condition;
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
    const { items, counters, missions, walkthrough, reference, itemGuide, conditions = {} } = catalogue;
    const named = [...names].map(([condition, name]): [string, Condition] => {
        guard(!Object.hasOwn(conditions, name), () => `${pack.id} has a condition of its own called ${name}`);
        return [name, writtenOut(condition)];
    });
    return {
        ...pack,
        catalogue: {
            ...catalogue,
            conditions: { ...conditions, ...Object.fromEntries(named) },
            items: items.map(gated),
            ...(counters ? { counters: counters.map(gated) } : {}),
            missions: missions.map(pinned),
            ...(walkthrough ? { walkthrough: { ...walkthrough, chapters: walkthrough.chapters.map(c => ({ ...gated(c), steps: c.steps.map(gated) })) } } : {}),
            reference: reference.map(section => ({ ...section, entries: section.entries.map(gated) })),
            ...(itemGuide ? { itemGuide: itemGuide.map(card) } : {}),
        },
    };
}
