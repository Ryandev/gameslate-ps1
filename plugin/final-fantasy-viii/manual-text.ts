/*
 * The Manual's words: what came before, the story as far as it has come, who is who, and what the moves and the magic
 * do. All in our own words, from the facts the README's sources agree on. `manual.ts` says when each shows.
 */
export interface Ff8Part {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
    /** The story's count from which all it tells has happened; absent for what is known from the start. */
    readonly from?: number;
}

export const FF8_BACKSTORY: readonly Ff8Part[] = [
    { id: 'gardens', title: 'The Gardens and SeeD', summary: 'Schools that train young people to fight for hire.', notes: [
        'There are three Gardens: Balamb, Galbadia and Trabia. Balamb Garden’s best cadets become SeeDs, whom anybody can pay to do a job.',
        'Squall is seventeen and hopes to pass the exam this year.',
    ] },
    { id: 'sorceresses', title: 'Sorceresses and the last war', summary: 'Seventeen years ago a sorceress ruled Esthar, and made war on everybody.', notes: [
        'A sorceress has real magic of her own. Before she can die she must hand her power to another woman.',
        'She led the great city of Esthar into a war against Galbadia. Then it ended, Esthar shut its borders, and nobody has heard of it or of her since.',
    ] },
    { id: 'silence', title: 'A world without radio', summary: 'No message has gone through the air for seventeen years.', notes: [
        'Since the war’s end there is only noise on every wave, and nobody knows why. Television goes by cable, and few places have any.',
    ] },
    { id: 'guardians', title: 'Guardian Forces', summary: 'Beings that lend their strength to whoever carries them.', notes: [
        'Ordinary people draw magic out of enemies and store it, and a Guardian Force turns it into strength. SeeD relies on them.',
        'Some say that they take something in return: whoever uses one for long begins to forget things.',
    ] },
];

