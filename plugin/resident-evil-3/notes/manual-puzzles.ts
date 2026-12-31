import type { Re3Fight, Re3Puzzle } from './manual-shape.js';

/* The fights by where they are, and the puzzles. Who a fight is with is told only in the entry itself, and nobody is named. */

export const RE3_FIGHTS: readonly Re3Fight[] = [
    {
        id: 'station_yard',
        title: 'Fight: in front of the police station',
        summary: 'You don’t have to win it.',
        room: '110',
        notes: ['The station’s doors are the way out. Run round him and in: he stays outside for now.', 'If you do beat him there is something to pick up, but it takes nearly all you have.'],
        kinds: [0x34],
    },
    {
        id: 'underground',
        title: 'Fight: in the hole under the street',
        summary: 'You don’t have to win it.',
        room: '20A',
        from: 'step_leave_town',
        notes: ['Two red switches start the ladder. Lead it to come out of a hole far from the one you want, then run there and press.', 'Then press the one for the ladder itself, and climb at once.'],
        kinds: [0x33],
    },
    {
        id: 'tower_yard',
        title: 'Fight: in the tower’s courtyard',
        summary: 'There is no way round this one.',
        room: '303',
        from: 'step_bell',
        notes: ['Keep something between you and his rocket launcher. He has only a few rockets, and then he has to come to you.', 'Freeze Rounds or the Magnum are best, from near by. When he falls he gets up again, so load at once.'],
        kinds: [0x34],
    },
    {
        id: 'graveyard',
        title: 'Fight: under the graveyard',
        summary: 'Mind the water.',
        room: '415',
        notes: ['Acid Rounds hurt it most. When the ground shakes, run the other way from where it comes up.', 'A lamp post shot into the water gives it a shock. It gives you one too, if you stand in it.', 'When it is over, climb the grating that has fallen down.'],
        kinds: [0x30],
    },
    {
        id: 'treatment',
        title: 'Fight: the treatment room',
        summary: 'Look at the walls.',
        room: '509',
        notes: ['There is acid in the pipes. When he stands before one, shoot its valve, and it does more than your weapon can.', 'When he is down, take the card from the floor and use it at the reader. Be quick: the room is about to be emptied.'],
        kinds: [0x36, 0x37],
    },
    {
        id: 'cannon',
        title: 'Fight: the last one',
        summary: 'The big machine does the work.',
        room: '50D',
        notes: ['Turn the power on at the control panel, then push the three units home. The machine loads by itself.', 'It fires along one line. Stand so that he is in that line, and be out of it yourself before it does. It takes more than one shot.'],
        kinds: [0x38, 0x39],
    },
];

export const RE3_PUZZLES: readonly Re3Puzzle[] = [
    { id: 'locker', title: 'The locker with the number lock', summary: 'Its number isn’t written down anywhere.', from: 'step_locker', notes: ['Use a S.T.A.R.S. Card at the terminal in the main hall. The number it gives differs from game to game.'] },
    { id: 'shutter', title: 'The shutter in the press office', summary: 'Its switch has no power.', from: 'step_press_office', notes: ['The panel for that is high up. The steps can be pushed.', 'Push them against the drinks machine, climb up, and work the panel until its lights are green.'] },
    {
        id: 'oil',
        title: 'The lock with four letters',
        summary: 'Each button changes its own light and those beside it.',
        from: 'step_machine_oil',
        notes: ['Only the light of the brighter letter may be on. It wants that three times, for a letter each.', 'From no lights: for A press A, C and D. For B press C and D. For C press A and B. For D press A, B and D.'],
    },
    { id: 'transformer', title: 'The transformer', summary: 'Two rooms, two voltages.', from: 'step_fuse', notes: ['Set the transmitter to manual first. The signs by the two doors say what each wants.', 'Red, red, red, blue opens the room for low voltage. Red, blue, blue, blue opens the other.'] },
    { id: 'password', title: 'The sales office’s computer', summary: 'It wants the name of something the firm sells.', from: 'step_chemicals', notes: ['Use the remote control on the desk and watch what the screen sells you.', 'It is Safsprin, Adravil or Aquacure.'] },
    { id: 'music_box', title: 'The music box', summary: 'One of the six notes is wrong, or more of them.', from: 'step_music_box', notes: ['Put one switch up or down and listen. Leave it where its note fits, and go on to the next.', 'The right places aren’t the same in every game, so no list of them helps.'] },
    {
        id: 'clocks',
        title: 'The clocks under the pictures',
        summary: 'All three should say twelve.',
        from: 'step_gold_gear',
        notes: ['The ball under Past takes hours off the middle clock. The one under Present puts them on, and the one under Future puts on twice as many.', 'Crystal counts for 1, Obsidian for 2 and Amber for 3.', 'For Past, Present and Future in that order, with the middle clock at 11: Amber, Obsidian, Crystal. At 10: Amber, Crystal, Obsidian. At 9: Obsidian, Amber, Crystal. At 7: Obsidian, Crystal, Amber. At 6: Crystal, Amber, Obsidian. At 5: Crystal, Obsidian, Amber.'],
    },
    { id: 'safe', title: 'The safe in room 402', summary: 'Room 401 is its reflection.', from: 'step_vaccine_base', notes: ['The doctor in 401 holds the number. The little cabinet there shows where the one in 402 belongs.', 'If it stands on the left as you come in, push the other to the right, as far from the door as the first. A wrong corner gives you a shock: go out and in again.'] },
    { id: 'synthesizer', title: 'The machine for the medium', summary: 'Bring both columns to the marks.', from: 'step_vaccine', notes: ['The paper on the desk beside it says how it works.', 'Press I, III and A.'] },
    { id: 'gears', title: 'The fountain’s gears', summary: 'A sign in the fountain shows how they sit when it is empty.', from: 'step_drain_fountain', notes: ['Put the dark ones above and the light ones below.'] },
    { id: 'steam', title: 'The switches for the steam', summary: 'Each switch stops one jet and starts another.', from: 'step_steam', notes: ['After each one, look which jet has stopped and go on through there.', 'You may have to come back to a switch you have worked already. There are some at both ends of the room.'] },
    { id: 'water', title: 'The waves on the water machine', summary: 'The three waves have to add up to the one above.', from: 'step_water_check', notes: ['Look for where the wave above has nothing: none of the three may have anything there.', 'Get the first part of the picture right with two of them, and move the third last.'] },
];
