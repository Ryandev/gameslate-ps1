import { held, took, undone, type Re3Chapter } from './shape.js';

/* What the story goes on without. */
export const RE3_DETOURS: readonly Re3Chapter[] = [
    {
        id: 'chapter_detours',
        title: 'Worth a detour',
        optional: true,
        steps: [
            { id: 'step_shed_weapon', title: 'Take the weapon in the shed', place: 'The shed off the back street, Uptown', text: 'The dead man sitting there holds it.', room: '104', done: [[took(23)]], after: 'step_back_door' },
            { id: 'step_office_weapon', title: 'Look in the weapon locker', place: '2F of the police station, the S.T.A.R.S. office', text: 'There is a stronger weapon in it. Which one is the game’s choice.', room: '11A', done: [[took(7)]], after: 'step_stars_office' },
            { id: 'step_other_weapon', title: 'Unlock the other room of the substation', place: 'The substation, Downtown', text: 'It opens for high voltage, and has the weapon that wasn’t in the police station.', room: '214', done: [[took(37)]], after: 'step_substation' },
            { id: 'step_trailer', title: 'Look into the trailer', place: 'The warehouse, Uptown', text: 'With the Lockpick in hand, go back to where you began: the trailer stands open. There is gun powder in it, and a memo.', room: '101', done: [[took(45)]], after: 'step_lockpick' },
            { id: 'step_crank', title: 'Look among the sandbags', place: 'The yard before the sales office, Uptown', text: 'It lies among the sandbags.', room: '10B', done: [[took(38, 'crank')]], after: 'step_put_out_fire' },
            { id: 'step_shutter', title: 'Raise the shutter behind the bar', place: 'The yard behind Bar Jack, Uptown', text: 'Its hole is square, and so is the end of the Crank. There is ammunition behind it.', room: '105', done: [[took(79)], [took(80)], [took(118)]], after: 'step_crank' },
            { id: 'step_code_card', title: 'Print the code on the key', place: '1F of the factory, the water control room', text: 'Put the Facility Key in the slot of the ultraviolet machine, past the water check.', room: '506', done: [[held('coded-facility-key'), undone(34)]], after: 'step_water_check' },
            { id: 'step_cold_store', title: 'Open the locker in the cold store', place: '2F of the factory, the steam room', text: 'The Card Key starts the lift in the corner. Below, the coded Facility Key opens the locker at the end.', room: '502', done: [[undone(34)]], after: 'step_card_key' },
        ],
    },
];
