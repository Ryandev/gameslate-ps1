import { ActorNotesFileSchema, createEvaluationContext, evaluate, guardNotNull, resolveNamedConditions, type ActorFacts, type Catalogue, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import {
    SOTN_ADDR_API_EQUIP_DEFS,
    SOTN_ADDR_GAME_STATE,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_LOAD_ADDR,
    SOTN_ENEMY_LIST_ENTRIES,
    SOTN_STATE_ENDING,
    SOTN_STATE_GAME_OVER,
    SOTN_STATE_NOW_LOADING,
    SOTN_STATE_TITLE,
    SOTN_STATE_VIDEO,
    SOTN_US_BUILD,
} from './castlevania-sotn/addresses.js';
import { enemyListEntered } from './castlevania-sotn/enemies.js';
import { ADDR as CC_ADDR, OVERLAY as CC_OVERLAY, SUBMODE as CC_SUBMODE } from './chrono-cross/addresses.js';
import { CC_US_CD1_BUILD } from './chrono-cross/assets.js';
import { seedActiveFieldConsole } from './chrono-cross/field.fixtures.js';
import { CT_DISC_OFFSETS, CT_OVERLAY, CT_RAM, CT_RESIDENT_SIG_WORD0, CT_RESIDENT_SIG_WORD1, CT_US_BUILD } from './chrono-trigger/addresses.js';
import { ctEnemyNotes } from './chrono-trigger/enemies.js';
import { consolePsx } from './fake-psx.js';
import { FFIV_BUILD } from './final-fantasy-iv/addresses.js';
import { FFT_ADDR_OPEN_DEPTH, FFT_ADDR_OPEN_HANDLERS, FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_OPEN_MAGIC, FFT_US_BUILD } from './final-fantasy-tactics/addresses.js';
import { seedFftBattleConsole } from './final-fantasy-tactics/source.fixtures.js';
import { FF8_BUILDS, FF8_RAM } from './final-fantasy-viii/addresses.js';
import { seedFf8Console } from './final-fantasy-viii/console.fixtures.js';
import { ff8FoeBook } from './final-fantasy-viii/foe-notes.js';
import { FF9_BUILDS, FF9_PROGRAM } from './final-fantasy-ix/addresses.js';
import { seedFf9Console } from './final-fantasy-ix/console.fixtures.js';
import { ff9FoeNotes } from './final-fantasy-ix/foe-notes.js';
import { FF7_RAM, FF7_SAVE } from './final-fantasy-vii/addresses.js';
import { seedFf7Console } from './final-fantasy-vii/console.fixtures.js';
import { madeEnemy } from './final-fantasy-vii/enemies.fixtures.js';
import { ff7EnemyNotes } from './final-fantasy-vii/enemies.js';
import { FF7_ENEMY_PLACES } from './final-fantasy-vii/enemy-places.js';
import { LOM_ADDR_GAME_STATE, LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_TITLE, LOM_US_BUILD } from './legend-of-mana/addresses.js';
import { seedReadyHero } from './legend-of-mana/source.fixtures.js';
import plugin from './live.js';
import { MGS_BUILDS, MGS_RAM } from './metal-gear-solid/addresses.js';
import { seedMgsConsole } from './metal-gear-solid/console.fixtures.js';
import { RE2_BUILDS } from './resident-evil-2/addresses.js';
import { seedRe2Console } from './resident-evil-2/console.fixtures.js';
import { RE1_BUILD, RE1_RAM, RE1_TITLE_STEPS } from './resident-evil-1/addresses.js';
import { seedRe1Console } from './resident-evil-1/console.fixtures.js';
import { BOF4_MODE } from './breath-of-fire-iv/addresses.js';
import { BOF4_BOSSES, bof4FoeNotes } from './breath-of-fire-iv/foe-notes.js';
import { seedBof4Console } from './breath-of-fire-iv/console.fixtures.js';
import { SUIKODEN_RAM } from './suikoden/addresses.js';
import { seedSuikodenConsole } from './suikoden/console.fixtures.js';
import { SUIKODEN2_MODE } from './suikoden-ii/addresses.js';
import { seedSuikoden2Console } from './suikoden-ii/console.fixtures.js';
import { SH_BUILDS, SH_GAME_STATE, SH_SYS_STATE } from './silent-hill/addresses.js';
import { seedShConsole } from './silent-hill/console.fixtures.js';
import { SPYRO2_DOING } from './spyro-2/addresses.js';
import { seedSpyro2Console } from './spyro-2/console.fixtures.js';
import { SR_RAM, SR_TRACKER } from './soul-reaver/addresses.js';
import { seedSrConsole } from './soul-reaver/console.fixtures.js';
import { SPYRO1_DOING } from './spyro-the-dragon/addresses.js';
import { seedSpyro1Console } from './spyro-the-dragon/console.fixtures.js';
import { spyro1FoeFacts } from './spyro-the-dragon/foe-notes.js';
import { MADE_HELD } from './spyro-the-dragon/foes.fixtures.js';
import { VS_ADDR, VS_SLOT0, VS_US_BUILD } from './vagrant-story/addresses.js';
import { seedWineCellarConsole } from './vagrant-story/source.fixtures.js';
import { XG_RAM, XG_TITLE_FIELD_ID, XG_US_CD1_BUILD } from './xenogears/addresses.js';
import { seedXgFieldConsole } from './xenogears/source.fixtures.js';

/*
 * On a title or loading screen a source reads no save, so a condition on one is `unknown`. The core draws an
 * enemy whose `seenWhen` or `namedWhen` is unknown by name, at every spoiler level: Chrono Trigger and Castlevania named every
 * boss there (2026-12-29). So nothing a pack gates may be open on such a screen that a new game keeps shut.
 */
type Psx = ReturnType<typeof consolePsx>;
const change = (psx: Psx, write: (psx: Psx) => void): Psx => {
    write(psx);
    return psx;
};

function sotnAt(gameState: number): Psx {
    return change(consolePsx(SOTN_US_BUILD), psx => {
        psx.writeU32(SOTN_ADDR_API_EQUIP_DEFS, SOTN_DRA_LOAD_ADDR + SOTN_DRA_EQUIP_DEFS_OFF);
        psx.writeU32(SOTN_ADDR_GAME_STATE, gameState);
    });
}

type Screen = readonly [string, GameState['phase'], () => Psx];
/** Each game's screens with no save behind them: the phase each is read as, and the console that shows it. */
const SCREENS: Readonly<Record<string, readonly Screen[]>> = {
    'chrono-cross': [
        ['boot', 'loading', () => consolePsx(CC_US_CD1_BUILD)],
        ['title', 'title', () => change(seedActiveFieldConsole(), psx => {
            psx.writeU32(CC_ADDR.OVERLAY_TAG, CC_OVERLAY.TITLE);
            psx.write(CC_ADDR.SCREEN_SUBMODE, 1, CC_SUBMODE.TITLE);
        })],
    ],
    'vagrant-story': [
        ['boot', 'loading', () => consolePsx(VS_US_BUILD)],
        ['title', 'title', () => change(seedWineCellarConsole(), psx => psx.writeU32(VS_ADDR.SLOT0_SIGNATURE, VS_SLOT0.TITLE_PRG))],
    ],
    'legend-of-mana': [
        ['boot', 'loading', () => consolePsx(LOM_US_BUILD)],
        ['title', 'title', () => change(consolePsx(LOM_US_BUILD), psx => {
            seedReadyHero(psx);
            psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_TITLE);
            psx.write(LOM_ADDR_GAME_STATE, 4, 8);
        })],
    ],
    'castlevania-sotn': [
        ['boot', 'title', () => consolePsx(SOTN_US_BUILD)],
        ['title', 'title', () => sotnAt(SOTN_STATE_TITLE)],
        ['a save loading', 'loading', () => sotnAt(SOTN_STATE_NOW_LOADING)],
        ['the opening movie', 'cutscene', () => sotnAt(SOTN_STATE_VIDEO)],
        ['the game over screen', 'cutscene', () => sotnAt(SOTN_STATE_GAME_OVER)],
        ['the ending', 'cutscene', () => sotnAt(SOTN_STATE_ENDING)],
    ],
    'final-fantasy-tactics': [
        ['boot', 'loading', () => consolePsx(FFT_US_BUILD)],
        ['title', 'title', () => change(seedFftBattleConsole(), psx => {
            psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_OPEN_MAGIC);
            psx.writeU32(FFT_ADDR_OPEN_DEPTH, 1);
            psx.writeU32(FFT_ADDR_OPEN_HANDLERS, 2);
        })],
    ],
    'chrono-trigger': [
        ['boot', 'loading', () => consolePsx(CT_US_BUILD)],
        ['title', 'title', () => change(consolePsx(CT_US_BUILD), psx => {
            psx.writeU32(CT_RAM.residentSig0, CT_RESIDENT_SIG_WORD0);
            psx.writeU32(CT_RAM.residentSig1, CT_RESIDENT_SIG_WORD1);
            psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MC_READ);
        })],
    ],
    xenogears: [
        ['boot', 'loading', () => consolePsx(XG_US_CD1_BUILD)],
        ['title', 'title', () => change(seedXgFieldConsole(), psx => psx.writeU32(XG_RAM.fieldMapNumber, XG_TITLE_FIELD_ID))],
        ['a room loading', 'loading', () => change(seedXgFieldConsole(), psx => psx.write(XG_RAM.fieldTransitionDone, 1, 0))],
    ],
    'final-fantasy-vii': [
        ['title', 'title', () => change(seedFf7Console(), psx => psx.write(FF7_RAM.save + FF7_SAVE.disc, 1, 0))],
        ['a save loading', 'loading', () => seedFf7Console(0)],
    ],
    'final-fantasy-viii': FF8_BUILDS.map((build): Screen => [`boot, disc ${build.disc}`, 'title', () => { const psx = seedFf8Console(); psx.write(FF8_RAM.field, 2, 0); return psx; }]),
    'final-fantasy-ix': [
        ...FF9_BUILDS.map((build): Screen => [`boot, disc ${build.disc}`, 'title', () => consolePsx(build.id)]),
        ['title', 'title', () => seedFf9Console(FF9_PROGRAM.title)],
    ],
    'silent-hill': [
        ['boot', 'title', () => consolePsx(SH_BUILDS[0]?.id ?? '')],
        ['title', 'title', () => seedShConsole(SH_GAME_STATE.title)],
        ['a save loading', 'loading', () => seedShConsole(SH_GAME_STATE.loading, SH_SYS_STATE.play, SH_GAME_STATE.loadMenu)],
    ],
    'metal-gear-solid': [
        ...MGS_BUILDS.map((build, disc): Screen => [`boot, disc ${disc + 1}`, 'title', () => consolePsx(build.id)]),
        ['title', 'title', () => seedMgsConsole('title')],
        ['a save loading', 'title', () => change(seedMgsConsole('title'), psx => psx.writeU32(MGS_RAM.loading, 1))],
    ],
    'breath-of-fire-iv': [['title', 'title', () => seedBof4Console(BOF4_MODE.title)]],
    suikoden: [['title', 'title', () => change(seedSuikodenConsole(), psx => psx.writeU32(SUIKODEN_RAM.running, 0x800c98ec))]],
    'spyro-2': [['title', 'title', () => seedSpyro2Console(SPYRO2_DOING.title)]],
    'spyro-the-dragon': [['title', 'title', () => seedSpyro1Console(SPYRO1_DOING.title)]],
    'suikoden-ii': [['title', 'title', () => seedSuikoden2Console(SUIKODEN2_MODE.title)]],
    'final-fantasy-iv': [['title', 'title', () => consolePsx(FFIV_BUILD)]],
    'soul-reaver': [['title', 'title', () => change(seedSrConsole(), psx => psx.writeU32(SR_RAM.tracker + SR_TRACKER.player, 0))]],
    'resident-evil-2': RE2_BUILDS.flatMap((build, disc): readonly Screen[] => [
        [`boot, disc ${disc + 1}`, 'title', () => consolePsx(build.id)],
        [`title, disc ${disc + 1}`, 'title', () => {
            const psx = seedRe2Console(disc);
            psx.setSystem(0);
            return psx;
        }],
    ]),
    'resident-evil-1': [
        ['boot', 'title', () => consolePsx(RE1_BUILD)],
        ['title, after a game', 'title', () => {
            const psx = seedRe1Console();
            for (const [offset, step] of RE1_TITLE_STEPS) psx.writeU32(RE1_RAM.titleProgram + offset, step);
            return psx;
        }],
    ],
};

