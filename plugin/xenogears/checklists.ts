import type { CollectibleEntry, Condition } from '@mabelguide/sdk';
import { parseXgStringTable, splitXgArchive, XG_DISC_DIRS, type XgDiscFs } from './addresses.js';
import { XG_HEROES } from './items.js';

/*
 * What a tap on Deathblows Learned opens (design rule 12, XG-06): each fighter's Deathblows, ticked
 * by the save's own bits. The names come off the player's disc at asset time and are never
 * committed (data-licensing.md).
 */

export const CHECKLISTS_ASSET_ID = 'checklists';
export const XG_CHECKLISTS_FILE = `notes/${CHECKLISTS_ASSET_ID}.json`;
export const XG_DEATHBLOWS_KEY = 'deathblows';

/** The flag set the decoder streams: two bytes a fighter, in `XG_FIGHTERS`' order. */
export const XG_DEATHBLOWS_SET = 'deathblows';

export interface XgFighterSpec {
    readonly heroId: string;
    readonly name: string;
    /** The character records that are this fighter: the save uses one at a time. */
    readonly slots: readonly number[];
    /** How many Deathblows the Skills screen can list. */
    readonly deathblows: number;
}

/** The seven who learn Deathblows (Chu-Chu and Maria have none). */
export const XG_FIGHTERS: readonly XgFighterSpec[] = [
    { heroId: 'char_fei', name: 'Fei', slots: [0], deathblows: 13 },
    { heroId: 'char_elly', name: 'Elly', slots: [1], deathblows: 11 },
    { heroId: 'char_citan', name: 'Citan', slots: [2, 9], deathblows: 11 },
    { heroId: 'char_bart', name: 'Bart', slots: [3], deathblows: 11 },
    { heroId: 'char_billy', name: 'Billy', slots: [4], deathblows: 10 },
    { heroId: 'char_rico', name: 'Rico', slots: [5], deathblows: 10 },
    { heroId: 'char_emeralda', name: 'Emeralda', slots: [6, 10], deathblows: 10 },
];

export const XG_DEATHBLOW_COUNT = XG_FIGHTERS.reduce((n, f) => n + f.deathblows, 0);

/** A fighter's learned mask holds its first Deathblow in the top bit; the bits past its last are dropped. */
export const xgLearnedMask = (fighter: XgFighterSpec, mask: number): number =>
    mask & (0xffff << (16 - fighter.deathblows)) & 0xffff;

function deathblowBit(fighter: number, nth: number): Condition {
    const mask = 0x8000 >> nth;
    return mask > 0xff
        ? { bit: { set: XG_DEATHBLOWS_SET, index: fighter * 2, mask: mask >> 8 } }
        : { bit: { set: XG_DEATHBLOWS_SET, index: fighter * 2 + 1, mask } };
}

/** Each character record's Deathblow names (`Dir 0x11 File 5`, a table a record). */
export function readXgDeathblowNames(xgFs: Pick<XgDiscFs, 'readFile'>): string[][] {
    const raw = xgFs.readFile(XG_DISC_DIRS.textTables, 5);
    if (!raw) throw new Error('Xenogears Dir 0x11 File 5 (item and skill names) missing from disc');
    return splitXgArchive(raw)
        .slice(0, 11)
        .map(table => parseXgStringTable(table));
}

/** XG-06: every Deathblow, by fighter. */
export function xgDeathblowRows(namesBySlot: readonly (readonly string[])[]): CollectibleEntry[] {
    return XG_FIGHTERS.flatMap((fighter, f) =>
        Array.from({ length: fighter.deathblows }, (_, nth): CollectibleEntry => {
            const { heroId, name: who, slots } = fighter;
            const [first, later] = slots.map(slot => namesBySlot[slot]?.[nth]);
            if (!first) throw new RangeError(`${who}’s Deathblow ${nth + 1} has no name on the disc`);
            const renamed = later !== undefined && later !== first;
            return {
                id: `deathblow_${heroId}_${nth + 1}`,
                name: first,
                locationName: who,
                where: `${who}’s Deathblow ${nth + 1} of ${fighter.deathblows}: keep fighting on foot, and Status, then Skills, shows how near it is once ${who} is strong enough to start on it.${renamed ? ' It goes by another name later in the game.' : ''}`,
                collectedBy: deathblowBit(f, nth),
                revealWhen: { has: heroId },
            };
        }),
    );
}

/** The checklists file, `XG_CHECKLISTS_FILE`. */
export const xgChecklistsFile = (
    xgFs: Pick<XgDiscFs, 'readFile'>,
): Record<string, CollectibleEntry[]> => ({
    [XG_DEATHBLOWS_KEY]: xgDeathblowRows(readXgDeathblowNames(xgFs)),
});

/* the fighters are the pack's own heroes */
for (const f of XG_FIGHTERS) {
    const hero = XG_HEROES.find(h => h.id === f.heroId);
    if (!hero || hero.slots.join() !== f.slots.join())
        throw new Error(`xenogears: ${f.heroId} isn't the hero items.ts lists`);
}
