import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sotnPack } from './pack.js';
import { SOTN_FIRST_CASTLE_ROOMS } from './story.js';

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

/** the change itself: the button, and the forms it's taken straight from */
const CHANGES = 'src/dra/692E8.c';
const INTO_MIST: Proof = [CHANGES, undefined, /CHECK_SHOULDER\(BTN_MIST\)[\s\S]{0,700}Player_MorphBat[\s\S]{0,200}Player_MorphWolf[\s\S]{0,200}SetPlayerStep\(Player_MorphMist\)/];
const INTO_BAT: Proof = [CHANGES, undefined, /CHECK_SHOULDER\(PAD_R1\)[\s\S]{0,700}Player_MorphMist[\s\S]{0,200}Player_MorphWolf[\s\S]{0,400}SetPlayerStep\(Player_MorphBat\)/];
const INTO_WOLF: Proof = [CHANGES, undefined, /CHECK_SHOULDER\(BTN_WOLF\)[\s\S]{0,700}Player_MorphMist[\s\S]{0,200}Player_MorphBat[\s\S]{0,200}SetPlayerStep\(Player_MorphWolf\)/];
const WING_SMASH_ROLL: Proof = [
    PLAYER,
    'CheckWingSmashInput',
    /== up\)[\s\S]*== \(backward \+ up\)[\s\S]*== backward\)[\s\S]*== \(down \+ backward\)[\s\S]*== down\)[\s\S]*== \(down \+ forward\)[\s\S]*== forward\)/,
];
const RIC_CHECKS = 'src/ric/pl_collision.c';
const RIC_STEPS = 'src/ric/pl_steps.c';
const RIC_SET = 'src/ric/pl_setstep.c';
const RIC_MAIN = 'src/ric/pl_main.c';
const RIC_WHIP = 'src/ric/pl_whip.c';
const RIC_UTILS = 'src/ric/pl_utils.c';

const SAVE_ROOM = 'src/dra/62DEC.c';
const SUB_WEAPONS = 'src/dra/84B88.c';
const STOPWATCH = 'src/dra/8A0A4.c';
const STATS = 'src/dra/5D5BC.c';
const POTIONS = 'src/dra/7E4BC.c';

