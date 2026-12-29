import { guard, guardNotNull, type MapLandmark } from '@gameslate/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { CONSTANTS } from './decomp-addresses.js';
import { shItemNumber } from './items.js';
import { shSheetFinder, type ShMaps } from './map-sheets.js';
import { readShMaps, type ShMapEvent, type ShPoint } from './map-tables.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { SH_PLACED_MAPS } from './places.js';
import { shIsSamePaper, shSheetFlag, type ShSheetPins } from './sheet-maps.js';
import { shArrow, type ShArrow } from './sheets/arrow.js';
import { readShProgram, type ShProgram } from './sheets/program.js';
import { SH_STEP_SPOTS, shSpotWaits, shSpotsPlace, shStepPinId, type ShSpot } from './step-spots.js';
import { SH_SAFE_TO_NAME } from './steps.js';
import { SH_STORY_MARKS } from './story.js';

/*
 * Next's mark on the paper maps: where on the player's disc each step's event is, put on the sheet by the numbers the
 * game places its own arrow with. The pin says the step's title and nothing else.
 */

/** Events this near each other on the sheet are one spot: the two sides of a table, the two leaves of a door. */
const SAME_SPOT_PX = 12;

function isEventOf(spot: ShSpot, event: ShMapEvent): boolean {
    if (spot.kind === 'mark') return event.sets === SH_STORY_MARKS[spot.mark];
    if (spot.kind === 'item') return spot.items.some(item => shItemNumber(item) === event.item);
    return event.state === CONSTANTS.SysState_LoadOverlay && event.toMap === spot.to;
}

interface OnSheet extends Pick<ShArrow, 'x' | 'y'> {
    readonly sheet: number;
}

/** The events of a spot. Of two ways to one place, the way there from the start is the step's: the boat has one more, for coming back to it. */
function eventsOf(spot: ShSpot, maps: ShMaps): readonly ShMapEvent[] {
    const all = (maps.get(spot.map) ?? []).filter(event => event.at !== null && isEventOf(spot, event));
    const first = all.filter(event => !event.isLater);
    return spot.kind === 'door' && first.length > 0 ? first : all;
}

/** Where a step's spot is on its sheet. Every event for it has to be on one sheet and at one place there. */
function placeSpot(step: string, spot: ShSpot, on: (map: number, point: ShPoint) => OnSheet | null, maps: ShMaps): OnSheet {
    const spots = eventsOf(spot, maps).flatMap(({ at }) => (at === null ? [] : [on(spot.map, at)]));
    const [first] = spots;
    guardNotNull(first, () => `no event of map ${spot.map} says where ${step} is`);
    const isThere = (other: OnSheet | null): boolean =>
        other !== null && other.sheet === first.sheet && Math.hypot(other.x - first.x, other.y - first.y) <= SAME_SPOT_PX;
    guard(spots.every(isThere), () => `the events of map ${spot.map} put ${step} in more than one spot`);
    return first;
}

function onSheets(program: ShProgram, maps: ShMaps): (map: number, point: ShPoint) => OnSheet | null {
    const sheetAt = shSheetFinder(maps);
    return (map, { x, z }) => {
        const sheet = sheetAt(map, { x, z, sheet: 0 });
        const arrow = sheet === undefined ? null : shArrow(program, { sheet, map, x, z, headingDeg: 0 });
        return sheet === undefined || arrow === null ? null : { sheet, x: arrow.x, y: arrow.y };
    };
}

const TITLES: ReadonlyMap<string, string> = new Map(WALKTHROUGH.flatMap(c => c.steps).map(step => [step.id, step.title]));

interface Placed {
    readonly step: string;
    readonly spots: readonly ShSpot[];
    /** Which of the step's spots it is. */
    readonly spot: number;
    readonly place: OnSheet;
}

function pinFor({ step, spots, spot, place: { x, y } }: Placed, sheet: number): MapLandmark {
    const [label, locationId] = [TITLES.get(step), shSpotsPlace(spots)];
    guardNotNull(label, () => `no step ${step} in the walkthrough`);
    guardNotNull(locationId, () => `${step} is in no place`);
    return {
        id: shStepPinId(step, spot),
        label,
        world: [x, 0, y],
        kind: 'poi',
        goal: { locationId, pinId: shStepPinId(step) },
        /* it is there only while Next says the same words */
        revealWhen: SH_SAFE_TO_NAME,
        hiddenWhen: { any: [{ not: { flag: shSheetFlag(sheet) } }, ...shSpotWaits(spots, spot)] },
    };
}

/** The pins of every sheet, for these steps. */
export function shPinsFor(steps: Readonly<Record<string, readonly ShSpot[]>>, program: ShProgram, maps: ShMaps): ShSheetPins {
    const on = onSheets(program, maps);
    const placed = Object.entries(steps).flatMap(([step, spots]) => spots.map((each, spot): Placed => ({ step, spots, spot, place: placeSpot(step, each, on, maps) })));
    return sheet => placed.filter(({ place }) => shIsSamePaper(place.sheet, sheet)).map(each => pinFor(each, sheet));
}

/** From the player's disc. */
export const readShStepPins = (disc: Pick<PsxDisc, 'exe' | 'readRange' | 'sectorCount'>): ShSheetPins =>
    shPinsFor(SH_STEP_SPOTS, readShProgram(disc), readShMaps(disc, SH_PLACED_MAPS));
