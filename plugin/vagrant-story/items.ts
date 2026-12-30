/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
/*
 * Vagrant Story (SLUS-01040) 8 Keys (`vs_main_stateFlags + 0x380`), 24 Sigils (`+ 0x388`),
 * stackable misc consumables (`ITEMNAME.BIN` IDs 320..350), and major boss `enemyKillFlags`
 * (`SMALL/MON.BIN` `subType` bit indices at `0x8005FF3C`).
 */

import type { Condition } from '@mabelguide/sdk';

export interface VsFlagItemSpec {
    readonly offset: number;
    readonly id: string;
    readonly label: string;
    readonly short: string;
}

export const VS_KEYS: readonly VsFlagItemSpec[] = [
    { offset: 0, id: 'key_bronze', label: 'Bronze Key', short: 'Brz' },
    { offset: 1, id: 'key_iron', label: 'Iron Key', short: 'Irn' },
    { offset: 2, id: 'key_silver', label: 'Silver Key', short: 'Slv' },
    { offset: 3, id: 'key_gold', label: 'Gold Key', short: 'Gld' },
    { offset: 4, id: 'key_platinum', label: 'Platinum Key', short: 'Plt' },
    { offset: 5, id: 'key_steel', label: 'Steel Key', short: 'Stl' },
    { offset: 6, id: 'key_crimson', label: 'Crimson Key', short: 'Crm' },
    { offset: 7, id: 'key_chest', label: 'Chest Key', short: 'Chs' },
];

export const VS_SIGILS: readonly VsFlagItemSpec[] = [
    { offset: 0, id: 'sigil_chamomile', label: 'Chamomile Sigil', short: 'Cha' },
    { offset: 1, id: 'sigil_lily', label: 'Lily Sigil', short: 'Lil' },
    { offset: 2, id: 'sigil_tearose', label: 'Tearose Sigil', short: 'Tea' },
    { offset: 3, id: 'sigil_clematis', label: 'Clematis Sigil', short: 'Cle' },
    { offset: 4, id: 'sigil_hyacinth', label: 'Hyacinth Sigil', short: 'Hya' },
    { offset: 5, id: 'sigil_fern', label: 'Fern Sigil', short: 'Frn' },
    { offset: 6, id: 'sigil_aster', label: 'Aster Sigil', short: 'Ast' },
    { offset: 7, id: 'sigil_eulelia', label: 'Eulelia Sigil', short: 'Eul' },
    { offset: 8, id: 'sigil_melissa', label: 'Melissa Sigil', short: 'Mel' },
    { offset: 9, id: 'sigil_calla', label: 'Calla Sigil', short: 'Cal' },
    { offset: 10, id: 'sigil_laurel', label: 'Laurel Sigil', short: 'Lau' },
    { offset: 11, id: 'sigil_acacia', label: 'Acacia Sigil', short: 'Aca' },
    { offset: 12, id: 'sigil_palm', label: 'Palm Sigil', short: 'Plm' },
    { offset: 13, id: 'sigil_kalmia', label: 'Kalmia Sigil', short: 'Kal' },
    { offset: 14, id: 'sigil_colombine', label: 'Colombine Sigil', short: 'Col' },
    { offset: 15, id: 'sigil_anemone', label: 'Anemone Sigil', short: 'Ane' },
    { offset: 16, id: 'sigil_verbena', label: 'Verbena Sigil', short: 'Ver' },
    { offset: 17, id: 'sigil_schirra', label: 'Schirra Sigil', short: 'Sch' },
    { offset: 18, id: 'sigil_marigold', label: 'Marigold Sigil', short: 'Mar' },
    { offset: 19, id: 'sigil_azalea', label: 'Azalea Sigil', short: 'Aza' },
    { offset: 20, id: 'sigil_tigertail', label: 'Tigertail Sigil', short: 'Tig' },
    { offset: 21, id: 'sigil_stock', label: 'Stock Sigil', short: 'Stk' },
    { offset: 22, id: 'sigil_cattleya', label: 'Cattleya Sigil', short: 'Cat' },
    { offset: 23, id: 'sigil_mandrake', label: 'Mandrake Sigil', short: 'Man' },
];

export interface VsBossMissionSpec {
    readonly id: string;
    readonly title: string;
    readonly location: string;
    readonly flagId: string;
    /**
     * Bit indices in `vs_main_scoredata.enemyKillFlags` (`0x8005FF3C`) any of which marks victory, in
     * this game or an earlier one: New Game+ keeps them, so they say what Ref may tell, not what is done.
     */
    readonly killBits: readonly number[];
    /** Beaten in this game: the story's own values, which New Game+ starts again at 0. */
    readonly done: Condition;
}

/** A fight won or a thing done in this game: the byte its script sets (`vs_Flags` offset), and from what value. */
export interface VsStoryFlagSpec {
    readonly id: string;
    readonly offset: number;
    readonly from: number;
}

export const VS_STORY_FLAGS: readonly VsStoryFlagSpec[] = [
    { id: 'shrine_open', offset: 0xbe, from: 2 },
    { id: 'won_ogre_lord', offset: 0xe6, from: 20 },
    { id: 'won_snow_dragon', offset: 0xe6, from: 30 },
    { id: 'won_marid', offset: 0x10f, from: 1 },
    { id: 'won_arch_dragon', offset: 0x112, from: 1 },
    { id: 'won_flame_dragon', offset: 0x114, from: 1 },
    { id: 'won_nightmare', offset: 0x115, from: 1 },
    { id: 'won_dao', offset: 0x116, from: 1 },
    { id: 'lever_pulled', offset: 0x117, from: 1 },
    { id: 'won_ifrit', offset: 0x118, from: 1 },
    { id: 'won_iron_golem', offset: 0x11b, from: 10 },
];