export const FF8_STORY: readonly Ff8Part[] = [
    { id: 'garden', from: 60, title: 'Exam day', summary: 'Squall and his rival leave for a real battle.', notes: [
        'Squall and Seifer cut each other’s faces open in practice, and each will keep the scar. Quistis, his teacher, took Squall to the Fire Cavern, where he won over Ifrit.',
        'Then the exam began: Squall, Zell and Seifer, with Seifer to lead, went by sea to Dollet, a small country the Galbadian army had marched into.',
    ] },
    { id: 'dollet', from: 180, title: 'What Galbadia wanted in Dollet', summary: 'An old tower that sends its signal by air, and three new SeeDs.', notes: [
        'Seifer left his post to see what the soldiers were after: they were mending the great radio tower on the hill. Selphie came after them with new orders, and a machine chased them all down to the beach.',
        'Squall, Zell and Selphie passed. Seifer, who had disobeyed, didn’t. At the party a girl in white pulled Squall onto the dance floor.',
        'That night Quistis told him she is no longer a teacher. Squall had nothing kind to say about it.',
    ] },
    { id: 'timber', from: 290, title: 'A girl with a plan', summary: 'The first job: help a handful of rebels in Timber.', notes: [
        'On the train the three fell asleep, and all dreamed the same: they were Laguna, Kiros and Ward, Galbadian soldiers who spend an evening where Julia plays the piano.',
        'The rebels are the Forest Owls, and Rinoa, who leads them, is the girl from the party. They stole the president’s carriage, but the man in it was a monster made up to look like him.',
        'Then the real one, President Deling, spoke on television through the tower. Seifer burst in with a blade at his throat, and a sorceress stepped out of nowhere and led Seifer away. She is to speak for Galbadia.',
    ] },
    { id: 'galbadia', from: 392, title: 'The shot at the parade', summary: 'SeeD is ordered to kill the sorceress.', notes: [
        'At Galbadia Garden the party got a sharpshooter, Irvine, and an order from both Gardens: to shoot the sorceress in Deling City. General Caraway made the plan. He is Rinoa’s father, and the two don’t get on.',
        'The sorceress, Edea, killed the president in front of the crowd, and they cheered. At the parade Irvine’s bullet stopped in the air before her.',
        'Squall beat Seifer, now her knight, and then fought her. She put a spear of ice through his shoulder.',
    ] },
    { id: 'prison', from: 455, title: 'Out of the desert prison', summary: 'Two Gardens are about to be hit by missiles.', notes: [
        'In another dream Laguna, hurt long ago, lives in the village of Winhill with Raine and a small girl called Ellone.',
        'They all woke in a prison in the desert. Seifer tortured Squall to learn what SeeD is really for, and Squall didn’t know. Irvine and Rinoa came back for them, and they broke out.',
        'Galbadia is to fire at the Gardens of Trabia and Balamb. Half the party went to stop the missiles, the other half home to give the warning.',
    ] },
    { id: 'missiles', from: 483, title: 'Too late for one', summary: 'Selphie’s team was too late for one Garden, and not for the other.', notes: [
        'The missiles for Trabia, Selphie’s old Garden, were already in the air. The team spoiled the aim of those for Balamb and set the whole base to blow up.',
        'They were still inside its gate when it did.',
    ] },
    { id: 'war', from: 618, title: 'The Garden flies', summary: 'A fight among friends, and a secret under the school.', notes: [
        'Balamb Garden was split in two, for Headmaster Cid and for its hidden master, NORG, who paid for the place and wanted to hand the SeeDs over to make peace with the sorceress.',
        'Deep below, Squall found old machines that woke. The Garden rose off the ground, and the missiles missed it.',
        'Cid told him the rest: SeeD was made to fight sorceresses, and Edea is his own wife. A white ship then came for a quiet girl from the library. She is Ellone, the child in the dreams, and it is she who sends them.',
    ] },
    { id: 'horizon', from: 750, title: 'The commander', summary: 'Squall gets a job he never asked for.', notes: [
        'The Garden couldn’t be steered, and ran into Fishermans Horizon, a town in the middle of a sea bridge whose people won’t fight. Galbadian soldiers came there to look for Ellone.',
        'Selphie’s team was alive: they had sat out the blast inside a war machine. The town mended the Garden, and Cid put Squall in command of it. His friends gave a concert to cheer him up.',
    ] },
    { id: 'gardens_fight', from: 900, title: 'They have all met before', summary: 'Two schools fight in the air, and somebody remembers.', notes: [
        'The party drove the soldiers out of Balamb, and found Trabia Garden in ruins. There Irvine told them what he alone remembered: he, Squall, Zell, Quistis, Selphie and Seifer grew up in one orphanage. The Guardian Forces had made the others forget.',
        'The woman who looked after them, whom they called Matron, was Edea.',
        'The two Gardens met in the air, and Squall led the attack. Seifer and Edea were beaten. Then Rinoa fell, cold and still, and wouldn’t wake.',
    ] },
    { id: 'search', from: 1650, title: 'From another time', summary: 'It was never Edea.', notes: [
        'Edea is herself again. A sorceress from the far future, Ultimecia, had used her body. She wants Ellone, who can send a mind into the past, to go further back than she can alone, and press all of time together.',
        'Squall wanted to reach Rinoa through Ellone, but Esthar had fetched Ellone off her ship. So he took Rinoa on his back and walked along the bridge towards the lost country. The others and Edea were waiting at its end.',
    ] },
    { id: 'esthar', from: 2502, title: 'The hidden city', summary: 'Esthar is alive, and Ellone is in the sky.', notes: [
        'Beyond the salt lake Esthar hides behind mirrors, richer than any other city. Doctor Odine there knows more about sorceresses than anybody.',
        'In the last dream Laguna, a prisoner in Esthar, set out to free the people and find Ellone.',
        'Squall took Rinoa up to Esthar’s base by the moon, where Ellone is. Below, a huge black pillar, Lunatic Pandora, began to drift over the land with Seifer’s soldiers in it.',
    ] },
    { id: 'moon', from: 3167, title: 'The tears of the moon', summary: 'Adel falls to earth, and Rinoa is changed.', notes: [
        'Adel had been asleep in a coffin in space all along, and the coffin’s signal was the noise that ended radio. When Edea fell, Ultimecia had moved into Rinoa: she walked out in a spacesuit and broke the seals.',
        'The pillar called down the monsters that live on the moon, and Adel came down with them.',
        'Rinoa was left adrift with her air running out, and Squall jumped after her. They found an old red ship, the Ragnarok, and came home in it. But Rinoa is a sorceress now: Edea’s power had gone to her.',
    ] },
    { id: 'plan', from: 3855, title: 'What the president wants to try', summary: 'Give the enemy what she wants, and follow her.', notes: [
        'Afraid of herself, Rinoa let Esthar lock her away. Squall came and took her back.',
        'Esthar’s president turned out to be Laguna. His plan, made with Odine: let Ellone send Ultimecia into the past, let her begin to press time together, and go through to her own time while it lasts.',
        'In Lunatic Pandora Fujin and Raijin had had enough, and gave Ellone back. Seifer fought to the end, and threw Rinoa to Adel.',
    ] },
    { id: 'castle', from: 4020, title: 'All of time at once', summary: 'The six are in the future, before her castle.', notes: [
        'Adel is dead and Rinoa safe. Ellone sent Ultimecia back, and past, present and future ran together.',
        'By thinking of the place where they promised to meet, the house by the sea, all six came through. Chained to its shore a castle hangs in the air.',
    ] },
];

