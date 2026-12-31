import { consolePsx } from '../fake-psx.js';
import { SUIKODEN2_BEEN, SUIKODEN2_FIELD, SUIKODEN2_FIGHT, SUIKODEN2_JOINED, SUIKODEN2_RAM, SUIKODEN2_RECORD, SUIKODEN2_ROOT, SUIKODEN2_SAVE, SUIKODEN2_VIEW } from './addresses.js';

/* A console with made-up values in it. Values that could be read from two places differ between them. */
export const [FIELD, VIEW, PEOPLE, FIGHT] = [0x80190000, 0x80191000, 0x80192000, 0x80193000];
const recordAt = (who: number): number => SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.records + who * SUIKODEN2_SAVE.recordBytes;
/** The hero, nobody, and one more, whom an enemy with the same number follows in a fight. */
export const [HERO, MEMBER, BEHIND, LEFT] = [1, 22, 92, 30];
export const PARTY = [HERO, 0, MEMBER] as const;
export const FOUGHT_WITH = { hero: 275, member: 222 } as const;

export function seedSuikoden2Console(mode = 1) {
    const psx = consolePsx('test');
    const save = (offset: number, size: 1 | 2 | 4, value: number): void => psx.write(SUIKODEN2_SAVE.from + offset, size, value);
    psx.writeU32(SUIKODEN2_RAM.root, SUIKODEN2_ROOT);
    psx.writeU32(SUIKODEN2_RAM.mode, mode);
    psx.writeU32(SUIKODEN2_RAM.tick, 30);
    psx.writeU32(SUIKODEN2_RAM.field, FIELD);
    /* Forest Village, indoors */
    psx.writeBytes(FIELD, Uint8Array.from([0, 4, 1, 1]));
    psx.writeU32(FIELD + SUIKODEN2_FIELD.view, VIEW);
    psx.write(VIEW + SUIKODEN2_VIEW.x, 2, 40);
    psx.write(VIEW + SUIKODEN2_VIEW.y, 2, 22);
    psx.writeU32(VIEW + SUIKODEN2_VIEW.people, PEOPLE);
    /* he looks right; the high half of the byte is something else's */
    psx.write(PEOPLE + 6, 1, 0x13);
    /* where he came in, which isn't where he is */
    save(SUIKODEN2_SAVE.cameIn, 2, 100);
    save(SUIKODEN2_SAVE.potch, 4, 123_456);
    for (const [i, n] of [2, 3, 4].entries()) save(SUIKODEN2_SAVE.playtime + 2 * i, 2, n);
    for (const [i, who] of PARTY.entries()) {
        save(SUIKODEN2_SAVE.party + i, 1, who);
        if (who === 0) continue;
        psx.write(recordAt(who) + SUIKODEN2_RECORD.level, 2, 10 + who);
        psx.write(recordAt(who) + SUIKODEN2_RECORD.hp, 2, 300 + who);
        psx.write(recordAt(who) + SUIKODEN2_RECORD.maxHp, 2, 400 + who);
        psx.write(recordAt(who) + SUIKODEN2_RECORD.weapon, 1, 3 + who);
    }
    psx.writeU32(SUIKODEN2_RAM.fight, FIGHT);
    const rows: readonly [number, number, number][] = [[HERO, 401, FOUGHT_WITH.hero], [MEMBER, 422, FOUGHT_WITH.member], [MEMBER, 90, 80]];
    for (const [i, [who, maxHp, hp]] of rows.entries()) {
        const row = FIGHT + SUIKODEN2_FIGHT.fighters + i * SUIKODEN2_FIGHT.fighterBytes;
        psx.write(row + SUIKODEN2_FIGHT.who, 1, who);
        psx.write(row + SUIKODEN2_FIGHT.maxHp, 2, maxHp);
        psx.write(row + SUIKODEN2_FIGHT.hp, 2, hp);
    }
    save(SUIKODEN2_SAVE.behind, 1, BEHIND);
    save(SUIKODEN2_SAVE.castle, 1, 2);
    save(SUIKODEN2_SAVE.escapes, 1, 7);
    save(SUIKODEN2_SAVE.liking + 39, 1, 0xfe);
    save(SUIKODEN2_SAVE.kinds + 2 * MEMBER + 1, 1, 0x34);
    save(SUIKODEN2_SAVE.bag + 2, 1, 75);
    save(SUIKODEN2_SAVE.bag + 3, 1, 0x12);
    const joined = (who: number, bits: number): void => save(SUIKODEN2_SAVE.recruited + who - 1, 1, bits);
    joined(HERO, SUIKODEN2_JOINED.here);
    joined(MEMBER, SUIKODEN2_JOINED.here | SUIKODEN2_JOINED.named);
    joined(LEFT, SUIKODEN2_JOINED.left);
    /* one who can be asked has said their name; and one the story brings, who hasn't come yet */
    joined(4, SUIKODEN2_JOINED.named);
    joined(12, SUIKODEN2_JOINED.named);
    save(SUIKODEN2_SAVE.towns + 0x10, 1, SUIKODEN2_BEEN);
    save(SUIKODEN2_SAVE.marks + 94, 1, 5);
    save(SUIKODEN2_SAVE.taken + 10, 1, 9);
    return psx;
}
