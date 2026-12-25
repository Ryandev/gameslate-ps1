import { describe, expect, it } from 'vitest';
import { END, ifAnyBit, scriptAt, u16, type Script } from './gift-flag.fixtures.js';
import { ccScriptReader } from './chrono-cross/field-script.js';
import { findGiftBit, isHiddenAtStart, type KnownBit, type ScriptBit, type ScriptReader } from './gift-flag.js';
import { xgScriptReader } from './xenogears/field-script.js';

const WORD = 512;
const GIVE = [0x8c, ...u16(0x8001)];
const SAY = [0xd2, ...u16(0), 0x00];
const HIDE = [0x29, 0xfb];
const SHOW = [0x28, 0xfb];
const RETURN = [0x0d];
const set = (bit: number, word = WORD) => [0x3a, ...u16(word), ...u16(bit), 0x40];
const clear = (bit: number, word = WORD) => [0x3b, ...u16(word), ...u16(bit), 0x40];
const store = (word: number) => [0x35, ...u16(word), ...u16(1), 0x40];
const call = (actor: number, slot: number) => [0x09, actor, 0x20 | slot];
const all = (...ops: ReadonlyArray<readonly number[]>): number[] => ops.flat();

type Slots = Readonly<Record<number, Script>>;
const [INIT, LOOP, TALK, TOUCH] = [0, 1, 2, 3] as const;

/** The bit found for the last of a field's actors, whose scripts are written from the code's `from`th byte on. */
function giftBitIn({ reader, from }: { reader: ScriptReader; from: number }, actors: readonly Slots[]): ScriptBit | null {
    const code: number[] = Array.from({ length: from }, () => 0);
    const slots = actors.map(actor => {
        const starts = Array.from({ length: 32 }, (): number | null => null);
        for (const [slot, script] of Object.entries(actor)) {
            starts[Number(slot)] = code.length;
            code.push(...scriptAt(script, code.length));
        }
        return starts;
    });
    return findGiftBit({ reader, code: new Uint8Array(code), slots }, actors.length - 1);
}
const giftBitOf = (...actors: readonly Slots[]) => giftBitIn({ reader: xgScriptReader, from: 1 }, actors);

const BIT_3 = { byteIndex: WORD, mask: 0x08 };
const givesOnce = ifAnyBit(WORD, 0x08, all(SAY, END), all(GIVE, set(3), END));
const goneOnceTaken = ifAnyBit(WORD, 0x08, all(HIDE, END), all(SHOW, END));
const givesOnTalk = all(GIVE, set(3), END);

