import { Bytes, type LocationMeta } from '@gameslate/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';
import { buildRe2Part, openRe2Discs, type Re2Discs } from './assets.js';
import { DISCS, fileAt } from './discs.fixtures.js';
import type { Re2Sign, Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2KnownIn } from './pins.js';
import { RE2_PLACE_IDS } from './places.js';
import { RE2_ROOM_HEADER_BYTES, RE2_STEP_BYTES, re2FoundIn, re2MayBe, re2ScriptParts, re2ScriptsIn, re2SetsIn, type Re2When } from './scripts.js';
import { re2StepPin } from './steps.js';

/* The steps against what the discs' own scripts do with the marks they end on: the script is the authority, never the pack. */

const STEPS = RE2_CHAPTERS.flatMap(c => c.steps);
const STORIES: readonly Re2StoryId[] = ['leon-a', 'claire-a', 'leon-b', 'claire-b'];
const BANKS = { pickups: 8, latePickups: 34, story: 4, scenes: 3 } as const;
/* each room's script begins with a row for testing the game with: all of it asks for this mark, which nothing sets */
const TESTERS = { bank: 4, mark: 254 } as const;

interface MarkChange {
    readonly room: string;
    readonly bank: number;
    readonly mark: number;
    readonly value: number;
    /** What is taken with it, where it is a thing's. */
    readonly item: number | undefined;
    readonly stories: readonly Re2StoryId[];
}

const isTesters = (when: readonly Re2When[]): boolean => when.some(w => !w.isOther && w.tests.some(t => t?.bank === TESTERS.bank && t.mark === TESTERS.mark && t.value === 1));

function changesOn(disc: PsxDisc): MarkChange[] {
    const character = RE2_BUILDS.find(b => b.id === disc.buildId)?.character;
    if (!character) throw new Error('not a disc of the game');
    const own = STORIES.filter(s => s.startsWith(character));
    const storiesOf = (when: readonly Re2When[]) => own.filter(s => re2MayBe(when, re2KnownIn(character, s.endsWith('b') ? 'b' : 'a')));
    return disc.listDir(character === 'leon' ? 'PL0/RDT' : 'PL1/RDT').flatMap(({ name, lba, size }) => {
        const room = /^ROOM([1-7][0-9A-F]{2})/i.exec(name)?.[1]?.toLowerCase();
        if (room === undefined) return [];
        const header = new Bytes(disc.readRange(lba, RE2_ROOM_HEADER_BYTES));
        const parts = re2ScriptParts(header, size).map(({ from, to }) => new Bytes(disc.readRange(lba, to - from, from)));
        const taken = re2FoundIn(parts).flatMap(f => (f.kind === 'thing' ? [{ bank: Number(room[0]) >= 5 ? BANKS.latePickups : BANKS.pickups, mark: f.mark, value: 1, item: f.item, when: f.when }] : []));
        return [...taken, ...re2SetsIn(parts).map(set => ({ ...set, item: undefined }))].filter(c => !isTesters(c.when)).map(({ bank, mark, value, item, when }) => ({ room, bank, mark, value, item, stories: storiesOf(when) }));
    });
}

/** A step of a script that makes a spot of the room a thing to take, or with nothing in it but noughts makes it nothing. */
const REMAKES = { step: 0x46, spot: 1, item: 4 } as const;
const TEST = 0x21;
const SET = 0x22;
/** What the light of the room with the culture machine is kept by, and the disk that lies there. */
const LIGHT = { bank: 4, mark: 100 } as const;
const MO_DISK = 96;