const PROOFS: Readonly<Record<string, readonly Proof[]>> = {
    'foot/Move': [['src/dra/6DF70.c', 'CheckMoveDirection', /PAD_RIGHT/, /PAD_LEFT/]],
    'foot/Duck': [[PLAYER, 'PlayerStepCrouch', /!\(g_Player\.padPressed & PAD_DOWN\)/]],
    'foot/Jump': [['src/dra/6FDF8.c', 'func_8010FDF8', /PAD_CROSS/]],
    'foot/Jump higher': [[PLAYER, 'PlayerStepJump', /!\(g_Player\.padPressed & PAD_CROSS\)/]],
    'foot/Drop through a thin floor': [[PLAYER, 'PlayerStepCrouch', /padTapped & PAD_CROSS[\s\S]*padPressed & PAD_DOWN[\s\S]*EFFECT_SOLID_FROM_ABOVE/]],
    'foot/Use what’s in the right hand': [[HANDS, 'func_8010EDB8', /PAD_SQUARE/]],
    'foot/Use what’s in the left hand': [[HANDS, 'func_8010EDB8', /PAD_CIRCLE/]],
    'foot/Back dash': [['src/dra/6FDF8.c', 'func_8010FDF8', /PAD_TRIANGLE/]],
    'any/Pause': [['src/dra/5087C.c', undefined, /tapped & PAD_START\) && CAN_PAUSE[\s\S]{0,120}g_PlayableCharacter != PLAYER_ALUCARD\)[\s\S]*?Engine_0x70[\s\S]*?\} else \{[\s\S]*?g_GameEngineStep\+\+;/]],
    'any/Skip a scene': [['src/st/cutscene_skip.h', 'CutsceneSkip', /tapped == PAD_START/]],
    'any/The map': [['src/dra/5087C.c', undefined, /tapped & PAD_SELECT\)[\s\S]*Engine_Map/, /tapped & \(PAD_START \| PAD_SELECT\)\) \{\s*SetFadeMode\(FADE_HIDE_MAP\)/]],
    'foot/Warp, sit down, or ride a lift': [
        ['src/st/wrp/warp.c', undefined, /pressed & PAD_UP/],
        ['src/st/e_chair.h', undefined, /pressed != PAD_UP/],
        ['src/st/are/e_elevator.c', undefined, /pressed & PAD_UP/, /pressed & PAD_DOWN/],
    ],
    'foot/Keep a shield up': [['src/weapon/w_008.c', undefined, /attackButton = PAD_CIRCLE/, /attackButton = PAD_SQUARE/, /!\(attackButton & g_Player\.padPressed\)/]],
    'foot/Throw your sub-weapon': [
        [HANDS, 'func_8010EB5C', /!\(g_Player\.padPressed & PAD_UP\)/],
        [HANDS, 'func_8010EDB8', /func_8010EB5C\(\)/],
    ],
    'foot/A weapon’s own move': [[HANDS, 'func_8010EDB8', /COMBO_QCF/, /specialMove/]],
    'foot/Use both hands at once': [
        [MENU, 'CheckWeaponCombo', /comboSub/, /comboMain/],
        [HANDS, 'func_8010EDB8', /PAD_SQUARE \| PAD_CIRCLE|PAD_CIRCLE \| PAD_SQUARE/],
    ],
    'foot/Break free': [
        [PLAYER, undefined, /padTapped & \(PAD_UP \| PAD_RIGHT \| PAD_DOWN \| PAD_LEFT\)/],
    ],
    'menus/Choose': [US_MENU],
    'menus/Go back': [US_MENU],
    'menus/Sort what you carry in your hands': [US_MENU, [MENU, undefined, /tapped & PAD_MENU_SORT/]],
    'menus/Next slot': [[MENU, 'func_800FACB8', /PAD_R2\) \{\s*g_MenuNavigation\.cursorEquip\+\+/]],
    'menus/Previous slot': [[MENU, 'func_800FACB8', /PAD_L2\) \{\s*g_MenuNavigation\.cursorEquip--/]],
    'menus/Page up': [[MENU, undefined, /repeat & PAD_L1/]],
    'menus/Page down': [[MENU, undefined, /repeat & PAD_R1/]],
    'any/Quit to the title screen': [
        ['include/version.h', undefined, /#define IS_VER_INTL \(VERSION >= VER_US/],
        ['src/dra/42398.c', undefined, /#if IS_VER_INTL\n#define PAD_RESETCOMBO \(\(PAD_START\) \| \(PAD_SELECT\)\)/, /tapped & PAD_START\) \{\s*g_softResetTimer = 1/, /g_softResetTimer >= 0x80\)/],
    ],
    'foot/Jump again in the air': [['src/dra/6FDF8.c', 'func_8010FDF8', /RELIC_LEAP_STONE/]],
    'foot/Flying kick': [[PLAYER, 'PlayerStepJump', /unk44 & 1[\s\S]*padPressed & PAD_DOWN\) &&\s*\(g_Player\.padTapped & PAD_CROSS/]],
    'foot/Bounce higher off a kick': [[PLAYER, 'PlayerStepJump', /padPressed & PAD_CROSS/]],
    'foot/Super jump': [[COMBOS, 'CheckGravityBootsInput', /padTapped & PAD_DOWN[\s\S]*padTapped & PAD_UP[\s\S]*RELIC_GRAVITY_BOOTS[\s\S]*padTapped & PAD_CROSS[\s\S]*HandleGravityBootsMP/]],
    'foot/Turn into a bat': [DEFAULTS, INTO_BAT],
    'bat/Change back': [[PLAYER, 'BatFormFinished', /padTapped & PAD_R1/]],
    'bat/Straight into a wolf': [DEFAULTS, FORM_BUTTONS, INTO_WOLF],
    'bat/Straight into mist': [DEFAULTS, FORM_BUTTONS, INTO_MIST],
    'bat/Fly': [[PLAYER, 'ControlBatForm', /case PAD_UP:/]],
    'bat/Stop in the air': [[PLAYER, 'ControlBatForm', /pressingCross = g_Player\.padPressed & PAD_CROSS/]],
    'bat/Send out a sound wave': [[PLAYER, 'ControlBatForm', /padTapped & PAD_TRIANGLE\) &&[\s\S]{0,120}RELIC_ECHO_OF_BAT/]],
    'bat/Breathe a fireball': [[PLAYER, 'ControlBatForm', /padTapped & \(PAD_SQUARE \| PAD_CIRCLE\)\) &&[\s\S]{0,120}RELIC_FIRE_OF_BAT/]],
    'bat/Wing Smash': [WING_SMASH_ROLL, [PLAYER, undefined, /!\(g_Player\.padPressed & PAD_CROSS\) && \(g_WingSmashButtonCounter/]],
    'foot/Turn into a wolf': [DEFAULTS, FORM_BUTTONS, INTO_WOLF],
    'wolf/Change back': [FORM_BUTTONS, [WOLF, 'WolfFormFinished', /padTapped & BTN_WOLF/]],
    'wolf/Straight into a bat': [DEFAULTS, INTO_BAT],
    'wolf/Straight into mist': [DEFAULTS, FORM_BUTTONS, INTO_MIST],
    'wolf/Walk': [[WOLF, 'WolfStepS_1', /padPressed & \(PAD_RIGHT \| PAD_LEFT\)\) \{\s*func_8012CB4C\(\)/]],
    'wolf/Jump': [[WOLF, 'WolfStepS_1', /padTapped & PAD_CROSS\) \{\s*func_8012CCE4\(\)/]],
    'wolf/Run': [[WOLF, 'func_8012CB4C', /D_8013842C != 0/, /D_8013842C = 0xC/]],
    'wolf/Jump high': [[WOLF, 'func_8012CCE4', /PAD_UP/]],
    'wolf/Swim': [
        [WOLF, 'func_8012C97C', /RELIC_HOLY_SYMBOL/, /RELIC_SKILL_OF_WOLF/, /padPressed & PAD_TRIANGLE/],
        [WOLF, 'WolfStepS_9', /!\(g_Player\.padPressed & \(PAD_RIGHT \| PAD_LEFT \| PAD_UP\)\)/],
    ],
    'wolf/Leap out of the water': [[WOLF, 'WolfStepS_9', /padTapped & PAD_CROSS/]],
    'wolf/Wolf Charge': [FORM_BUTTONS, [WOLF, 'WolfStepS_2', /padTapped & WOLF_CHARGE_ATK_BTN/], [WOLF, 'func_8012CC30', /COMBO_QCF[\s\S]*RELIC_SKILL_OF_WOLF[\s\S]*SPELL_WOLF_CHARGE/]],
    'foot/Turn into mist': [DEFAULTS, FORM_BUTTONS, INTO_MIST],
    'mist/Change back': [FORM_BUTTONS, [PLAYER, 'MistFormFinished', /padTapped & BTN_MIST/]],
    'mist/Straight into a bat': [DEFAULTS, INTO_BAT],
    'mist/Straight into a wolf': [DEFAULTS, FORM_BUTTONS, INTO_WOLF],
    'mist/Drift': [[PLAYER, undefined, /case PAD_UP \+ PAD_RIGHT:/]],
    'foot/Super jump in the air': [[COMBOS, 'CheckGravityBootsInput', /PLAYER\.step == Player_Jump\) && \(g_Player\.unk44 & 1\)/]],
    'richter/Walk': [[RIC_UTILS, 'RicCheckFacing', /padPressed & PAD_RIGHT/, /padPressed & PAD_LEFT/]],
    'richter/Run': [[RIC_SET, 'RicSetWalk', /timers\[PL_T_8\] && !g_Player\.runDisable\) \{\s*RicSetRun\(\)/, /timers\[PL_T_8\] = 12/]],
    'richter/Duck': [[RIC_CHECKS, 'RicCheckInput', /CHECK_CROUCH && \(g_Player\.padPressed & PAD_DOWN\)/]],
    'richter/Jump': [[RIC_CHECKS, 'RicCheckInput', /CHECK_JUMP && \(g_Player\.padTapped & PAD_CROSS\)/]],
    'richter/Jump higher': [[RIC_STEPS, 'RicStepJump', /!g_IsPrologueStage &&[\s\S]*!\(g_Player\.padPressed & PAD_CROSS\)/]],
    'richter/Backflip': [
        [RIC_SET, 'RicSetJump', /RicCheckFacing\(\) != 0[\s\S]*else \{[\s\S]*unk44 = 4;/],
        [RIC_STEPS, 'RicStepJump', /pose < 2[\s\S]*unk44 & 4\) && \(g_Player\.padTapped & PAD_CROSS\)[\s\S]*RicSetSpeedX\(FIX\(-1\.5\)\)/],
    ],
    'richter/Slide': [[RIC_CHECKS, 'RicCheckInput', /padPressed & PAD_DOWN && g_Player\.padTapped & PAD_CROSS\) \{\s*RicSetSlide\(\)/]],
    'foot/Save, in a save room': [
        [SAVE_ROOM, 'func_80105428', /func_8010E334\(0x60, 0xA0\)/],
        /* standing, looking up */
        ['src/dra/6DF70.c', 'func_8010E334', /step == Player_Stand\)[\s\S]*step_s == 1/],
        [PLAYER, 'PlayerStepStand', /!\(g_Player\.padPressed & PAD_UP\)\) \{\s*local_flags = 5/],
    ],
    /* SOTN-103: what each sub-weapon does */
    'sub_weapons/Dagger': [[SUB_WEAPONS, 'EntitySubwpnKnife', /SetSpeedX\(FIX\(8\)\)/]],
    'sub_weapons/Axe': [[SUB_WEAPONS, 'EntitySubwpnThrownAxe', /velocityY = FIX\(-6\)/, /velocityY \+= FIX/]],
    'sub_weapons/Holy Water': [[SUB_WEAPONS, 'EntitySubwpnHolyWater', /CheckHolyWaterCollision[\s\S]*HOLYWATER_BREAK[\s\S]*timer & 3\)[\s\S]*BP_HOLYWATER_GREEN_FIRE/], ['src/ric/pl_subweapon_holywater.c', undefined, /case 3:[\s\S]*BP_HOLYWATER_FIRE[\s\S]*posX\.val \+= velocity;/]],
    'sub_weapons/Cross': [
        [SUB_WEAPONS, 'EntitySubwpnCrashCross', /right > 0x180 && left < -0x80\) \{\s*DestroyEntity/, /hitboxWidth = \(\(right - left\) >> 1\)/],
        /* Richter's, which turns round in the air */
        ['src/ric/pl_subweapon_cross.c', 'RicEntitySubwpnCross', /case 4:[\s\S]*velocityX -= xAccel;\s*if \(abs\(self->velocityX\) > FIX\(2\.5\)\)/],
    ],
    'sub_weapons/Bible': [[STOPWATCH, 'EntitySubwpnBible', /unk7C >= 0x12C\)[\s\S]*velocityX = sp40/, /posX\.i\.hi = PLAYER\.posX\.i\.hi \+/]],
    'sub_weapons/Stopwatch': [
        [STOPWATCH, 'EntityStopWatch', /D_800973FC = 1;[\s\S]*stopwatch\.t = 5;/, /unk7E > 80\)[\s\S]*stopwatch\.t < 0[\s\S]*D_800973FC = 0;/],
        /* an enemy with this flag goes on moving */
        ['src/st/st_update.h', undefined, /D_800973FC\) \{\s*if \(!\(UPDATE_FLAGS & \(FLAG_UNK_2000 \| FLAG_DEAD\)\)/],
    ],
    'sub_weapons/Rebound Stone': [[SUB_WEAPONS, 'EntitySubwpnReboundStone', /CheckCollision[\s\S]*ReboundStoneBounce1\(0x800\)[\s\S]*ReboundStoneBounce1\(0x400\)/]],
    'sub_weapons/Vibhuti': [[SUB_WEAPONS, 'EntitySubwpnThrownVibhuti', /subweapon\.timer = 0x80;/, /EFFECT_SOLID\) \{\s*prim->delay = 0;/]],
    'sub_weapons/Agunea': [[SUB_WEAPONS, 'EntitySubwpnAgunea', /padPressed & \(PAD_UP \+ PAD_SQUARE\)\) !=\s*\(PAD_UP \+ PAD_SQUARE\)/, /hearts -= heartCost/]],
    /* SOTN-104: what an ailment does and what ends it */
    'ailments/Poisoned': [
        [STATS, undefined, /PLAYER_STATUS_POISON\) \{\s*res->attack >>= 1;/, /PLAYER_STATUS_POISON\) \{\s*damage->damageTaken \*= 2;/],
        [POTIONS, 'EntityPlayerPinkEffect', /case 0x80:\s*g_Player\.timers\[0\] = 2;/],
    ],
    'ailments/Cursed': [
        /* medicines are met first, so a curse doesn't stop them */
        [HANDS, undefined, /unk13 == 55\) \{[\s\S]*timers\[ALU_T_CURSE\]\) \{[\s\S]{0,200}goto block_70;/],
        [POTIONS, 'EntityPlayerPinkEffect', /case 0x81:\s*g_Player\.timers\[1\] = 2;/],
    ],
    'ailments/Turned to stone': [
        [PLAYER, 'PlayerStepStoned', /padTapped & \(PAD_UP \| PAD_RIGHT \| PAD_DOWN \| PAD_LEFT\)/],
        [POTIONS, 'EntityPlayerPinkEffect', /case 0x83:[\s\S]*Player_StatusStone\) \{\s*g_Player\.unk5E = 1;/],
        ['src/servant/tt_002/faerie.c', undefined, /equipHandCount\[ITEM_HAMMER\]/],
    ],
    'richter/Drop through a thin floor': [[RIC_STEPS, 'RicStepCrouch', /padTapped & PAD_CROSS[\s\S]*padPressed & PAD_DOWN[\s\S]*EFFECT_SOLID_FROM_ABOVE[\s\S]*return;[\s\S]*CHECK_SLIDE/]],
    'richter/Flying kick': [[RIC_STEPS, 'RicStepSlide', /pose < 5[\s\S]*padTapped & PAD_CROSS\)\) \{[\s\S]*RicSetSlideKick\(\)/]],
    'richter/High Jump': [[RIC_MAIN, 'CheckHighJumpInput', /PAD_DOWN\) \{\s*if \(g_Player\.padHeld == 0[\s\S]*PAD_UP[\s\S]*PAD_CROSS[\s\S]*PL_S_FALL[\s\S]*RicSetHighJump/]],
    'richter/Crack the whip': [[RIC_CHECKS, 'RicCheckInput', /CHECK_ATTACK && \(g_Player\.padTapped & PAD_SQUARE\) &&\s*RicDoAttack\(\)/]],
    'richter/Swing the whip about': [
        [RIC_STEPS, 'RicStepStand', /padPressed & PAD_SQUARE\) \{[\s\S]*ric_anim_brandish_whip/],
        [RIC_WHIP, 'RicEntityWhip', /aimPath = g_Player\.padPressed & \(PAD_UP \| PAD_RIGHT \| PAD_DOWN \| PAD_LEFT\)/],
    ],
    'richter/Throw his sub-weapon': [
        [RIC_SET, 'RicDoSubweapon', /!\(g_Player\.padPressed & PAD_UP\)/],
        [RIC_SET, 'RicDoAttack', /RicDoSubweapon\(\) == 0/],
    ],
    'richter/Blade Dash': [[RIC_MAIN, 'CheckBladeDashInput', /padTapped == up[\s\S]*pressed == down\)[\s\S]*pressed == down_forward[\s\S]*PL_S_JUMP[\s\S]*padTapped & PAD_SQUARE\)\) \{\s*RicSetBladeDash/]],
    'richter/Item Crash': [[RIC_CHECKS, 'RicCheckInput', /CHECK_CRASH && \(g_Player\.padTapped & PAD_TRIANGLE\) &&\s*RicDoCrash\(\)/]],
    'richter/Warp, or ride a lift': [
        ['src/st/wrp/warp.c', undefined, /pressed & PAD_UP/],
        ['src/st/are/e_elevator.c', undefined, /pressed & PAD_UP/, /pressed & PAD_DOWN/],
    ],
};

