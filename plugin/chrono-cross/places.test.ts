import { describe, expect, it } from 'vitest';
import { reachable } from '../gift-flag.js';
import { withDisc } from './disc.fixtures.js';
import { readFieldScript } from './field-script.js';
import { CC_JOINED_PLACES, CC_MAP_LOCATIONS, CC_ONE_WAY_DOORS, isWorldMapRoom, locationIdForRoom } from './places.js';

/* a place's name without the world it's in, and a World Map label without the way in it names */
const bare = (name: string) => name.replace(/ \(.* World\)$/, '').replace(/ - .*$/, '');

/* not a budget: every room of both discs, on a loaded machine */
const BOTH_DISCS_MS = 300_000;

/* room > room of every script that carries the player off into another place, after a wait or a line (CC-34) */
const CARRIED_OFF = [
    '26 > 31', '282 > 496', '308 > 456', '368 > 371', '372 > 236', '374 > 236', '382 > 396', '399 > 438',
    '411 > 269', '427 > 119', '439 > 519', '442 > 530', '456 > 418', '529 > 537', '88 > 346',
];
/** `0x5A` and `0xDC` leave for a room; `0x2D` waits; the last three open a line. */
const LEAVES: readonly (number | undefined)[] = [0x5a, 0xdc];
const HOLDS: readonly (number | undefined)[] = [0x2d, 0xe0, 0xe3, 0xe4];

/** Whether every script of a room that leaves for another holds the player first: a door only asks whether it is open. */
function isScene(bytes: Uint8Array | null, destRoom: number): boolean {
    const script = bytes && readFieldScript(bytes);
    if (!script) throw new Error('a room with a door and no script');
    const ways = script.slots.flat().flatMap(start => {
        const ops = (start === null ? null : reachable(script, start))?.sort((a, b) => a.pc - b.pc).map(s => script.code.subarray(s.pc, s.after)) ?? [];
        const leaves = ops.findIndex(op => LEAVES.includes(op[0]) && op[1] === (destRoom & 0xff) && op[2] === (0x80 | (destRoom >>> 8)));
        return leaves < 0 ? [] : [ops.slice(0, leaves).some(op => HOLDS.includes(op[0]))];
    });
    expect(ways.length, `to ${destRoom}`).toBeGreaterThan(0);
    return ways.every(Boolean);
}

describe('CC-23: a room is under the name the game gives it', () => {
    const discs = [
        [1, process.env['CC_CD1_ROM'] ?? ''],
        [2, process.env['CC_CD2_ROM'] ?? ''],
    ] as const;
    it.each(discs.filter(([, file]) => file !== ''))('CC-23: what the World Map calls a place leads into that place, on Disc %i', (number, file) => {
        withDisc(file, disc => {
            const wrong: string[] = [];
            let checked = 0;
            for (let room = 250; room <= 261; room++) {
                for (const { label, destRoom } of disc.room(room)?.worldNodes ?? []) {
                    const ids = CC_MAP_LOCATIONS.filter(l => bare(l.name) === bare(label) && (l.disc ?? number) === number).map(l => l.id);
                    if (destRoom === null || isWorldMapRoom(destRoom) || ids.length === 0) continue;
                    checked += 1;
                    const id = locationIdForRoom(destRoom, number);
                    if (!id || !ids.includes(id)) wrong.push(`${label}: room ${destRoom} is ${id ?? 'nowhere'}`);
                }
            }
            expect(wrong).toEqual([]);
            expect(checked).toBeGreaterThan(30);
        });
    });

    it.runIf(discs.every(([, file]) => file !== ''))('CC-34: the places that open on each other are the ones the discs join both ways', () => {
        const joined = new Set<string>();
        for (const [number, file] of discs) {
            const ways = new Set<string>();
            withDisc(file, disc => {
                for (const { id, rooms, disc: only } of CC_MAP_LOCATIONS) {
                    if ((only ?? number) !== number) continue;
                    for (const { destRoom } of rooms.flatMap(room => disc.room(room)?.doorways ?? [])) {
                        const to = locationIdForRoom(destRoom, number);
                        if (to !== null && to !== id && ![...rooms, destRoom].some(isWorldMapRoom)) ways.add(`${id} ${to}`);
                    }
                }
            });
            for (const way of ways) {
                const pair = way.split(' ');
                if (ways.has(`${pair[1]} ${pair[0]}`)) joined.add(pair.sort().join(' '));
            }
        }
        expect([...joined].sort()).toEqual(CC_JOINED_PLACES.map(pair => [...pair].sort().join(' ')).sort());
    }, BOTH_DISCS_MS);

    it.runIf(discs.every(([, file]) => file !== ''))('CC-34: the doors into another place that lose its name are these, each a scene but for the one-way doors', () => {
        const unnamed = new Set<string>();
        const walked = new Set<string>();
        const isJoined = (one: string, other: string) => CC_JOINED_PLACES.some(p => p.includes(one) && p.includes(other));
        for (const [number, file] of discs)
            withDisc(file, disc => {
                for (const { id, rooms, disc: only } of CC_MAP_LOCATIONS) {
                    if ((only ?? number) !== number) continue;
                    for (const room of rooms)
                        for (const { destRoom } of disc.room(room)?.doorways ?? []) {
                            const to = locationIdForRoom(destRoom, number);
                            if (to === null || to === id || [room, destRoom].some(isWorldMapRoom) || isJoined(id, to)) continue;
                            if (isScene(disc.script(room), destRoom)) unnamed.add(`${room} > ${destRoom}`);
                            else walked.add(`${id} > ${to}`);
                        }
                }
            });
        expect([...unnamed].sort()).toEqual(CARRIED_OFF);
        expect([...walked]).toEqual(CC_ONE_WAY_DOORS.map(way => way.join(' > ')));
    }, BOTH_DISCS_MS);

    it('CC-23: Arni’s pier is in Arni, and Opassa Beach is where the worlds meet', () => {
        expect([37, 38].map(r => locationIdForRoom(r, 1))).toEqual(['arni-village', 'arni-village']);
        expect([56, 57].map(r => locationIdForRoom(r, 1))).toEqual(['opassa-beach-home', 'opassa-beach-another']);
        expect(locationIdForRoom(410, 1)).toBe('deaths-door');
    });
});