/** Every remaking of a spot in a room's scripts: what of, and whether the step before it asks for the light to be off, or puts it on. */
function remakesIn(disc: PsxDisc, name: string): { readonly spot: number; readonly item: number; readonly lightBefore: 'asked for off' | 'put on' | undefined }[] {
    const file = ['PL0/RDT', 'PL1/RDT'].flatMap(folder => disc.listDir(folder)).find(f => f.name.startsWith(name));
    if (!file) throw new Error(`no ${name}`);
    const parts = re2ScriptParts(new Bytes(disc.readRange(file.lba, RE2_ROOM_HEADER_BYTES)), file.size).map(({ from, to }) => new Bytes(disc.readRange(file.lba, to - from, from)));
    return parts.flatMap(part =>
        re2ScriptsIn(part).flatMap(({ from, end }) => {
            const remakes: ReturnType<typeof remakesIn> = [];
            let lightBefore: ReturnType<typeof remakesIn>[number]['lightBefore'];
            for (let at = from; at < end; at += RE2_STEP_BYTES[part.readUInt8(at)] ?? NaN) {
                const kind = part.readUInt8(at);
                if ((kind === TEST || kind === SET) && part.readUInt8(at + 1) === LIGHT.bank && part.readUInt8(at + 2) === LIGHT.mark) {
                    const value = part.readUInt8(at + 3);
                    lightBefore = kind === SET && value === 1 ? 'put on' : kind === TEST && value === 0 ? 'asked for off' : undefined;
                }
                if (kind === REMAKES.step) remakes.push({ spot: part.readUInt8(at + REMAKES.spot), item: part.readUInt8(at + REMAKES.item), lightBefore });
            }
            return remakes;
        }),
    );
}

type Step = (typeof STEPS)[number];
/** Set by the program, as it takes the card at the computer (the routine at 0x80038310 on the first disc): no script does. */
const BY_THE_PROGRAM: readonly string[] = ['step_computer'];
/** Where the scripts would set a step's mark outside its room, or in a story that hasn't the step: each with why the step is right. */
interface Beyond {
    readonly stories?: readonly Re2StoryId[];
    readonly rooms?: readonly string[];
    readonly why: string;
}
const A: readonly Re2StoryId[] = ['leon-a', 'claire-a'];
const B: readonly Re2StoryId[] = ['leon-b', 'claire-b'];
const EXPLAINED: Readonly<Record<string, Beyond>> = {
    step_cabin_key: { stories: A, why: 'only the second story comes in through the hut: the first comes to the yard behind it from the roof' },
    step_officer: { stories: B, why: 'the test for the story is round the step that starts the scene, not in the scene' },
    step_medal_b: { stories: ['leon-b'], why: 'what the medal leads to opens nothing he needs' },
    step_spade_key: { stories: ['leon-b'], why: 'it opens nothing he needs' },
    step_crank_a: { stories: ['claire-a'], why: 'hers has a step of its own, for the other crank in the kennel' },
    step_crank_ca: { stories: ['leon-a', 'claire-b'], rooms: ['21a'], why: 'his has a step of its own; and it ends on the kennel’s crank too, the one of her second story' },
    step_wolf_medal: { stories: ['claire-a'], rooms: ['40c'], why: 'the one who falls down there can find another; her first story has a step for that' },
    step_crank_cb: { stories: ['claire-a'], why: 'she has the crank of the file room by then' },
    step_crank_lb: { stories: ['leon-a'], why: 'the way there is walled off in his first story' },
    step_manhole: { stories: ['claire-a', 'claire-b'], why: 'hers stands open, and the mark is only set behind her as she has been through' },
    step_club_key: { rooms: ['30b', '307'], why: 'the key found in this room is marked as had when it is handed over, back at the start' },
    step_dump: { stories: ['claire-b'], why: 'the test for the story is round the step that starts the scene, not in the scene: hers has a step of its own' },
    step_wolf_medal_ca: { stories: ['claire-b'], rooms: ['40c'], why: 'it can be found before, by the one who falls down there; her second story has one in the tunnel, and a step for that' },
    step_down_key: { stories: B, why: 'the room outside unlocks the panel by itself in the second story' },
    step_up_key: { stories: A, why: 'the lift to the monitor room is there in the second story only' },
    step_shaft_power: { stories: A, why: 'the first story comes in above the shaft' },
    step_lab_power: { rooms: ['611'], why: 'the same place, as the story changes it' },
    step_vaccine: { stories: ['claire-b'], why: 'its two halves are in the first story only' },
    step_exit_door: { stories: B, why: 'the disk is in the first story only' },
    step_master_key_l: { stories: ['leon-a'], why: 'the key to that room is in the second story only' },
    step_master_key_c: { stories: ['claire-a'], why: 'the scene that leaves it there is in the second story only' },
    step_down_to_train: { stories: A, why: 'it wants the Master Key' },
    step_platform_key: { stories: A, why: 'only the second story comes to the train on foot' },
    step_joint_plugs: { stories: A, why: 'only the second story comes to the train on foot' },
    step_train_power: { stories: A, why: 'only the second story comes to the train on foot' },
    step_train_gate: { stories: A, why: 'only the second story comes to the train on foot' },
    step_train_start: { stories: A, why: 'only the second story comes to the train on foot' },
    step_security_room: { stories: [...A, 'claire-b'], why: 'the first story passes through as the lift arrives, and she has no need to' },
};

