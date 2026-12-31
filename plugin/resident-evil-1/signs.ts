import type { Condition } from '@mabelguide/sdk';
import { isPlayed } from '../resident-evil-2/story-steps.js';
import { re3BeenFlag } from '../resident-evil-3/places.js';
import { re1BitOf, RE1_FLAG_SETS } from './flag-sets.js';
import type { Re1Sign, Re1StoryId } from './notes/shape.js';
import type { Re1Place } from './rooms-named.js';

/* A sign of the guide as the app asks for it. */

/** A room by the number of its file: the part from 1, then the room in hex. */
export const re1RoomNamed = (name: string): Re1Place => ({ sheet: Number(name.slice(0, 1)) - 1, place: parseInt(name.slice(1), 16) });

export function re1SignSet(sign: Re1Sign): Condition {
    if (sign.kind !== 'been') return re1BitOf(RE1_FLAG_SETS[sign.kind], sign.mark);
    const { sheet, place } = re1RoomNamed(sign.room);
    return { flag: re3BeenFlag(sheet, place) };
}
export const re1IsPlayed: (stories: readonly Re1StoryId[]) => Condition = isPlayed;