/** The flag that says a sigil has been found in this game: it stays once the sigil is used up. */
export const vsFoundFlag = (sigilId: string): string => `found_${sigilId}`;

const route = (gte: number): Condition => ({ counter: 'routeProgress', gte });

export const VS_BOSS_MISSIONS: readonly VsBossMissionSpec[] = [
    {
        id: 'boss_minotaur',
        title: 'Wine Cellar Warden',
        location: 'wine-cellar',
        flagId: 'beaten_minotaur',
        killBits: [114, 115],
        done: route(2),
    },
    {
        id: 'boss_dullahan',
        title: 'Winehall Armour',
        location: 'wine-cellar',
        flagId: 'beaten_dullahan',
        killBits: [108, 109],
        done: route(3),
    },
    {
        id: 'boss_golem',
        title: 'Sanctum Guardian',
        location: 'sanctum',
        flagId: 'beaten_golem',
        killBits: [126, 127],
        done: route(7),
    },
    {
        id: 'boss_dragon',
        title: 'Sanctum Wyrm',
        location: 'sanctum',
        flagId: 'beaten_dragon',
        killBits: [152, 153],
        done: route(8),
    },
    {
        id: 'boss_wyvern',
        title: 'Abandoned Mines Wyvern',
        location: 'abandoned-mines-b1',
        flagId: 'beaten_wyvern',
        killBits: [144, 145],
        done: route(12),
    },
    {
        id: 'boss_earth_dragon',
        title: 'Snowfly Forest Dragon',
        location: 'snowfly-forest',
        flagId: 'beaten_earth_dragon',
        killBits: [158, 159],
        done: route(21),
    },
    {
        id: 'boss_ogre_lord',
        title: 'Limestone Quarry Ogre Lord',
        location: 'limestone-quarry',
        flagId: 'beaten_ogre_lord',
        killBits: [122, 123],
        done: { flag: 'won_ogre_lord' },
    },
    {
        id: 'boss_iron_golem',
        title: 'Iron Maiden Sentinel',
        location: 'iron-maiden-b1',
        flagId: 'beaten_iron_golem',
        killBits: [128, 129],
        done: { flag: 'won_iron_golem' },
    },
    {
        id: 'boss_kali',
        title: 'Temple of Kiltia Idol',
        location: 'temple-of-kiltia',
        flagId: 'beaten_kali',
        killBits: [132, 133],
        done: route(36),
    },
    {
        id: 'boss_arch_dragon',
        title: 'Great Cathedral Sanctuary',
        location: 'great-cathedral-l1',
        flagId: 'beaten_arch_dragon',
        killBits: [162, 163],
        done: { flag: 'won_arch_dragon' },
    },
    {
        id: 'boss_guildenstern',
        title: 'Great Cathedral Dome',
        location: 'great-cathedral-l4',
        flagId: 'beaten_guildenstern',
        killBits: [170, 171, 172, 173],
        done: { counter: 'storyProgress', gte: 81 },
    },
];

/* Custom Vagrant Story `vsString` decoder (`0xE7` terminator, `0xFA <px>` proportional space) */
const TWO_BYTE_VS_OPS = new Set([
    0xec, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfb,
    0xfd, 0xfe, 0xff,
]);

const VS_PUNCTUATION: Readonly<Record<number, string>> = {
    0x8c: '·',
    0x8d: '-',
    0x8f: ' ',
    0x90: '!',
    0x91: '"',
    0x92: '#',
    0x95: '&',
    0x96: "'",
    0x97: '(',
    0x98: ')',
    0x9b: '[',
    0x9c: ']',
    0x9e: ':',
    0x9f: ',',
    0xa0: '.',
    0xa1: '/',
    0xa5: '?',
    0xa7: '-',
    0xa8: '+',
};

export function decodeVsString(bytes: Uint8Array, startOffset = 0, maxBytes = 64): string {
    const end = Math.min(bytes.length, startOffset + maxBytes);
    const parts: string[] = [];
    let pos = startOffset;
    while (pos < end) {
        const b = bytes[pos] ?? 0xe7;
        if (b === 0xe7) break;
        if (b === 0xfa) {
            if ((bytes[pos + 1] ?? 0) > 0) parts.push(' ');
            pos += 2;
            continue;
        }
        if (TWO_BYTE_VS_OPS.has(b)) {
            pos += 2;
            continue;
        }
        if (b === 0xe8) {
            parts.push(' ');
            pos += 1;
            continue;
        }
        if (b <= 0x09) parts.push(String.fromCharCode(0x30 + b));
        else if (b >= 0x0a && b <= 0x23) parts.push(String.fromCharCode(0x41 + (b - 0x0a)));
        else if (b >= 0x24 && b <= 0x3d) parts.push(String.fromCharCode(0x61 + (b - 0x24)));
        else if (VS_PUNCTUATION[b] !== undefined) parts.push(VS_PUNCTUATION[b] ?? '');
        pos += 1;
    }
    return parts.join('').replace(/\s+/g, ' ').trim();
}
