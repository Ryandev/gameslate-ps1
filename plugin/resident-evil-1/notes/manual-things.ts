import type { Re1ThingNote } from './manual-shape.js';
import { ARRANGE, been, CHRIS, JILL, PLAIN, told, took } from './shape.js';

/* What each thing carried is for. Where one lies is the Map's to say, and which step wants it is Missions'. */

export const RE1_WEAPON_NOTES: readonly Re1ThingNote[] = [
    { item: 'combat-knife', summary: 'For when there is nothing left to shoot.', notes: ['You have to stand within reach to use it, and it fills a slot. The item box is a good place for it.', 'It also cuts what a bullet would be wasted on.'] },
    { item: 'beretta', summary: 'Weak and quick, with the most bullets about.', notes: ['Right for one or two slow ones in the first hours. Later, leave it in the item box.'] },
    { item: 'shotgun', summary: 'The one to carry through the mansion.', notes: ['Close up and aimed high, one shot can take off a head.', 'It hangs where something as heavy has to hang in its place.'] },
    { item: 'colt-python', summary: 'Strong shots that carry far.', notes: ['Its rounds are few. Keep them for the big ones.'] },
    { item: 'bazooka', summary: 'Jill’s strongest, with three kinds of round.', stories: JILL, notes: ['Join it to other rounds on the status screen to change what it fires.', 'Acid Rounds are the strongest. Keep them for the big ones.'] },
    { item: 'flamethrower', summary: 'A short flame, and a key of a sort.', stories: CHRIS, notes: ['The door beside its hooks is locked while they are empty. Hang it back up to go through.', 'It runs dry soon, and still hangs on the hooks when it has.'], askedIn: ['308', '30b', '30d'] },
    { item: 'rocket-launcher', summary: 'You will know what to do with it.', notes: ['Aim well, and let nothing come between.'] },
];

export const RE1_SUPPLY_NOTES: readonly Re1ThingNote[] = [
    {
        item: 'clip', title: 'Ammunition', also: ['shells', 'magnum-rounds', 'explosive-rounds', 'acid-rounds', 'flame-rounds', 'fuel'], summary: 'Each kind fits one weapon.',
        notes: ['Join it to its weapon on the status screen to load at once. Two lots of one kind join as well, and save you a slot.'],
    },
    { item: 'ink-ribbon', summary: 'One is used each time you save at a typewriter.' },
    { item: 'first-aid-spray', summary: 'Heals you fully, however bad it is.', notes: ['Keep it for the big fights.'] },
    { item: 'serum', summary: 'For the one bite that no herb is enough for.', notes: ['The shelves of the room under the mansion’s west stairs have it.'], askedIn: ['20d'] },
    { item: 'green-herb', title: 'Green Herb', also: ['mixed-herb-green-green', 'mixed-herb-green-green-green'], summary: 'Heals a little. Two together heal more, and three heal you fully.' },
    { item: 'red-herb', title: 'Red Herb', also: ['mixed-herb-green-red'], summary: 'Nothing by itself. With one green it heals you fully.', notes: ['Don’t spend three greens where a red is at hand.'] },
    { item: 'blue-herb', title: 'Blue Herb', also: ['mixed-herb-green-blue', 'mixed-herb-green-green-blue', 'mixed-herb-green-red-blue'], summary: 'Stops Poison and heals nothing. Mixed with green it does both.', notes: ['One green, one red and one blue heal you fully and stop Poison, in a single slot.'] },
];

