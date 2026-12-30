import { revealOnly, type Condition, type MapLandmark } from '@mabelguide/sdk';

/*
 * A treasure's pins. Its name says what it is ("Treasure chest") and never what it holds, which waits
 * until it's found, unless the player asks (SPOILERS-19 in the core).
 *
 * The core's card for a pin the game has ticked says only that it's done, so a second pin takes the
 * first one's place then, named by what was in it. It can go once a ticked pin's card shows its
 * `context`.
 */

const TAKEN = '_taken';

export type Treasure = MapLandmark & {
    /** null or undefined when the disc names nothing */
    readonly contents: string | null | undefined;
};

/** The pin that takes a treasure's place once it's taken. */
export const isTakenPin = (pin: Pick<MapLandmark, 'id'>): boolean => pin.id.endsWith(TAKEN);

const eitherOf = (condition: Condition, other: Condition | undefined): Condition =>
    other ? { any: [condition, other] } : condition;

/**
 * The pin of a treasure still to take, and the one that says what was in it. A treasure with a
 * line of its own (`context`) keeps it on the card at every level, so what it holds is a link
 * there, which the level keeps back with the pin it names.
 */
export function treasurePins({ contents, ...pin }: Treasure): MapLandmark[] {
    if (!contents) return [pin];
    const taken = pin.collectedBy;
    const holds = `Holds ${contents}.`;
    if (!taken) return [{ ...pin, context: holds, contextRevealWhen: revealOnly('contents') }];
    const takenId = `${pin.id}${TAKEN}`;
    return [
        {
            ...pin,
            hiddenWhen: eitherOf(taken, pin.hiddenWhen),
            ...(pin.context
                ? { links: [{ label: 'What it holds', to: takenId }] }
                : { context: holds, contextRevealWhen: taken }),
        },
        {
            ...pin,
            id: takenId,
            label: `${pin.label}: ${contents}`,
            hiddenWhen: eitherOf({ not: taken }, pin.hiddenWhen),
            revealWhen: taken,
        },
    ];
}
