import { findNextStep, type GameState } from '@mabelguide/sdk';
import { BOF4_WALKTHROUGH } from './story.js';

/** The flag that says which step Next is, for the chat's own hints: they can ask for a flag, but not for a stretch of the story. */
export const bof4NextFlag = (step: string): string => `next_${step}`;
export function withBof4Next(state: GameState): GameState {
    /* no step asks for a mission, so there is nothing for a context to hold */
    const next = findNextStep(BOF4_WALKTHROUGH, state, {});
    return next ? { ...state, flags: { ...state.flags, [bof4NextFlag(next.step.id)]: true } } : state;
}
