import type { Condition } from '@mabelguide/sdk';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { shItemId, type ShItem } from './items.js';
import type { ShPlace } from './places.js';
import type { ShMark } from './story.js';

/*
 * What shows each step of the walkthrough is over. The save keeps a mark for nearly everything Harry
 * picks up, and never takes one back, so most steps go by their own. Every mark of a chapter shows the
 * chapters before it are over too, for no way leads on without them. Within a chapter much can be done
 * out of turn, so a mark shows an earlier step over only where `shows` says that one can't be missing.
 */
export interface StepShown {
    /** All of these marks. */
    readonly marks?: readonly ShMark[];
    /** Or holding this, for what the decomp names no mark for. The game takes a key away as it is used, so `marks` says that it was. */
    readonly holds?: ShItem;
    /** Or being in one of these places, once `after` is marked where the story goes there twice. */
    readonly at?: readonly ShPlace[];
    readonly after?: ShMark;
    /** The steps of its own chapter that are over with it: every earlier one, or these. */
    readonly shows?: 'all' | readonly string[];
}

/** In the guide's order. The last fight isn't here: the save keeps nothing of it. */
export const SH_STEP_SHOWN: Readonly<Record<string, StepShown>> = {
    step_follow: { marks: ['reachedCafe'] },
    step_cafe_things: { marks: ['kitchenKnife', 'flashlight', 'townMap'], shows: 'all' },
    step_cafe_radio: { marks: ['radio'], shows: ['step_follow'] },
    step_alley_note: { marks: ['steelPipe'], shows: ['step_follow', 'step_cafe_things', 'step_cafe_radio'] },
    /* he has gone on with the story, so the pipe in the alley was left: Next doesn't send him back for it */
    step_doghouse: { marks: ['houseKey'], shows: ['step_follow', 'step_cafe_things', 'step_cafe_radio', 'step_alley_note'] },
    step_key_woodman: { marks: ['woodmanKey'], shows: ['step_follow', 'step_cafe_things', 'step_cafe_radio'] },
    step_key_lion: { marks: ['lionKey'], shows: ['step_follow', 'step_cafe_things', 'step_cafe_radio'] },
    step_key_scarecrow: { marks: ['scarecrowKey'], shows: ['step_follow', 'step_cafe_things', 'step_cafe_radio'] },
    step_back_door: { marks: ['backDoorOpen'], shows: 'all' },
    step_to_school: { at: ['school'], shows: 'all' },

    step_school_map: { marks: ['schoolMap'] },
    step_gold: { marks: ['goldMedallion'], shows: 'all' },
    step_silver: { marks: ['silverMedallion'], shows: 'all' },
    step_boiler: { at: ['school-other'], shows: 'all' },

    step_ball: { marks: ['rubberBall'] },
    step_card: { marks: ['pictureCard'] },
    step_shotgun: { marks: ['shotgun'] },
    step_locker: { marks: ['reserveKey'], shows: ['step_card'] },
    step_roof: { marks: ['keyDownDrain'], shows: ['step_ball', 'step_card'] },
    step_drain: { marks: ['classroomKey'], shows: ['step_ball', 'step_card', 'step_shotgun', 'step_roof'] },
    step_library: { marks: ['libraryBookRead'], shows: ['step_card', 'step_locker'] },
    step_valves: { at: ['school-boiler'], shows: 'all' },
    step_boiler_fight: { marks: ['churchMarked'], at: ['school-after'], shows: 'all' },

    step_gordon_key: { marks: ['gordonKey'] },
    step_gordon_house: { marks: ['gordonDoorOpen'], shows: 'all' },
    step_church: { marks: ['flauros', 'drawbridgeKey'], shows: 'all' },
    step_control_room: { marks: ['centralMap'], shows: 'all' },
    step_drawbridge: { at: ['central', 'police', 'hospital'], shows: 'all' },

    step_police: { marks: ['chalkboardRead'] },
    step_hospital_map: { marks: ['hospitalMap'], shows: 'all' },
    step_basement_key: { marks: ['basementKey'], shows: 'all' },
    step_bottle: { marks: ['plasticBottle', 'unknownLiquid'] },
    step_generator: { marks: ['generatorOn'], shows: ['step_police', 'step_hospital_map', 'step_basement_key'] },
    step_lift: { at: ['hospital-other'], shows: 'all' },

    step_plates_third: { marks: ['turtlePlate', 'catPlate'] },
    step_blood_pack: { marks: ['bloodPack'] },
    step_plate_second: { marks: ['hatterPlate', 'lighter'], shows: ['step_blood_pack'] },
    step_plate_first: { marks: ['queenPlate'] },
    step_plate_door: { marks: ['storeroomKey'], shows: ['step_plates_third', 'step_blood_pack', 'step_plate_first'] },
    step_alcohol: { marks: ['alcohol'], shows: ['step_plates_third', 'step_blood_pack', 'step_plate_first'] },
    step_hammer: { marks: ['hammer'] },
    step_vines: { marks: ['vinesDoused'], shows: ['step_plates_third', 'step_blood_pack', 'step_plate_first', 'step_plate_door', 'step_alcohol'] },
    step_tape: { marks: ['videoTape'], shows: ['step_plate_second', 'step_vines'] },
    step_last_room: { marks: ['examinationRoomKey'], shows: 'all' },
    step_examination: { at: ['hospital-after'], shows: 'all' },

    step_shop_key: { marks: ['antiqueShopKey'] },
    step_shop: { marks: ['antiqueShopOpen'], shows: 'all' },
    step_shop_hole: { marks: ['axe'], at: ['hospital-visit', 'central-other', 'town-center'], shows: 'all' },

    step_town_center: { marks: ['huntingRifle'], at: ['town-center'] },
    /* he wakes in that hospital once before the Town Center too */
    step_town_center_fight: { marks: ['askedForWay'], at: ['hospital-visit'], after: 'huntingRifle', shows: 'all' },
    /* the fight there ends with him back in the first part of town */
    step_rooftop: { at: ['rooftop', 'central', 'old-town'], after: 'askedForWay', shows: 'all' },
    step_waterworks: { marks: ['reachedWaterworks'], shows: 'all' },

    step_sewer_key: { marks: ['sewerKey'] },
    step_sewer_exit: { marks: ['sewerGateOpen'], holds: 'SewerExitKey', shows: 'all' },
    step_surface: { at: ['resort', 'resort-indoors', 'motel'], shows: 'all' },

    step_resort_map: { marks: ['resortMap'] },
    step_bar: { marks: ['motelRoomOpen'], holds: 'KaufmannKey' },
    step_store: { marks: ['safeKey'] },
    step_motel: { marks: ['magnet'] },
    step_garage: { marks: ['garageErrandDone'], shows: 'all' },
    step_bridge: { at: ['resort-other', 'boat', 'lighthouse'], shows: 'all' },

    step_boat: { marks: ['lighthouseMarked'] },
    step_lighthouse: { marks: ['lighthouseDone'], shows: 'all' },
    step_manhole: { marks: ['lakeSewerMap'], at: ['lake-sewers'], shows: 'all' },
    step_lake_sewers: { at: ['amusement-park'], shows: 'all' },
    step_carousel: { at: ['nowhere', 'nowhere-end'], shows: 'all' },

    step_tools: { marks: ['pliers', 'screwdriver'] },
    step_faucet: { marks: ['ophielDoorOpen'], holds: 'KeyOfOphiel' },
    step_names: { marks: ['amulet'], shows: ['step_faucet'] },
    step_signs: { marks: ['stoneOfTime'], shows: ['step_faucet'] },
    step_clock: { marks: ['hagithKey'], shows: ['step_faucet', 'step_signs'] },
    step_jeweler: { marks: ['crest', 'ring'], shows: ['step_clock'] },
    step_camera: { marks: ['camera'], shows: ['step_clock'] },
    step_altar: { marks: ['birdCageKey'], shows: ['step_clock', 'step_camera'] },
    step_bird_cage: { marks: ['phalegKey'], shows: ['step_altar'] },
    step_dagger: { marks: ['dagger'], shows: ['step_bird_cage'] },
    step_candy: { marks: ['bethorKey'], shows: ['step_bird_cage'] },
    step_ankh: { marks: ['ankh'], shows: ['step_bird_cage'] },
    step_power: { marks: ['aratronKey'], shows: ['step_candy', 'step_tools'] },
    step_disk: { marks: ['disk'], shows: ['step_power'] },
    step_five: { at: ['nowhere-end'], shows: 'all' },
};

