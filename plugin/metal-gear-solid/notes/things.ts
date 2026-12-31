import type { MGS_ITEMS, MGS_WEAPONS } from '../items.js';
import type { MgsThingNote } from './shape.js';

/* What each thing is for and where one lies. Where it would tell the story, it says less. */
export const MGS_WEAPON_NOTES: Readonly<Record<(typeof MGS_WEAPONS)[number], MgsThingNote>> = {
    'SOCOM': { does: 'A pistol, good at any time. Every shot is heard until you have the Suppressor.', where: 'In the truck in the middle of the Heliport.' },
    'FA-MAS': { does: 'A rifle that keeps firing while you hold Square. It’s loud, and right for several guards at once.', where: 'Armory, the south-east room (level 2).' },
    'Grenade': { does: 'Goes off five seconds after you press Square, so hold it a moment before you throw.', where: 'Armory, the south-west room (level 1).' },
    'Nikita': { does: 'You steer its missile yourself, round corners too. While it flies, Snake stands still.', where: 'Nuclear Warhead Storage Building B1, on the east side, or the Armory’s north-east room (both level 3).' },
    'Stinger': { does: 'Its missile follows what the square has locked on to.', where: 'In the first room past the Walkway (level 1).' },
    'Claymore': { does: 'A mine that looks the way you do. Lie down and crawl over one to pick it up.', where: 'Under the snow in the Canyon.' },
    'C4': { does: 'Square sets it, on the floor, a wall or a guard’s back. Circle sets it off.', where: 'Armory, the north middle room (level 1).' },
    'Stun grenade': { does: 'Knocks out whoever is near, and kills nobody.', where: 'At the west side of the Heliport.' },
    'Chaff grenade': { does: 'Cameras, gun cameras and missiles are blind for a while. So are your radar and the Nikita.', where: 'In the open yard of the Heliport, south of the truck.' },
    'PSG1': { does: 'A sniper rifle, fired lying down. Diazepam steadies it.', where: 'Armory, the north-west room (level 5).' },
};

export const MGS_ITEM_NOTES: Readonly<Record<(typeof MGS_ITEMS)[number], MgsThingNote>> = {
    'Cigarettes': { does: 'The smoke makes beams visible. Your Life runs down slowly while you hold them.', where: 'You start with them.' },
    'Scope': { does: 'Shows what is far off. Circle goes closer, Cross back.', where: 'You start with it.' },
    'Cardboard box A': { does: 'Stand still in it and most guards walk by. In the back of a truck it has you driven to the Heliport.', where: 'Tank Hangar, upper floor, the west room (level 1).' },
    'Cardboard box B': { does: 'As box A, but a truck brings it to the Storage Building behind the Canyon.', where: 'Nuclear Warhead Storage Building B1, the north-west room (level 4).' },
    'Cardboard box C': { does: 'As box A. A truck takes it to the Snowfield.', where: 'The Snowfield’s western shed (level 6).' },
    'Night vision goggles': { does: 'Make dark places bright.', where: 'Nuclear Warhead Storage Building.' },
    'Thermal goggles': { does: 'Show what is warm, and with it mines, beams, weak floors and whoever hides from plain sight.', where: 'Tank Hangar, upper floor, the south-east room (level 1).' },
    'Gas mask': { does: 'Your air lasts much longer in gas.', where: 'Nuclear Warhead Storage Building B2, the last door on the passage’s east side (level 3).' },
    'Body armor': { does: 'Hits cost you less Life.', where: 'Nuclear Warhead Storage Building B2, the south-west room (level 6).' },
    'Ketchup': { does: 'Looks like blood.' },
    'Stealth': { does: 'Guards and cameras don’t see you.' },
    'Bandana': { does: 'Your weapons never run out.' },
    'Camera': { does: 'Takes pictures, which go on the memory card.', where: 'Armory South, behind the level 6 door.' },
    'Ration': { does: 'Gives back Life. In your hand, it is eaten when your Life runs out.' },
    'Medicine': { does: 'Cures a cold, so that no guard hears you sneeze.' },
    'Diazepam': { does: 'Stops your hands shaking for a while, for the PSG1.' },
    'PAL key': { does: 'A key made of a metal that heat and cold change.' },
    'ID card': { does: 'Opens doors up to its own level while you hold it.' },
    'Time bomb': { does: 'It’s counting down. Choose it with L2 held and press Circle to throw it away.' },
    'Mine detector': { does: 'Shows mines on the radar.', where: 'Tank Hangar, upper floor, the north-east room (level 2).' },
    'MO disc': { does: 'Holds data from a test. The story keeps it for you.' },
    'Rope': { does: 'For climbing down the outside of a tower.' },
    'Handkerchief': { does: 'Wolves know its smell and leave you alone.' },
    'Suppressor': { does: 'The SOCOM’s shots aren’t heard any more. Put it on in the item window with Circle.', where: 'Tank Hangar, ground floor, the east room (level 1).' },
};
