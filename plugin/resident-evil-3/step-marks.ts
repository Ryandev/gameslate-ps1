import type { Condition, MapLandmark } from '@mabelguide/sdk';
import type { Re2Page } from '../resident-evil-2/pages.js';
import { re2BoundsOf, re2RealDots } from '../resident-evil-2/room-drawings.js';
import type { Re2PlacedPlan } from '../resident-evil-2/room-joins.js';
import { re2BestOn, type Re2SetPin } from '../resident-evil-2/set-out.js';
import { re3PageNumberOf } from './pages.js';
import { re3BeenFlag, re3GoalCell, re3HereFlag, re3NearestTo, re3ShownFlag, type Re3Page } from './places.js';
import type { Re3NamedRoom } from './rooms-named.js';

/*
 * The mark of each step on the Map, for the games that are laid out room by room: on its thing until the room is been in, and in the middle
 * of its room where it has none. While that room isn't drawn it waits on the door that leads there, when the player is next to it, and
 * otherwise in the nearest room that is drawn.
 */

export interface Re3Mark {
    readonly page: Re2Page;
    readonly mark: MapLandmark;
}
/** A door the player can go through, but for a key, and where it is on its page. */
export interface Re3Way {
    readonly from: Re3NamedRoom;
    readonly to: Re3NamedRoom;
    readonly world: MapLandmark['world'];
}
export interface Re3MarkedStep {
    /** The mark's own id: the step's, or one more where the step is at another spot for someone else. */
    readonly id: string;
    /** The step's pin, as Missions asks for it. */
    readonly pinId: string;
    readonly label: string;
    readonly area: string;
    readonly room: Re3NamedRoom;
    /** The pin of what the step is about: it takes the mark over once the room is been in. */
    readonly pin: Pick<Re2SetPin, 'mark'> | undefined;
    /** When the mark is for somebody else's story. */
    readonly notIn?: Condition;
}

const isPlace = (a: Re3NamedRoom, b: Re3NamedRoom): boolean => a.sheet === b.sheet && a.place === b.place;

function middleOf({ plan }: Re2PlacedPlan): MapLandmark['world'] {
    const { x, y, width, height } = re2BoundsOf(plan);
    const best = re2BestOn(re2RealDots(plan), { x: x + width / 2, y: y + height / 2 });
    return [best.x, 0, best.y];
}

interface Ground {
    readonly pages: readonly Re3Page[];
    readonly ways: readonly Re3Way[];
    readonly pageOf: (room: Re3NamedRoom) => Re2Page;
}
type Middles = ReadonlyMap<string, MapLandmark['world']>;
const placeKey = ({ sheet, place }: Re3NamedRoom): string => `${sheet} ${place}`;

interface Near {
    readonly page: Re2Page;
    readonly world: MapLandmark['world'];
    readonly showWhen: Condition;
}
/** The marks that stand in for one in a room that isn't drawn: one on a door of each room beside it, and one in each room of its page. */
function nearMarks({ pages, ways, pageOf }: Ground, middles: Middles, page: Re3Page, goal: Re3NamedRoom): Near[] {
    const isDrawn = ({ sheet, place }: Re3NamedRoom): boolean => pages.some(p => p.sheet === sheet && p.plans.some(({ piece }) => piece === place));
    const isGone: Condition = { not: { flag: re3ShownFlag(goal.sheet, goal.place) } };
    const beside = ways.filter(way => isPlace(way.to, goal) && !isPlace(way.from, goal) && isDrawn(way.from));
    /* a room with two doors there has the mark on one of them */
    const doors = beside.filter((way, i) => beside.findIndex(other => isPlace(other.from, way.from)) === i)
        .map(({ from, world }) => ({ page: pageOf(from), world, isHere: { flag: re3HereFlag(from.sheet, from.place) } satisfies Condition }));
    const others = re3NearestTo(page, goal.place).map(place => ({ sheet: goal.sheet, place }));
    return [
        ...doors.map((door): Near => ({ page: door.page, world: door.world, showWhen: { all: [isGone, door.isHere] } })),
        ...others.flatMap((other, i): Near[] => {
            const world = middles.get(placeKey(other));
            const shown = (at: Re3NamedRoom): Condition => ({ flag: re3ShownFlag(at.sheet, at.place) });
            return world ? [{ page: pageOf(other), world, showWhen: { all: [isGone, shown(other), ...[...others.slice(0, i).map(shown), ...doors.map(d => d.isHere)].map(not => ({ not }))] } }] : [];
        }),
    ];
}

const hiddenIn = (when: readonly (Condition | undefined)[]): { readonly hiddenWhen?: Condition } => {
    const any = when.flatMap(c => c ?? []);
    const [only] = any;
    if (only === undefined) return {};
    return { hiddenWhen: any.length === 1 ? only : { any } };
};

/** Each step's own mark, and those that stand in for it, on the pages of one area. */
export function re3StepMarks(ground: Ground, steps: readonly Re3MarkedStep[]): Re3Mark[] {
    const middles: Middles = new Map(ground.pages.flatMap(({ sheet, plans }) => plans.map((plan): [string, MapLandmark['world']] => [placeKey({ sheet, place: plan.piece }), middleOf(plan)])));
    return steps.flatMap(({ id, pinId, label, area, room, pin, notIn }): Re3Mark[] => {
        const at = ground.pageOf(room);
        const page = ground.pages.find(p => re3PageNumberOf(p) === at.floor);
        const world = pin?.mark.world ?? middles.get(placeKey(room));
        if (!page || !world) return [];
        const told = { label, kind: 'poi', goal: { locationId: area, pinId } } as const;
        return [
            { page: at, mark: { ...told, id, world, cell: re3GoalCell(room.place), ...hiddenIn([notIn, pin && { flag: re3BeenFlag(room.sheet, room.place) }]) } },
            ...nearMarks(ground, middles, page, room).map((n, i): Re3Mark => ({ page: n.page, mark: { ...told, id: `${id}_near_${i + 1}`, world: n.world, ...hiddenIn([notIn, { not: n.showWhen }]) } })),
        ];
    });
}