export interface Ff8Person {
    readonly id: string;
    /** In full: the app keeps back every group in Inventory whose title is the name of a page that is still closed. */
    readonly name: string;
    readonly summary: string;
    /** The disc's number for a face on the menu's sheet. */
    readonly face?: number;
    readonly from?: number;
    /** What is known of them only later. */
    readonly later?: { readonly from: number; readonly note: string };
}
export const FF8_PEOPLE_WORDS: readonly Ff8Person[] = [
    { id: 'squall', name: 'Squall Leonhart', face: 0, summary: 'A quiet cadet of Balamb Garden, seventeen. He fights with a gunblade, thinks a great deal and says very little of it.' },
    { id: 'seifer', name: 'Seifer Almasy', face: 6, summary: 'Squall’s rival, the only other one with a gunblade. He runs the school’s own police, and has failed the exam more than once.' },
    { id: 'quistis', name: 'Quistis Trepe', face: 3, summary: 'Squall’s teacher, only a year older than he is. She was a SeeD at fifteen. She fights with a whip, and learns her enemies’ tricks.' },
    { id: 'cid', name: 'Headmaster Cid', from: 40, summary: 'Runs Balamb Garden: a kind man in a red jumper vest, always a little worried.' },
    { id: 'zell', name: 'Zell Dincht', face: 1, from: 40, summary: 'A cadet from the town of Balamb with a tattooed face. He fights with his fists, is quick to shout, and loves the canteen’s hot dogs.' },
    { id: 'fujin_raijin', name: 'Fujin and Raijin', from: 60, summary: 'Seifer’s friends, and the rest of his police. She says one word at a time, and he can’t stop talking.' },
    { id: 'selphie', name: 'Selphie Tilmitt', face: 5, from: 95, summary: 'Just come over from Trabia Garden, and cheerful about everything. She fights with a nunchaku.' },
    { id: 'laguna', name: 'Laguna Loire', face: 8, from: 228, summary: 'A Galbadian soldier in the dreams, who would rather be a writer. His leg cramps when he is nervous.', later: { from: 3606, note: 'He stayed in Esthar after he freed it, and has been its president ever since.' } },
    { id: 'kiros', name: 'Kiros Seagill', face: 9, from: 228, summary: 'Laguna’s friend in the dreams, thin and sharp-tongued, with a blade on each arm.' },
    { id: 'ward', name: 'Ward Zabac', face: 10, from: 228, summary: 'Laguna’s other friend in the dreams, a giant with a harpoon.' },
    { id: 'julia', name: 'Julia', from: 233, summary: 'Plays the piano in the hotel in Deling City. Laguna goes there every night to listen, and she has noticed.' },
    { id: 'rinoa', name: 'Rinoa Heartilly', face: 4, from: 245, summary: 'Leads the Forest Owls, a very small band who want Timber to be free. Her dog Angelo fights beside her.', later: { from: 3167, note: 'She has Edea’s power now, and is a sorceress.' } },
    { id: 'deling', name: 'President Deling', from: 285, summary: 'Galbadia’s ruler for life, who holds Timber by force.' },
    { id: 'edea', name: 'Sorceress Edea', face: 7, from: 379, summary: 'The sorceress whom Galbadia made its voice.', later: { from: 1104, note: 'Cid’s wife, who brought up Squall and his friends in the house by the sea. It was somebody else who used her body.' } },
    { id: 'irvine', name: 'Irvine Kinneas', face: 2, from: 345, summary: 'Galbadia Garden’s best shot, with a long coat and a word for every girl. He hates to wait before he fires.' },
    { id: 'caraway', name: 'General Caraway', from: 358, summary: 'An officer in Deling City who wants the sorceress gone. Rinoa is his daughter.' },
    { id: 'ellone', name: 'Ellone', from: 618, summary: 'The girl from the library, whom two countries are looking for. She can send a mind into somebody’s past, and does it to show Squall Laguna’s days.' },
    { id: 'raine', name: 'Raine', from: 420, summary: 'Keeps a pub in Winhill. She nursed Laguna when he was hurt, and brings up Ellone.' },
    { id: 'norg', name: 'NORG', from: 610, summary: 'One of the Shumi, a great yellow creature. He paid for Balamb Garden and thinks that he owns it.' },
    { id: 'xu', name: 'Xu', from: 205, summary: 'A SeeD of a high rank and Quistis’s friend. She keeps the Garden’s work in order.' },
    { id: 'nida', name: 'Nida', from: 750, summary: 'Passed the exam on the same day as Squall. Few remember that, but he steers the Garden.' },
    { id: 'dobe', name: 'Mayor Dobe', from: 641, summary: 'Runs Fishermans Horizon with his wife Flo. He would rather talk than fight, whoever is at the door.' },
    { id: 'odine', name: 'Doctor Odine', from: 2145, summary: 'Esthar’s great scientist, in a wide ruff. He found out how to draw magic, and cares for nothing but the next discovery.' },
    { id: 'adel', name: 'Adel', from: 2534, summary: 'The sorceress who ruled Esthar in the war. She sleeps in a coffin out in space.', later: { from: 3606, note: 'It was Laguna who tricked her into the coffin.' } },
    { id: 'ultimecia', name: 'Ultimecia', from: 1300, summary: 'A sorceress who lives far in the future. She reaches into the past through other sorceresses, and wants every moment of time for herself.' },
];