export const RE1_KEY_NOTES: readonly Re1ThingNote[] = [
    { item: 'lockpick', summary: 'Opens the simplest locks: the doors marked with a sword, and locked desks.', stories: JILL, notes: ['It is never used up. In the mansion it opens the bar, the bedroom on the west side and the passage beyond the statues’ gallery.'], taken: [told(124)] },
    { item: 'sword-key', summary: 'Opens the doors marked with a sword, all on the mansion’s 1F.', stories: CHRIS, notes: ['The bar, the bedroom on the west side, and the passage beyond the statues’ gallery.'], opens: ['108', '10e', '10f'], taken: [took(22)] },
    { item: 'armor-key', summary: 'Opens the doors marked with armor, on both floors of the mansion.', notes: ['On 1F: the small room by the west stairs, the dressing room off the hall, and the herbs behind the boilers.', 'On 2F, off the passage north-east of the hall: the suits of armor and the pillars. By the east stairs: the room with the deer.'], opens: ['102', '111', '114', '205', '208', '20d'], taken: [took(27)] },
    { item: 'shield-key', summary: 'Opens one door marked with a shield: the attic, on the mansion’s 2F.', notes: ['Go in healthy, with something to heal with.'], opens: ['210'], taken: [took(33)] },
    { item: 'helmet-key', summary: 'Opens the doors marked with a helmet, back in the mansion.', notes: ['The study near the way to the garden, the room of trophies by the west stairs on 2F, and the room with the piano by the east stairs on 2F.'], opens: ['119', '215', '20c'], taken: [took(88)] },
    { item: 'desk-key', summary: 'Opens one locked desk, and is used up.', stories: CHRIS, notes: ['There are more desks than you will have keys with you, so carry one when you go exploring. It is called Small Key in some guides.'], taken: [took(3), took(34), took(149), took(100), took(228), took(105)] },
    { item: 'closet-key', summary: 'Opens the closet off the dressing room on the mansion’s 1F.', notes: ['It is a reward for finishing the game well: other clothes hang there.'], opens: ['11c'] },
    { item: '002-key', summary: 'Opens room 002 of the guardhouse.', opens: ['406'], taken: [took(72)] },
    { item: '003-key', summary: 'Opens room 003 of the guardhouse, off the passage with the hive.', opens: ['40a'], taken: [took(114)] },
    { item: 'control-room-key', summary: 'Opens the control room under the guardhouse, where the water can be let out.', opens: ['411'], taken: [took(156)] },
    { item: 'power-room-key', summary: 'Opens the east door of the laboratory’s round passage on B3.', opens: ['50c'], taken: [took(137)] },
    { item: 'master-key', summary: 'Opens the cell on B3, and the way out for an emergency on B1.', opens: ['501', '512'], taken: [took(95)] },
    { item: 'emblem', summary: 'Goes where the gold one was, behind the bar.', notes: ['The hidden room shuts behind you when you take the gold one. This in its place opens it.'], askedIn: ['105', '10f'], taken: [{ ...took(42), stories: PLAIN }, { ...took(253), stories: ARRANGE }] },
    { item: 'gold-emblem', summary: 'Goes over the dining room’s fireplace, and moves the clock.', askedIn: ['105', '10f'], taken: [took(21)] },
    { item: 'music-notes', summary: 'For the piano in the bar.', notes: ['Jill can play it at once. Chris needs someone to practise it for him, and some time.'], askedIn: ['10f'], taken: [took(7)] },
    { item: 'blue-jewel', summary: 'An eye for the tiger’s head on the mansion’s 1F, west side.', taken: [took(44)] },
    { item: 'red-jewel', summary: 'The other eye for the tiger’s head on the mansion’s 1F, west side.', taken: [took(30)] },
    { item: 'herbicide', summary: 'For the pump by the greenhouse door.', askedIn: ['10c'], taken: [took(13)] },
    { item: 'broken-shotgun', summary: 'Hangs on the wall in place of the good one.', notes: ['With nothing on the hooks, the ceiling next door comes down.'], askedIn: ['116'], taken: [took(48)] },
    { item: 'lighter', summary: 'Lights the fireplace by the east stairs on 2F, and the candles in the small dining room there.', askedIn: ['20f'], taken: [took(37)] },
    {
        item: 'wind-crest', title: 'Crests for the garden door', also: ['star-crest', 'sun-crest', 'moon-crest'], summary: 'Each fits a hollow beside the door to the garden, on the mansion’s 1F.', askedIn: ['11a'],
        notes: ['Put each in as you find it, to have the slot free.'], taken: [took(174), took(31), took(36), { ...took(129), stories: PLAIN }],
    },
    { item: 'crest-half', summary: 'Join the two halves on the status screen, and you have a crest.', stories: ARRANGE, taken: [took(15), took(129)] },
    { item: 'square-crank', summary: 'Turns the square hole by the pool in the garden: water out, or water in.', askedIn: ['301'], taken: [took(35)] },
    { item: 'hex-crank', summary: 'Turns the six-sided holes underground, which move the walls.', askedIn: ['306', '307', '30f'], taken: [took(46)] },
    { item: 'battery', summary: 'Runs a lift that has none.', notes: ['The first is for the garden’s second lift, by the falls. The other is for the last lift of all.'], askedIn: ['302', '501'], taken: [took(57), took(69)] },
    { item: 'blank-book', summary: 'Goes into the gap on the shelf in room 003 of the guardhouse.', askedIn: ['40a'], taken: [took(99)] },
    { item: 'doom-book-1', title: 'Doom Book 1', also: ['eagle-medal'], summary: 'Turn it round on the status screen and open it: the medal in it is for the fountain.', askedIn: ['305'], taken: [took(67)] },
    { item: 'doom-book-2', title: 'Doom Book 2', also: ['wolf-medal'], summary: 'Turn it round on the status screen and open it: the medal in it is for the fountain.', askedIn: ['305'], taken: [took(119)] },
    { item: 'empty-bottle', title: 'Bottles for the plant', also: ['water', 'umb-no-2', 'umb-no-4', 'umb-no-7', 'umb-no-13', 'yellow-6', 'np-003', 'v-jolt'], summary: 'What to fill at the shelves and the tap of the guardhouse’s chemical room, and join on the status screen.', notes: ['What comes of it is poured on the roots, in the room beyond the big tank.'], askedIn: ['409', '40f'], taken: [took(60), took(61), took(62), took(63), been('40a'), been('409')] },
    { item: 'mo-disk', summary: 'There are three. Each gives one code at one of the laboratory’s three machines.', askedIn: ['507', '509', '510'], taken: [took(77), took(251), took(176)] },
    { item: 'slides', summary: 'For the projector on the laboratory’s B2.', askedIn: ['504'], taken: [took(179)] },
    { item: 'flare', summary: 'Tells the helicopter where you are.', askedIn: ['303'], taken: [took(73)] },
    { item: 'com-radio', summary: 'You can hear with it, but not answer.', notes: ['Use it out of doors, when it makes a noise.'], askedIn: ['300', '304'], taken: [{ ...took(8), stories: CHRIS }, { ...took(59), stories: CHRIS }, { ...took(85), stories: JILL }] },
];
