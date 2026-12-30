import { only, type Re2ThingNote } from './manual-shape.js';
import { CLAIRE, FIRST, LEON, SECOND, took, tookLate } from './shape.js';

/* What each thing carried is for. Where one lies is the Map's to say, and which step wants it is Missions'. */

export const RE2_WEAPON_NOTES: readonly Re2ThingNote[] = [
    { item: 'knife', summary: 'For when there is nothing left to shoot.', notes: ['You have to stand within reach to use it. The box is a good place for it: it fills a square.'] },
    { item: 'handgun-leon', also: ['custom-handgun'], summary: 'Leon’s from the start: quick, weak, and with the most bullets about.', stories: LEON, notes: ['Right for one or two at a time. The Handgun Parts make a better weapon of it.'] },
    { item: 'handgun-claire', summary: 'Claire’s from the start: quick, weak, and with the most bullets about.', stories: CLAIRE, notes: ['Right for one or two at a time.'] },
    { item: 'shotgun', also: ['custom-shotgun'], summary: 'For a crowd, close up.', stories: LEON, notes: ['The shot spreads, so let them come near and stand together. Aimed high it can take off heads.', 'The Shotgun Parts make a better weapon of it.'] },
    { item: 'magnum', also: ['custom-magnum'], summary: 'The strongest one Leon can keep loaded.', stories: LEON, notes: ['Its bullets are the rarest. Save them for what the Fights below are about.', 'The Magnum Parts make a better weapon of it.'] },
    {
        item: 'grenade-launcher',
        also: ['grenade-launcher-flame', 'grenade-launcher-acid'],
        summary: 'Claire’s strongest, with three kinds of round.',
        stories: CLAIRE,
        notes: ['To change what is in it, join it to the other rounds on the status screen.', 'Plants burn, so Flame Rounds are for them. Keep Acid Rounds for what has no skin.'],
    },
    { item: 'bowgun', summary: 'Three bolts at each shot, side by side.', stories: CLAIRE, notes: ['Near by all three hit, and further off they miss to either side. Good for the slow ones, too weak for anything big.'] },
    { item: 'colt-saa', summary: 'Six quick shots. It comes with Claire’s other clothes.', stories: CLAIRE, notes: ['Tap Cross and it fires as fast as you do. It takes Handgun Bullets.'] },
    { item: 'sparkshot', summary: 'Throws lightning.', stories: CLAIRE, notes: ['Claire’s electric gun has a short reach, but you never need to aim it up or down. Save it for smaller enemies, as it is poor against anything big.'] },
    { item: 'submachine-gun', summary: 'Fires for as long as you hold the button.', notes: ['Its count is in hundredths of a full load. Let go as soon as a thing falls.'] },
    { item: 'flamethrower', summary: 'A short, wide flame.', stories: LEON, notes: ['Its count is in hundredths of a full tank. Plants are what it is for.'] },
    { item: 'rocket-launcher', summary: 'You will know what to do with it.', notes: ['Aim well, and let nothing come between.'] },
    { item: 'gatling-gun', summary: 'A reward for finishing fast.', notes: ['It needs a moment to spin up before it fires.'] },
];

/** A weapon with its parts on. */
export const RE2_CUSTOM_NOTES: readonly Re2ThingNote[] = [
    { item: 'custom-handgun', summary: 'The Handgun with its parts on.', stories: LEON, notes: ['It fires three at a time, which stops a thing sooner and empties the clip sooner too.'] },
    { item: 'custom-shotgun', summary: 'The Shotgun with its parts on.', stories: LEON, notes: ['It hits harder and kicks harder: you need a moment longer between shots.'] },
    { item: 'custom-magnum', summary: 'The Magnum with its parts on.', stories: LEON, notes: ['Stronger again, and slower to bring down for the next shot.'] },
];

