import { guard, guardNotNull, type MapLandmark } from '@mabelguide/sdk';
import { ff7BossPinId } from './boss-fights.js';
import type { FieldPoint } from './field-file.js';
import { ff7PersonSpots } from './field-finds.js';
import { ff7WayPin } from './field-ways.js';
import { ff7ShopPin } from './find-pins.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { ff7FieldLocation, FF7_WORLD_ID } from './places.js';
import { ff7StandingPin } from './people-pins.js';
import { FF7_STEP_PLACE } from './steps.js';
import { FF7_SAFE_TO_NAME } from './things.js';
import type { Ff7Entrance } from './world-entrances.js';

/*
 * Next's mark on the Map (FF7-37): what in a step's own place the player goes to for it, as the game's own numbers. Where that is
 * comes off the player's disc. A pin of its own has the step's title and is there only while Next says the same words, so it tells nothing more.
 */
type Goal =
    /** A way out, by its slot in the field's own list. */
    | { readonly exit: number }
    /** A way out that a line's script makes (`field-ways.ts`), by its place among the field's people. */
    | { readonly way: number }
    /** One of the great fights (`boss-fights.ts`), or a shop, by whoever keeps it. */
    | { readonly boss: string }
    | { readonly shop: number }
    /** Someone with a pin of their own (`people-pins.ts`), by which of the spots they stand on. */
    | { readonly standing: number; readonly at: number }
    /** Somebody or a line on the ground, by its place among the field's people, and which of the spots its scripts put it on, 0 for the first. */
    | { readonly person: number; readonly spot?: number }
    /** On the World Map: the way into a field. */
    | { readonly into: number };

/** A step that isn't here has nothing to point at: step-goals.test.ts says why, for each. */
export const FF7_STEP_GOALS: Readonly<Record<string, Goal>> = {
    step_station_guards: { exit: 0 },
    step_reactor1_down: { exit: 1 },
    step_reactor1_bomb: { boss: 'guard_scorpion' },
    step_reactor1_escape: { exit: 1 },
    step_sector8_streets: { exit: 0 },
    step_train_home: { standing: 34, at: 1 },
    step_seventh_heaven: { person: 20, spot: 1 },
    step_bar_night: { way: 8 },
    step_sector7_shops: { shop: 9 },
    step_board_train: { person: 17, spot: 1 },
    step_train_cars: { person: 29 },
    step_tunnel_vent: { way: 2 },
    step_reactor5_bomb: { way: 6 },
    step_reactor5_buttons: { person: 6 },
    step_reactor5_bridge: { person: 1 },
    step_church: { person: 6 },
    step_church_barrels: { way: 1 },
    step_sector5_town: { exit: 0 },
    step_leave_at_night: { exit: 0 },
    step_sector6_playground: { way: 7 },
    step_market_leads: { exit: 0 },
    step_market_dress: { person: 11 },
    step_market_wig: { person: 12 },
    step_market_extras: { exit: 3 },
    step_market_mansion: { person: 14 },
    step_sewer: { person: 9 },
    step_train_graveyard: { exit: 0 },
    step_pillar: { exit: 1 },
    step_back_to_aeris_house: { standing: 8, at: 4 },
    step_hq_way_in: { way: 15 },
    step_hq_59_60: { person: 24 },
    step_hq_61: { person: 12 },
    step_hq_62: { standing: 26, at: 0 },
    step_hq_63_64: { exit: 1 },
    step_hq_65: { person: 20 },
    step_hq_66: { person: 25 },
    step_hq_67_68: { way: 11 },
    step_hq_leave: { person: 14 },
    step_cells: { person: 9 },
    step_blood_trail: { exit: 0 },
    step_bike_chase: { person: 5 },
    step_kalm_arrive: { into: 335 },
    step_kalm_story: { person: 10 },
    step_kalm_leave: { exit: 9 },
    step_chocobo_farm: { exit: 1 },
    step_cross_marsh: { into: 349 },
    step_mythril_mine: { exit: 1 },
    step_fort_condor_first: { person: 29 },
    step_junon_beach: { exit: 3 },
    step_junon_night: { exit: 0 },
    step_junon_tower: { person: 12 },
    step_junon_parade: { person: 10 },
    step_junon_sendoff: { person: 20 },
    step_ship_friends: { person: 15 },
    step_ship_engine: { boss: 'ship' },
    step_costa_del_sol: { exit: 6 },
    step_mt_corel: { exit: 1 },
    step_north_corel: { way: 4 },
    step_corel_prison: { way: 15 },
    step_junkyard: { person: 8 },
    step_chocobo_race: { exit: 0 },
    step_gongaga: { exit: 0 },
    step_cosmo_elder: { person: 7 },
    step_cosmo_fire: { way: 16 },
    step_cave_gi: { way: 24 },
    step_nibelheim: { into: 284 },
    step_shinra_mansion: { exit: 4 },
    step_mt_nibel: { person: 10 },
    step_rocket_plane: { exit: 1 },
    step_rocket_captain: { person: 6 },
    step_rocket_visit: { person: 23, spot: 4 },
    step_rocket_escape: { way: 5 },
    step_keystone_clue: { into: 79 },
    step_keystone: { person: 5 },
    step_saucer_night: { way: 13 },
    step_temple_gate: { way: 6 },
    step_temple_maze: { exit: 2 },
    step_temple_stones: { way: 16 },
    step_temple_clock: { exit: 1 },
    step_temple_doors: { way: 15 },
    step_temple_murals: { way: 7 },
    step_temple_exit: { way: 4 },
    step_gongaga_wake: { person: 11 },
    step_bone_village: { shop: 4 },
    step_sleeping_forest: { exit: 3 },
    step_forgotten_capital: { exit: 1 },
    step_capital_night: { person: 10 },
    step_shell_climb: { exit: 2 },
    step_valley_cave: { exit: 1 },
    step_icicle_inn: { exit: 5 },
    step_snowboard: { person: 10 },
    step_holzoff: { exit: 0 },
    step_gaea_lower: { way: 4 },
    step_gaea_upper: { exit: 1 },
    step_crater_path: { exit: 1 },
    step_crater_wind: { exit: 2 },
    step_crater_centre: { person: 18 },
    step_junon_wake: { exit: 1 },
    step_junon_chamber: { person: 9 },
    step_highwind: { standing: 12, at: 0 },
    step_mideel_first: { person: 11 },
    step_corel_train: { exit: 1 },
    step_corel_thanks: { exit: 2 },
    step_fort_condor_last: { person: 29 },
    step_mideel_return: { person: 2, spot: 2 },
    step_junon_reactor: { exit: 0 },
    step_junon_airport: { way: 16 },
    step_rocket_launch: { person: 3 },
    step_cosmo_huge_materia: { person: 7 },
    step_capital_return: { exit: 0 },
    step_key_to_crystal: { exit: 0 },
    step_raid_ducts: { exit: 0 },
    step_raid_tunnels: { way: 15 },
    step_raid_hq: { way: 15 },
    step_raid_left: { boss: 'proud_clod' },
    step_raid_cannon: { way: 3 },
    step_disc3_prepare: { way: 5 },
    step_final_descent: { way: 3 },
    step_final_split: { exit: 1 },
    step_final_meeting: { way: 12 },
    step_final_platforms: { person: 12 },
    step_final_battle: { person: 12 },
};

