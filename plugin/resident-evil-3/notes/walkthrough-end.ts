import { been, held, tookLate, undone, type Re3Chapter } from './shape.js';

/* The park and the factory. The bridge between them is one of the game's choices: the factory's steps are over whichever way in it gave. */
export const RE3_END: readonly Re3Chapter[] = [
    {
        id: 'chapter_park',
        title: 'Through the park',
        past: ['500', '504'],
        steps: [
            { id: 'step_park_office', title: 'Search the park’s office', place: 'The park’s office', text: 'Leave the tower through the clock room. The Lockpick opens the hut across the street, and the Park Key on its wall is for the main gate.', room: '401', done: [[held('park-main-gate-key', 'main-gate-key'), undone(15)]] },
            { id: 'step_main_gate', title: 'Open the park', place: 'The street before the park', text: 'Unlock the main gate with the Park Key.', room: '400', door: 15, done: [[undone(15)]] },
            { id: 'step_graveyard_key', title: 'Search the forest path', place: 'The path through the trees', text: 'In a clearing a dead soldier holds the Park Key for the graveyard.', room: '40F', done: [[held('park-graveyard-key', 'graveyard-key'), undone(30)]] },
            { id: 'step_drain_fountain', title: 'Drain the fountain', place: 'The fountain', text: 'Open the control panel and move the gears until the water runs out, then climb down.', room: '40D', done: [[been('410')]] },
            { id: 'step_cabin', title: 'Unlock the cabin', place: 'The graveyard', text: 'Go through the flooded passage and past the graves. The Park Key for the graveyard opens the cabin.', room: '411', door: 30, done: [[undone(30)]] },
            { id: 'step_hearth', title: 'See what is behind the fireplace', place: 'The cabin in the graveyard', text: 'Take the Iron Pipe from the cupboard. Light the wood with the Lighter, which may be in the item box next door, and break through with the pipe.', room: '412', done: [[been('414')]] },
            { id: 'step_rear_key', title: 'Take the last gate’s key', place: 'The room behind the fireplace', text: 'The Park Key for the rear gate is on the table. Load your best weapon before you go back outside.', room: '414', done: [[held('park-rear-gate-key', 'rear-gate-key'), undone(32)]] },
            { id: 'step_rear_gate', title: 'Unlock the rear gate', place: 'The path through the trees', text: 'Follow the path to its last gate. If the fence in the graveyard can be climbed, that is the way back.', room: '40F', done: [[undone(32), been('510')]] },
            { id: 'step_bridge', title: 'Cross the bridge', place: 'The way past the rear gate', text: 'The factory is on the other side.', room: '510', done: [[been('500'), been('504')]] },
        ],
    },
    {
        id: 'chapter_factory',
        title: 'Inside the factory',
        steps: [
            { id: 'step_facility_key', title: 'Get to the control room', place: '2F, the control room', text: 'From the entrance on 2F, the Facility Key in the resting room’s cupboard opens it. From the drains on 1F, go on past the pool and take the lift up.', room: '503', done: [[undone(31), been('503')]] },
            { id: 'step_system_disk', title: 'Take the disk from the panel', place: '2F, the control room', text: 'It is in the big control panel.', room: '503', done: [[held('system-disk'), tookLate(110, 'system-disk'), been('509')]] },
            { id: 'step_steam', title: 'Power the safety system', place: '2F, the steam room', text: 'Work the switches round the room until no steam stands between you and the panel on the wall, and turn the power on.', room: '502', done: [[been('506'), undone(35)]] },
            { id: 'step_water_check', title: 'Pass the water check', place: '1F, the water control room', text: 'Take the Water Sample from the wall of the monitoring room on the way, and use it on the machine. Move the three waves until they add up to the one above. If the door in the control room stays shut after it, the steam room’s power is still off.', room: '506', done: [[undone(35)]] },
            { id: 'step_treatment', title: 'Go through the treatment room', place: '2F, the entry to the treatment room', text: 'Put the System Disk in the panel by the door. Load your best weapon and save before you go in.', room: '508', done: [[been('509')]] },
            { id: 'step_card_key', title: 'Find a way to open the door again', place: '2F, the treatment room', text: 'When it is quiet, take the Card Key from the floor and use it at the reader.', room: '509', done: [[held('card-key'), tookLate(42, 'card-key'), been('50A')]] },
            { id: 'step_radio_tower', title: 'Open the shutter by the entrance', place: '2F, the entrance corridor', text: 'Use the Card Key at its reader and go up to the communications room.', room: '500', done: [[been('50A')]] },
            { id: 'step_car_yard', title: 'Climb down to the yard', place: '2F, the communications room', text: 'Take the bullets and the spray, then the ladder. Go through the tunnel and across the yard.', room: '50A', done: [[been('50D')]] },
            { id: 'step_cannon', title: 'Start the big machine', place: '1F, the last room', text: 'Turn the power on at the control panel, then push the three power units home. Keep out of the machine’s line once it is loading.', room: '50D', done: [[been('50F'), been('50E')]] },
            { id: 'step_landing', title: 'Get out', place: '1F, the landing ground', text: 'Take the lift behind the big machine.', room: '50F', done: [], untracked: 'the story ends here, and no mark of it has been seen' },
        ],
    },
];
