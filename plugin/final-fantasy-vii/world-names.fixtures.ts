/*
 * Every field the World Map names, with the first step of the walkthrough that sends the player there, written
 * out from the steps' own words. `fields.disc.test.ts` holds the list to the disc.
 */
type Sent = { readonly step: string; readonly holds?: readonly string[] } | { readonly nobody: string };

export const FF7_WORLD_NAME_STEPS: Readonly<Record<number, Sent>> = {
    78: { nobody: 'a side quest’s; reached once the buggy or the plane is there' },
    79: { step: 'step_keystone_clue' },
    80: { nobody: 'found by looking' },
    82: { nobody: 'found by looking' },
    83: { nobody: 'found by looking' },
    84: { nobody: 'found by looking' },
    85: { nobody: 'found by looking' },
    170: { nobody: 'where the story begins: behind the player before there is a World Map' },
    284: { step: 'step_nibelheim' },
    311: { step: 'step_mt_nibel' },
    313: { step: 'step_mt_nibel' },
    335: { step: 'step_kalm_arrive' },
    343: { step: 'step_chocobo_farm', holds: ['key_40'] },
    348: { step: 'step_cross_marsh', holds: ['key_40', 'materia_9'] },
    349: { step: 'step_mythril_mine' },
    350: { step: 'step_mythril_mine' },
    353: { step: 'step_fort_condor_first' },
    428: { step: 'step_junon_beach' },
    443: { step: 'step_costa_del_sol' },
    450: { step: 'step_north_corel' },
    458: { step: 'step_mt_corel' },
    482: { step: 'step_corel_prison' },
    525: { step: 'step_cosmo_elder' },
    557: { step: 'step_rocket_plane' },
    579: { nobody: 'a side quest’s; reached once the plane is there' },
    600: { step: 'step_temple_gate' },
    617: { step: 'step_bone_village' },
    626: { step: 'step_sleeping_forest' },
    629: { step: 'step_valley_cave' },
    630: { step: 'step_forgotten_capital' },
    654: { step: 'step_icicle_inn' },
    658: { step: 'step_great_glacier' },
    712: { step: 'step_mideel_first' },
};
