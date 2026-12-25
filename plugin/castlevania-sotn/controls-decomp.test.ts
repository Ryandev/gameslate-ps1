import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sotnPack } from './pack.js';

/*
 * Each use of a button that How to Play gives, against the code that runs it in the US PlayStation
 * build: the row, the function, and the words in it that name the button, the way it is pressed and
 * the relic. A row with no line here fails, so a use can't be added on a guide's word alone.
 */
const decomp = process.env.SOTN_DECOMP;

/** A function's text in the decomp, or a whole file where no function is named. */
function code(file: string, name?: string): string {
    const text = fs.readFileSync(path.join(decomp ?? '', file), 'utf8');
    if (!name) return text;
    const body = new RegExp(`^[a-z][\\w* ]*\\b${name}\\([^;{]*\\) \\{\\n[\\s\\S]*?^\\}`, 'm').exec(text)?.[0];
    if (!body) throw new Error(`${file} has no ${name}`);
    return body;
}

type Proof = readonly [file: string, fn: string | undefined, ...words: RegExp[]];
const PLAYER = 'src/dra/71830.c';
const WOLF = 'src/dra/wolfForm.c';
const HANDS = 'src/dra/6E42C.c';
const COMBOS = 'src/dra/704D0.c';
const MENU = 'src/dra/menu.c';
/** the button settings a new game starts with, and the forms' names for them */
const DEFAULTS: Proof = ['src/dra/game_handlers.c', undefined, /PAD_R2, {5}PAD_L1, {5}PAD_R1, {4}PAD_L2,/];
/** the PlayStation's half of the header's `#if TARGET == TARGET_PSP`: mist is L1 alone, a wolf's charge Square alone */
const FORM_BUTTONS: Proof = [
    'include/game.h',
    undefined,
    /PAD_L2 \| PAD_R2\)\n#define BTN_WOLF PAD_R2\n#if VERSION >= VER_EU\n.*\n#else\n#define WOLF_CHARGE_ATK_BTN \(PAD_SQUARE\)\n#endif\n#define BTN_MIST \(?PAD_L1\)?\n/,
];
const US_MENU: Proof = [MENU, undefined, /PAD_MENU_CONFIRM_ALT \(PAD_CROSS\)\n#define PAD_MENU_CONFIRM .*\n#define PAD_MENU_BACK \(PAD_TRIANGLE\)\n#define PAD_MENU_SORT \(PAD_SQUARE\)/];

const PROOFS: Readonly<Record<string, readonly Proof[]>> = {
    'controls/Move': [['src/dra/6DF70.c', 'CheckMoveDirection', /PAD_RIGHT/, /PAD_LEFT/]],
    'controls/Duck': [[PLAYER, 'PlayerStepCrouch', /!\(g_Player\.padPressed & PAD_DOWN\)/]],
    'controls/Jump': [['src/dra/6FDF8.c', 'func_8010FDF8', /PAD_CROSS/]],
    'controls/Jump higher': [[PLAYER, 'PlayerStepJump', /!\(g_Player\.padPressed & PAD_CROSS\)/]],
    'controls/Drop through a thin floor': [[PLAYER, 'PlayerStepCrouch', /padTapped & PAD_CROSS[\s\S]*padPressed & PAD_DOWN[\s\S]*EFFECT_SOLID_FROM_ABOVE/]],
    'controls/Use what’s in the right hand': [[HANDS, 'func_8010EDB8', /PAD_SQUARE/]],
    'controls/Use what’s in the left hand': [[HANDS, 'func_8010EDB8', /PAD_CIRCLE/]],
    'controls/Back dash': [['src/dra/6FDF8.c', 'func_8010FDF8', /PAD_TRIANGLE/]],
    'controls/Pause and the menu': [['src/dra/5087C.c', undefined, /tapped & PAD_START\) && CAN_PAUSE/]],
    'controls/Skip a scene': [['src/st/cutscene_skip.h', 'CutsceneSkip', /tapped == PAD_START/]],
    'controls/The map': [['src/dra/5087C.c', undefined, /tapped & PAD_SELECT\)[\s\S]*Engine_Map/, /tapped & \(PAD_START \| PAD_SELECT\)\) \{\s*SetFadeMode\(FADE_HIDE_MAP\)/]],
    'controls/Warp, sit down, or ride a lift': [
        ['src/st/wrp/warp.c', undefined, /pressed & PAD_UP/],
        ['src/st/e_chair.h', undefined, /pressed != PAD_UP/],
        ['src/st/are/e_elevator.c', undefined, /pressed & PAD_UP/, /pressed & PAD_DOWN/],
    ],
    'fighting/Keep a shield up': [['src/weapon/w_008.c', undefined, /attackButton = PAD_CIRCLE/, /attackButton = PAD_SQUARE/, /!\(attackButton & g_Player\.padPressed\)/]],
    'fighting/Throw your sub-weapon': [
        [HANDS, 'func_8010EB5C', /!\(g_Player\.padPressed & PAD_UP\)/],
        [HANDS, 'func_8010EDB8', /func_8010EB5C\(\)/],
    ],
    'fighting/A weapon’s own move': [[HANDS, 'func_8010EDB8', /COMBO_QCF/, /specialMove/]],
    'fighting/Use both hands at once': [
        [MENU, 'CheckWeaponCombo', /comboSub/, /comboMain/],
        [HANDS, 'func_8010EDB8', /PAD_SQUARE \| PAD_CIRCLE|PAD_CIRCLE \| PAD_SQUARE/],
    ],
    'fighting/Break free': [
        [PLAYER, undefined, /padTapped & \(PAD_UP \| PAD_RIGHT \| PAD_DOWN \| PAD_LEFT\)/],
    ],
    'menus/Choose': [US_MENU],
    'menus/Go back': [US_MENU],
    'menus/Sort what you carry in your hands': [US_MENU, [MENU, undefined, /tapped & PAD_MENU_SORT/]],
    'menus/Next slot': [[MENU, 'func_800FACB8', /PAD_R2\) \{\s*g_MenuNavigation\.cursorEquip\+\+/]],
    'menus/Slot before': [[MENU, 'func_800FACB8', /PAD_L2\) \{\s*g_MenuNavigation\.cursorEquip--/]],
    'menus/Page up': [[MENU, undefined, /repeat & PAD_L1/]],
    'menus/Page down': [[MENU, undefined, /repeat & PAD_R1/]],
    'menus/Quit to the title screen': [
        ['include/version.h', undefined, /#define IS_VER_INTL \(VERSION >= VER_US/],
        ['src/dra/42398.c', undefined, /#if IS_VER_INTL\n#define PAD_RESETCOMBO \(\(PAD_START\) \| \(PAD_SELECT\)\)/, /tapped & PAD_START\) \{\s*g_softResetTimer = 1/, /g_softResetTimer >= 0x80\)/],
    ],
    'double-jump/Jump again in the air': [['src/dra/6FDF8.c', 'func_8010FDF8', /RELIC_LEAP_STONE/]],
    'double-jump/Flying kick': [[PLAYER, 'PlayerStepJump', /unk44 & 1[\s\S]*padPressed & PAD_DOWN\) &&\s*\(g_Player\.padTapped & PAD_CROSS/]],
    'double-jump/Bounce higher off a kick': [[PLAYER, 'PlayerStepJump', /padPressed & PAD_CROSS/]],
    'super-jump/Super jump': [[COMBOS, 'CheckGravityBootsInput', /padTapped & PAD_DOWN[\s\S]*padTapped & PAD_UP[\s\S]*RELIC_GRAVITY_BOOTS[\s\S]*padTapped & PAD_CROSS[\s\S]*HandleGravityBootsMP/]],
    'bat/Turn into a bat': [DEFAULTS, [PLAYER, 'BatFormFinished', /padTapped & PAD_R1/]],
    'bat/Fly': [[PLAYER, 'ControlBatForm', /case PAD_UP:/]],
    'bat/Stop in the air': [[PLAYER, 'ControlBatForm', /pressingCross = g_Player\.padPressed & PAD_CROSS/]],
    'bat-sonar/Send out a sound wave': [[PLAYER, 'ControlBatForm', /padTapped & PAD_TRIANGLE\) &&[\s\S]{0,120}RELIC_ECHO_OF_BAT/]],
    'bat-fire/Breathe a fireball': [[PLAYER, 'ControlBatForm', /padTapped & \(PAD_SQUARE \| PAD_CIRCLE\)\) &&[\s\S]{0,120}RELIC_FIRE_OF_BAT/]],
    'wing-smash/Wing Smash': [[PLAYER, undefined, /!\(g_Player\.padPressed & PAD_CROSS\) && \(g_WingSmashButtonCounter/]],
    'wolf/Turn into a wolf': [DEFAULTS, FORM_BUTTONS, [WOLF, 'WolfFormFinished', /padTapped & BTN_WOLF/]],
    'wolf/Run': [[WOLF, 'func_8012CB4C', /D_8013842C != 0/, /D_8013842C = 0xC/]],
    'wolf/Jump high as a wolf': [[WOLF, 'func_8012CCE4', /PAD_UP/]],
    'wolf-swim/Swim': [
        [WOLF, 'func_8012C97C', /RELIC_HOLY_SYMBOL/, /RELIC_SKILL_OF_WOLF/, /padPressed & PAD_TRIANGLE/],
        [WOLF, 'WolfStepS_9', /padTapped & PAD_CROSS/, /!\(g_Player\.padPressed & \(PAD_RIGHT \| PAD_LEFT \| PAD_UP\)\)/],
    ],
    'wolf-charge/Wolf Charge': [FORM_BUTTONS, [WOLF, 'WolfStepS_2', /padTapped & WOLF_CHARGE_ATK_BTN/], [WOLF, 'func_8012CC30', /COMBO_QCF[\s\S]*RELIC_SKILL_OF_WOLF[\s\S]*SPELL_WOLF_CHARGE/]],
    'mist/Turn into mist': [DEFAULTS, FORM_BUTTONS, [PLAYER, 'MistFormFinished', /padTapped & BTN_MIST/]],
    'mist/Drift': [[PLAYER, undefined, /case PAD_UP \+ PAD_RIGHT:/]],
};