/** Zell's moves for Duel, in the disc's own order; the test holds the buttons to the disc. */
export const FF8_DUEL: readonly { readonly name: string; readonly buttons: readonly string[]; readonly does: string }[] = [
    { name: 'Punch Rush', buttons: ['Circle', 'Cross'], does: 'quick, and leads to most others' },
    { name: 'Booya', buttons: ['Right', 'Left'], does: 'quick' },
    { name: 'Heel Drop', buttons: ['Up', 'Down'], does: 'quick' },
    { name: 'Mach Kick', buttons: ['Left', 'Left', 'Circle'], does: 'a little stronger' },
    { name: 'Dolphin Blow', buttons: ['L1', 'R1', 'L1', 'R1'], does: 'water' },
    { name: 'Meteor Strike', buttons: ['Down', 'Circle', 'Up', 'Circle'], does: 'a throw' },
    { name: 'Burning Rave', buttons: ['Down', 'Down', 'Down', 'Down', 'Circle'], does: 'fire on every enemy, and ends the Duel' },
    { name: 'Meteor Barret', buttons: ['Up', 'Cross', 'Down', 'Triangle', 'Circle'], does: 'holy, and ends the Duel' },
    { name: 'Different Beat', buttons: ['Triangle', 'Square', 'Cross', 'Circle', 'Up'], does: 'strong, and ends the Duel' },
    { name: 'My Final Heaven', buttons: ['Up', 'Right', 'Down', 'Left', 'Triangle'], does: 'on every enemy, and ends the Duel' },
];

