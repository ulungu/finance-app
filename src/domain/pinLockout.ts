/**
 * Pause after wrong PIN attempts, so the 10 000 four-digit codes cannot be tried one after another.
 * Pure: the caller stores the state (device-bound setting) and passes the current time.
 */

export interface PinFailures {
  /** Wrong attempts in a row since the last correct PIN. */
  count: number;
  /** Epoch ms until which no attempt is accepted; 0 when there is no pause. */
  until: number;
}

export const NO_FAILURES: PinFailures = { count: 0, until: 0 };

/** Attempts allowed before the first pause. */
export const FREE_ATTEMPTS = 5;
const FIRST_PAUSE_MS = 30_000;
const MAX_PAUSE_MS = 30 * 60_000;

/** Pause after the `count`-th wrong attempt in a row: none for the first 5, then 30 s, 1 min, 2 min, … up to 30 min. */
export function pauseAfter(count: number): number {
  if (count < FREE_ATTEMPTS) return 0;
  return Math.min(FIRST_PAUSE_MS * 2 ** (count - FREE_ATTEMPTS), MAX_PAUSE_MS);
}

/** Milliseconds left before the next attempt is accepted (0 = may try now). */
export function waitLeft(state: PinFailures, now: number): number {
  return Math.max(0, state.until - now);
}

/** State after one more wrong attempt at `now`. */
export function registerFailure(state: PinFailures, now: number): PinFailures {
  const count = state.count + 1;
  const pause = pauseAfter(count);
  return { count, until: pause ? now + pause : 0 };
}
