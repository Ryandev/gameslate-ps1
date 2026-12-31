import { been, took, type Re3Chapter } from './shape.js';

/* Downtown: a way to leave, and what it lacks. The places can be done in more than one order, and each step ends however it was come to. */
export const RE3_DOWNTOWN: readonly Re3Chapter[] = [
    {
        id: 'chapter_downtown',
        title: 'The streets of Downtown',
        steps: [
            { id: 'step_power_cable', title: 'Look under the open bonnet', place: 'The garage', text: 'A car is having its battery charged. Take the Power Cable out of it.', room: '201', done: [[took(47, 'power-cable')]] },
            { id: 'step_rusted_crank', title: 'Search the storeroom', place: 'The storeroom off the shopping street', text: 'The Rusted Crank is on the boxes beside the door.', room: '216', done: [[took(97, 'rusted-crank')]] },
            { id: 'step_fire_hook', title: 'Pick the locker in the restaurant', place: 'The restaurant', text: 'It stands by the back door, and the Lockpick opens it. The Fire Hook inside lifts the heavy cover in the kitchen’s floor.', room: '211', done: [[took(19, 'fire-hook')]] },
            { id: 'step_press_office', title: 'Get upstairs in the press office', place: 'The press office’s hall', text: 'Push the steps up to the drinks machine and climb them to turn the power on. Then work the switch of the shutter.', room: '210', done: [[been('20F')]] },
            { id: 'step_green_gem', title: 'Find the second gem', place: 'The press office, upstairs', text: 'Look on the small table in the main room. If it isn’t there, it is in the cellar under the restaurant: which of the two depends on where you went first.', room: '20F', done: [[took(95, 'green-gem'), took(64, 'green-gem')]] },
            { id: 'step_city_gate', title: 'Open the gate of the city hall', place: 'The gate of the city hall', text: 'Set the Blue Gem and the Green Gem in the clock beside it.', room: '207', done: [[been('208')]] },
            { id: 'step_cable_car', title: 'Look into the cable car', place: 'The cable car, the front carriage', text: 'Go past the gate and on through the alleys to the end of the line. The Wrench is on the seats. The car needs a cable, a fuse and mixed oil before it will move.', room: '20C', waitsFor: ['step_power_cable', 'step_rusted_crank'], done: [[took(33, 'wrench')]] },
        ],
    },
    {
        id: 'chapter_repairs',
        title: 'What the cable car needs',
        steps: [
            { id: 'step_filling_station', title: 'Open the filling station', place: 'The filling station', text: 'Put the Rusted Crank in the shutter’s six-sided hole. It breaks off, and the Wrench turns what is left.', room: '20E', done: [[been('20D')]] },
            { id: 'step_machine_oil', title: 'Get the oil out of the store', place: 'The filling station’s shop', text: 'Its lock wants one letter lit alone. When it opens, take the Machine Oil.', room: '20D', done: [[took(34, 'machine-oil')]] },
            { id: 'step_bronze_book', title: 'Look at the mayor’s statue', place: 'The street with the mayor’s statue', text: 'Press the switch on its base and take the Bronze Book from its hand. The door to it opens once you have been to the cable car.', room: '208', done: [[took(66, 'bronze-book')]] },
            { id: 'step_bronze_compass', title: 'Give the fountain the book', place: 'The square with the fountain', text: 'Put the Bronze Book in the hollow that asks for wisdom, then take the Bronze Compass.', room: '205', done: [[took(67, 'bronze-compass')]] },
            { id: 'step_battery', title: 'Give the statue the compass', place: 'The street with the mayor’s statue', text: 'Put the Bronze Compass in its hand and take the Battery from the base.', room: '208', done: [[took(92, 'battery')]] },
            { id: 'step_substation', title: 'Start the lift', place: 'The passage past the garage', text: 'Put the Battery in the lift and ride it to the substation.', room: '203', done: [[been('204')]] },
            { id: 'step_fuse', title: 'Unlock the room for low voltage', place: 'The substation', text: 'Set the transmitter to manual, then use the transformer to unlock the room for low voltage. The Fuse is on its shelf.', room: '214', done: [[took(36, 'fuse')]] },
            { id: 'step_fire_hose', title: 'Take the hose off the wall', place: 'The alley before the parking area, Uptown', text: 'The Wrench undoes the bolts that hold it to the wall.', room: '218', done: [[took(65, 'fire-hose')]] },
            { id: 'step_put_out_fire', title: 'Put out the fire', place: 'The street past the burnt gate, Uptown', text: 'Use the Fire Hose on the hydrant, and go on through the alley behind the flames.', room: '109', done: [[been('10E')]] },
            { id: 'step_chemicals', title: 'Unlock the chemicals store', place: 'The sales office', text: 'The computer wants a password. Use the remote control and watch the screen: it is the name of what is being sold.', room: '11B', done: [[been('11C')]] },
            { id: 'step_oil_additive', title: 'Search the chemicals store', place: 'The chemicals store', text: 'It is on the shelves. Join it to the Machine Oil, wherever you left that.', room: '11C', done: [[took(35, 'oil-additive')]] },
            { id: 'step_leave_town', title: 'Mend the cable car', place: 'The cable car, the rear carriage', text: 'Bring the Power Cable, the Fuse and the Mixed Oil, and put each in its place. You won’t come back to these streets, but the item box will be there at the other end too.', room: '20C', done: [[been('300'), been('303'), been('304'), been('305')]] },
        ],
    },
];