export const RE2_SUPPLY_NOTES: readonly Re2ThingNote[] = [
    {
        item: 'handgun-bullets',
        title: 'Ammunition',
        also: ['shotgun-shells', 'magnum-bullets', 'fuel-tank', 'grenade-rounds', 'flame-rounds', 'acid-rounds', 'submachine-gun-bullets', 'sparkshot-rounds', 'bowgun-bolts'],
        summary: 'Each kind fits the weapon it is named for.',
        notes: ['Join it to the weapon on the status screen to load at once. Two part-used lots of one kind join as well, and save you a square.'],
    },
    { item: 'handgun-parts', title: 'Weapon parts', also: ['shotgun-parts', 'magnum-parts'], summary: 'Join them to the weapon they are named for.', stories: LEON, notes: ['It can’t be undone, and the weapon is the better for it.'] },
    {
        item: 'green-herb',
        title: 'Herbs',
        also: ['red-herb', 'blue-herb', 'mixed-herb-green-green', 'mixed-herb-green-red', 'mixed-herb-green-blue', 'mixed-herb-green-green-green', 'mixed-herb-green-green-blue', 'mixed-herb-green-red-blue'],
        summary: 'Green heals, blue is for poison, and red makes a green one stronger.',
        notes: [
            'A green one alone heals a little. Two together heal about twice that, and three heal you fully.',
            'Red does nothing by itself. With one green it heals you fully, so don’t spend three greens where a red is at hand.',
            'Blue stops poison and heals nothing. Mixed with green it does both.',
            'Mixing puts up to three in one square, so do it as you pick them up.',
        ],
    },
    { item: 'first-aid-spray', summary: 'Heals you fully, from any Condition but Poison.', notes: ['Keep it for the big fights. Finishing without one makes for a better grade.'] },
    { item: 'ink-ribbon', summary: 'One is used each time you save at a typewriter.' },
];