describe("a gift's bit", () => {
    it.each<[string, Slots[], ScriptBit]>([
        ['tested as they talk', [{ [TALK]: givesOnce }], BIT_3],
        ['tested in the loop they run by themselves', [{ [LOOP]: givesOnce }], BIT_3],
        ['set before the gift', [{ [TALK]: ifAnyBit(WORD, 0x08, END, all(set(3), GIVE, END)) }], BIT_3],
        ['of a high byte', [{ [TALK]: ifAnyBit(WORD, 0x800, END, all(GIVE, set(11), END)) }], { byteIndex: WORD + 1, mask: 0x08 }],
        ['tested by whether they appear, for one talked to', [{ [INIT]: goneOnceTaken, [TALK]: givesOnTalk }], BIT_3],
        ['tested by whether they appear, for one touched', [{ [INIT]: goneOnceTaken, [TOUCH]: givesOnTalk }], BIT_3],
        [
            'set in a part of the script it calls',
            [{ 5: all(set(3), END) }, { [TALK]: ifAnyBit(WORD, 0x08, END, all(GIVE, call(0, 5), END)) }],
            BIT_3,
        ],
        [
            'set in a sub',
            [{ [TALK]: ifAnyBit(WORD, 0x08, END, at => all(GIVE, [0x05, ...u16(at + 7)], END, set(3), RETURN)) }],
            BIT_3,
        ],
        [
            'though someone else calls a part it calls, which sets nothing',
            [{ 6: all(SAY, END) }, { [TALK]: all(call(0, 6), END) }, { [TALK]: ifAnyBit(WORD, 0x08, END, all(call(0, 6), GIVE, set(3), END)) }],
            BIT_3,
        ],
        ['through a wait that ends', [{ [TALK]: ifAnyBit(WORD, 0x08, END, at => all(GIVE, set(3), scriptAt(ifAnyBit(600, 1, [0x01, ...u16(at + 9)], END), at + 9))) }], BIT_3],
        ["beside another actor's in the same word", [{ [TALK]: all(clear(4), set(5), END) }, { [TALK]: givesOnce }], BIT_3],
    ])('XG-12, CC-14: is found: %s', (_, actors, bit) => {
        expect(giftBitOf(...actors)).toEqual(bit);
    });

    const stay = (at: number) => [0x01, ...u16(at)];
    const givesByCall = (slot: number): Slots => ({ [TALK]: ifAnyBit(WORD, 0x08, END, all(GIVE, call(0, slot), END)) });
    const other = (talk: Script): Slots[] => [{ [TALK]: talk }, { [TALK]: givesOnce }];
    it.each<[string, Slots[]]>([
        ['they set none', [{ [TALK]: all(GIVE, END) }]],
        ['nothing tests it, so they give again', [{ [TALK]: givesOnTalk }]],
        ['they give again once it is set', [{ [TALK]: ifAnyBit(WORD, 0x08, all(GIVE, END), all(GIVE, set(3), END)) }]],
        ['they clear it themselves, to give again', [{ [TALK]: ifAnyBit(WORD, 0x08, all(clear(3), END), all(GIVE, set(3), END)) }]],
        ['another bit is tested', [{ [TALK]: ifAnyBit(WORD, 0x10, END, all(GIVE, set(3), END)) }]],
        ['it is set without the gift too', [{ [TALK]: ifAnyBit(WORD, 0x08, END, ifAnyBit(600, 1, all(set(3), END), all(GIVE, set(3), END))) }]],
        ['the gift can be given without it', [{ [TALK]: ifAnyBit(WORD, 0x08, END, ifAnyBit(600, 1, all(GIVE, END), all(GIVE, set(3), END))) }]],
        ['two bits mean the same', [{ [TALK]: ifAnyBit(WORD, 0x08, END, ifAnyBit(WORD, 0x10, END, all(GIVE, set(3), set(4), END))) }]],
        ['they have two gifts, a bit each', [{ [TALK]: givesOnce, [TOUCH]: ifAnyBit(WORD, 0x10, END, all(GIVE, set(4), END)) }]],
        ['they give again when touched', [{ [TALK]: givesOnce, [TOUCH]: all(GIVE, END) }]],
        ['a loop gives, whether or not they appear', [{ [INIT]: goneOnceTaken, [LOOP]: givesOnTalk }]],
        ['they appear by something else', [{ [INIT]: ifAnyBit(600, 0x08, all(HIDE, END), END), [TALK]: givesOnTalk }]],
        ['they are put back once taken', [{ [INIT]: ifAnyBit(WORD, 0x08, all(HIDE, SHOW, END), END), [TALK]: givesOnTalk }]],
        ['someone else is hidden', [{ [INIT]: ifAnyBit(WORD, 0x08, all([0x29, 7], END), END), [TALK]: givesOnTalk }]],
        ['someone else clears it', other(all(clear(3), END))],
        ['someone else sets it', other(all(set(3), END))],
        ['someone else stores a number over it', other(all(store(WORD), END))],
        ["someone else's script can't be read", other([0x01, ...u16(0xfff0)])],
        ['someone else calls the part that sets it', [{ 5: all(set(3), END) }, { [TALK]: all(call(0, 5), END) }, givesByCall(5)]],
        ['the part that sets it runs by itself', [{ [LOOP]: all(set(3), END) }, givesByCall(LOOP)]],
        ["someone else's script goes on into theirs", other([0x01, ...u16(1 + 3 + 8 + 5 + 3)])],
        ['they wait for ever, with it set and nothing given', [{ [TALK]: ifAnyBit(WORD, 0x08, END, at => all(set(3), scriptAt(ifAnyBit(600, 1, stay(at + 14), all(GIVE, END)), at + 6))) }]],
        ['they give again, then wait for ever', [{ [TALK]: ifAnyBit(WORD, 0x08, at => all(GIVE, stay(at + 3)), all(GIVE, set(3), END)) }]],
        ["someone else's script has an op the game hasn't", other(all([0xfe, 0xf0], END))],
        ['it is forgotten as the field is left', [{ [TALK]: ifAnyBit(0x400, 0x08, END, all(GIVE, set(3, 0x400), END)) }]],
    ])('XG-12, CC-14: is none when %s', (_, actors) => {
        expect(giftBitOf(...actors)).toBeNull();
    });

    it('XG-12, CC-14: is none when two share the script that gives, or the first script of all sets it', () => {
        const gives = givesOnce;
        const code = new Uint8Array([0, ...scriptAt(gives, 1)]);
        const talks = (start: number | null) => [null, null, start, null];
        const both = (other: number | null) => findGiftBit({ reader: xgScriptReader, code, slots: [talks(other), talks(1)] }, 1);
        expect(both(null)).toEqual(BIT_3);
        expect(both(1)).toBeNull();
        const field: Slots[] = [{ [INIT]: all(set(3), END) }, { [TALK]: givesOnce }];
        expect(giftBitIn({ reader: xgScriptReader, from: 0 }, field)).toBeNull();
    });

    it("CC-14: is none when Chrono Cross's own ops give without it, or write a bit no one can tell", () => {
        const [give, setIt] = [[0xbb, 0x00, ...u16(0x8001)], [0x15, ...u16(WORD), ...u16(3), 0x40]];
        const bitOf = (...actors: readonly Slots[]) => giftBitIn({ reader: ccScriptReader, from: 1 }, actors);
        const once: Slots = { [TALK]: ifAnyBit(WORD, 0x08, END, all(give, setIt, END)) };
        expect(bitOf(once)).toEqual(BIT_3);
        for (const zoneOp of [0x55, 0x56, 0x57, 0x58]) {
            const skips: Script = at => all(setIt, [zoneOp, 0, ...u16(at + 6 + 4 + 4)], give, END);
            expect(bitOf({ [TALK]: ifAnyBit(WORD, 0x08, END, skips) }), zoneOp.toString(16)).toBeNull();
        }
        for (const op of [0x71, 0x72]) {
            const fixed = [op, ...u16((600 << 4) | 1)];
            expect(bitOf({ [TALK]: all(fixed, [0x80], END) }, once), op.toString(16)).toEqual(BIT_3);
            expect(bitOf({ [TALK]: all(fixed, [0x00], END) }, once), op.toString(16)).toBeNull();
        }
    });
});

