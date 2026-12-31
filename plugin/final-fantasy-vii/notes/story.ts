/*
 * The story in our own words, for the Manual. `after` is the step of the walkthrough a part waits for: everything it
 * tells has happened once the player has come to that step. One with none is what the first minutes and the box tell.
 */
export interface StoryPart {
    readonly id: string;
    readonly title: string;
    readonly text: string;
    readonly after?: string;
}

/** What came before the game begins, each part as soon as somebody in the game has told it. */
export const BACKSTORY: readonly StoryPart[] = [
    {
        id: 'shinra',
        title: 'Shinra and its Mako',
        text: 'The Shinra Electric Power Company once made weapons. Then it learned to draw Mako out of the ground and turn it into light, heat and power. The whole world runs on it now, and Shinra runs the world: it has an army, a space programme, and more say than any king.',
    },
    {
        id: 'midgar',
        title: 'Midgar',
        text: 'Shinra’s city stands on a round plate high above the ground, with a reactor for each of its eight sectors and the company’s tower in the middle. Those with money live on top. Everyone else lives below in the slums, where the sun never comes and nothing much will grow.',
    },
    {
        id: 'soldier',
        title: 'SOLDIER',
        text: 'Shinra’s best fighters are bathed in Mako, which makes them far stronger than other people and gives their eyes a glow. They won the company its war with the land of Wutai, years ago.',
    },
    {
        id: 'hero',
        title: 'The hero of the war',
        text: 'The greatest of SOLDIER was Sephiroth. Boys all over the world wanted to be him. Then, five years ago, the news said that he had died, and nobody was told how.',
        after: 'step_kalm_story',
    },
    {
        id: 'ancients',
        title: 'The people before us',
        text: 'A people called the Cetra lived before the ones there are now. They moved from place to place, spoke with the Planet and helped things grow, and hoped to find a Promised Land at the end of it. Those who were tired of travelling settled down and forgot how. Of the Cetra, whom people now call the Ancients, almost nobody was left.',
        after: 'step_cave_gi',
    },
    {
        id: 'lifestream',
        title: 'Down in the green light',
        text: 'Everything that lives comes out of a stream of life inside the Planet, and goes back into it with all that it knew. That stream is what a reactor draws up. Mako burned is life that never comes back.',
        after: 'step_cave_gi',
    },
    {
        id: 'calamity',
        title: 'What fell from the sky',
        text: 'Two thousand years ago something struck the far north and left a wound that the Planet is still trying to heal. What climbed out of it could look like the dead whom people missed. It came to the Ancients as a friend, and gave them a sickness that killed nearly all of them. The few who were left shut it away in the ground, where Shinra dug it up and took it for one of them.',
        after: 'step_crater_centre',
    },
];