/**
 * The pin a step names. A way out, a fight, a shop or a person with a name has one already, which takes the mark: a second one on top would take the
 * tap from it, and its card says more. Anything else gets one of its own.
 */
export function ff7GoalPin(step: string): string {
    const [goal, field] = [FF7_STEP_GOALS[step], FF7_STEP_PLACE[step]];
    if (!goal || typeof field !== 'number') return `goal_${step}`;
    if ('exit' in goal) return `exit_f${field}_${goal.exit}`;
    if ('way' in goal) return ff7WayPin(field, goal.way);
    if ('boss' in goal) return ff7BossPinId(goal.boss);
    if ('shop' in goal) return ff7ShopPin(field, goal.shop);
    if ('standing' in goal) return ff7StandingPin(field, goal.standing, goal.at);
    return `goal_${step}`;
}

const TITLES: ReadonlyMap<string, string> = new Map(WALKTHROUGH.flatMap(c => c.steps).map(step => [step.id, step.title]));

function pinFor(step: string, locationId: string, world: MapLandmark['world']): MapLandmark {
    const label = TITLES.get(step);
    guardNotNull(label, () => `no step ${step} in the walkthrough`);
    const id = ff7GoalPin(step);
    /* Next says the same words, so there is nothing to hold back */
    return { id, label, world, kind: 'poi', goal: { locationId, pinId: id }, revealWhen: FF7_SAFE_TO_NAME };
}

/** A field's pins with Next's marks: on the pin a step names, or on one more. A step whose thing the disc hasn't got stops the field. */
export function withFf7Goals(field: number, pins: readonly MapLandmark[], script: Uint8Array, placeOf: (spot: FieldPoint) => [number, number, number]): MapLandmark[] {
    const steps = Object.entries(FF7_STEP_GOALS).filter(([step]) => FF7_STEP_PLACE[step] === field);
    if (steps.length === 0) return [...pins];
    const spots = ff7PersonSpots(script);
    const locationId = ff7FieldLocation(field);
    const [marked, more] = [new Set<string>(), new Array<MapLandmark>()];
    for (const [step, goal] of steps) {
        const missing = (): string => `field ${field} has nothing where ${step} is`;
        if ('person' in goal) {
            const spot = spots[goal.person]?.[goal.spot ?? 0];
            guardNotNull(spot, missing);
            more.push(pinFor(step, locationId, placeOf(spot)));
        } else {
            const id = ff7GoalPin(step);
            guard(pins.some(pin => pin.id === id), missing);
            marked.add(id);
        }
    }
    return [...pins.map(pin => (marked.has(pin.id) ? { ...pin, goal: { locationId, pinId: pin.id, always: true } } : pin)), ...more];
}

/** The World Map's: each at the way in the step asks for. */
export function ff7WorldGoalPins(entrances: readonly Ff7Entrance[]): MapLandmark[] {
    return Object.entries(FF7_STEP_GOALS).flatMap(([step, goal]) => {
        if (!('into' in goal)) return [];
        const way = entrances.find(e => e.field === goal.into);
        guardNotNull(way, () => `the World Map has no way into ${goal.into}, where ${step} goes`);
        return [pinFor(step, FF7_WORLD_ID, [Math.round(way.x), 0, 0 - Math.round(way.z)])];
    });
}
