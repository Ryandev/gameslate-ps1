import { describe, expect, it } from 'vitest';
import { type PsxDisc } from '../psx-iso.js';
import { Ff7Discs } from './assets.js';
import { ff7FightsIn, ff7LineUps } from './fights.fixtures.js';
import { readFf7File } from './disc-files.js';
import { FF7_FIGHTS_FILE } from './enemies.js';
import { FF7_ENEMY_PLACES } from './enemy-places.js';
import { readFf7Field } from './field-file.js';
import { gunzip } from './gunzip.js';
import { ff7ItemPlaceOf } from './item-places.js';
import { FF7_KERNEL_FILE, readFf7Kernel } from './kernel.js';
import { COLLECTIONS } from './notes/collections.js';
import { ENEMY_SKILLS } from './notes/enemy-skills.js';
import { COMMANDS, LIMITS, MAGIC } from './notes/moves.js';
import { ff7NamedFrom } from './place-story.js';
import { withFf7Disc } from './player-disc.fixtures.js';
import { readFf7Text, unpackFf7Text } from './text.js';

/* What the Manual names and says of where, held to the player's own disc. */

const file = process.env.FF7_CD1_ROM;
const SWEEP_MS = 900_000;
const withDisc = (use: (disc: PsxDisc) => void): void => withFf7Disc(file ?? '', use);

const COMMAND_NAMES = 18;
const MOVE_NAMES = 19;
/** Some names begin with two bytes that set their colour. */
const COLOUR = 0xf8;

function namesIn(section: Uint8Array): (string | null)[] {
    const view = new DataView(section.buffer, section.byteOffset, section.byteLength);
    return Array.from({ length: view.getUint16(0, true) / 2 }, (_, i) => {
        const letters = unpackFf7Text(section, view.getUint16(2 * i, true));
        return readFf7Text(letters[0] === COLOUR ? letters.slice(2) : letters);
    });
}
const said = (names: readonly (string | null)[]): string[] => names.flatMap(name => (name === null ? [] : [name])).sort();

/** In a field's file its sixth part has the fights one walks into: two sets, each a switch, a rate and ten line-ups. */
const WALKED_INTO = { part: 5, sets: 2, bytes: 24, lineUps: 10, header: 28 } as const;
const FIGHT = 0x3ff;

function setsIn(view: DataView, at: number, { sets, lineUps, bytes }: { sets: number; lineUps: number; bytes: number }): number[] {
    return Array.from({ length: sets }, (_, set) => at + set * bytes).flatMap(from =>
        view.getUint8(from) === 0 ? [] : Array.from({ length: lineUps }, (_, i) => view.getUint16(from + 2 + 2 * i, true)).flatMap(word => (word === 0 ? [] : [word & FIGHT])),
    );
}
function walkedInto(dat: Uint8Array): number[] {
    const view = new DataView(dat.buffer, dat.byteOffset, dat.byteLength);
    const at = view.getUint32(4 * WALKED_INTO.part, true) - view.getUint32(0, true) + WALKED_INTO.header;
    return setsIn(view, at, WALKED_INTO);
}

/** The World Map's own fights: four kinds of ground in each of 16 regions, in its unpacked program. */
const WORLD_FIGHTS = { file: 'WORLD.BIN', packedFrom: 8, at: 0x1d9e8, sets: 4, bytes: 32, lineUps: 14 } as const;

