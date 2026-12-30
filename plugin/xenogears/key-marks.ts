import type { Condition } from '@mabelguide/sdk';
import { XG_CHESTS_SET, XG_CHEST_FLAGS_START } from './addresses.js';

/** A bit of the save's field variables, by its byte there as the field scripts name it. */
export const savedBit = (byteIndex: number, mask: number): Condition => ({
    bit: { set: XG_CHESTS_SET, index: byteIndex - XG_CHEST_FLAGS_START, mask },
});

const anyBit = (...bits: ReadonlyArray<readonly [byteIndex: number, mask: number]>): Condition => ({
    any: bits.map(([byteIndex, mask]) => savedBit(byteIndex, mask)),
});

const storyAt = (progress: number): Condition => ({ counter: 'storyProgress', gte: progress });

/**
 * What says a key item was had, whatever became of it since (XG-37): the bit its giver or its chest
 * sets, or the story value set as its scene ends. `items.disc.test.ts` holds each to both discs.
 * The Spider and the Dog Food have none: nothing is set as the Spider is caught or handed over, and
 * the Dog Food's bit is cleared again as the dog eats it.
 */
export const XG_ONCE_HAD: Readonly<Record<string, Condition>> = {
    key_rps_badge: savedBit(719, 128),
    /* the boy's own count, 0 to 5: he gives it as it goes from 4 to 5 */
    key_hs_badge: { all: [savedBit(190, 4), savedBit(190, 1)] },
    key_tag_badge: savedBit(453, 16),
    key_mermaid_tear: savedBit(705, 8),
    key_master_key: savedBit(388, 8),
    key_sewer_keys: savedBit(513, 2),
    key_bell_amulet: savedBit(513, 32),
    key_book_1: savedBit(452, 4),
    key_book_2: savedBit(452, 8),
    key_book_3: savedBit(452, 16),
    key_bird_egg: savedBit(448, 1),
    key_gold_nugget: anyBit(
        [153, 8],
        [202, 2],
        [202, 32],
        [227, 32],
        [392, 1],
        [396, 128],
        [515, 2],
        [536, 16],
        [536, 128],
        [537, 128],
        [540, 64],
        [541, 8],
        [546, 16],
        [546, 128],
    ),
    /* Lahan's web, and the Dark Rock, which only comes up with one in hand. The bit of the one sold in
     * Shevat is set without the money too, so it says nothing */
    key_spider_web: anyBit([706, 8], [716, 4]),
    key_m_disk: savedBit(586, 8),
    key_tickets: savedBit(455, 16),
    key_cabin_key: savedBit(203, 1),
    key_kislev_map: savedBit(515, 4),
    key_merkava_map: storyAt(350),
    key_shevat_map: savedBit(226, 16),
    key_dawn_rock: savedBit(716, 1),
    key_dusk_rock: savedBit(716, 2),
    key_dark_rock: savedBit(716, 4),
    key_gold_bullion: anyBit([526, 64], [535, 4], [540, 128]),
    key_ivory: savedBit(540, 1),
    /* its scene is part of the story, and leads straight to the room that sets this */
    key_army_cardkey: storyAt(222),
    key_work_permit: savedBit(455, 64),
};