/* Each list of enemies in Ref, as the map build writes it */
const ENEMY_LISTS: Readonly<Record<string, () => Readonly<Record<string, ActorFacts>>>> = {
    /* every number the game can mark, and each fight of the story */
    'breath-of-fire-iv': () => {
        const foe = (kind: number, name: string) => ({ kind, name, hp: 1, zenny: 0, experience: 0, drops: [], takes: [], look: null });
        return bof4FoeNotes([{ foes: Array.from({ length: 256 }, (_, kind) => foe(kind, `Foe ${kind}`)), at: ['sarai'] }], BOF4_BOSSES.map(({ file }) => ({ file, foes: [foe(0, `Boss ${file}`)] })), () => null).actors;
    },
    'castlevania-sotn': () =>
        Object.fromEntries(Array.from({ length: SOTN_ENEMY_LIST_ENTRIES }, (_, i) => [`entry-${i}`, { name: `Entry ${i}`, seenWhen: enemyListEntered(i) }])),
    'chrono-trigger': () => {
        const everyKind = Array.from({ length: CT_DISC_OFFSETS.romFoeCount }, (_, kind) => ({ kind, name: `Foe ${kind}`, hp: 1, level: 1, elements: [4, 4, 4, 4] }));
        const entries = Array.from({ length: 16 }, () => [32, 0]).flat();
        const everyFoe = Uint8Array.from([1, ...entries, ...everyKind.flatMap(({ kind }) => [0x83, kind, 0]), 0x00]);
        return ctEnemyNotes(everyKind, () => everyFoe).actors;
    },
    /* everyone the list has a place for */
    'final-fantasy-vii': () => ff7EnemyNotes([...new Set(FF7_ENEMY_PLACES.flatMap(place => Object.values(place.foes).flat()))].map(name => madeEnemy(name, 1))).actors,
    /* one to each field from the first on, and one to each continent */
    'final-fantasy-viii': () => {
        const foe = (n: number) => ({ name: `Foe ${n}`, health: [1, 1, 1, 1] as const, isHpHidden: false, draws: [1], mugs: [], drops: [1], elements: [100, 100, 100, 100, 100, 100, 100, 100], ills: [], isUndead: false, guardians: [] });
        return ff8FoeBook({ fights: { enemiesIn: n => [n], laterIn: () => [], foe }, fields: Array.from({ length: 80 }, (_, i) => ({ field: 102 + 10 * i, code: 'bgmon', place: 'Place', random: [i], scripted: [100 + i] })), world: [{ region: 'Balamb', from: 20, numbers: [300] }] }).notes.actors;
    },
    'final-fantasy-ix': () => {
        const foe = (n: number) => ({ name: `Foe ${n}`, level: 1, hp: 1, gil: 0, exp: 1, drops: [1], steals: [], immuneTo: [], absorbs: [], resists: [], weakTo: [], looks: { model: 0, motion: 0, hidden: 0 } });
        const fields = Array.from({ length: 60 }, (_, i) => ({ field: 1 + 50 * i, place: 'Place', battles: [i], isRandom: true }));
        const areas = [1, 27, 40].map((number, i) => ({ area: 'Area', number, isForest: false, battles: [60 + i] }));
        return ff9FoeNotes({ foesOf: battle => [foe(battle)], fields, world: { areas, friendly: new Set() } }).actors;
    },
    'spyro-the-dragon': () => spyro1FoeFacts(MADE_HELD),
};

