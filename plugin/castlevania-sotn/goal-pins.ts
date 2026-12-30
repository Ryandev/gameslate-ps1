import { guardNotNull, type MapLandmark, type Walkthrough } from '@mabelguide/sdk';
import { castleCellId } from './castle-map.js';
import { walkthrough } from './guide/walkthrough.js';
import { buildSotnZoneMap, onCastleMap, SOTN_INVERTED_OVERVIEW_ID, type SotnCastleOverview, type SotnPlacedThings } from './map.js';
import { SOTN_CELL_PX, type SotnParsedZone } from './stage.js';

/*
 * Where Next is, on the whole map (SOTN-123): a step's own pin is on its area's Local map, and the
 * whole map had none for a boss or a lever. A goal pin is drawn only while Next is its step (sdk
 * MAP-421), so the whole map gains one mark, never one a step.
 */

type Goal = NonNullable<MapLandmark['goal']>;

/** Each place and pin a step names, once, in the walkthrough's order. */
export function sotnGoals(guide: Walkthrough): Goal[] {
    const goals = new Map<string, Goal>();
    for (const chapter of guide.chapters)
        for (const { pinId, locationId = chapter.locationId } of chapter.steps)
            if (pinId !== undefined && locationId !== undefined) goals.set(`${locationId}/${pinId}`, { locationId, pinId });
    return [...goals.values()];
}

type Zones = ReadonlyMap<string, SotnParsedZone>;

/** The pin a step names, as its own area's Local map has it. */
function localPin(zone: SotnParsedZone, pinId: string, placed: SotnPlacedThings): MapLandmark {
    const pin = buildSotnZoneMap(zone, undefined, placed).location.map?.layers[0]?.landmarks.find(p => p.id === pinId);
    guardNotNull(pin, () => `${zone.spec.id} has no pin ${pinId} for its step`);
    return pin;
}

const squareOf = (castlePx: number): number => Math.floor(castlePx / SOTN_CELL_PX);

const isSameThing = (a: MapLandmark, b: MapLandmark): boolean =>
    a.category === b.category && a.world.every((v, i) => v === b.world[i]);

/* the pin as the Local map has it, held back with the whole map's own square where that isn't drawn yet */
function standIn({ cell: _localRoom, ...pin }: MapLandmark, goal: Goal, overview: SotnCastleOverview): MapLandmark {
    const [castleX, , minusCastleY] = pin.world;
    const cell = castleCellId({
        tileX: squareOf(castleX),
        tileY: squareOf(-minusCastleY),
        inverted: overview.id === SOTN_INVERTED_OVERVIEW_ID,
    });
    return { ...pin, id: `goal_${pin.id}`, goal, ...(overview.exploredWhen[cell] ? { cell } : {}) };
}

/**
 * A castle's whole map with a pin for each goal in it: the very pin its area's Local map has, so its
 * place, name, picture and reveal are that one's. Where the whole map already pins the thing (a
 * relic, a save room), that pin stands for the goal and is still always there: two would lie on one spot.
 */
export function withSotnGoalPins(overview: SotnCastleOverview, zones: Zones, placed: SotnPlacedThings): SotnCastleOverview {
    const landmarks = [...overview.landmarks];
    for (const goal of sotnGoals(walkthrough)) {
        const own = zones.get(goal.locationId);
        guardNotNull(own, () => `no zone ${goal.locationId} for the goal ${goal.pinId}`);
        /* the prologue is on neither castle's map, and no room leads there */
        if (!onCastleMap(own) || own.spec.inverted !== (overview.id === SOTN_INVERTED_OVERVIEW_ID)) continue;
        const pin = localPin(own, goal.pinId, placed);
        const there = landmarks.findIndex(p => isSameThing(p, pin));
        const pinned = landmarks[there];
        if (pinned) landmarks[there] = { ...pinned, goal: { ...goal, always: true } };
        else landmarks.push(standIn(pin, goal, overview));
    }
    return { ...overview, landmarks };
}
