import type { Condition } from '@gameslate/sdk';
import { ctFlagBit, type CtFlag, type CtPickup } from './scripts.js';

/*
 * The sealed chests and the things on the ground, as pins (CT-18): what each says and what ticks
 * it, from what its room's script does (`scripts.ts`). Which rooms, which spots and which flags
 * all come off the player's disc.
 */

/** Every flag the rooms' scripts keep, as the decoder streams it. */
export const CT_SCRIPT_FLAGS_SET = 'scriptFlags';

/* How a sealed chest works: Ref and the chest's own card say it from here */
export const CT_SEALED_PAIR_RULE =
    'Examine it in 600 A.D. and say no, open it in 1000 A.D. for the better treasure, then go back and open the 600 A.D. one too.';
export const CT_SEALED_ALONE_RULE = 'It has no partner in another age, so open it straight away.';
const ONE_OF_TWO_RULE = 'You can open only one of the two here.';

export interface CtPickupPinSpec extends CtPickup {
    readonly id: string;
    readonly label: string;
    readonly context?: string;
}

export const ctFlagSet = (flag: CtFlag): Condition => ({
    bit: { set: CT_SCRIPT_FLAGS_SET, ...ctFlagBit(flag) },
});

const anyOf = (conditions: Condition[]): Condition => {
    const [only] = conditions;
    return only && conditions.length === 1 ? only : { any: conditions };
};

/** Done once it is taken, or once taking its partner has emptied it. */
export const ctPickupTaken = ({ flag, goneBy }: CtPickup): Condition =>
    anyOf([flag, ...goneBy].map(ctFlagSet));

/**
 * When it isn't there: its script is waiting for something, or this is the other age. One taken
 * stays on the Map, ticked, whatever its script waits for later; but a room that serves two ages
 * shows only the chest of the age the player is in.
 */
export function ctPickupAbsent(pickup: CtPickup): Condition | undefined {
    const missing = pickup.thereWhen.map(
        ({ flag, isSet }): Condition => (isSet ? { not: ctFlagSet(flag) } : ctFlagSet(flag)),
    );
    if (missing.length === 0) return undefined;
    if (pickup.look === 'sealed' && ageOf(pickup)) return anyOf(missing);
    return { all: [{ not: ctPickupTaken(pickup) }, anyOf(missing)] };
}

/**
 * Which half of a pair a sealed chest is. The 600 A.D. one empties its partner as it's opened, so
 * it sets a flag beside its own; the 1000 A.D. one holds the better treasure or the original,
 * whichever the first left it with.
 */
function ageOf({ lots, sets }: CtPickup): '600 A.D.' | '1000 A.D.' | undefined {
    if (lots.length > 1) return '1000 A.D.';
    return sets.length > 1 ? '600 A.D.' : undefined;
}

function sealedText(pickup: CtPickup, others: readonly CtPickup[]): { name: string; context: string } {
    const age = ageOf(pickup);
    if (age) return { name: `Sealed chest (${age})`, context: CT_SEALED_PAIR_RULE };
    const isOneOfTwo = others.some(o => o !== pickup && o.flag === pickup.flag);
    return { name: 'Sealed chest', context: isOneOfTwo ? ONE_OF_TWO_RULE : CT_SEALED_ALONE_RULE };
}

/** A room's pins, each named by what it holds, as a treasure chest's pin is. */
export function ctPickupPins(
    mapId: number,
    pickups: readonly CtPickup[],
    itemNames: readonly string[],
): CtPickupPinSpec[] {
    const nameItem = (id: number): string => {
        const name = itemNames[id];
        if (!name) throw new RangeError(`item ${id} has no name on the disc`);
        return name;
    };
    return pickups.map(pickup => {
        const holds = pickup.lots.map(lot => lot.map(nameItem).join(' and ')).join(' or ');
        const { name, context } =
            pickup.look === 'sealed' ? sealedText(pickup, pickups) : { name: 'On the ground', context: undefined };
        return {
            ...pickup,
            id: `m${mapId}_${pickup.look}_${pickup.object}_${pickup.flag}`,
            label: `${name}: ${holds}`,
            ...(context ? { context } : {}),
        };
    });
}
