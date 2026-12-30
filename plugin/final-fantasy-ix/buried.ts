import { guard, type MapLandmark } from '@mabelguide/sdk';
import { FF9_GO, type Ff9Script } from './script.js';
import { ff9ChocographDug, ff9ChocographFound, FF9_CHOCOGRAPHS } from './side-quests.js';
import { PIN_CATEGORIES } from './pin-categories.js';

/*
 * Where each chocograph's treasure is buried. The World Map's scripts ask which chocograph is chosen, and one list
 * goes from its number, counted from 1, to the two numbers of its spot.
 */
/** The sum "which chocograph is chosen". */
const CHOSEN = [0x7a, 198, 0x7f];
/** The sum that puts a long number by: its kind, where to, "a long number" or "a number", its bytes, "put it there", the end. */
const PUT_BY = { kind: 0xca, long: 0x7e, short: 0x7d, put: 0x2c, at: 3 } as const;

export interface Ff9Buried {
    readonly chocograph: number;
    readonly x: number;
    readonly z: number;
}

function numberIn(sum: Uint8Array | undefined): number | null {
    if (sum?.[0] !== PUT_BY.kind || sum.at(-2) !== PUT_BY.put) return null;
    const view = new DataView(sum.buffer, sum.byteOffset, sum.byteLength);
    if (sum[2] === PUT_BY.long) return view.getInt32(PUT_BY.at, true);
    return sum[2] === PUT_BY.short ? view.getInt16(PUT_BY.at, true) : null;
}

/** Nothing for a script with no such list: a scene of the story's own has none. */
export function ff9Buried({ things }: Pick<Ff9Script, 'things'>): Ff9Buried[] {
    for (const { orders } of things.flatMap(t => t.parts)) {
        const [asks, list] = orders;
        if (!CHOSEN.every((byte, i) => asks?.sum?.[i] === byte) || list?.order !== FF9_GO.byRange) continue;
        return (list.goes ?? []).flatMap(({ value, to }) => {
            if (value === null) return [];
            const from = orders.findIndex(o => o.at === to);
            const [x, z] = [numberIn(orders[from]?.sum), numberIn(orders[from + 1]?.sum)];
            guard(x !== null && z !== null, () => `chocograph ${value} has no spot`);
            return [{ chocograph: value, x, z }];
        });
    }
    return [];
}

export const ff9BuriedPin = (chocograph: number): string => `buried_${chocograph}`;

/** A pin for each spot, there only once its chocograph is the player's. */
export function ff9BuriedPins(spots: readonly Ff9Buried[]): MapLandmark[] {
    return spots.flatMap(({ chocograph, x, z }): MapLandmark[] => {
        const name = FF9_CHOCOGRAPHS[chocograph - 1];
        if (name === undefined) return [];
        return [{
            id: ff9BuriedPin(chocograph), label: `Chocograph ${chocograph}: ${name}`, world: [x, 0, z], kind: 'poi', category: PIN_CATEGORIES.buried, tint: 'yellow',
            collectedBy: ff9ChocographDug(chocograph), hiddenWhen: { not: ff9ChocographFound(chocograph) },
        }];
    });
}