/**
 * Always true. The app takes what isn't held for unseen and holds back every text that names it: a drink
 * drunk would hide each line about drinks, and no such name tells the story.
 */
export const SH_SAFE_TO_NAME: Condition = { any: [{ flag: 'bagRead' }, { not: { flag: 'bagRead' } }] };

export const SH_CHAPTERS_IN_ORDER: readonly (readonly string[])[] = WALKTHROUGH.map(c => c.steps.map(s => s.id));

/** What a step's own things show, but not what later steps show of it. */
export function shStepSigns({ marks = [], holds, at = [], after }: StepShown): Condition[] {
    const here = at.map((place): Condition => (after === undefined ? { at: place } : { all: [{ at: place }, { flag: after }] }));
    const [only, ...more] = marks.map((flag): Condition => ({ flag }));
    return [
        ...(only === undefined ? [] : more.length === 0 ? [only] : [{ all: [only, ...more] }]),
        ...(holds === undefined ? [] : [{ has: shItemId(holds) }]),
        ...here,
    ];
}

/** Any one mark shows the chapter was come to, even where the step wants several. */
const comeTo = ({ marks = [], ...rest }: StepShown): Condition[] => [...marks.map(flag => ({ flag })), ...shStepSigns(rest)];

/** Every step whose signs show `step` over as well: `shows` followed on through the chapter. */
function shownBy(step: string, chapter: readonly string[], seen = new Set([step])): ReadonlySet<string> {
    for (const later of chapter.slice(chapter.indexOf(step) + 1)) {
        const shows = SH_STEP_SHOWN[later]?.shows ?? [];
        if (!seen.has(later) && (shows === 'all' || shows.includes(step))) {
            seen.add(later);
            for (const more of shownBy(later, chapter, seen)) seen.add(more);
        }
    }
    return seen;
}