const signsOf = (step: Step): Re2Sign[] => [...step.done, ...(step.orDone ?? [])];

describe.runIf(DISCS.length > 1)("Resident Evil 2: the walkthrough, against the discs' own scripts", () => {
    let changes: MarkChange[] = [];
    let opened: Re2Discs;
    const checked = new Set<string>();
    beforeAll(() => {
        const discs = DISCS.flatMap(at => openPsxDisc(fileAt(at)) ?? []);
        changes = discs.flatMap(changesOn);
        const both = openRe2Discs(discs);
        if (!both) throw new Error('no discs');
        opened = both;
    });
    const setters = (sign: Re2Sign, value = 1): MarkChange[] => (sign.kind === 'been' ? [] : changes.filter(c => c.bank === BANKS[sign.kind] && c.mark === sign.mark && c.value === value));

    /** The rows of a sign that are the step's: the same mark of another thing in another room is another thing's. */
    const rowsOf = (step: Step, sign: Re2Sign): MarkChange[] => {
        const rows = setters(sign);
        const items = new Set(rows.filter(r => (r.room === step.room || EXPLAINED[step.id]?.rooms?.includes(r.room)) && r.stories.some(s => step.stories.includes(s))).map(r => r.item));
        return rows.filter(r => items.has(r.item));
    };
    const canEnd = (step: Step, story: Re2StoryId): boolean => {
        const rooms = [step.room, ...(EXPLAINED[step.id]?.rooms ?? [])];
        const isSet = (sign: Re2Sign): boolean => sign.kind === 'been' || rowsOf(step, sign).some(r => rooms.includes(r.room) && r.stories.includes(story));
        return (step.done.length > 0 && step.done.every(isSet)) || (step.orDone ?? []).some(isSet);
    };
    const tracked = STEPS.filter(s => s.untracked === undefined && !BY_THE_PROGRAM.includes(s.id));

    it('RE2-20: each step can end in every story that has it', () => {
        expect(tracked.flatMap(step => step.stories.filter(s => !canEnd(step, s)).map(s => `${step.id} in ${s}`))).toEqual([]);
        expect(BY_THE_PROGRAM.flatMap(id => STEPS.filter(s => s.id === id).flatMap(signsOf).flatMap(s => setters(s)))).toEqual([]);
    });

    it('RE2-20: nothing else sets the mark a step ends on, in another room or in a story without the step', () => {
        const rooms = tracked.flatMap(step => {
            const others = signsOf(step).flatMap(sign => rowsOf(step, sign)).filter(r => r.room !== step.room && r.stories.some(s => step.stories.includes(s)));
            return [...new Set(others.map(r => r.room))].filter(r => !EXPLAINED[step.id]?.rooms?.includes(r)).map(r => `${step.id} in ${r}`);
        });
        expect(rooms).toEqual([]);
        const stories = tracked.flatMap(step => STORIES.filter(s => {
            const marks = JSON.stringify(signsOf(step));
            const isTold = tracked.some(t => t.stories.includes(s) && t.room === step.room && JSON.stringify(signsOf(t)) === marks);
            return !isTold && !signsOf(step).every(sign => sign.kind === 'been') && canEnd(step, s);
        }).map(s => `${step.id} in ${s}`));
        expect(stories.sort()).toEqual(Object.entries(EXPLAINED).flatMap(([id, { stories: told = [] }]) => told.map(s => `${id} in ${s}`)).sort());
    });

    it('RE2-20: whatever a locked door needs is had before a step sends the player through it', () => {
        const early = opened.stories.flatMap(({ character, rooms }) =>
            STORIES.filter(s => s.startsWith(character)).flatMap(story => {
                const own = STEPS.filter(s => s.stories.includes(story));
                const gotAt = (item: number): number => own.findIndex(step => signsOf(step).some(sign => rowsOf(step, sign).some(r => r.item === item)));
                return rooms.flatMap(({ found }) => found).flatMap(door => {
                    if (door.kind !== 'door' || !re2MayBe(door.when, re2KnownIn(character, story.endsWith('b') ? 'b' : 'a')) || gotAt(door.key) < 0) return [];
                    const to = `${door.to.stage + 1}${door.to.room.toString(16).padStart(2, '0')}`;
                    checked.add(`${story} ${door.key}`);
                    return own.filter((step, i) => step.room === to && i <= gotAt(door.key)).map(step => `${step.id} in ${story}`);
                });
            }),
        );
        expect(early).toEqual([]);
        expect(checked.size).toBeGreaterThan(STORIES.length);
    });

    it('RE2-20: no script ever takes such a mark back', () => {
        expect(STEPS.flatMap(step => signsOf(step).flatMap(sign => setters(sign, 0).map(r => `${step.id} in ${r.room}`)))).toEqual([]);
    });

    it('RE2-42: the MO Disk can’t be taken while its room is dark, and can once the light is on', () => {
        const step = STEPS.find(s => s.id === 'step_mo_disk');
        expect(step?.text).toContain('Turn on the light');
        for (const at of DISCS) {
            const disc = openPsxDisc(fileAt(at));
            if (!disc) throw new Error('not a disc');
            const remakes = remakesIn(disc, `ROOM${step?.room}`);
            const given = remakes.filter(r => r.item === MO_DISK);
            expect(given.map(r => r.lightBefore)).toEqual(given.map(() => 'put on'));
            expect(given.length).toBeGreaterThan(0);
            /* the same spot is made nothing where the light is off as the room is come into */
            expect(remakes.filter(r => r.spot === given[0]?.spot && r.item === 0).map(r => r.lightBefore)).toEqual(['asked for off']);
        }
    });

    it('RE2-22: every step has its mark on a floor of the place it names, in every story, on the page the game has its room on', () => {
        const places = new Map(RE2_PLACE_IDS.map(id => [id, buildRe2Part(id, opened).flatMap(o => (o.kind === 'location' ? [o.location] : []))[0]]));
        const pinsIn = (place: LocationMeta | undefined) => place?.map?.layers.flatMap(l => l.landmarks) ?? [];
        const missing = STEPS.flatMap(step =>
            step.stories.filter(s => !pinsIn(places.get(step.area)).some(p => p.goal?.pinId === re2StepPin(step) && p.goal.always !== true && JSON.stringify(p.hiddenWhen).includes(`"${s}"`))).map(s => `${step.id} in ${s}`),
        );
        expect(missing).toEqual([]);
        const strays = [...places].flatMap(([id, place]) => pinsIn(place).filter(p => p.goal && p.goal.locationId !== id).map(p => `${p.id} is in ${id}`));
        expect(strays).toEqual([]);
    });
});