type Lines = readonly (readonly [name: string, does: string])[];
export const FF8_MOVES: readonly { readonly id: string; readonly title: string; readonly summary: string; readonly lines: Lines; readonly from?: number }[] = [
    { id: 'squall', title: 'Squall: Renzokuken', summary: 'Press R1 as each mark reaches the box: a hit lands harder. A better gunblade can add a last blow by itself.', lines: [
        ['Rough Divide', 'one enemy; any gunblade'], ['Fated Circle', 'every enemy; from Shear Trigger on'], ['Blasting Zone', 'every enemy; from Flame Saber on'], ['Lion Heart', 'one enemy, many blows; only with the gunblade of that name'],
    ] },
    { id: 'irvine', title: 'Irvine: Shot', summary: 'Press R1 to fire until the time is up. Each shot uses one of the ammo you chose.', from: 345, lines: [
        ['Normal Shot', 'one enemy'], ['Scatter Shot', 'every enemy, with Shotgun Ammo'], ['Dark Shot', 'ills, with Dark Ammo'], ['Flame Shot', 'fire on every enemy, with Fire Ammo'], ['Canister Shot', 'one enemy, with Demolition Ammo'], ['Quick Shot', 'the most shots, with Fast Ammo'], ['Armor Shot', 'whatever Vitality it has, with AP Ammo'], ['Hyper Shot', 'the strongest, with Pulse Ammo'],
    ] },
    { id: 'quistis', title: 'Quistis: Blue Magic', summary: 'She learns each from one thing, used on her from the menu. The less HP she has left, the better it works.', lines: [
        ['Laser Eye', 'harm to one enemy; known from the start'], ['Ultra Waves', 'every enemy; Spider Web'], ['Electrocute', 'thunder on every enemy; Coral Fragment'], ['LV?Death', 'death by level; Curse Spike'], ['Degenerator', 'removes one ordinary enemy; Black Hole'],
        ['Aqua Breath', 'water on every enemy; Water Crystal'], ['Micro Missiles', 'a share of its HP; Missile'], ['Acid', 'harm, and its Vitality goes; Mystery Fluid'], ['Gatling Gun', 'one enemy; Running Fire'], ['Fire Breath', 'fire on every enemy; Inferno Fang'],
        ['Bad Breath', 'nearly every ill on every enemy; Malboro Tentacle'], ['White Wind', 'HP for all of you; Whisper'], ['Homing Laser', 'one enemy; Laser Cannon'], ['Mighty Guard', 'guards all of you; Barrier'], ['Ray-Bomb', 'every enemy; Power Generator'], ['Shockwave Pulsar', 'the strongest, on every enemy; Dark Matter'],
    ] },
    { id: 'selphie', title: 'Selphie: Slot', summary: 'Gives a spell and how many times it is cast, by chance. Do Over rolls again and time runs on meanwhile; Cast uses it. It costs no magic.', from: 95, lines: [
        ['Full-Cure', 'all HP for all of you, and every ill cured; only in Slot'], ['Wall', 'Protect and Shell on all of you; only in Slot'], ['Rapture', 'carries off every enemy that can’t hold out; only in Slot'], ['The End', 'ends nearly any fight at once; only in Slot, and very rare'],
    ] },
    { id: 'rinoa', title: 'Rinoa: Combine', summary: 'Her dog picks one of the tricks it knows. Choose the next one to learn under Status, and walk: it learns as you go. Pet Pals magazines open more.', from: 245, lines: [
        ['Angelo Rush', 'one enemy; may also come by itself'], ['Angelo Cannon', 'every enemy'], ['Angelo Strike', 'one enemy, hard'], ['Angelo Recover', 'HP for whoever is weak; comes by itself'], ['Angelo Reverse', 'gets somebody up; comes by itself'], ['Angelo Search', 'finds things; comes by itself'], ['Invincible Moon', 'nobody can be hurt for a while'], ['Wishing Star', 'every enemy, many blows'],
    ] },
    { id: 'rinoa_later', title: 'Rinoa: Angel Wing', summary: 'Her second limit break, once she has a sorceress’s power.', from: 3167, lines: [['Angel Wing', 'she casts attack magic by herself to the fight’s end, at five times its strength and for nothing: but not the kinds she has none of']] },
    { id: 'guests', title: 'Those who come along for a while', summary: 'Each has one limit break of their own.', from: 228, lines: [['Desperado (Laguna)', 'every enemy'], ['Blood Pain (Kiros)', 'one enemy, many cuts'], ['Massive Anchor (Ward)', 'every enemy, from above']] },
];

