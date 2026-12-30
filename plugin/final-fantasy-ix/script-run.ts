import { FF9_GO, type Ff9Order } from './script.js';

/*
 * What a part of a script comes to at one point of the story. Of its tests only those on the story's number, and
 * the lists by a value the caller gives, are worked out; at any other the part goes both ways.
 */
const RETURN = 0x04;
const [STORY, NUMBER, END] = [[0xdc, 0x00], 0x7d, 0x7f];
const TESTS: ReadonlyMap<number, (story: number, n: number) => boolean> = new Map([
    [0x18, (story, n) => story < n], [0x19, (story, n) => story > n], [0x1a, (story, n) => story <= n], [0x1b, (story, n) => story >= n], [0x20, (story, n) => story === n], [0x21, (story, n) => story !== n],
]);

/** Whether a sum that only asks after the story's number holds; undefined for any other sum. */
function storyTest(sum: Uint8Array | undefined, story: number): boolean | undefined {
    if (sum?.length !== 7 || sum[0] !== STORY[0] || sum[1] !== STORY[1] || sum[2] !== NUMBER || sum[6] !== END) return undefined;
    return TESTS.get(sum[5] ?? 0)?.(story, (sum[3] ?? 0) | ((sum[4] ?? 0) << 8));
}

export interface Ff9Moment {
    readonly story: number;
    /** What a sum is known to come to, for a list of ways on. */
    readonly numberIn?: (sum: Uint8Array) => number | undefined;
}

/** Every order that is reached, the nearest way on first. */
export function ff9Reached(orders: readonly Ff9Order[], { story, numberIn }: Ff9Moment): Ff9Order[] {
    const indexAt = new Map(orders.map((o, i) => [o.at, i]));
    const reached = new Set<number>();
    const visit = (from: number): void => {
        for (let i = from; i < orders.length && !reached.has(i); i++) {
            const order = orders[i];
            if (order === undefined) return;
            reached.add(i);
            if (order.order === RETURN) return;
            if (order.goes === undefined) continue;
            const before = orders[i - 1]?.sum;
            const go = (to: number): void => {
                const next = indexAt.get(to);
                if (next !== undefined) visit(next);
            };
            if (order.order === FF9_GO.byValue || order.order === FF9_GO.byRange) {
                const value = before && numberIn?.(before);
                const ways = value === undefined ? order.goes : [order.goes.find(w => w.value === value) ?? order.goes.at(-1)];
                for (const way of ways) if (way) go(way.to);
                return;
            }
            const [way] = order.goes;
            const isSo = order.order === FF9_GO.always ? undefined : storyTest(before, story);
            const jumps = order.order === FF9_GO.always || isSo === (order.order === FF9_GO.ifSo);
            if (jumps) {
                if (way) go(way.to);
                return;
            }
            if (isSo === undefined) {
                visit(i + 1);
                if (way) go(way.to);
                return;
            }
        }
    };
    visit(0);
    return [...reached].flatMap(i => orders[i] ?? []);
}
