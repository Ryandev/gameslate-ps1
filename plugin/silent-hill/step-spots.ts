import type { Condition } from '@mabelguide/sdk';
import { CONSTANTS } from './decomp-addresses.js';
import { shItemId, type ShItem } from './items.js';
import { shPlaceOf, type ShPlace } from './places.js';
import type { ShMark } from './story.js';

/*
 * Where Next's step is, as the game's own lists of events have it: the event that sets a mark, the one that asks for
 * an item, or the door to another map. The places themselves are read from the player's disc (`step-pins.ts`); here
 * is only which event. A step with no such event, or on no sheet, isn't here, and has no mark on the Map.
 */
export type ShSpot =
    | { readonly kind: 'mark'; readonly map: number; readonly mark: ShMark }
    /** The game takes each of these away as it is used, so its spot is over once none is held. */
    | { readonly kind: 'item'; readonly map: number; readonly items: readonly ShItem[] }
    | { readonly kind: 'door'; readonly map: number; readonly to: number };

const {
    MapIdx_MAP0_S01: CAFE, MapIdx_MAP1_S00: SCHOOL_LOWER, MapIdx_MAP1_S01: SCHOOL_UPPER, MapIdx_MAP1_S02: SCHOOL_OTHER_LOWER,
    MapIdx_MAP1_S03: SCHOOL_OTHER_UPPER, MapIdx_MAP1_S06: SCHOOL_AFTER, MapIdx_MAP2_S00: OLD_TOWN, MapIdx_MAP2_S01: CHURCH,
    MapIdx_MAP2_S02: CENTRAL, MapIdx_MAP2_S04: POLICE, MapIdx_MAP3_S00: HOSPITAL_FRONT, MapIdx_MAP3_S01: HOSPITAL,
    MapIdx_MAP3_S03: HOSPITAL_OTHER_UPPER, MapIdx_MAP3_S04: HOSPITAL_OTHER_GROUND, MapIdx_MAP3_S05: HOSPITAL_OTHER_BELOW,
    MapIdx_MAP3_S06: HOSPITAL_AFTER, MapIdx_MAP4_S01: SHOP, MapIdx_MAP4_S03: TOWN_CENTER, MapIdx_MAP4_S04: HOSPITAL_VISIT,
    MapIdx_MAP4_S05: ROOFTOP, MapIdx_MAP5_S01: RESORT, MapIdx_MAP5_S02: RESORT_INDOORS, MapIdx_MAP5_S03: MOTEL,
    MapIdx_MAP6_S00: RESORT_OTHER, MapIdx_MAP6_S01: BOAT, MapIdx_MAP6_S02: LIGHTHOUSE,
} = CONSTANTS;

const sets = (map: number, ...marks: readonly ShMark[]): ShSpot[] => marks.map(mark => ({ kind: 'mark', map, mark }));
const uses = (map: number, ...items: readonly ShItem[]): ShSpot => ({ kind: 'item', map, items });
const door = (map: number, to: number): ShSpot => ({ kind: 'door', map, to });

