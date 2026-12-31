import { been, held, tookLate, undone, type Re3Chapter, type Re3Sign } from './shape.js';

/*
 * The clock tower and the hospital beside it. A step ends by what is carried, by a lock, or by a later room. What is used up in the
 * room it is used in ends its step by its own mark too: shared saves have each of those, and only once it was taken (`saves.test.ts`).
 */
const BEZEL = held('clock-tower-key-bezel', 'bezel-key'), WINDER = held('clock-tower-key-winder', 'winder-key', 'chronos-key');
/** Carried only by the one, and by the other, of the two who are played. */
const SECOND = held('mercs-handgun'), FIRST = held('handgun', 'm92f-enhanced');
/** The second is only played from the bell to the chapel: the first again, with the cellar been in, is all of it done. */
const isBack = (hadBy?: Re3Sign): readonly (readonly Re3Sign[])[] => {
    const had = hadBy ? [hadBy] : [];
    return [[...had, FIRST], [...had, been('40B')]];
};

export const RE3_TOWER: readonly Re3Chapter[] = [
    {
        id: 'chapter_tower',
        title: 'Inside the clock tower',
        past: ['400'],
        steps: [
            {
                id: 'step_tower_keys',
                title: 'Find the tower’s two keys',
                place: '1F, the bedroom and the chapel',
                text: 'One is behind the picture on the bedroom’s wall, the other in the cabinet by the chapel’s altar. The one with a winder fits a door on this floor, the one with a bezel something higher up.',
                room: '305',
                done: [[BEZEL, undone(26), been('30C')], [WINDER, undone(24)]],
            },
            { id: 'step_balcony', title: 'Bring the ladder down', place: '2F, the balcony', text: 'The Clock Tower Key with the bezel goes in the copper plate on the wall.', room: '30B', done: [[undone(26), been('30C')]] },
            { id: 'step_music_box', title: 'Open the music box', place: '3F, the room with the cogs', text: 'Set its six switches until its tune has no wrong note. Take the Chronos Chain out of it.', room: '30C', done: [[held('chronos-chain', 'chronos-key'), undone(24)]] },
            { id: 'step_silver_gear', title: 'Take the silver wheel', place: '3F, the room with the cogs', text: 'The Silver Gear lies on the shelves.', room: '30C', done: [[held('silver-gear', 'chronos-gear'), tookLate(14, 'silver-gear'), SECOND]] },
            { id: 'step_clock_door', title: 'Unlock the door with the clock on it', place: '1F, the small library', text: 'Join the Chronos Chain to the winder’s key: the Chronos Key opens the far door.', room: '307', door: 24, done: [[undone(24)]] },
            { id: 'step_gold_gear', title: 'Set the three clocks', place: '1F, the clock room', text: 'Take the three balls from the statues’ trays and lay one under each picture, until the middle clock says the same as the other two. The Gold Gear is behind it.', room: '309', done: [[held('gold-gear', 'chronos-gear'), tookLate(37, 'gold-gear'), SECOND]] },
            { id: 'step_bell', title: 'Ring the bell', place: '3F, the room with the cogs', text: 'Join the two gears and put the Chronos Gear in the machine. Save first. Then go down and out to the courtyard.', room: '30C', done: [[SECOND]] },
            { id: 'step_way_out', title: 'Push the big bell aside', place: '1F, the clock room', text: 'The spare bell that stood in the way can be moved now. Go out behind it.', room: '309', done: [[been('400')]] },
        ],
    },
    {
        id: 'chapter_hospital',
        title: 'Inside the hospital',
        past: ['401'],
        steps: [
            { id: 'step_tape', title: 'Find a voice for the lift', place: '1F, the doctors’ lounge', text: 'The Tape Recorder is on a desk. Hold it to the lift’s microphone.', room: '404', done: [[held('tape-recorder'), tookLate(21, 'tape-recorder'), been('405'), been('409')]] },
            { id: 'step_sickroom_key', title: 'Search the data room', place: '4F, the data room', text: 'The Sickroom Key is on a desk at the far end.', room: '408', done: [[held('sickroom-key'), undone(10)]] },
            {
                id: 'step_vaccine_base',
                title: 'Open the safe in room 402',
                place: '4F, room 402',
                text: 'First look at room 401 across the way: read the slip in the doctor’s hand, and see which corner the little cabinet stands in. In 402 push the one there into the corner that mirrors it: as near to the door, but on the other side. The safe behind the picture takes the slip’s number.',
                room: '406',
                done: isBack(held('vaccine-base', 'vaccine')),
            },
            {
                id: 'step_vaccine',
                title: 'Work the machine in the cellar',
                place: 'B3, the laboratory',
                text: 'Take the Medium Base from the shelf, turn the power on beside the tank and set the base in the synthesizer. Join the Vaccine Medium it makes to the Vaccine Base.',
                room: '40B',
                done: isBack(held('vaccine')),
            },
            { id: 'step_cure', title: 'Take it back to the chapel', place: '1F of the clock tower, the chapel', text: 'Leave the hospital by its front door and don’t stop on the way. Take the same route you came by.', room: '305', done: isBack() },
        ],
    },
];
