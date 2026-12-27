// デモ画面のタイマー。時刻の補正の影響を受けないよう、単調時計（performance.now）の値で数える。

export type TimerState = {
  /** 設定した時間（ms）。 */
  readonly total: number;
  /** 止まっているときの残り（ms）。 */
  readonly remaining: number;
  /** 動いているときの終わりの時刻（単調時計、ms）。止まっていれば`null`。 */
  readonly endsAt: number | null;
};

const MINUTE = 60_000;
const MAX_MS = 60 * MINUTE;
export const TIMER_PRESETS = [1, 3, 5, 10] as const;

export type TimerAction =
  | { readonly type: "set"; readonly minutes: number }
  | { readonly type: "addMinute"; readonly now: number }
  | { readonly type: "toggle"; readonly now: number }
  | { readonly type: "reset" };

export const INITIAL_TIMER: TimerState = {
  total: 3 * MINUTE,
  remaining: 3 * MINUTE,
  endsAt: null,
};

export function timerLeft(timer: TimerState, now: number): number {
  return timer.endsAt === null
    ? timer.remaining
    : Math.max(0, timer.endsAt - now);
}

/** 動いているタイマーが0になったか。 */
export function timerDone(timer: TimerState, now: number): boolean {
  return timer.endsAt !== null && now >= timer.endsAt;
}

export function timerReducer(
  timer: TimerState,
  action: TimerAction,
): TimerState {
  switch (action.type) {
    case "set": {
      const total = action.minutes * MINUTE;
      return { total, remaining: total, endsAt: null };
    }
    case "addMinute": {
      const left = timerLeft(timer, action.now);
      const next = Math.min(left + MINUTE, MAX_MS);
      return {
        total: Math.max(timer.total, next),
        remaining: next,
        endsAt: timer.endsAt === null ? null : action.now + next,
      };
    }
    case "toggle":
      return timer.endsAt === null
        ? { ...timer, endsAt: action.now + timer.remaining }
        : {
            ...timer,
            remaining: timerLeft(timer, action.now),
            endsAt: null,
          };
    case "reset":
      return { ...timer, remaining: timer.total, endsAt: null };
  }
}

/** `3:05`。1秒未満の残りは切り上げる（0になった瞬間に0:00になる）。 */
export function timerText(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