/** Each once, as one condition; null for none. */
function anyOf(conditions: readonly Condition[]): Condition | null {
    const unique = [...new Map(conditions.map(c => [JSON.stringify(c), c])).values()];
    return unique.length === 0 ? null : { any: unique };
}

/** By chapter: the player has come to it or to one after it. Each holds the next one's, so the later chapters' signs are told once and not at every step. */
const COME_TO: readonly (Condition | null)[] = SH_CHAPTERS_IN_ORDER.reduceRight<(Condition | null)[]>((after, chapter) => {
    const [next] = after;
    return [anyOf([...chapter.flatMap(id => comeTo(SH_STEP_SHOWN[id] ?? {})), ...(next ? [next] : [])]), ...after];
}, []);

const OVER = new Map<string, Condition | null>();

/** What shows a step is over; null for the last fight. Made once a step: every later step asks, the app gives a plugin 3 s to load, and one shared is told once (`named-conditions.ts`). */
export function shStepOver(step: string): Condition | null {
    const known = OVER.get(step);
    if (known !== undefined) return known;
    const over = stepOver(step);
    OVER.set(step, over);
    return over;
}

function stepOver(step: string): Condition | null {
    if (SH_STEP_SHOWN[step] === undefined) return null;
    const at = SH_CHAPTERS_IN_ORDER.findIndex(c => c.includes(step));
    const own = [...shownBy(step, SH_CHAPTERS_IN_ORDER[at] ?? [])].flatMap(id => shStepSigns(SH_STEP_SHOWN[id] ?? {}));
    const later = COME_TO[at + 1];
    return anyOf([...own, ...(later ? [later] : [])]);
}