describe('whether a set-up takes its own actor off the field', () => {
    const [on, off] = [true, false].map((isSet): KnownBit => ({ word: WORD, bits: 0x08, isSet }));
    const hiddenBy = (script: Script, ...known: Array<KnownBit | undefined>) => {
        const code = new Uint8Array([0, ...scriptAt(script, 1)]);
        return isHiddenAtStart({ reader: xgScriptReader, code, slots: [[1]] }, 0, known.flatMap(k => k ?? []));
    };
    it.each<[string, Script, readonly [boolean, boolean, boolean]]>([
        /* with the bit set, with it clear, with nothing known of it */
        ['by the bit', goneOnceTaken, [true, false, false]],
        ['whatever the bit', all(HIDE, END), [true, true, true]],
        ['never', all(SHOW, END), [false, false, false]],
        ['and puts it back', all(HIDE, SHOW, END), [false, false, false]],
        ['when it is another', all([0x29, 7], END), [false, false, false]],
        ['by something else as well', ifAnyBit(600, 1, all(HIDE, END), goneOnceTaken), [true, false, false]],
        ['in a sub', at => all([0x05, ...u16(at + 4)], END, HIDE, RETURN), [true, true, true]],
        ['in a wait it never leaves, hidden', at => all(HIDE, [0x01, ...u16(at + 2)]), [true, true, true]],
        ['in a wait it never leaves, seen, beside a way that hides it', ifAnyBit(600, 1, all(HIDE, END), at => [0x01, ...u16(at)]), [false, false, false]],
        ["in a script that can't be read", all(HIDE, [0x01, ...u16(0xfff0)]), [false, false, false]],
    ])('CC-17: %s', (_, script, expected) => {
        expect([hiddenBy(script, on), hiddenBy(script, off), hiddenBy(script)]).toEqual(expected);
    });

    it('CC-17: not one that has no set-up', () => {
        expect(isHiddenAtStart({ reader: xgScriptReader, code: new Uint8Array([0]), slots: [[null]] }, 0, [])).toBe(false);
    });
});