/** A save with nothing done in it: whatever is asked of it is read, and is nought. */
const allOf = <T>(value: T): Record<string, T> => new Proxy<Record<string, T>>({}, { get: () => value, has: () => true });
const NEW_GAME = {
    phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'a new game', position: null, objectives: {},
    inventory: [], flags: allOf(false), counters: allOf(0), flagSets: allOf<number[]>(new Array<number>(4096).fill(0)),
} satisfies GameState;

/** Every `revealWhen` a catalogue holds, wherever it is, by where. */
function revealsIn(value: unknown, at = ''): (readonly [string, Condition])[] {
    if (typeof value !== 'object' || value === null) return [];
    return Object.entries(value).flatMap(([key, child]) =>
        key === 'revealWhen' && child ? [[at, child as Condition] as const] : revealsIn(child, `${at}/${key}`),
    );
}

const opened = (pack: Catalogue, state: GameState): Set<string> => {
    const cat = resolveNamedConditions(pack);
    const ctx = createEvaluationContext(cat, state);
    return new Set(revealsIn(cat).filter(([, gate]) => evaluate(gate, state, ctx) === 'met').map(([at]) => at));
};
/* what the core names below "Everything": an unknown is drawn, as it is for a thing not tracked */
const named = (actors: Readonly<Record<string, ActorFacts>>, state: GameState): string[] =>
    Object.entries(actors).filter(([, a]) => [a.seenWhen, a.namedWhen].some(when => when && evaluate(when, state) !== 'unmet')).map(([key]) => key);