/** What the game draws over play, each looked at in pictures of a run (README, Look and layout). */
export const FF8_SCREEN: readonly { readonly id: string; readonly title: string; readonly lines: Lines }[] = [
    { id: 'battle', title: 'In a fight', lines: [
        ['Number by a name', 'the HP they have left'], ['Bar by a name', 'fills until they may act: yellow is ready'], ['White mark over somebody', 'whose commands are open'],
        ['Number by a spell', 'how many are left to cast'], ['Small mark by a spell', 'it is junctioned: each one you cast makes you weaker'], ['Small arrows on a list', 'more pages: Left and Right'],
    ] },
    { id: 'scan', title: 'After Scan', lines: [
        ['LEVEL and HP', 'its level, then the HP it has and the most it can have'], ['Bars at the top', 'how strong it is in each: the longer, the more'],
    ] },
    { id: 'won', title: 'After a fight', lines: [['Next LEVEL', 'the EXP still to win; none at level 100'], ['AP', 'goes to what each Guardian Force is learning']] },
    { id: 'world', title: 'World Map and menu', lines: [['Arrow on the globe', 'you, and the way you face'], ['SeeD', 'your level as a SeeD'], ['Number with a G', 'your gil']] },
];

/** What each spell does, by the game's own number for it; the first is none. */
export const FF8_SPELL_WORDS: readonly { readonly id: string; readonly title: string; readonly summary: string; readonly lines: Lines }[] = [
    { id: 'attack', title: 'Magic that harms', summary: 'Look up what an enemy is weak to under Enemies.', lines: [
        ['Fire, Fira, Firaga', 'fire on one enemy, each stronger than the one before'], ['Blizzard, Blizzara, Blizzaga', 'ice on one enemy, each stronger than the one before'], ['Thunder, Thundara, Thundaga', 'thunder on one enemy, each stronger than the one before'],
        ['Water', 'water on one enemy'], ['Aero', 'wind on one enemy'], ['Bio', 'poison on one enemy, and may leave it poisoned'], ['Demi', 'takes a quarter of the HP it has'], ['Holy', 'holy harm to one enemy'], ['Flare', 'great harm to one enemy, of no element'],
        ['Meteor', 'ten rocks, each on an enemy by chance'], ['Quake', 'earth on every enemy that doesn’t float'], ['Tornado', 'wind on every enemy'], ['Ultima', 'the greatest harm to every enemy'], ['Apocalypse', 'only the last enemy has it to draw'], ['Drain', 'takes HP and gives it to whoever casts it'],
    ] },
    { id: 'healing', title: 'Magic that heals', summary: 'All of it harms the undead instead.', lines: [
        ['Cure, Cura, Curaga', 'HP for one of you, each more than the one before'], ['Regen', 'HP again and again for a while'], ['Life', 'gets somebody up with a little HP'], ['Full-life', 'gets somebody up with all their HP'], ['Esuna', 'cures every ill of one of you'],
    ] },
    { id: 'support', title: 'Magic that helps', summary: 'Good to have on before a hard blow falls.', lines: [
        ['Protect', 'blows do half their harm'], ['Shell', 'magic does half its harm'], ['Reflect', 'throws magic back, your own healing too'], ['Haste', 'turns come sooner'], ['Double', 'two spells in a turn'], ['Triple', 'three spells in a turn'], ['Aura', 'limit breaks come far more often'], ['Float', 'nothing on the ground can hurt you, such as Quake'], ['Dispel', 'takes off what magic has put on an enemy'], ['Scan', 'shows an enemy’s HP and what it is weak to'],
    ] },
    { id: 'ills', title: 'Magic that brings ills', summary: 'Put a hundred on blows with ST-Atk-J, and the ill comes with every hit.', lines: [
        ['Slow', 'turns come later'], ['Stop', 'no turns at all for a while'], ['Blind', 'blows miss'], ['Confuse', 'hits its own side'], ['Sleep', 'no turns until it is hit'], ['Silence', 'no magic'], ['Break', 'turns it to stone'], ['Death', 'kills outright'], ['Pain', 'Poison, Blind and Silence at once'], ['Berserk', 'only plain blows, but harder ones'], ['Zombie', 'healing harms it'], ['Meltdown', 'its Vitality goes to nothing'],
    ] },
];
