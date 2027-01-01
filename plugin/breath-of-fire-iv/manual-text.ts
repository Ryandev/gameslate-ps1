/*
 * The Manual's words, all ours: what came before, the story as far as it has come, and who is who. Each is told from the end of the step it
 * names, by which the game has told it; one without is known from the start. Who the other traveller is, is said nowhere.
 */
/** Before a person's id, the id of their face. */
export const BOF4_FACE = 'face_';
export interface Bof4Told {
    readonly id: string;
    readonly title: string;
    readonly text: string;
    readonly from?: string;
    /** What is said in its place from a later step on, once something about it has changed. */
    readonly then?: { readonly from: string; readonly text: string };
}
const told = (id: string, title: string, from: string | undefined, text: string): Bof4Told => ({ id, title, text, ...(from === undefined ? {} : { from }) });

export const BOF4_BACKSTORY: readonly Bof4Told[] = [
    told('war', 'Two lands', undefined, 'The Fou Empire rules the west, and three peoples of the east stand together as the Alliance: Ludia, Wyndia and the Woren. They were at war for a long time. Now there is a truce, and few believe in it.'),
    told('search', 'Why they set out', 'synesta', 'Elina, a princess of Wyndia, went to see the people of Synesta and never came back. Her sister Nina goes to look for her, and Cray, the chief of the Woren, goes too.'),
    told('hex', 'The hex', 'synesta', 'In the war the Empire had a great gun, the Carronade, that shot a curse and not a shell. Where it hit, nobody can live: Chamba was one such town, and Synesta another. Workers clear the curse away, a little each year.'),
    told('endless', 'The Endless', 'hall', 'Long ago the people of Chek learned to call beings from other worlds. They don’t grow old and they don’t die, so people call them gods. The oldest took the shape of dragons, and each watches over a part of the world.'),
];

/** One for each chapter, told once its last step is over. */
export const BOF4_SO_FAR: Readonly<Record<string, string>> = {
    desert: 'The sandflier came down in the desert. Nina went ahead for help and found a stranger in a crater, who knew a name, Ryu, and nothing more.',
    sarai: 'Parts for the ship were to be had in Sarai only below the tavern, for a price, and it came to a fight. By then the highway was shut.',
    chamba: 'The way back led through Chamba, half of it under the curse. Ershin, a suit of armour that walks and talks, went through the mist with Ryu, for it hurts neither of them.',
    dam: 'They went on over the Dam and by Kyria, a town that loves its traps.',
    synesta: 'In Synesta a boy had seen how Elina was taken away: to the west, into the Empire. Marlok the merchant knew a way over the border, and had them work for it.',
    astana: 'They came through the Causeway to Astana and searched the fort. Elina had been there, and was not there now. The Empire caught them and sent them back.',
    ludia: 'In Ludia Cray was called to answer for it: for going over the border, and for the sword that is the sign of the Alliance, lost on the way. Nina and the others went to the Woren for help, with Scias at their side to keep an eye on them.',
    dreams: 'The smith of Mt. Glom made another such sword, with a metal from the faeries’ land of dreams. It came too late: the Empire had handed the real one back, at a price. They fled from Ludia by night, and Scias didn’t stop them.',
    wyndia: 'The Empire seemed to be looking for Ryu, and nobody knows a dragon better than another. In Wyndia the king let them go on, and at the top of Pung’tap they met the dragon of the wind.',
    chek: 'In Chek, where the gods were once called, Ryu heard why there is no past to remember: Ryu is one half of a dragon whose calling went wrong. And out of Ershin spoke Deis, another of the Endless.',
    sinchon: 'The dragons came when they were called to Sinchon. They take no side, but each will lend Ryu its strength if Ryu seeks it out. Soldiers of the Empire were close by then.',
    prisoner: 'The soldiers found them in an empty village. Captain Rasso cared for nobody’s life, and the dragon in Ryu broke loose and left little of the place. They took Ursula, a captain of the Empire too, back to Chek as their prisoner, and there Ursula agreed to help.',
    sea: 'The Causeway would not let them by a second time. They went over Mt. Giga by foot, and in Shikk they found a ship that would sail for the west.',
    pabpab: 'On the islands they healed one of the Pabpab, who know when the sea draws back far enough to walk to the mainland.',
    saldine: 'Night caught them on the flats, and the tide shut them in at Saldine. Cray took it hard, Nina kept calm, and in the end there was a way out.',
    west: 'They went up the river by Chiqua to Pauk, towards the capital.',
    highway: 'Monsters had come over the capital. Below the fort in Astana they found Elina at last. Yuna, a scholar of the Empire, had made Elina one of the Endless, with no way back. Elina asked Cray for an end to it.',
    chedo: 'General Rhun had led the last soldiers into Chedo, and did not live. What is left is the castle, and whoever waits there.',
};

export const BOF4_WHO: readonly Bof4Told[] = [
    told('nina', 'Nina', undefined, 'One of the winged people of Wyndia, kind and hard to stop. Nina heals, calls the wind, and can look at the way ahead from above.'),
    told('cray', 'Cray', undefined, 'Chief of the Woren, a people of big cats, and a friend of Nina’s family. Strong and slow, with a club, and moves what others can’t.'),
    told('ryu', 'Ryu', 'crater', 'Found in the desert with no memory. Ryu fights with a sword, cuts what is in the way, and can change into a dragon.'),
    told('ershin', 'Ershin', 'guide', 'A suit of armour that walks, and speaks of Ershin as if of somebody else. Slow, very hard to hurt, and breaks weak walls.'),
    told('marlok', 'Marlok', 'wealthy_man', 'A rich merchant of Synesta who trades with both sides, owns a big sandflier, and does nothing for free.'),
    told('scias', 'Scias', 'castle_gate', 'A swordsman of few words, sent by Ludia to keep an eye on them.'),
    told('elina', 'Elina', 'synesta', 'Nina’s sister, a princess whom people everywhere speak well of.'),
    told('tarhn', 'Tarhn', 'chief_wanted', 'Leads the Woren while Cray is away, and speaks for the dragon of the grass.'),
    told('mami', 'Mami', 'nursed', 'Has a farmhouse in Sonne and takes in somebody who is hurt.'),
    told('abbess', 'The Abbess', 'ice_peak', 'Leads Chek, where nobody is as young as they look, and knows how the gods were called.'),
    told('deis', 'Deis', 'dream_talk', 'One of the Endless, whose voice speaks out of Ershin. Deis wants to go home, and to have a body again.'),
    {
        ...told('ursula', 'Ursula', 'wait_there', 'A captain of the Empire who shoots very well and follows orders to the letter. The orders are to find the dragon and bring it back.'),
        then: { from: 'chek_again', text: 'A captain of the Empire who shoots very well and follows orders to the letter. Ursula comes along to show the way west, to the general who gave them.' },
    },
    told('rasso', 'Rasso', 'captain', 'A captain of the Empire who enjoys the work.'),
    told('zig', 'Zig', 'mast', 'Captain of the ship at Shikk.'),
    told('yuna', 'Yuna', 'found', 'A scholar at the Empire’s court, who studies the curse and what it can be made of, and pities nobody.'),
];
