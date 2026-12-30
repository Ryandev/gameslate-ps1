import fs from 'node:fs';
import {
    createEvaluationContext,
    DEFAULT_SPOILER_LEVEL,
    evaluate,
    findNextStep,
    getActiveChips,
    namesMatcher,
    SPOILER_LEVELS,
    spoilerView,
    unseenNames,
    walkthroughReach,
    type Condition,
    type GameState,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_CASTLE_FLAG, SOTN_LAST_ARENA, SOTN_NAME_CARD_FLAG } from '../addresses.js';
import { findBossPinId, fightNamedWhen, SOTN_BOSSES } from '../bosses.js';
import { inSecondCastle, SOTN_KEY_GEAR, SOTN_MILESTONES, SOTN_RELICS, SOTN_SUBWEAPONS } from '../items.js';
import { SOTN_PERSON_MET } from '../manual.js';
import { sotnPack } from '../pack.js';
import { SOTN_ZONES, sotnLocationName } from '../places.js';
import { openPsxDisc } from '../../psx-iso.js';
import { parseAllSotnZones } from '../stage.js';
import { roomsToTenthsOfPercent, SECOND_CASTLE_OPEN, zoneSeenFlag } from '../story.js';
import { CHAPTERS_WITHOUT_CHIP, chapterDone, chapterChips } from './chips.js';
import { guideReference, MARIA_FOLLOWS_ROOMS, mariaFollowsFigure, RICHTERS_GAME_REACHED } from './reference.js';
import { walkthrough } from './walkthrough.js';

const { catalogue } = sotnPack;
const steps = walkthrough.chapters.flatMap(c => c.steps);
const obtainable = SOTN_RELICS.filter(r => r.group !== 'extra');

/* where a step's way may start, besides an area: whom a fight there was with, and the places the guide calls by a short name */
const LANDMARKS = 'You start|the gate|laboratory|library|gallery|Caverns|Keep|[Cc]lock [Rr]oom|Librarian|(?:Death|Gaibon|Doppleganger|Hippogryph|Lesser Demon|Cerberus|Olrox|Karasuman|Medusa)(?: stood|’s)';
const TALLIES = ['all_five_relics', 'every_first_castle_find', 'every_second_castle_find'];

/* every flag and item a condition may name: what the decoder writes (source.ts) */
const KNOWN_FLAGS = new Set<string>([
    ...Object.keys(SOTN_CASTLE_FLAG),
    ...SOTN_MILESTONES.map(ms => ms.flagId),
    ...Object.keys(SOTN_NAME_CARD_FLAG).map(zoneSeenFlag),
    'isRichter',
    'richterGame',
    'invertedCastleUnlocked',
]);
const KNOWN_ITEMS = new Set(catalogue.items.map(i => i.id));

function namesIn(c: Condition | undefined): { flags: string[]; items: string[] } {
    const flags: string[] = [];
    const items: string[] = [];
    const walk = (x: unknown): void => {
        if (Array.isArray(x)) x.forEach(walk);
        else if (x !== null && typeof x === 'object')
            for (const [k, v] of Object.entries(x)) {
                if (k === 'flag' && typeof v === 'string') flags.push(v);
                else if (k === 'has' && typeof v === 'string') items.push(v);
                else walk(v);
            }
    };
    walk(c);
    return { flags, items };
}

