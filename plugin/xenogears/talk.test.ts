import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { XG_DISC_DIRS, decompressXgLzss, encodeXgCustomName, openXgDiscFs } from './addresses.js';
import { xgFieldBlocks, xgLine } from './source.fixtures.js';
import { xgFieldScript, xgTalkOf } from './talk.js';

const say = (line: number) => [0xd2, line, 0, 0];

function talkOf(ops: readonly number[], lines: ReadonlyArray<readonly number[]>) {
    const { script, text } = xgFieldBlocks(new Map([[3, ops]]), lines);
    const field = xgFieldScript(script);
    if (!field) throw new Error('the script has no actors');
    return xgTalkOf(field, text, 3).talk;
}

describe('who someone in a Xenogears field is (XG-30)', () => {
    const renamed = [0x0f, 0x05, 7, 0x01, 0x58, ...encodeXgCustomName('Hi', 3)];
    it.each<[string, readonly number[], ReadonlyArray<readonly number[]>, ReturnType<typeof talkOf>]>([
        ['the name over what they say', say(0), [xgLine('Tester|Hi')], { kind: 'named', name: 'Tester' }],
        ['the same name over every line', [...say(0), ...say(1)], [xgLine('Tester|Hi'), xgLine('Tester|Bye')], { kind: 'named', name: 'Tester' }],
        ['a name the player gives', say(0), [renamed], { kind: 'renamed', customName: 7 }],
        ['Fei answers in their script', [...say(0), ...say(1)], [xgLine('Fei|Hi'), xgLine('Tester|Hi')], { kind: 'named', name: 'Tester' }],
        ['two names', [...say(0), ...say(1)], [xgLine('Tester|Hi'), xgLine('Other|Hi')], { kind: 'someone' }],
        ['a whole sentence before the quote', say(0), [xgLine('Nothing happens.|Hi')], { kind: 'someone' }],
        ['no name', say(0), [xgLine('Hi')], { kind: 'someone' }],
        ['no name, and the next line has one', say(0), [xgLine('Hi'), xgLine('Tester|Hi')], { kind: 'someone' }],
        ['a line for another actor', [0xd4, 1, 0, 0, 0], [xgLine('Tester|Hi')], { kind: 'someone' }],
        ['a line for themselves by that op', [0xd4, 0xfb, 0, 0, 0], [xgLine('Tester|Hi')], { kind: 'named', name: 'Tester' }],
        ['a shop', [...say(0), 0xfe, 0x5a, 1, 0], [xgLine('Hi')], { kind: 'shop' }],
        ['a shopkeeper with a name', [...say(0), 0xfe, 0x59, 1, 0], [xgLine('Tester|Hi')], { kind: 'named', name: 'Tester' }],
        ['a treasure chest', [0xfe, 0x54, 0x35, 0x1c, 0, 5, 0, 0x40, 0x8c, 5, 0, ...say(0)], [xgLine('Hi')], { kind: 'nobody' }],
        ['silence', [0x0d], [xgLine('Tester|Hi')], { kind: 'nobody' }],
    ])('%s', (_, ops, lines, talk) => expect(talkOf(ops, lines)).toEqual(talk));

    it('a script with no sensible number of actors is none', () => {
        expect(xgFieldScript(new Uint8Array(0x100))).toBeNull();
    });

    const rom = process.env['XG_CD1_ROM'] ?? '';
    it.skipIf(rom === '')('on the disc: every name reads as a name, and few fields take more than a poll or two', () => {
        const fd = fs.openSync(rom, 'r');
        try {
            const disc = openPsxDisc({
                name: rom,
                size: fs.fstatSync(fd).size,
                read(offset: number, length: number) {
                    const b = new Uint8Array(length);
                    return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
                },
            });
            if (!disc) throw new Error('failed to open XG_CD1_ROM');
            const xgFs = openXgDiscFs(disc);
            const kinds = new Map<string, number>();
            for (let field = 1; field < 730; field++) {
                const at = 184 + field * 2;
                const bytes = xgFs.fileSize(XG_DISC_DIRS.field, at) > 0x190 ? xgFs.readFile(XG_DISC_DIRS.field, at) : null;
                if (!bytes) continue;
                const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
                const block = (word: number) => decompressXgLzss(bytes.subarray(header.getUint32(word, true)));
                const script = xgFieldScript(block(0x144));
                if (!script) continue;
                /* more than either block that is read from memory at once */
                const text = block(0x14c);
                expect(Math.max(block(0x144).length, text.length), `field ${field}`).toBeLessThanOrEqual(0xc000);
                script.slots.forEach((_, actor) => {
                    const { talk, ops } = xgTalkOf(script, text, actor);
                    kinds.set(talk.kind, (kinds.get(talk.kind) ?? 0) + 1);
                    expect(ops, `field ${field} actor ${actor}`).toBeLessThan(5000);
                    if (talk.kind === 'named') expect(talk.name, `field ${field} actor ${actor}`).not.toMatch(/^(Received|Obtained|Got) /);
                });
            }
            expect([...kinds.keys()].sort()).toEqual(['named', 'nobody', 'renamed', 'shop', 'someone']);
        } finally {
            fs.closeSync(fd);
        }
    }, 120_000);
});