/** Each step's spots in the order they are done, all in one place: one is marked at a time, the first that isn't over. */
export const SH_STEP_SPOTS: Readonly<Record<string, readonly ShSpot[]>> = {
    step_cafe_things: sets(CAFE, 'kitchenKnife', 'flashlight', 'townMap'),
    step_cafe_radio: sets(CAFE, 'radio'),
    step_alley_note: sets(OLD_TOWN, 'steelPipe'),
    step_doghouse: sets(OLD_TOWN, 'houseKey'),
    step_key_woodman: sets(OLD_TOWN, 'woodmanKey'),
    step_key_lion: sets(OLD_TOWN, 'lionKey'),
    step_key_scarecrow: sets(OLD_TOWN, 'scarecrowKey'),
    step_to_school: [door(OLD_TOWN, SCHOOL_LOWER)],

    step_gold: sets(SCHOOL_UPPER, 'goldMedallion'),
    step_silver: [uses(SCHOOL_LOWER, 'GoldMedallion'), ...sets(SCHOOL_UPPER, 'silverMedallion')],
    step_boiler: [uses(SCHOOL_LOWER, 'SilverMedallion')],

    step_ball: sets(SCHOOL_OTHER_LOWER, 'rubberBall'),
    step_card: sets(SCHOOL_OTHER_LOWER, 'pictureCard'),
    step_shotgun: sets(SCHOOL_OTHER_LOWER, 'shotgun'),
    step_locker: sets(SCHOOL_OTHER_UPPER, 'reserveKey'),
    step_roof: [uses(SCHOOL_OTHER_UPPER, 'RubberBall')],
    step_drain: sets(SCHOOL_OTHER_LOWER, 'classroomKey'),

    step_gordon_key: sets(SCHOOL_AFTER, 'gordonKey'),
    step_gordon_house: sets(OLD_TOWN, 'gordonDoorOpen'),
    step_church: sets(CHURCH, 'flauros', 'drawbridgeKey'),
    step_control_room: sets(OLD_TOWN, 'centralMap'),
    step_drawbridge: [uses(OLD_TOWN, 'DrawbridgeKey'), door(OLD_TOWN, CENTRAL)],

    step_police: [door(CENTRAL, POLICE)],
    /* the map of the hospital is what he looks for there, so only the way in can be on a sheet he has */
    step_hospital_map: [door(CENTRAL, HOSPITAL_FRONT)],
    step_basement_key: sets(HOSPITAL, 'basementKey'),
    step_bottle: sets(HOSPITAL, 'plasticBottle', 'unknownLiquid'),
    step_generator: sets(HOSPITAL, 'generatorOn'),

    step_plates_third: sets(HOSPITAL_OTHER_UPPER, 'turtlePlate', 'catPlate'),
    step_blood_pack: sets(HOSPITAL_OTHER_UPPER, 'bloodPack'),
    step_plate_second: sets(HOSPITAL_OTHER_UPPER, 'hatterPlate', 'lighter'),
    step_plate_first: sets(HOSPITAL_OTHER_GROUND, 'queenPlate'),
    step_plate_door: [uses(HOSPITAL_OTHER_UPPER, 'PlateOfTurtle', 'PlateOfHatter', 'PlateOfCat', 'PlateOfQueen'), ...sets(HOSPITAL_OTHER_UPPER, 'storeroomKey')],
    step_alcohol: sets(HOSPITAL_OTHER_UPPER, 'alcohol'),
    step_hammer: sets(HOSPITAL_OTHER_BELOW, 'hammer'),
    step_vines: sets(HOSPITAL_OTHER_BELOW, 'vinesDoused'),
    step_examination: [uses(HOSPITAL_OTHER_GROUND, 'ExaminationRoomKey')],

    step_shop_key: sets(HOSPITAL_AFTER, 'antiqueShopKey'),
    step_shop: sets(CENTRAL, 'antiqueShopOpen'),
    step_shop_hole: sets(SHOP, 'axe'),

    step_town_center: sets(TOWN_CENTER, 'huntingRifle'),
    step_rooftop: [door(HOSPITAL_VISIT, ROOFTOP)],

    step_store: sets(RESORT_INDOORS, 'safeKey'),
    step_motel: sets(MOTEL, 'magnet'),
    step_garage: sets(MOTEL, 'garageErrandDone'),
    step_bridge: [door(RESORT, RESORT_OTHER)],

    step_boat: [door(RESORT_OTHER, BOAT)],
    step_lighthouse: [door(RESORT_OTHER, LIGHTHOUSE)],
};

/** The place a step's spots are in. */
export function shSpotsPlace([first]: readonly ShSpot[]): ShPlace | undefined {
    return first && shPlaceOf(first.map);
}

/** A step names one pin, its first spot's; the others stand for the same goal. */
export const shStepPinId = (step: string, spot = 0): string => (spot === 0 ? `next_${step}` : `next_${step}_${spot + 1}`);

/** That a spot is over; null for a door, which is never over by itself. */
function overWhen(spot: ShSpot): Condition | null {
    if (spot.kind === 'mark') return { flag: spot.mark };
    return spot.kind === 'item' ? { not: { any: spot.items.map(item => ({ has: shItemId(item) })) } } : null;
}

/** When a step's spot isn't the one to go to: it is over, or one before it isn't. A door is always a step's last. */
export function shSpotWaits(spots: readonly ShSpot[], spot: number): Condition[] {
    return spots.slice(0, spot + 1).flatMap((each, i): Condition[] => {
        const over = overWhen(each);
        return over === null ? [] : [i === spot ? over : { not: over }];
    });
}
