import type { ReferenceRow } from '@gameslate/sdk';

/*
 * The Ref manual's text (manual.ts wires when each part shows), in our own words from the sources
 * the commit names; `gameslate-plugin overlap` finds no run of 6 or more words shared with them.
 * Names of people, places, items and spells only; no game text.
 *
 * The buttons are the US disc's, read by eye from the US manual's Basic Controls pages (its text
 * layer prints the face buttons as one font's symbols), each kept where BradyGames' guide names
 * the same button for the same act.
 */

/** A part of the story, in the order the route's bosses reach it. */
export type VsStoryStage = 'manor' | 'gates' | 'blades' | 'stranger' | 'vision' | 'colleague' | 'cathedral' | 'dome';

export interface VsManualText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

/** Who the Characters section names: manual.ts says when each is safe to show. */
export type VsPersonId =
    | 'ashley'
    | 'callo'
    | 'sydney'
    | 'guildenstern'
    | 'bardorba'
    | 'hardin'
    | 'joshua'
    | 'samantha'
    | 'duane'
    | 'rosencrantz'
    | 'grissom'
    | 'tieger-neesa';

export interface VsPerson {
    readonly id: VsPersonId;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export type VsHowToId = 'controls' | 'modes' | 'fighting' | 'risk' | 'arts-and-magic' | 'workshops' | 'getting-around' | 'saving';

export interface VsHowTo {
    readonly id: VsHowToId;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const VS_BACKSTORY: ReadonlyArray<{ readonly id: string } & VsManualText> = [
    {
        id: 'you',
        title: 'You',
        summary: 'You are Ashley Riot, a Riskbreaker: the agent the VKP sends, by himself, where a case is too dangerous for anyone else.',
        notes: [
            'VKP stands for Valendia Knights of the Peace: it polices the kingdom.',
            'Callo Merlose, a VKP analyst who studies cults, comes with him. She doesn’t fight.',
        ],
    },
    {
        id: 'week',
        title: 'What comes after',
        summary: 'Seven days from now Duke Bardorba will be dead, a killing pinned on Ashley. You play those seven days.',
        notes: ['Leá Monde is where that week is spent.'],
    },
    {
        id: 'manor',
        title: 'The Graylands',
        summary: 'It begins at the duke’s manor in the Graylands, where Müllenkamp’s cultists, led by Sydney Losstarot, hold the household hostage.',
        notes: [
            'The duke himself is away.',
            'Two forces go in after them: Ashley for the VKP, and Romeo Guildenstern’s Crimson Blades for the Church, though nobody asked the Church.',
        ],
    },
    {
        id: 'lea-monde',
        title: 'Leá Monde',
        summary: 'A dead city of empty streets, with wine cellars, catacombs and old mines beneath it.',
        notes: [
            'Down there the corpses don’t stay still.',
            'Over five thousand people lived here until an earthquake, a quarter of a century ago.',
        ],
    },
];

export const VS_STORY: Readonly<Record<VsStoryStage, VsManualText>> = {
    manor: {
        title: 'The cult leader escapes',
        summary: 'The wyvern was there to keep Ashley busy. By the time it fell, Sydney, Hardin and the boy Joshua were gone.',
        notes: ['Their road leads to Leá Monde, and Ashley takes it.'],
    },
    gates: {
        title: 'Callo taken',
        summary: 'Callo is the cult’s prisoner now, and Ashley’s mission has become a rescue.',
        notes: ['At the top of the cellar stairs Sydney was waiting, and he knew about the family Ashley lost.'],
    },
    blades: {
        title: 'What the Church is after',
        summary: 'Guildenstern’s hunt is for a prize as much as a heretic: the Gran Grimoire hidden in the city, and with it a way never to die.',
        notes: [
            'Samantha, his lover and one of his commanders, is at his side.',
            'Duane, one of the order’s priests, has already tried to kill Ashley, and failed.',
        ],
    },
    stranger: {
        title: 'Another Riskbreaker',
        summary: 'A second man in a Riskbreaker’s kit keeps turning up: Rosencrantz. Ashley doesn’t trust him.',
        notes: ['He knows more of Leá Monde’s past than he should.'],
    },
    vision: {
        title: 'A false past',
        summary: 'Ashley’s grief rests on a lie: the VKP gave him the memory of his murdered family, and the real one shows him killing strangers.',
        notes: ['Sydney showed it to him after the two of them beat the demon Grissom had summoned.'],
    },
    colleague: {
        title: 'Who Rosencrantz is',
        summary: 'Rosencrantz worked beside Ashley once, as a Riskbreaker; now he came to kill him, for Guildenstern, and lost.',
        notes: ['Beaten, he talked, and his account of Ashley’s past bears out what Sydney had shown.'],
    },
    cathedral: {
        title: 'Callo and Hardin',
        summary: 'Everyone is closing on the Great Cathedral, and Rosencrantz is dead, killed by Sydney when he demanded the power for himself.',
        notes: [
            'What the cult took from the duke is a key, and whoever bears it becomes Müllenkamp’s heir.',
            'Callo can see into hearts now, and Hardin’s is where she found that out.',
            'And the Blades have learned that the city is itself the Gran Grimoire.',
        ],
    },
    dome: {
        title: 'The Blood-Sin',
        summary: 'At the top of the cathedral Guildenstern holds the key, the Blood-Sin, and only Ashley is left to face him.',
        notes: ['Samantha died so that it would wake for him.', 'Sydney had meant it for Ashley.'],
    },
};

/** The cast: those met at the start, then each person in the order the story reaches them. */
export const VS_PEOPLE: readonly VsPerson[] = [
    {
        id: 'ashley',
        title: 'Ashley Riot',
        summary: 'The man you play: a VKP Riskbreaker in his late twenties.',
        notes: ['He lost his wife and child before he joined the Riskbreakers.', 'He was the best of his year at the VKP academy.'],
    },
    {
        id: 'callo',
        title: 'Callo Merlose',
        summary: 'The VKP analyst sent with Ashley, 23, an expert on cults.',
    },
    {
        id: 'sydney',
        title: 'Sydney Losstarot',
        summary: 'He can tell anyone their own past, and he leads the Müllenkamp cult.',
        notes: ['Ashley first meets him in the duke’s manor.'],
    },
    {
        id: 'guildenstern',
        title: 'Romeo Guildenstern',
        summary: 'Captain of the Crimson Blades, the Church’s own order of knights, 34.',
        notes: ['He answers to Cardinal Batistum.'],
    },
    {
        id: 'bardorba',
        title: 'Duke Bardorba',
        summary: 'The ailing lord whose manor the cult took, 64, and a hero of Valendia’s old civil war.',
        notes: ['He sits in the Parliament.'],
    },
    {
        id: 'hardin',
        title: 'Hardin, Sydney’s friend',
        summary: 'He can watch what happens far away as though he stood there.',
        notes: ['He is 29, Sydney’s closest friend, and the boy the cult took is in his keeping.'],
    },
    {
        id: 'joshua',
        title: 'Joshua, the boy',
        summary: 'A boy of four, carried off from the manor.',
    },
    {
        id: 'samantha',
        title: 'Samantha, of the Blades',
        summary: 'One of the Blades’ commanders, never far from Guildenstern.',
    },
    {
        id: 'duane',
        title: 'Duane, the priest',
        summary: 'A priest of the Crimson Blades, with a younger brother in the order.',
    },
    {
        id: 'rosencrantz',
        title: 'Jan Rosencrantz, the stranger',
        summary: 'A man who calls himself a Riskbreaker and has studied the city’s old lore.',
    },
    {
        id: 'grissom',
        title: 'Grissom, the second priest',
        summary: 'A priest of the Blades, and Duane’s younger brother.',
    },
    {
        id: 'tieger-neesa',
        title: 'Tieger and Neesa, the pair',
        summary: 'Two Blades commanders, old comrades, who fight as a pair.',
    },
];

export const VS_HOW_TO_PLAY: readonly VsHowTo[] = [
    {
        id: 'controls',
        title: 'Buttons',
        rows: [
            { label: 'Walk', detail: 'Directional buttons or left stick', buttons: ['dpad', 'L3'] },
            { label: 'Climb', detail: 'Directional buttons or left stick', buttons: ['dpad', 'L3'], when: ['at the right spot'] },
            { label: 'Pick a target', detail: 'Directional buttons or left stick', buttons: ['dpad', 'L3'], when: ['in battle'] },
            { label: 'Draw your weapon', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Open the battle sphere', detail: 'Circle', buttons: ['Circle'], when: ['in battle'] },
            { label: 'Attack', detail: 'Circle', buttons: ['Circle'], when: ['in battle'] },
            { label: 'Confirm', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Back out', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Put your weapon away', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Open doors and chests', detail: 'Cross', buttons: ['Cross'], when: ['at the right spot'] },
            { label: 'Move cubes', detail: 'Cross', buttons: ['Cross'], when: ['at the right spot'] },
            { label: 'Jump', detail: 'Square', buttons: ['Square'] },
            { label: 'The menu', detail: 'Triangle', buttons: ['Triangle'], short: 'Open the menu' },
            { label: 'Chain Ability, as your blow lands', detail: 'Circle, Triangle or Square, as you set them', buttons: ['Circle', 'Triangle', 'Square'], when: ['in battle'], short: 'Chain Ability' },
            { label: 'Defense Ability, as the enemy’s blow lands', detail: 'Circle, Triangle or Square, as you set them', buttons: ['Circle', 'Triangle', 'Square'], when: ['in battle'], short: 'Defense Ability' },
            { label: 'Turn the map', detail: 'L1 and R1', buttons: ['L1', 'R1'] },
            { label: 'The shortcut commands', detail: 'L2', buttons: ['L2'], short: 'Shortcut commands' },
            { label: 'The next target', detail: 'L2', buttons: ['L2'], when: ['in battle'], short: 'Next target' },
            { label: 'Walk slowly', detail: 'Hold R2', buttons: ['R2'], when: ['held'] },
            { label: 'Look around in first person', detail: 'Start, or the right stick', buttons: ['start', 'R3'] },
            { label: 'Zoom', detail: 'Select', buttons: ['select'] },
        ],
    },
    {
        id: 'modes',
        title: 'Weapon away, weapon out',
        summary: 'Ashley explores with his weapon put away and fights with it drawn.',
        notes: [
            'Put away, he heals and calms down quickly, climbs ledges and carries cubes.',
            'Drawn, he can strike, but he heals hardly at all and can’t climb or lift.',
            'Between fights keep the weapon put away: that is when HP and MP come back and RISK drops fastest.',
        ],
    },
    {
        id: 'fighting',
        title: 'Fighting',
        summary: 'Open the sphere, choose a foe and the body part to hit, and the game shows your odds and the damage before you swing.',
        notes: [
            'Hit a part often enough and it weakens. Ashley’s own arms, head, body and legs suffer the same way.',
            'Chain Abilities go on the face buttons. Press one as your blow lands and you strike again, with an extra effect; keep the timing and the chain grows.',
            'Defense Abilities work the same way on the enemy’s blow: one press, as it lands.',
        ],
    },
    {
        id: 'risk',
        title: 'RISK',
        summary: 'Low RISK keeps Ashley accurate and safe; high RISK makes his healing stronger, but he misses more and takes more damage.',
        notes: ['It rises as you fight, faster with chains, and falls as you rest.'],
    },
    {
        id: 'arts-and-magic',
        title: 'Break Arts and spells',
        summary: 'Break Arts are special blows paid for with HP; spells cost MP.',
        notes: [
            'Each kind of weapon has its own Break Arts, learned by killing with that kind.',
            'Use a Grimoire from the Misc items and its spell is yours for good, cast for MP from the Magic menu.',
        ],
    },
    {
        id: 'workshops',
        title: 'Workshops',
        summary: 'A weapon is a blade and a grip; put them together, repair them and combine them at a workshop.',
        notes: [
            'Taking a weapon apart works anywhere; building one needs a workshop.',
            'Each workshop handles only some metals.',
            'Combining two blades, two shields or two pieces of armour makes a new one.',
            'Gems set into a weapon or shield add their own strengths.',
            'Weapons and armour get better against the kinds of enemy, and the elements, they meet most: keep a different weapon for each kind of foe.',
        ],
    },
    {
        id: 'getting-around',
        title: 'Getting around',
        summary: 'Push, stack and carry cubes to reach a ledge; Ashley pulls himself up two cubes high, three with a jump.',
        notes: [
            'Leave a room and its cubes reset.',
            'Keys and sigils open locked doors; the map marks the locked doors you’ve passed.',
            'Some rooms have traps in the floor; a spell or an item shows them.',
        ],
    },
    {
        id: 'saving',
        title: 'Saving and storing',
        summary: 'Save at a Circle of Magic or a storage container.',
        notes: [
            'Every container holds the same store, so what you leave in one waits in all the others.',
            'Ashley carries only so much of each kind of thing.',
            'Finishing the game lets you start again with your weapons and stats.',
        ],
    },
];