describe('SOTN-30: the walkthrough covers both castles, each step crossed off by the game’s own record', () => {
    it('has written text for every chapter and step', () => {
        for (const c of walkthrough.chapters) {
            expect(c.title, c.id).not.toMatch(/TODO/);
            for (const s of c.steps) expect(`${s.title} ${s.text}`, s.id).not.toMatch(/TODO/);
        }
    });

    /* a direction from "the arena" or "the lifts" is no help to a player who left them, or came back another day */
    it('SOTN-154: each step says by name, in its first sentence, where its way starts', () => {
        const place = new RegExp([...SOTN_ZONES.map(z => z.name.replace(/'/g, '’')), LANDMARKS].join('|'));
        const starts = walkthrough.chapters.flatMap(c => c.steps).map(s => [s.id, s.text.split(/(?<=[.;:]) /)[0] ?? ''] as const);
        expect(starts.filter(([id, first]) => !place.test(first) && !TALLIES.includes(id))).toEqual([]);
    });

    /* a step that sends the player off without a thing nobody sent them for: Majora's Mask did, 2026-12-27 */
    it('SOTN-160: a thing a step’s words name is in its needs, or an earlier step or the step itself gives it', () => {
        const NOT_TO_BRING: Readonly<Record<string, string>> = {
            'lesser_demon: Soul of Bat': 'what shuts its grate till he falls, taken in the next step',
            'lesser_demon: Hammer': 'the foe, Hammer and Blade',
            'olrox: Hammer': 'the foe again',
            'beelzebub: Ring of Arcana': 'what the globe there holds',
        };
        /* the sub-weapons lie in candles everywhere, and their names are plain words ("Cross over") */
        const subWeapons = new Set<string>(SOTN_SUBWEAPONS.map(w => w.id));
        const held = new Set<string>();
        const unsaid: string[] = [];
        for (const s of steps) {
            const given = namesIn(s.done).items;
            const listed = new Set([...held, ...given, ...(s.needs ?? [])]);
            for (const { id, label } of catalogue.items) {
                const said = new RegExp(`(?<![\\p{L}\\p{N}])${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]")}(?![\\p{L}\\p{N}])`, 'u');
                if (!listed.has(id) && !subWeapons.has(id) && said.test(s.text)) unsaid.push(`${s.id}: ${label}`);
            }
            for (const id of given) held.add(id);
        }
        expect(held.size).toBeGreaterThan(20);
        expect(unsaid).toEqual(Object.keys(NOT_TO_BRING));
    });

    it('crosses each step off by a flag or item the decoder writes', () => {
        expect(steps.length).toBeGreaterThan(50);
        for (const s of steps) {
            expect(s.done, s.id).toBeDefined();
            const { flags, items } = namesIn(s.done);
            for (const f of flags) expect(KNOWN_FLAGS.has(f), `${s.id}: ${f}`).toBe(true);
            for (const i of [...items, ...(s.needs ?? [])]) expect(KNOWN_ITEMS.has(i), `${s.id}: ${i}`).toBe(true);
        }
    });

    it('has a step for every relic a castle holds, the Jewel of Open included', () => {
        const stepped = new Set(steps.flatMap(s => namesIn(s.done).items));
        for (const r of obtainable) expect(stepped.has(r.id), r.id).toBe(true);
    });

    it('keeps the second castle’s chapters back until it opens, and only those', () => {
        for (const c of walkthrough.chapters) {
            const second = c.steps.some(s => s.locationId && inSecondCastle(s.locationId));
            expect(c.revealWhen, c.id).toEqual(second ? SECOND_CASTLE_OPEN : undefined);
        }
        /* a second-castle step outside those chapters would be named before it opens */
        for (const c of walkthrough.chapters.filter(ch => !ch.revealWhen))
            for (const s of c.steps) expect(inSecondCastle(s.locationId ?? ''), s.id).toBe(false);
    });

    it('SOTN-101: lists the optional chapters after the story, so the next step never points at one first', () => {
        const optional = walkthrough.chapters.map(c => c.optional === true);
        expect(walkthrough.chapters.filter(c => c.optional).map(c => c.id)).toEqual(['first_castle_finds', 'second_castle_finds']);
        expect(optional.lastIndexOf(false)).toBeLessThan(optional.indexOf(true));
        /* the story chapters' relics are the ones the route needs; the rest wait in the finds */
        const storyRelics = walkthrough.chapters
            .filter(c => c.id !== 'first_castle_finds' && !c.revealWhen)
            .flatMap(c => c.steps.flatMap(st => namesIn(st.done).items))
            .filter(id => id.startsWith('relic_'));
        expect(storyRelics).toEqual([
            'relic_cube_of_zoe',
            'relic_soul_of_wolf',
            'relic_jewel_of_open',
            'relic_leap_stone',
            'relic_form_of_mist',
            'relic_soul_of_bat',
            'relic_gravity_boots',
            'relic_echo_of_bat',
        ]);
    });

    it('titles a first-castle chapter by places, never by a boss', () => {
        /* every boss the castle has, as the guide writes them (milestone titles join pairs with &) */
        const bosses = [
            'Dracula', 'Death', 'Slogra', 'Gaibon', 'Doppleganger', 'Hippogryph', 'Minotaur', 'Werewolf',
            'Olrox', 'Scylla', 'Succubus', 'Cerberus', 'Granfaloon', 'Lesser Demon', 'Karasuman',
            'Richter', 'Medusa', 'Creature', 'Akmodan', 'Darkwing', 'Beelzebub', 'Galamoth', 'Trevor',
            'Grant', 'Sypha', 'Shaft',
        ];
        /* a zone named for its lord (Olrox’s Quarters) is a place */
        const places = SOTN_ZONES.map(z => z.name.replace(/'/g, '’'));
        for (const c of walkthrough.chapters.filter(ch => !ch.revealWhen)) {
            const title = places.reduce((t, p) => t.replace(p, ''), c.title);
            for (const b of bosses) expect(title, `${c.id} names ${b}`).not.toContain(b);
        }
    });
});

describe('SOTN-31: every relic and key gear’s Where line starts at its zone, one place', () => {
    it.each([...obtainable, ...SOTN_KEY_GEAR].map(r => [r.id, r] as const))('%s', (_id, r) => {
        const zone = sotnLocationName(r.locationId);
        expect(r.where.startsWith(`${zone}: `) && r.where.length > zone.length + 12, r.where).toBe(true);
        expect(r.where).not.toMatch(/\bor\b|\/|\?|TODO|\b(near|around|somewhere|probably|maybe|possibly)\b/i);
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)('puts each relic the disc places in the zone whose layout holds its orb', () => {
        const fd = fs.openSync(romPath ?? '', 'r');
        try {
            const file = {
                name: 'Castlevania - Symphony of the Night (USA) (Track 1).bin',
                size: fs.fstatSync(fd).size,
                read(offset: number, length: number): Uint8Array {
                    const buf = Buffer.alloc(length);
                    const n = fs.readSync(fd, buf, 0, length, offset);
                    return new Uint8Array(buf.buffer, buf.byteOffset, n);
                },
            };
            const disc = openPsxDisc(file);
            if (!disc) throw new Error('SOTN_ROM is not a PS1 disc');
            const dra = disc.findFile('DRA.BIN');
            if (!dra) throw new Error('no DRA.BIN');
            const zones = parseAllSotnZones(disc, disc.readRange(dra.lba, dra.size));
            const placed = [...zones].flatMap(([zoneId, z]) => z.relics.map(r => [r.relicIndex, zoneId] as const));
            expect(placed.length).toBeGreaterThanOrEqual(20);
            for (const [index, zoneId] of placed) {
                const spec = SOTN_RELICS.find(r => r.relicIndex === index);
                expect(spec?.locationId, spec?.id).toBe(zoneId);
            }
        } finally {
            fs.closeSync(fd);
        }
    });
});

describe('SOTN-32: Ref has what opens what, the second castle, the endings and the Librarian', () => {
    const section = (id: string) => catalogue.reference?.find(r => r.id === id);

    it('lists the gates in the order the castle asks for them', () =>
        expect(section('movement_gates')?.entries.map(e => e.id)).toEqual([
            'gate_blue_doors',
            'gate_high_ledges',
            'gate_clock_statues',
            'gate_stopped_lifts',
            'gate_one_way',
            'gate_breakable',
            'gate_iron_grates',
            'gate_vertical_shafts',
            'gate_dark_rooms',
            'gate_dark_spikes',
            'gate_ferry',
            'gate_deep_water',
            'gate_wall_switch',
            'gate_clock_floor',
            'gate_inverted_castle',
        ]));

    it('names only flags and items the pack knows in its conditions', () => {
        for (const e of guideReference.flatMap(r => r.entries))
            for (const c of [e.done, e.revealWhen]) {
                const { flags, items } = namesIn(c);
                for (const f of flags) expect(KNOWN_FLAGS.has(f), `${e.id}: ${f}`).toBe(true);
                for (const i of [...items, ...(e.needs ?? [])]) expect(KNOWN_ITEMS.has(i), `${e.id}: ${i}`).toBe(true);
            }
    });

    it('has each section, written', () => {
        for (const id of ['movement_gates', 'second_castle', 'endings', 'librarian']) {
            const s = section(id);
            expect(s, id).toBeDefined();
            expect(JSON.stringify(s), id).not.toMatch(/TODO/);
        }
    });

    it('keeps everything past the throne room back until the second castle opens', () => {
        for (const e of [...(section('second_castle')?.entries ?? []), ...(section('endings')?.entries ?? [])])
            expect(e.revealWhen, e.id).toEqual(e.id === 'ending_richter' ? RICHTERS_GAME_REACHED : SECOND_CASTLE_OPEN);
    });

    it('gives the map figure for Maria’s ending from the game’s own room count', () => {
        /* sotn-decomp `boss/rbo6/e_conclude_fight.c`: `g_RoomCount > 1846` picks the ending */
        expect(MARIA_FOLLOWS_ROOMS).toBe(1847);
        expect(roomsToTenthsOfPercent(MARIA_FOLLOWS_ROOMS)).toBe(1960);
        expect(roomsToTenthsOfPercent(MARIA_FOLLOWS_ROOMS - 1)).toBe(1959);
        expect(mariaFollowsFigure).toBe('196.0%');
        const entry = section('endings')?.entries.find(e => e.id === 'ending_maria_follows');
        expect(JSON.stringify(entry)).toContain(mariaFollowsFigure);
    });
});

const UNSET: Record<string, boolean> = {
    isRichter: false,
    invertedCastleUnlocked: false,
    ...Object.fromEntries(Object.keys(SOTN_CASTLE_FLAG).map(f => [f, false])),
    ...Object.fromEntries(SOTN_MILESTONES.map(ms => [ms.flagId, false])),
};
const state = (locationId: string, flags: Record<string, boolean> = {}, inventory: string[] = []): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId,
    position: null,
    inventory,
    counters: {},
    objectives: {},
    flags: { ...UNSET, ...flags },
});
const offered = (s: GameState) =>
    getActiveChips(catalogue, s, { location: sotnLocationName(s.locationId ?? '') }, createEvaluationContext(catalogue, s)).map(c => c.id);

describe('SOTN-33: a chip per chapter, in its zones while the chapter is open', () => {
    it('every story chapter has its chip', () =>
        expect(chapterChips.map(c => c.id)).toEqual(
            walkthrough.chapters.filter(c => !CHAPTERS_WITHOUT_CHIP.has(c.id)).map(c => `sotn_chapter_${c.id}`),
        ));

    it('names only flags and items the pack knows in its conditions', () => {
        for (const c of chapterChips)
            for (const cond of [c.when, c.revealWhen]) {
                const { flags, items } = namesIn(cond);
                for (const f of flags) expect(KNOWN_FLAGS.has(f), `${c.id}: ${f}`).toBe(true);
                for (const i of items) expect(KNOWN_ITEMS.has(i), `${c.id}: ${i}`).toBe(true);
            }
    });

    it.each<[string, string, GameState, boolean]>([
        ['Marble Gallery at the start: not the flight chapter', 'taking_flight', state('marble-gallery'), false],
        ['Marble Gallery at the start: not the rings chapter', 'rings_and_glasses', state('marble-gallery'), false],
        ['the laboratory at the start: not the chapel chapter', 'chapel_and_keep', state('alchemy-laboratory'), false],
        ['the laboratory, Jewel of Open bought', 'chapel_and_keep', state('alchemy-laboratory', { ta_25: true }, ['relic_jewel_of_open']), true],
        ['the Long Library, Form of Mist held', 'taking_flight', state('long-library', {}, ['relic_form_of_mist']), true],
        ['Marble Gallery, Soul of Bat held', 'caverns', state('marble-gallery', {}, ['relic_soul_of_bat']), true],
    ])('%s', (_, chapter, s, shown) => expect(offered(s).includes(`sotn_chapter_${chapter}`)).toBe(shown));

    /* the core drops a chip that names something kept back (`ChipList.push`), so no other zone may be counted on as visited, but the first castle from the second */
    it.each(chapterChips.map(c => [c.id, c] as const))('%s names no other zone than the one the player is in', (_, chip) => {
        const zones = SOTN_ZONES.filter(z => JSON.stringify(chip.when).includes(`{"at":"${z.id}"}`));
        expect(zones.length).toBeGreaterThan(0);
        /* come this far by the story: every chapter before is done */
        const before = walkthrough.chapters.slice(0, walkthrough.chapters.findIndex(c => `sotn_chapter_${c.id}` === chip.id));
        const { flags, items } = namesIn({ all: before.flatMap(c => c.steps.flatMap(step => step.done ?? [])) });
        const dropped = zones.flatMap(zone =>
            SPOILER_LEVELS.flatMap(level => {
                const s = state(zone.id, { ...Object.fromEntries(flags.map(f => [f, true])), invertedCastleUnlocked: zone.inverted }, items);
                const unvisitedAreas = SOTN_ZONES.filter(z => z.id !== zone.id && !(zone.inverted && !z.inverted)).map(z => z.name);
                const unseen = unseenNames({ catalogue, state: s, ctx: createEvaluationContext(catalogue, s), level, isRevealed: () => false, unvisitedAreas });
                return [chip.label, chip.prompt].map(text => text.replaceAll('{location}', zone.name)).flatMap(text => unseen.filter(name => namesMatcher([name])(text)).map(name => `${level}, ${zone.id}: ${name}`));
            }),
        );
        expect(dropped).toEqual([]);
    });

    it('every chip is written and in the catalogue', () => {
        for (const c of chapterChips) {
            expect(`${c.label} ${c.prompt}`, c.id).not.toMatch(/TODO/);
            expect(catalogue.chips?.some(x => x.id === c.id), c.id).toBe(true);
        }
    });

    it.each<[string, GameState, boolean]>([
        ['Olrox’s Quarters, Olrox ahead', state('olroxs-quarters', {}, ['relic_soul_of_bat']), true],
        ['Olrox’s Quarters, the Gold Ring held', state('olroxs-quarters', { ta_1: true }, ['relic_soul_of_bat', 'gear_gold_ring']), false],
        ['elsewhere', state('clock-tower', {}, ['relic_soul_of_bat']), false],
        ['Richter’s game', state('olroxs-quarters', { isRichter: true }, ['relic_soul_of_bat']), false],
    ])('%s', (_, s, shown) => expect(offered(s).includes('sotn_chapter_caverns')).toBe(shown));

    it('a chapter’s chip goes once its last tracked step is done', () => {
        const done = chapterDone('caverns');
        expect(evaluate(done, state('olroxs-quarters', {}, ['gear_gold_ring']), createEvaluationContext(catalogue, state('x')))).toBe('met');
    });

    it('a second-castle chapter’s chip waits for the second castle', () => {
        for (const c of chapterChips) {
            const chapter = walkthrough.chapters.find(ch => `sotn_chapter_${ch.id}` === c.id);
            expect(c.revealWhen, c.id).toEqual(chapter?.revealWhen);
        }
        expect(chapterChips.filter(c => c.revealWhen).length).toBeGreaterThan(0);
    });
});

describe('SOTN-30: the next step waits on a chapter until all of it is done, whatever the order', () => {
    /* everything the castle tracks done, then the named flags and items taken back */
    const allDoneBut = (flags: string[], items: string[]): GameState =>
        state(
            'black-marble-gallery',
            Object.fromEntries(Object.keys(UNSET).map(f => [f, !flags.includes(f)])),
            [...KNOWN_ITEMS].filter(i => !items.includes(i)),
        );
    const next = (s: GameState) => findNextStep(catalogue.walkthrough ?? { chapters: [] }, s, createEvaluationContext(catalogue, s));
    const VLAD = ['relic_heart_of_vlad', 'relic_tooth_of_vlad', 'relic_rib_of_vlad', 'relic_ring_of_vlad', 'relic_eye_of_vlad'];

    it.each<[string, GameState, string, string]>([
        ['Scylla beaten before the Gold Ring', allDoneBut(['cenOpen', 'rcenOpen', 'ta_9', 'ta_28'], ['gear_gold_ring']), 'caverns', 'gold_ring'],
        ['the Eye of Vlad first, the other four still out', allDoneBut(['rcenOpen', 'ta_28'], VLAD.slice(0, 4)), 'second_castle_relics', 'ring_of_vlad'],
        ['SOTN-101: the Demon Card early, an optional relic still out: the story goes on', allDoneBut(['rcenOpen', 'ta_28'], ['relic_fire_of_bat']), 'last_chamber', 'second_clock_room'],
        ['SOTN-101: the story done, an optional relic still out', allDoneBut([], ['relic_fire_of_bat']), 'first_castle_finds', 'get_fire_of_bat'],
        ['SOTN-101: the story done, an optional boss of the second castle still up', allDoneBut(['ta_21'], []), 'second_castle_finds', 'galamoth'],
        ['all five relics held', allDoneBut(['rcenOpen', 'ta_28'], []), 'last_chamber', 'second_clock_room'],
    ])('%s', (_, s, chapter, stepId) => {
        const n = next(s);
        expect(n?.chapter.id).toBe(chapter);
        expect(n?.step.id).toBe(stepId);
    });

    /* the app names whatever is listed before Next: a chapter passed over there would tell all its finds */
    it('SOTN-101: with no optional find made, no story step coming up next tells one', () => {
        const guide = catalogue.walkthrough ?? { chapters: [] };
        const optional = guide.chapters.filter(c => c.optional).flatMap(c => c.steps);
        const flags: Record<string, boolean> = { ...UNSET };
        const inventory: string[] = [];
        let seen = 0;
        for (const step of guide.chapters.filter(c => !c.optional).flatMap(c => c.steps)) {
            const s = state(step.locationId ?? '', flags, inventory);
            if (next(s)?.step.id === step.id) {
                const reach = walkthroughReach(guide, s, createEvaluationContext(catalogue, s));
                expect(optional.filter(o => reach.step(o.id) === 'met').map(o => o.id), step.id).toEqual([]);
                seen++;
            }
            const { flags: set, items } = namesIn(step.done);
            for (const f of set) flags[f] = true;
            inventory.push(...items);
        }
        expect(optional.length).toBeGreaterThan(15);
        expect(seen).toBeGreaterThan(30);
    });

    it('SOTN-03: with the second castle just open, every step after Next is a "?" at the default level, and each shows as it comes', () => {
        const chapters = catalogue.walkthrough?.chapters ?? [];
        const second = chapters.filter(c => c.revealWhen).flatMap(c => c.steps);
        const story = chapters.filter(c => c.revealWhen && !c.optional).flatMap(c => c.steps);
        const flags: Record<string, boolean> = { invertedCastleUnlocked: true };
        const inventory: string[] = [];
        for (const step of chapters.filter(c => !c.revealWhen).flatMap(c => c.steps)) {
            const { flags: set, items } = namesIn(step.done);
            for (const f of set) flags[f] = true;
            inventory.push(...items);
        }
        const shown = () => {
            const s = state('reverse-keep', flags, inventory);
            /* a flag of a fight not begun reads false, never unread */
            for (const step of second) for (const f of [...namesIn(step.done).flags, ...namesIn(step.revealWhen).flags]) s.flags[f] ??= false;
            const ctx = createEvaluationContext(catalogue, s);
            const reach = walkthroughReach({ chapters }, s, ctx);
            return second
                .filter(
                    st =>
                        spoilerView(DEFAULT_SPOILER_LEVEL, {
                            found: reach.step(st.id),
                            safe: st.revealWhen ? evaluate(st.revealWhen, s, ctx) : undefined,
                            kind: 'title',
                        }) === 'shown',
                )
                .map(st => st.id);
        };
        expect(second.length).toBeGreaterThan(12);
        const reached: string[] = [];
        for (const step of story) {
            reached.push(step.id);
            /* the tally is done with the last of its chapter, so Next goes past it */
            if (step.id !== 'all_five_relics') expect(shown(), step.id).toEqual(reached);
            const { flags: set, items } = namesIn(step.done);
            for (const f of set) flags[f] = true;
            inventory.push(...items);
        }
    });

    /*
     * The Next card, the AI's facts and its question all say the next step's title at the default level, its
     * own reveal met or not: a place still ahead is what they are for, a secret isn't.
     */
    it('SOTN-03: names nobody a scene still hides, and nothing of the second castle, as each step comes up next', () => {
        const wordOf = (label: string) => label.replace(/^The (second )?/, '');
        const secrets: ReadonlyArray<readonly [string, Condition | undefined]> = [
            /* Death (12) is no secret: the game's own manual names him, and his first scene is the castle's first */
            ...SOTN_BOSSES.filter(b => b.eventIndex !== 12 && (b.unmaskedBy || inSecondCastle(b.zoneId))).map(
                b => [b.eventIndex === 18 ? 'second Doppleganger' : wordOf(b.label), fightNamedWhen(b.eventIndex)] as const,
            ),
            ...SOTN_ZONES.filter(z => z.inverted).map(z => [z.name, SECOND_CASTLE_OPEN] as const),
            ...['Reverse', 'Inverted', 'Vlad'].map(w => [w, SECOND_CASTLE_OPEN] as const),
            ['Shaft', SOTN_PERSON_MET.shaft],
            /* out of sight until his fight begins (SOTN-64) */
            ['Dracula', { flag: SOTN_LAST_ARENA.begunFlag }],
        ];
        const flags: Record<string, boolean> = {
            [SOTN_LAST_ARENA.begunFlag]: false,
            ...Object.fromEntries(Object.keys(SOTN_NAME_CARD_FLAG).map(z => [zoneSeenFlag(z), false])),
            ...Object.fromEntries(SOTN_BOSSES.flatMap(b => (b.unmaskedBy ? [[b.unmaskedBy, false]] : []))),
        };
        const inventory: string[] = [];
        const told: string[] = [];
        const passed: string[] = [];
        let seen = 0;
        /* an optional chapter comes up once the story has no step left (SOTN-101) */
        const chapters = catalogue.walkthrough?.chapters ?? [];
        for (const step of [...chapters.filter(c => !c.optional), ...chapters.filter(c => c.optional)].flatMap(c => c.steps)) {
            const before = state(step.locationId ?? '', flags, inventory);
            /* a closing step is done with the last of its chapter, so it never comes up, and needs no pin (SOTN-123) */
            if (step.done && evaluate(step.done, before) === 'met') {
                passed.push(step.id);
                continue;
            }
            expect(next(before)?.step.id).toBe(step.id);
            seen++;
            for (const [word, reveal] of secrets) {
                if (!reveal) throw new Error(`${word} has no reveal`);
                if (step.title.includes(word) && evaluate(reveal, before) !== 'met') told.push(`${step.title}: ${word}`);
            }
            /* done the step's own way, the first: a later record that also counts isn't there yet */
            const { flags: set, items } = namesIn(step.done && 'any' in step.done ? step.done.any[0] : step.done);
            for (const f of set) flags[f] = true;
            inventory.push(...items);
            /* the fight in the Keep opens the second castle */
            if (step.pinId === findBossPinId(14)) flags.invertedCastleUnlocked = true;
        }
        expect(told).toEqual([]);
        expect(passed).toEqual(['all_five_relics', 'every_first_castle_find', 'every_second_castle_find']);
        expect(seen).toBeGreaterThan(40);
    });
});

describe('SOTN-83: what the castle’s obstacles ask for', () => {
    const gates = guideReference.find(r => r.id === 'movement_gates')?.entries ?? [];
    const gate = (id: string) => {
        const e = gates.find(g => g.id === id);
        if (!e) throw new Error(`no ${id}`);
        return e;
    };

    it('every obstacle says what gets past it: the items, all of them, or in words', () =>
        expect(gates.filter(e => !e.needs?.length && !e.needsText).map(e => e.id)).toEqual([]));

    it.each<[string, string[]]>([
        ['gate_high_ledges', ['relic_leap_stone']],
        ['gate_dark_rooms', ['relic_soul_of_bat', 'relic_echo_of_bat']],
        ['gate_dark_spikes', ['gear_spike_breaker', 'relic_form_of_mist']],
        ['gate_wall_switch', ['relic_demon_card']],
    ])('%s takes %j', (id, needs) => expect(gate(id).needs).toEqual(needs));

    /* `needs` shows a relic as the spoiler setting allows; the Jewel is bought, so its shop names it */
    it('SOTN-02: no line shown from the start names a relic or a familiar', () => {
        const names = [...SOTN_RELICS.filter(r => r.id !== 'relic_jewel_of_open').map(r => r.label), 'faerie', 'demon familiar', 'familiar'];
        const shown = gates.filter(e => !e.revealWhen).flatMap(e => [e.title, e.summary ?? '', e.needsText ?? '', ...(e.notes ?? [])]);
        expect(shown.filter(t => names.some(n => t.toLowerCase().includes(n.toLowerCase())))).toEqual([]);
    });

    it('the dark room is not open with the sonar alone', () => {
        const met = (inventory: string[]) => {
            const s = state('catacombs', {}, inventory);
            const { done } = gate('gate_dark_rooms');
            return done && evaluate(done, s, createEvaluationContext(catalogue, s));
        };
        expect(met(['relic_echo_of_bat'])).toBe('unmet');
        expect(met(['relic_echo_of_bat', 'relic_soul_of_bat'])).toBe('met');
        expect(met(['gear_spike_breaker'])).toBe('met');
    });
});

describe('the spike corridor gate', () => {
    it.each<[string, Record<string, boolean>, string[], boolean]>([
        ['the Silver Ring held', {}, ['gear_silver_ring'], true],
        ['the ring sold after the centre opened', { cenOpen: true }, [], true],
        ['neither', {}, [], false],
    ])('%s', (_, flags, inventory, done) => {
        const gate = guideReference.flatMap(r => r.entries).find(e => e.id === 'gate_dark_spikes');
        const s = state('royal-chapel', flags, inventory);
        expect(gate?.done && evaluate(gate.done, s, createEvaluationContext(catalogue, s))).toBe(done ? 'met' : 'unmet');
    });
});
