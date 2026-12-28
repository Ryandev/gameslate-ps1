import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { decompressXgLzss, openXgDiscFs, XG_DISC_DIRS } from './addresses.js';
import { xgOpLength } from './field-script.js';
import { XG_KEY_ITEMS, XG_RARE_EQUIP } from './items.js';
import { XG_FIELD_LOCATIONS, xgFieldIdsForLocation } from './places.js';
import { parseXgFieldRoom } from './walkmesh.js';

const discs = [process.env['XG_CD1_ROM'], process.env['XG_CD2_ROM']].flatMap(file => (file ? [file] : []));

/* the op that gives an item: its code's high bit says the code is written there, the byte above the id its kind */
const GIVE_OP = 0x8c;
const LITERAL = 0x8000;
const [ACCESSORY_KIND, GEAR_PART_KIND] = [0x200, 0x400];
const ACTORS_AT = 0x80;
const ENTRIES_AT = 0x84;
const ENTRIES_PER_ACTOR = 32;

/** Every item code a field's scripts give by name, read from each script's start as the game does. */
function givenIn(bundle: Uint8Array): Set<number> {
    const header = new DataView(bundle.buffer, bundle.byteOffset, bundle.byteLength);
    const script = decompressXgLzss(bundle.subarray(header.getUint32(0x144, true)));
    const given = new Set<number>();
    if (script.byteLength < ENTRIES_AT) return given;
    const view = new DataView(script.buffer, script.byteOffset, script.byteLength);
    const actors = view.getUint32(ACTORS_AT, true);
    const code = script.subarray(ENTRIES_AT + actors * ENTRIES_PER_ACTOR * 2);
    const starts = new Set<number>();
    for (let i = 0; i < actors * ENTRIES_PER_ACTOR; i++) starts.add(view.getUint16(ENTRIES_AT + i * 2, true));
    const ordered = [...starts].sort((a, b) => a - b);
    ordered.forEach((start, i) => {
        const end = ordered[i + 1] ?? code.length;
        for (let pc = start; pc < end; pc += xgOpLength(code, pc)) {
            const item = (code[pc + 1] ?? 0) | ((code[pc + 2] ?? 0) << 8);
            if (code[pc] === GIVE_OP && (item & LITERAL) !== 0) given.add(item & ~LITERAL);
        }
    });
    return given;
}

/** For each place, what its rooms give on either disc. */
function givenByPlace(): Map<string, Set<number>> {
    const places = new Map(XG_FIELD_LOCATIONS.map(l => [l.id, new Set<number>()] as const));
    for (const file of discs) {
        const fd = fs.openSync(file, 'r');
        try {
            const disc = openPsxDisc({
                name: 'disc',
                size: fs.fstatSync(fd).size,
                read(offset: number, length: number) {
                    const b = new Uint8Array(length);
                    return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
                },
            });
            if (!disc) throw new Error('not a PlayStation disc');
            const xgFs = openXgDiscFs(disc);
            for (const loc of XG_FIELD_LOCATIONS)
                for (const id of xgFieldIdsForLocation(loc)) {
                    const bundle = xgFs.readFile(XG_DISC_DIRS.field, 184 + id * 2);
                    if (!bundle || bundle.byteLength < 0x190) continue;
                    /* a chest's script takes its item from a variable, so those come from the room as the map reads it */
                    const inChests = parseXgFieldRoom(id, bundle)?.chests.flatMap(c => c.itemCode ?? []) ?? [];
                    for (const item of [...givenIn(bundle), ...inChests]) places.get(loc.id)?.add(item);
                }
        } finally {
            fs.closeSync(fd);
        }
    }
    return places;
}

/* sold where their Where says, by BradyGames' guide: a shop's list isn't in a field's script.
   Each with the places a script or a chest gives it too, and the words its Where names them by. */
const SOLD: Readonly<Record<string, ReadonlyArray<readonly [string, RegExp]>>> = {
    acc_ether_doubler: [['anima-dungeon-2', /second Anima Relic dungeon/], ['nortune-kislev', /Nortune’s arena/]],
    part_frame_hp90: [],
    part_gnrs50: [['nortune-kislev', /Nortune’s arena/]],
    part_x_charger: [['nortune-kislev', /Nortune’s arena/]],
};

describe.skipIf(discs.length < 2)('XG-24: where key items and signature gear come from, against both discs', () => {
    it(
        'each is given in the place its row names, but for what a shop sells and what no script gives',
        () => {
            const places = givenByPlace();
            const rows = [
                ...XG_KEY_ITEMS.map(k => ({ id: k.id, code: k.itemCode, place: k.locationId })),
                ...XG_RARE_EQUIP.map(e => ({
                    id: e.id,
                    code: e.code | (e.kind === 'char_acc' ? ACCESSORY_KIND : GEAR_PART_KIND),
                    place: e.locationId,
                })),
            ];
            const elsewhere = rows.filter(r => !(r.place && places.get(r.place)?.has(r.code))).map(r => r.id);
            expect(elsewhere.sort()).toEqual([...Object.keys(SOLD), 'acc_combo_star'].sort());
            for (const [id, given] of Object.entries(SOLD)) {
                const code = rows.find(r => r.id === id)?.code ?? -1;
                const at = [...places].filter(([place, codes]) => place !== 'scenario-chambers' && codes.has(code)).map(([place]) => place);
                expect(at.sort(), id).toEqual(given.map(([place]) => place));
                const where = XG_RARE_EQUIP.find(e => e.id === id)?.where;
                for (const [, words] of given) expect(where, id).toMatch(words);
            }
            /* the debug rooms hand out nearly everything, so they are no source */
            const anywhere = [...places].filter(([id]) => id !== 'scenario-chambers').flatMap(([, codes]) => [...codes]);
            expect(anywhere).not.toContain(0x28d);
            for (const never of [0x50, 0x5d, 0x5f, 0x64, 0x6c]) {
                expect(anywhere).not.toContain(never);
                expect(XG_KEY_ITEMS.map(k => k.itemCode)).not.toContain(never);
            }
        },
        /* not a budget: it reads every room of both discs */
        300_000,
    );
});
