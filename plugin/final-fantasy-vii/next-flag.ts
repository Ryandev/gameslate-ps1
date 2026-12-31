import { findNextStep, type GameState } from '@mabelguide/sdk';
import { FF7_GUIDE } from './guide.js';

/** The flag that says which step of the walkthrough Next is, for the chat's own hints (FF7-40): they can ask for a flag, but not for a stretch of the story. */
export const ff7NextFlag = (step: string): string => `next_${step}`;

export function withFf7Next(state: GameState): GameState {
    /* no step asks for a mission, so there is nothing for a context to hold */
    const next = FF7_GUIDE.walkthrough && findNextStep(FF7_GUIDE.walkthrough, state, {});
    return next ? { ...state, flags: { ...state.flags, [ff7NextFlag(next.step.id)]: true } } : state;
}