describe('a screen with no save read names nothing a new game keeps back', () => {
    it('has the screens of every game, and every list of enemies', () => {
        expect(Object.keys(SCREENS).sort()).toEqual(plugin.packs.map(p => p.id).sort());
        expect(Object.keys(ENEMY_LISTS).sort()).toEqual(plugin.packs.filter(p => p.catalogue.actorNotes?.reference).map(p => p.id).sort());
        for (const [id, list] of Object.entries(ENEMY_LISTS)) {
            const actors = list();
            expect(ActorNotesFileSchema.safeParse({ actors }).success, id).toBe(true);
            expect(Object.keys(actors).length, id).toBeGreaterThan(40);
            expect(named(actors, NEW_GAME), id).toEqual([]);
        }
    });

    it.each(Object.entries(SCREENS).flatMap(([id, screens]) => screens.map(([screen, phase, seed]) => ({ id, screen, phase, seed }))))(
        'CT-29, SOTN-23: $id, $screen',
        ({ id, phase, seed }) => {
            const psx = seed();
            const pack = plugin.packs.find(p => p.id === id);
            const source = plugin.sources.find(s => s.gameId === id);
            guardNotNull(pack, `no pack ${id}`);
            guardNotNull(source, `no source ${id}`);
            const state = source.createSession(psx.memory)?.poll();
            guardNotNull(state, 'the screen read as nothing at all');
            expect(state.phase).toBe(phase);
            const onNewGame = opened(pack.catalogue, NEW_GAME);
            expect([...opened(pack.catalogue, state)].filter(at => !onNewGame.has(at))).toEqual([]);
            const foes = ENEMY_LISTS[id]?.();
            if (foes) expect(named(foes, state).length, 'enemies named').toBe(0);
        },
    );
});