export const STORY: readonly StoryPart[] = [
    {
        id: 'job',
        title: 'A job in Midgar',
        text: 'Cloud Strife, who says that he used to be in SOLDIER, takes a job with AVALANCHE. They are a handful of people who believe that Shinra’s reactors are killing the Planet, and tonight they mean to blow one up. Cloud is only there for the money.',
    },
    {
        id: 'first_bomb',
        title: 'The first bomb',
        text: 'The reactor went up, and a good part of the streets round it with it. On his way to the train Cloud met a girl selling flowers, and bumped into guards soon after. He jumped onto the roof of the passing train, and found the others in one of its wagons.',
        after: 'step_seventh_heaven',
    },
    {
        id: 'promise',
        title: 'A promise at the well',
        text: 'AVALANCHE hides under Tifa’s bar in the slums of Sector 7. Cloud wanted his pay and to be gone. But Tifa grew up with him, and she remembers a night at the well when he promised to come if she was ever in trouble. He stayed for one more job.',
        after: 'step_train_cars',
    },
    {
        id: 'bridge',
        title: 'The trap on the bridge',
        text: 'The guards were ready this time. The three jumped off the train and went up through the tunnels, and the second bomb was set. On the bridge the President of Shinra himself was waiting, and left them to a machine built to kill them. They broke it, it broke the bridge, and Cloud fell into the slums.',
        after: 'step_church_barrels',
    },
    {
        id: 'flowers',
        title: 'A bed of flowers',
        text: 'He came down on flowers, in a church, beside the girl who sells them. Shinra’s men in suits were after her, and Aeris asked him to be her bodyguard. He saw her home. When he tried to slip away in the night she was already out on the road, waiting. Then a carriage went by with Tifa in it, dressed up, on her way to the richest crook in the slums.',
        after: 'step_market_leads',
    },
    {
        id: 'dress',
        title: 'Three brides for the Don',
        text: 'Only women get into Corneo’s mansion, so Cloud put on a dress. With all three of them in his room, the Don talked. Shinra knew where AVALANCHE hid, and would drop the plate on Sector 7 to be rid of them. Then he opened a trapdoor under their feet.',
        after: 'step_sewer',
    },
    {
        id: 'plate',
        title: 'The plate falls',
        text: 'They climbed the pillar and were too late. The plate came down on Sector 7 and everyone still under it, and on their three friends who had held the pillar. Aeris had brought Barret’s little girl to safety, and had to go with Shinra for it. Her mother told Cloud why they wanted her: Aeris isn’t her own child, but the last of the Ancients. The three climbed a hanging wire into the upper city to fetch her back.',
        after: 'step_hq_way_in',
    },
    {
        id: 'tower',
        title: 'Seventy floors',
        text: 'From a washroom’s air vent they heard the President say what he was after: the Promised Land, which he takes to be a place full of Mako, and a new city on top of it. On the floors of Professor Hojo they found Aeris, a red beast who can speak, and a tank with a body in it that has no head. They got everybody out of there, and walked straight into the Turks.',
        after: 'step_blood_trail',
    },
    {
        id: 'blood',
        title: 'A sword in his back',
        text: 'In the night the cell door stood open. A trail of blood led from the empty tank up to the top floor, and there the President sat dead at his desk, with Sephiroth’s long sword in him. His son Rufus arrived to take over, and said that he would rule by fear. They fought their way out, rode down the unfinished highway and left Midgar to look for Sephiroth.',
        after: 'step_kalm_story',
    },
    {
        id: 'nibelheim',
        title: 'What Cloud remembers',
        text: 'At the inn in Kalm Cloud told them what he remembered. He went with Sephiroth to Nibelheim, where he and Tifa were children, to see to its reactor. Inside were people whom Mako had turned into monsters. Sephiroth began to wonder what he was himself. He read for days in the cellar of the old mansion, and came up sure that he was heir to the Ancients and that everyone else had robbed them. He burned the village and went to the reactor for Jenova, whom he calls his mother. Cloud followed him in. After that he remembers nothing.',
        after: 'step_kalm_leave',
    },
    {
        id: 'junon',
        title: 'A parade in Junon',
        text: 'The trail led west. In the marsh something had stuck a huge snake on a tree. Under the mountain the Turks let slip that Sephiroth was going to Junon. A girl whom they saved from a monster on the beach there got them up into the city, on the day it cheered for its new President. In borrowed uniforms they marched in the parade, and then onto his ship.',
        after: 'step_ship_friends',
    },
    {
        id: 'west',
        title: 'The crossing, and Barret’s home',
        text: 'Sephiroth was on the ship. He rose through the floor of the engine room, didn’t seem to know Cloud, and left something alive behind that was a part of Jenova. On the other side they climbed over to Corel, where people hit Barret in the face. He was the one who had talked his town into a reactor. After an accident Shinra burned it down, and his wife was among the dead.',
        after: 'step_saucer_first',
    },
    {
        id: 'prison',
        title: 'The other man with a gun arm',
        text: 'At the Gold Saucer a cat on a fat toy told Cloud’s fortune and came along to see how it would turn out. Then guards were found shot, by somebody whose arm was a gun, and all of them were dropped into the prison in the desert. The man was Dyne, Barret’s best friend, whom he had thought dead. The little girl he brings up as his own is Dyne’s. After their fight Dyne gave him a pendant for her, and stepped off the cliff. Cloud won a chocobo race, and that got them out.',
        after: 'step_gongaga',
    },
    {
        id: 'canyon',
        title: 'By the fire in the canyon',
        text: 'Cosmo Canyon is home to Red XIII, who is called Nanaki there. The old man whom he calls grandfather showed them how the Planet’s life flows, and what the reactors take from it. The elders told Aeris what they knew of her people. And in the caves behind the village Nanaki learned that his father was no coward. He had held off a whole tribe by himself, and stands there still, turned to stone.',
        after: 'step_nibelheim',
    },
    {
        id: 'village',
        title: 'The village that never burned',
        text: 'Nibelheim stood there with every house in its place, and people in it who had always lived there, they said. Shinra had built it all again and pays them to say so. Men in black robes with numbers on their skin were creeping about the houses. Under the mansion Sephiroth spoke of a Reunion, and told Cloud to come over the mountain if he wanted to know.',
        after: 'step_rocket_plane',
    },
    {
        id: 'rocket',
        title: 'The man who never flew',
        text: 'Cid was going to be in space before anybody else. With the engine already burning, Shera was still in it, checking a tank that she wasn’t happy with. He stopped the launch to save her life, and has never let her forget it. When Rufus came to take his small plane too, he jumped onto it with the others. It was shot down, and floats well enough to be a boat.',
        after: 'step_keystone_clue',
    },
    {
        id: 'keystone',
        title: 'A date and a thief',
        text: 'Sephiroth was after what lies in the Temple of the Ancients, and nobody gets in there without the Keystone. The Gold Saucer’s owner had it on his shelf, and gave it up for a good fight. That night Cait Sith handed it over to Shinra. He is a puppet, and the man who works him sits in the Shinra building. That man had Barret’s little girl too, so Cait Sith stayed.',
        after: 'step_temple_gate',
    },
    {
        id: 'temple',
        title: 'The stone in the temple',
        text: 'On the temple’s walls is what Sephiroth wants. A great enough wound would make the Planet send all its life to one place to heal it, and he would be standing there, to take it all and become a god. For that he needs Meteor, and the Black Materia that calls it. The temple itself was that materia. Cait Sith let himself be crushed to make it small enough to hold. Then Sephiroth held out his hand, and Cloud gave it to him.',
        after: 'step_gongaga_wake',
    },
    {
        id: 'altar',
        title: 'The altar in the water',
        text: 'Aeris went north by herself, to do something about Meteor that only she could. They found her kneeling on an altar, deep below the old city of her people. Cloud raised his sword over her and didn’t know why, and his friends called him back. She looked up and smiled. Then Sephiroth came down from above, and his sword went through her. Cloud carried her out into the lake and let her go.',
        after: 'step_shell_climb',
    },
    {
        id: 'snow',
        title: 'Over the ice',
        text: 'They followed him through the snow. In a house in Icicle Inn are the films that Professor Gast made of a woman named Ifalna, the last full Ancient, and of the baby they had: Aeris. The last one ends with Hojo at the door. Past the glacier and up the great cliff they saw the crater, where long ago something came down.',
        after: 'step_crater_centre',
    },
    {
        id: 'reunion',
        title: 'The Reunion',
        text: 'In the crater Sephiroth showed Cloud the burning village again, with a stranger standing where Cloud should be. You were never there, he said. Hojo made you afterwards, out of Jenova’s cells and what other people remember. Hojo, who had come with Rufus, thought so too, and was proud of it. Cloud believed them. He took the Black Materia up to the real Sephiroth, asleep in the crystal all those years, and gave it to him. The ground broke, giants that the Planet calls its Weapons woke, and Cloud was gone.',
        after: 'step_junon_wake',
    },
    {
        id: 'highwind',
        title: 'Meteor in the sky',
        text: 'A week later Meteor stood over the world, and a wall of light round the crater kept everyone out. In Junon Rufus was going to put Barret and Tifa to death in front of the cameras. In the middle of it a Weapon rose out of the water, Cait Sith changed sides, and they left on Shinra’s own airship, the Highwind. They found Cloud in Mideel in a wheelchair, washed up by the Lifestream, with no words left in him. Tifa stayed at his side.',
        after: 'step_corel_train',
    },
    {
        id: 'crystals',
        title: 'Shinra’s own plan',
        text: 'Rufus wanted to break Meteor with the Huge Materia, crystals that grow in old reactors. The others weren’t going to let him use up what the Planet had made. With Cid to lead them they went after it on a runaway train at Corel and in the last battle of Fort Condor.',
        after: 'step_mideel_return',
    },
    {
        id: 'truth',
        title: 'Who Cloud is',
        text: 'The Lifestream broke open under Mideel and took Tifa and Cloud with it. Down there she helped him look. He had never made it into SOLDIER. The man at Sephiroth’s side in Nibelheim was called Zack. But one of the plain guards beside him kept his helmet on, so that a girl from his village wouldn’t see how little he had become. That was Cloud. And with Zack beaten, it was that guard who took up the big sword and threw Sephiroth down into the Mako. Hojo’s tests on him afterwards did the rest.',
        after: 'step_junon_reactor',
    },
    {
        id: 'space',
        title: 'Into space',
        text: 'Cloud told them all of it, and they wanted him to lead them again. Shinra took one crystal under the sea, and put the others into Cid’s old rocket to fire them at Meteor. The rocket flew at last, with Cid in it. When a tank blew up and caught his leg, he saw which one it was. Shera had been right all along. They got away in the pod. The rocket hit, Meteor cracked, and then it closed again.',
        after: 'step_cosmo_huge_materia',
    },
    {
        id: 'prayer',
        title: 'What Aeris did',
        text: 'Old Bugenhagen went with them to the city of the Ancients, and its machine showed them her last hour. With the white materia that her mother gave her, Aeris had called Holy, the only thing that can stop Meteor. And it had answered. Something was keeping it down: Sephiroth. Then a Weapon walked out of the sea towards Midgar. Shinra’s great cannon, moved there from Junon, shot straight through it and broke the wall of light round the crater. What the Weapon had fired hit the top floor of the Shinra building.',
        after: 'step_raid_landing',
    },
    {
        id: 'cannon',
        title: 'Hojo at the cannon',
        text: 'With Rufus gone, Hojo turned the cannon on by himself, to send Sephiroth all the Mako of Midgar, whatever that did to the city. When they stopped him he told them why. Sephiroth is his son. That night Cloud sent everyone home, to find out what they were fighting for and only come back if they knew. In the morning they all came.',
        after: 'step_final_descent',
    },
    {
        id: 'below',
        title: 'All the way down',
        text: 'They took their different ways down through the rock and met again at the bottom. Under them was nothing but light, what is left of Jenova, and Sephiroth, holding back the one thing that can save the Planet.',
        after: 'step_final_platforms',
    },
];