/* Controls, and the page of what has no button (SOTN-124) */
const howTo = (sotnPack.catalogue.reference ?? []).filter(s => s.id === 'how_to_play' || s.id === 'basics');
/* a "?" says a button's move isn't found yet (SOTN-122): no use of its own */
const rows = howTo.flatMap(s => s.entries).flatMap(e => (e.rows ?? []).filter(r => r.short !== '?').map(r => `${e.id.replace(/^how_/, '')}/${r.label}`));

describe('SOTN-80: every use of a button is in the game’s own code', () => {
    it('SOTN-80: names the code for each row', () =>
        expect(Object.keys(PROOFS).sort()).toEqual([...rows].sort()));

    it.skipIf(!decomp).each(Object.entries(PROOFS))('SOTN-80: %s', (_, proofs) => {
        for (const [file, fn, ...words] of proofs) for (const w of words) expect(code(file, fn), `${file} ${fn ?? ''}`).toMatch(w);
    });

    it.skipIf(!decomp)('SOTN-104: a curse and poison pass sooner with more CON, food is touched to be eaten, and a save room fills HP and MP, not hearts', () => {
        expect(code(STATS, 'GetStatusAilmentTimer')).toMatch(/AILMENT_POISON:\s*ret = timer;\s*ret -= \(g_Status\.statsTotal\[STAT_CON\]/);
        expect(code(STATS, 'GetStatusAilmentTimer')).toMatch(/AILMENT_CURSE:\s*ret = timer;\s*ret -= \(g_Status\.statsTotal\[STAT_CON\]/);
        expect(code('src/weapon/w_021.c')).toMatch(/yDist > \(self->hitboxHeight \+ PLAYER\.hitboxHeight\)/);
        const saveRoom = code(SAVE_ROOM, 'func_80105428');
        expect(saveRoom).toMatch(/hp = g_Status\.hpMax;\s*g_Status\.mp = g_Status\.mpMax;\s*D_801379BC\+\+/);
        expect(saveRoom).not.toMatch(/g_Status\.hearts/);
        /* over the save it came from first, then a new one */
        expect(saveRoom).toMatch(/HandleSaveMenu\(3\)[\s\S]*HandleSaveMenu\(4\)/);
    });

    it.skipIf(!decomp)('SOTN-104: the bought castle map marks fewer rooms than the castle has, and none of the second', () => {
        const map = code('src/dra/5087C.c');
        const bytes = (/D_800A2C0C\[\] = \{([^}]*)\}/.exec(map)?.[1] ?? '').match(/0x[0-9A-F]{2}/gi)?.map(Number) ?? [];
        let marked = 0;
        for (let at = 0; bytes[at] !== 0xff && at < bytes.length; ) {
            const size = (bytes[at + 2] ?? 0) * (bytes[at + 3] ?? 0);
            for (const row of bytes.slice(at + 4, at + 4 + size)) marked += row.toString(2).replaceAll('0', '').length;
            at += 4 + size;
        }
        expect(marked).toBeGreaterThan(100);
        expect(marked).toBeLessThan(SOTN_FIRST_CASTLE_ROOMS * 0.75);
        expect(map).toMatch(/D_800A2D44\[\] = \{D_800A2C0C\};/);
    });

    it.skipIf(!decomp)('SOTN-105: he buys gems alone, sells a boss’s tactics once its fight has started, and has the sound test once the game is beaten', () => {
        const shop = code('src/st/lib/e_shop.c');
        const sold = /ShopItem D_us_801814D8\[\] = \{([\s\S]*?)\};/.exec(shop)?.[1] ?? '';
        expect([...sold.matchAll(/ITEM_(\w+)/g)].map(m => m[1])).toEqual(['ZIRCON', 'AQUAMARINE', 'TURQUOISE', 'ONYX', 'GARNET', 'OPAL', 'DIAMOND']);
        expect(shop).toMatch(/D_8003CB00 & \(1 << itemId\)\) \{\s*price = enemyTactics->price;/);
        expect(shop).toMatch(/g_GameClearFlag\)/);
        /* the lists' own numbers: 3 is the sound test, in the beaten game's alone */
        expect(shop).toMatch(/D_us_80181330\[\] = \{5, 0, 5, 1, 2, 4\};\s*static u8 D_us_80181338\[\] = \{6, 0, 5, 1, 2, 3, 4\};/);
    });

    it.skipIf(!decomp)('SOTN-81: the held directions of two spells are as long as their notes say', () => {
        expect(code(COMBOS, 'CheckTetraSpiritInput')).toMatch(/PAD_UP\) \{\s*g_ButtonCombo\[COMBO_TETRA_SPIRIT\]\.timer = 32;/);
        expect(code(COMBOS, 'CheckSwordBrothersInput')).toMatch(/PAD_UP\) \{\s*g_ButtonCombo\[COMBO_SWORD_BROTHERS\]\.timer = 64;/);
    });
});