/** What the code doesn't show in the US build: the guides and the manual agree on it. */
const FROM_GUIDES = ['controls/Save, in a save room'];

const howTo = (sotnPack.catalogue.reference ?? []).find(s => s.id === 'how_to_play');
const rows = (howTo?.entries ?? []).flatMap(e => (e.rows ?? []).map(r => `${e.id.replace(/^how_/, '')}/${r.label}`));

describe('SOTN-80: every use of a button is in the game’s own code', () => {
    it('SOTN-80: names the code for each row, but those the guides alone give', () =>
        expect([...Object.keys(PROOFS), ...FROM_GUIDES].sort()).toEqual([...rows].sort()));

    it.skipIf(!decomp).each(Object.entries(PROOFS))('SOTN-80: %s', (_, proofs) => {
        for (const [file, fn, ...words] of proofs) for (const w of words) expect(code(file, fn), `${file} ${fn ?? ''}`).toMatch(w);
    });

    it.skipIf(!decomp)('SOTN-81: the held directions of two spells are as long as their notes say', () => {
        expect(code(COMBOS, 'CheckTetraSpiritInput')).toMatch(/PAD_UP\) \{\s*g_ButtonCombo\[COMBO_TETRA_SPIRIT\]\.timer = 32;/);
        expect(code(COMBOS, 'CheckSwordBrothersInput')).toMatch(/PAD_UP\) \{\s*g_ButtonCombo\[COMBO_SWORD_BROTHERS\]\.timer = 64;/);
    });
});