/** Who somebody is when the player meets them. What they turn out to be is the story's to tell. */
export interface PersonWords {
    readonly id: string;
    readonly name: string;
    readonly text: string;
    readonly after?: string;
    /** The friend's number, whose face is their picture. One with no step may be named from when the app's other pages name them. */
    readonly face?: number;
}

export const PEOPLE: readonly PersonWords[] = [
    { id: 'cloud', name: 'Cloud', face: 0, text: 'He was in SOLDIER, he says, and now he fights for whoever pays. He carries a sword nearly as long as he is and acts as if he cared for nothing. Good at everything, so give him what the others can’t use.' },
    { id: 'barret', name: 'Barret', face: 1, text: 'Leads AVALANCHE, with a gun where his right hand used to be. He is loud and quick to anger, and as gentle as can be with his small daughter. He hits from afar, and can take a lot of harm.' },
    { id: 'avalanche', name: 'Biggs, Wedge and Jessie', text: 'The rest of AVALANCHE. Biggs is keen, Wedge is always hungry, and Jessie makes the bombs and the false papers.' },
    { id: 'tifa', name: 'Tifa', face: 2, after: 'step_seventh_heaven', text: 'Runs the bar above AVALANCHE’s hideout, and grew up next door to Cloud. She fights with her fists. Her limit breaks are a set of reels, one after another.' },
    { id: 'marlene', name: 'Marlene', after: 'step_bar_night', text: 'Barret’s little girl. She looks after the bar when the grown-ups are out.' },
    { id: 'president', name: 'President Shinra', after: 'step_church', text: 'He made a power company into the ruler of the world, and thinks that money settles everything.' },
    { id: 'aeris', name: 'Aeris', face: 3, after: 'step_church', text: 'Sells flowers in the slums, the only ones that grow in Midgar. She is cheerful, stubborn and hard to scare. The best at magic, and her limit breaks heal the whole party.' },
    { id: 'turks', name: 'The Turks', after: 'step_church_barrels', text: 'Shinra’s people in dark suits, for the jobs it doesn’t talk about. Reno is lazy and quick, and Rude big and silent.' },
    { id: 'elmyra', name: 'Elmyra', after: 'step_leave_at_night', text: 'The woman who brought Aeris up, in the house with the garden in Sector 5.' },
    { id: 'tseng', name: 'Tseng', after: 'step_back_to_aeris_house', text: 'The chief of the Turks, calm and polite. He has known Aeris since she was a child, and has been asking her to come to Shinra ever since.' },
    { id: 'corneo', name: 'Don Corneo', after: 'step_market_leads', text: 'Owns most of Wall Market, and picks a new bride every night.' },
    { id: 'board', name: 'Heidegger, Scarlet, Palmer and Reeve', after: 'step_hq_67_68', text: 'Shinra’s heads of department. Heidegger has the army, Scarlet the weapons, and Palmer a space programme with nothing left to do. Reeve builds and looks after the city, and is the only one who minds what happens to the people in it.' },
    { id: 'hojo', name: 'Hojo', after: 'step_hq_67_68', text: 'The head of Shinra’s science. To him anything alive is something to try things on.' },
    { id: 'red', name: 'Red XIII', face: 4, after: 'step_hq_leave', text: 'A beast with red fur and a burning tail, cleverer and calmer than most people. The name is the number that the laboratory gave him. Quick, and his limit breaks make the whole party stronger.' },
    { id: 'jenova', name: 'Jenova', after: 'step_kalm_leave', text: 'The body without a head from the tank in the Shinra building. It was found in a layer of rock two thousand years old. Sephiroth calls it his mother.' },
    { id: 'sephiroth', name: 'Sephiroth', after: 'step_kalm_story', text: 'The best that SOLDIER ever had, with silver hair and a sword longer than a man. He was thought to have died five years ago.' },
    { id: 'rufus', name: 'Rufus', after: 'step_bike_chase', text: 'The President’s son, and President after him. He would sooner rule by fear than spend money on it.' },
    { id: 'elena', name: 'Elena', after: 'step_junon_beach', text: 'The newest of the Turks. She means well, and says far too much.' },
    { id: 'yuffie', name: 'Yuffie', face: 5, text: 'A ninja from Wutai, sixteen, and never to be trusted with materia. She throws from afar and hits as hard from the back row.' },
    { id: 'dio', name: 'Dio', after: 'step_corel_prison', text: 'Owns the Gold Saucer. He is proud of his muscles and wears very little over them.' },
    { id: 'cait_sith', name: 'Cait Sith', face: 6, after: 'step_corel_prison', text: 'A small talking cat who rides on a big stuffed moogle and tells fortunes at the Gold Saucer. He decided to come along. His limit breaks are left to luck.' },
    { id: 'dyne', name: 'Dyne', after: 'step_chocobo_race', text: 'Barret’s best friend from Corel. The same shots that cost Barret his right hand cost him his left.' },
    { id: 'bugenhagen', name: 'Bugenhagen', after: 'step_cosmo_elder', text: 'The elder of Cosmo Canyon, about a hundred and thirty years old. He floats rather than walks, and has studied the Planet all his life.' },
    { id: 'vincent', name: 'Vincent', face: 7, text: 'Was asleep in a coffin under the mansion in Nibelheim, to make up for something he once let happen. He was a Turk long ago. In his limit breaks he turns into something else, and you can’t tell him what to do.' },
    { id: 'cid', name: 'Cid', face: 8, text: 'The best pilot there is, and he will tell you so, mostly in swear words. He wanted to get to space before anybody else. He fights with a spear.' },
    { id: 'shera', name: 'Shera', after: 'step_rocket_escape', text: 'Lives in Cid’s house and puts up with him. She used to check the engines of his rocket, and never let anything go that wasn’t right.' },
    { id: 'gast', name: 'Professor Gast and Ifalna', after: 'step_crater_path', text: 'Gast led Shinra’s science before Hojo, and left when he saw where it was going. Ifalna, whom he had come to ask about the Ancients, was one of them. They hid in Icicle Inn, and Aeris is their child.' },
    { id: 'zack', name: 'Zack', after: 'step_junon_reactor', text: 'First Class in SOLDIER, cheerful and easy to like, from the village of Gongaga. The big sword was his. He was Aeris’ first love too.' },
];