export const RE2_KEY_NOTES: readonly Re2ThingNote[] = [
    { item: 'small-key', summary: 'Opens one locked drawer or desk, and is used up.', stories: LEON, taken: [took(38), only(['leon-a'], took(60)), only(['leon-b'], took(249)), only(['leon-b'], took(191))], askedIn: ['401'] },
    { item: 'lighter', summary: 'Lights what has been laid ready: a fireplace, gas burners, a flare.', taken: [only(CLAIRE, took(39))] },
    { item: 'lockpick', summary: 'Claire opens simple locks with it, drawers and desks among them. It is never used up.', stories: CLAIRE },
    { item: 'cabin-key', summary: 'Opens the shed across the yard from the hut it was in.', taken: [took(4)], askedIn: ['105'] },
    { item: 'valve-handle', summary: 'Fits every valve that has lost its own, at the station and far below it.', taken: [took(8), took(82)], notes: ['Don’t leave it behind when you go down.'] },
    { item: 'blue-key-card', summary: 'For the computer on the main hall’s front desk.', taken: [only(FIRST, took(5)), took(98)] },
    { item: 'red-key-card', summary: 'For the reader beside the basement’s weapon store, once that has power.', taken: [took(50)], askedIn: ['211'] },
    { item: 'unicorn-medal', summary: 'Fits the big statue in the main hall.', taken: [only(FIRST, took(104)), took(17)], askedIn: ['200'] },
    { item: 'spade-key', summary: 'Opens two doors of the station, one on 1F and one on 2F.', taken: [took(93)], askedIn: ['114', '204'] },
    { item: 'diamond-key', summary: 'Opens two doors on 1F, one in each wing.', taken: [only(FIRST, took(97)), only(['leon-b'], took(30)), only(['claire-b'], took(104))], askedIn: ['207', '20c'] },
    { item: 'heart-key', summary: 'Opens the rear door of the east office, on the way to the basement.', taken: [only(LEON, took(113)), only(CLAIRE, took(12))], askedIn: ['20b'] },
    { item: 'club-key', summary: 'Opens the last doors of the station, on 1F and in the basement.', taken: [took(119), took(124)], askedIn: ['20c', '20f', '211'] },
    { item: 'red-jewel', summary: 'One of a pair, for the three statues in the art store.', taken: [took(31), took(32)], askedIn: ['10b'] },
    { item: 'crank', summary: 'Goes in the wall of the clock room, and brings the steps down.', taken: [took(188), only(LEON, took(106)), only(CLAIRE, took(29))], askedIn: ['111'] },
    { item: 'cogwheel', summary: 'The piece the clock’s works are missing.', taken: [took(108)], askedIn: ['111'] },
    { item: 'cord', summary: 'Mends the boxes that work the shutters, in two corridors on 1F.', taken: [took(199)], askedIn: ['204', '20f'] },
    { item: 'manhole-opener', summary: 'For the cover in the kennel.', taken: [took(118)], stories: LEON, askedIn: ['21a'] },
    { item: 'bishop-plug', title: 'The four plugs', also: ['rook-plug', 'knight-plug', 'king-plug'], summary: 'Each fits its own socket at the big door below the kennel.', stories: LEON, askedIn: ['303'] },
    {
        item: 'jaguar-stone-left',
        title: 'The stones',
        also: ['jaguar-stone-right', 'jaguar-stone', 'serpent-stone', 'eagle-stone'],
        summary: 'Three fill the empty places in the chief’s office. The blue one is in halves: join them first.',
        stories: CLAIRE,
        askedIn: ['21b'],
    },
    { item: 'c4-explosive', title: 'The explosive and its detonator', also: ['detonator', 'c4-detonator'], summary: 'Join the two, then set them against the blocked corridor on 2F.', stories: CLAIRE, askedIn: ['10a'] },
    { item: 'film-a', title: 'Films', also: ['film-b', 'film-c', 'film-d'], summary: 'Develop them in the darkroom on 1F. You can read the photos, and need none of them.', taken: [took(69), took(70), took(109), only(['leon-b', ...CLAIRE], took(117)), took(209), took(159)], askedIn: ['208'] },
    { item: 'special-key', summary: 'Opens the clothes locker in the darkroom.', taken: [took(156)], askedIn: ['208'], notes: ['It has other clothes to change into. Nothing in the story needs them.'] },
    { item: 'wolf-medal', title: 'The two medals', also: ['eagle-medal'], summary: 'Both go in the panel beside the falling water, on B2.', askedIn: ['407'] },
    { item: 'weapons-locker-key', summary: 'Opens the locker in the furthest room of the laboratory’s B5.', taken: [tookLate(18)], askedIn: ['615'] },
    { item: 'down-key', summary: 'Starts the big lift from its control panel, in story A.', taken: [tookLate(23)], askedIn: ['504'] },
    { item: 'up-key', summary: 'Starts the big lift from its control panel, in story B.', taken: [tookLate(9)], askedIn: ['503'] },
    { item: 'fuse-case', summary: 'Empty as you find it: the machine in the freezer fills it.', taken: [tookLate(61)], askedIn: ['60d'] },
    { item: 'main-fuse', summary: 'Brings the power back at the middle of the laboratory.', taken: [tookLate(24)], askedIn: ['608'] },
    { item: 'umbrella-key-card', summary: 'Opens two rooms of the laboratory, one on B4 and one on B5.', taken: [only(FIRST, tookLate(43)), tookLate(47)], askedIn: ['60c', '614'] },
    { item: 'mo-disk', summary: 'For the reader by the locked door at the bottom of the laboratory.', taken: [tookLate(14)], askedIn: ['616'] },
    { item: 'power-room-key', summary: 'Opens the laboratory’s power room.', taken: [only(SECOND, tookLate(43))], askedIn: ['603'] },
    { item: 'master-key', summary: 'Starts the laboratory’s big lift, and opens the security room.', taken: [only(LEON, tookLate(20)), only(CLAIRE, tookLate(29))], askedIn: ['601', '606'] },
    {
        item: 'vaccine-cartridge',
        title: 'The vaccine and what it is made in',
        also: ['vaccine-base', 'vaccine'],
        summary: 'Two machines make it, one after the other.',
        stories: CLAIRE,
        askedIn: ['610', '615'],
        notes: ['The computer in the culture room fills the empty cartridge: that is the base. The machine at the bottom of the laboratory makes the finished one of it.'],
    },
    { item: 'g-virus', summary: 'You can carry it, and no door or machine asks for it.', stories: LEON, taken: [tookLate(16)] },
    { item: 'platform-key', summary: 'Opens the gate on the train’s platform.', taken: [tookLate(79)], askedIn: ['700'] },
    { item: 'joint-plug-blue', title: 'The joint plugs', also: ['joint-plug-red'], summary: 'Both go in the machine in the power room by the train.', askedIn: ['702'] },
];