/** Which fields, and which regions of the World Map, each part of the Manual's list stands for. */
const GROUND: Readonly<Record<string, { fields: readonly (readonly [number, number])[]; regions?: readonly number[] }>> = {
    reactors: { fields: [[116, 132], [161, 169]] },
    slums: { fields: [[133, 160], [170, 222]] },
    shinra: { fields: [[223, 269]] },
    midgar_plain: { fields: [], regions: [0] },
    grasslands: { fields: [[343, 346], [348, 352]], regions: [1] },
    junon: { fields: [[353, 383], [385, 387], [428, 449]], regions: [2] },
    corel: { fields: [[450, 470]], regions: [3] },
    gold_saucer: { fields: [[471, 501], [503, 512]], regions: [4] },
    gongaga: { fields: [[514, 521]], regions: [5] },
    cosmo: { fields: [[522, 550]], regions: [6] },
    nibel: { fields: [[270, 327], [551, 560], [774, 774]], regions: [7, 8] },
    wutai: { fields: [[572, 599]], regions: [9] },
    temple: { fields: [[600, 616]], regions: [10] },
    forest: { fields: [[625, 657]] },
    north: { fields: [[658, 699]], regions: [11] },
    crater_rim: { fields: [[700, 711]] },
    islands: { fields: [[617, 624], [712, 728]], regions: [12, 13, 14, 15] },
    junon_again: { fields: [[384, 384], [388, 404], [409, 416]] },
    coal_train: { fields: [[729, 730]] },
    /* its submarine too, which leaves from there */
    reactor_deep: { fields: [[405, 408], [417, 427]] },
    rocket: { fields: [[561, 571]] },
    seabed: { fields: [[86, 91]] },
    midgar_again: { fields: [[347, 347], [731, 742], [778, 779]] },
    northern_cave: { fields: [[743, 773]] },
};
/** Met where no field's script and no open ground has them: in the World Map's own scripts, as a fight's later form, on the road, or in the arena. */
const ELSEWHERE: ReadonlySet<string> = new Set([
    'Midgar Zolom', 'Mystery Ninja', 'Ruby Weapon', 'Ruby’s Tentacle', 'Emerald Weapon', 'Leg', 'Eye',
    'Heli Gunner', 'Helletic Hojo', 'Right Arm', 'Left Arm', 'Lifeform-Hojo N', 'Motor Ball', 'Ho-chu',
]);
const plain = (name: string): string => name.replace(/-\d+$/, '');

