import type { MgsStepId } from './steps.js';

/*
 * The pin a step is about, by its name on the place's map (`pins.ts` names them; `guide.disc.test.ts` finds each on the
 * disc, on the side of the place that the step's text says). A step that isn't at one spot has none.
 */
export const MGS_STEP_PINS: Readonly<Partial<Record<MgsStepId, string>>> = {
    step_socom: 'heliport_socom',
    step_inside: 'heliport_to_tank_hangar_2',
    step_c4: 'armory_c4_4',
    step_fa_mas: 'armory_fa_mas',
    step_door: 'tank_hangar_to_canyon',
    step_nikita: 'warhead_storage_nikita',
    step_power: 'warhead_storage_switchboard',
    step_corridor: 'warhead_storage_to_laboratory_corridor',
    step_lab: 'laboratory_corridor_to_laboratory',
    step_commander: 'warhead_storage_to_commander_s_room',
    step_bookcase: 'commanders_room_level_5_door',
    step_caves: 'caves_to_underground_passage',
    step_psg1: 'armory_psg1',
    step_tower_door: 'underground_passage_to_communication_tower_a',
    step_return: 'underground_passage_to_communication_tower_a',
    step_rope: 'tower_a_rope',
    step_stairs: 'tower_a_to_communication_tower_a_roof',
    step_wall_down: 'tower_a_roof_to_communication_tower_a_wall',
    step_stinger: 'walkway_stinger',
    step_second_roof: 'tower_b_to_communication_tower_b_roof',
    step_lift: 'tower_b_to_communication_tower_b_lift',
    step_out: 'tower_b_to_snowfield',
    step_furnace_door: 'snowfield_to_blast_furnace',
    step_furnace: 'blast_furnace_to_cargo_elevator',
    step_second_lift: 'cargo_lift_to_warehouse',
    step_north: 'warehouse_north_to_underground_base',
};