describe.skipIf(!file)('Final Fantasy VII: what the Manual says, on the disc', () => {
    it('FF7-41: has every spell, command, limit break, summon and enemy skill the disc names, and no other', () => {
        withDisc(disc => {
            const kernel = readFf7Kernel(new Ff7Discs([disc]).file(FF7_KERNEL_FILE));
            const moves = namesIn(kernel[MOVE_NAMES - 1] ?? new Uint8Array());
            const ours = (groups: typeof MAGIC): string[] => groups.flatMap(g => g.moves.map(([name]) => name)).sort();
            const entries = (id: string): string[] => [...COLLECTIONS, ...ENEMY_SKILLS].filter(list => list.id === id).flatMap(list => list.entries.map(e => e.name)).sort();
            expect(ours(MAGIC)).toEqual(said(moves.slice(0, 54)));
            expect(entries('summons')).toEqual(said(moves.slice(56, 72)).map(name => (name === 'Knights of Round' ? 'Knights of the Round' : name)));
            expect(entries('enemy-skills')).toEqual(said(moves.slice(72, 96)));
            /* and in the game's own order, by which the materia keeps what it has learned */
            const inOrder = (list: readonly { readonly name: string }[] | undefined): string[] => (list ?? []).map(({ name }) => name);
            expect(inOrder(ENEMY_SKILLS.find(l => l.id === 'enemy-skills')?.entries)).toEqual(moves.slice(72, 96));
            /* one of a set of reels stands among them */
            expect(ours(LIMITS)).toEqual(said(moves.slice(128, 184)).filter(name => name !== 'Toy Box'));
            const commands = said(namesIn(kernel[COMMAND_NAMES - 1] ?? new Uint8Array())).filter(name => !name.endsWith(':') && name !== 'Left');
            expect(ours(COMMANDS)).toEqual(commands);
        });
    });

    it('FF7-42: names nobody before the first place that has them is open', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const lineUps = ff7LineUps(discs.file(FF7_FIGHTS_FILE));
            /* the first story number at which each is there, in each part: from its fields, for those of the open ground are met at once */
            const opens = new Map<string, number>();
            for (const { field, floor } of discs.fields.values()) {
                const from = ff7ItemPlaceOf(field)?.from ?? ff7NamedFrom(field);
                if (floor.name.startsWith('BLACKBG') || from === undefined) continue;
                const dat = readFf7File(disc, floor);
                for (const { id } of FF7_ENEMY_PLACES.filter(p => GROUND[p.id]?.fields.some(([first, last]) => first <= field && field <= last)))
                    for (const name of [...walkedInto(dat), ...ff7FightsIn(readFf7Field(dat).script)].flatMap(fight => lineUps.get(fight) ?? [])) {
                        const key = `${id}: ${name}`;
                        opens.set(key, Math.min(from, opens.get(key) ?? from));
                    }
            }
            const { file: program, packedFrom, at, sets, bytes, lineUps: many } = WORLD_FIGHTS;
            const world = gunzip(discs.file(program).subarray(packedFrom));
            const view = new DataView(world.buffer, world.byteOffset, world.byteLength);
            const outdoors = new Set(FF7_ENEMY_PLACES.flatMap(({ id }) => (GROUND[id]?.regions ?? []).flatMap(region => setsIn(view, at + region * sets * bytes, { sets, bytes, lineUps: many })).flatMap(fight => lineUps.get(fight) ?? []).map(name => `${id}: ${name}`)));
            const early = FF7_ENEMY_PLACES.flatMap(({ id, foes }) => Object.entries(foes).flatMap(([story, names]) => names.map(name => ({ key: `${id}: ${plain(name)}`, story: Number(story) }))))
                .filter(({ key, story }) => !outdoors.has(key) && story < (opens.get(key) ?? 0));
            expect(opens.size).toBeGreaterThan(150);
            expect(early).toEqual([]);
        });
    });

    it('FF7-42: names in each part of the world those whom its places and its open ground have, and no other', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const lineUps = ff7LineUps(discs.file(FF7_FIGHTS_FILE));
            const met: Record<string, Set<string>> = Object.fromEntries(Object.keys(GROUND).map(id => [id, new Set<string>()]));
            const meet = (ids: readonly string[], fights: readonly number[]): void => {
                for (const id of ids) for (const fight of fights) for (const name of lineUps.get(fight) ?? []) met[id]?.add(name);
            };
            const outside = new Set<number>();
            for (const { field, floor } of discs.fields.values()) {
                if (floor.name.startsWith('BLACKBG') || field === 132) continue;
                const dat = readFf7File(disc, floor);
                const fights = [...walkedInto(dat), ...ff7FightsIn(readFf7Field(dat).script)];
                const ids = Object.keys(GROUND).filter(id => GROUND[id]?.fields.some(([first, last]) => first <= field && field <= last));
                if (fights.length > 0 && ids.length === 0) outside.add(field);
                meet(ids, fights);
            }
            const { file: program, packedFrom, at, sets, bytes, lineUps: many } = WORLD_FIGHTS;
            const world = gunzip(discs.file(program).subarray(packedFrom));
            const view = new DataView(world.buffer, world.byteOffset, world.byteLength);
            for (const [id, { regions = [] }] of Object.entries(GROUND)) for (const region of regions) meet([id], setsIn(view, at + region * sets * bytes, { sets, bytes, lineUps: many }));
            const problems = FF7_ENEMY_PLACES.flatMap(({ id, foes, bosses }) => {
                const ours = new Set([...Object.values(foes).flat(), ...Object.keys(bosses)].map(plain));
                const there = met[id] ?? new Set<string>();
                return [...[...ours].filter(name => !there.has(name) && !ELSEWHERE.has(name)).map(name => `${id}: ${name} isn’t there`), ...[...there].filter(name => !ours.has(name)).map(name => `${id}: ${name} is there too`)];
            });
            /* the makers' way into their test rooms, and the arena, which has enemies from everywhere */
            expect([...outside]).toEqual([65, 502]);
            /* they ride in on the coal train, long after the first visit: their line names the later places */
            expect(problems).toEqual(['corel: Attack Squad is there too']);
        });
    });
});
