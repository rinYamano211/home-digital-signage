// デモ画面の画面・デザイン・設定の状態（docs/demo-screen.md）。Reactに依存しない純粋関数。

export const SCREENS = [
  { id: "home", label: "ホーム" },
  { id: "schedule", label: "予定" },
  { id: "weather", label: "天気" },
  { id: "week", label: "週間" },
  { id: "calendar", label: "カレンダー" },
  { id: "memo", label: "くらし" },
  { id: "timer", label: "タイマー" },
] as const;
export type ScreenId = (typeof SCREENS)[number]["id"];

export const DESIGNS = [
  { id: "yoru", label: "よる", note: "落ち着いた暗い色" },
  { id: "kami", label: "かみ", note: "紙の手帳のような明るい色" },
  { id: "sora", label: "そら", note: "天気で背景が変わる" },
  { id: "pop", label: "ポップ", note: "はっきりした色のブロック" },
] as const;
export type DesignId = (typeof DESIGNS)[number]["id"];

/** `live`：表示用APIの実データ。`demo`：予定・天気も合成データにする。 */
export type DataSource = "live" | "demo";

/** 触った後、自動めくりを止めておく時間。 */
export const HOLD_MS = 30_000;
/** 自動めくりで1画面を表示する時間。 */
export const DWELL_MS = 10_000;

export type DemoSettings = {
  readonly design: DesignId;
  readonly source: DataSource;
  readonly auto: boolean;
};
export type DemoState = DemoSettings & {
  readonly screen: ScreenId;
  readonly dim: boolean;
  /** デザイン・設定のシートを開いているか。 */
  readonly sheet: boolean;
  /** 触った回数。触るたびに自動めくりの待ち時間を数え直すために使う。 */
  readonly touches: number;
  /** 最後の画面の切替の後（または起動後）に触ったか。 */
  readonly held: boolean;
};

export type DemoAction =
  | { readonly type: "touch" }
  | { readonly type: "go"; readonly screen: ScreenId }
  | { readonly type: "swipe"; readonly step: 1 | -1 }
  | { readonly type: "autoAdvance" }
  | { readonly type: "design"; readonly design: DesignId }
  | { readonly type: "source"; readonly source: DataSource }
  | { readonly type: "toggleAuto" }
  | { readonly type: "toggleDim" }
  | { readonly type: "sheet"; readonly open: boolean };

export const DEFAULT_SETTINGS: DemoSettings = {
  design: "yoru",
  source: "live",
  auto: true,
};

export const SETTINGS_KEY = "hds-demo-settings";

/** 保存した設定を読む。読めない値・知らない値は既定に戻す。 */
export function parseSettings(raw: string | null): DemoSettings {
  let value: unknown;
  try {
    value = raw === null ? null : JSON.parse(raw);
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (typeof value !== "object" || value === null) return DEFAULT_SETTINGS;
  const { design, source, auto } = value as Record<string, unknown>;
  return {
    design: DESIGNS.find((d) => d.id === design)?.id ?? DEFAULT_SETTINGS.design,
    source: source === "demo" || source === "live" ? source : "live",
    auto: typeof auto === "boolean" ? auto : DEFAULT_SETTINGS.auto,
  };
}

export function initialState(settings: DemoSettings): DemoState {
  return {
    ...settings,
    screen: "home",
    dim: false,
    sheet: false,
    touches: 0,
    held: false,
  };
}

/** 並び順で隣の画面。端の次は反対の端に戻る。 */
export function neighbor(screen: ScreenId, step: 1 | -1): ScreenId {
  const index = SCREENS.findIndex((s) => s.id === screen);
  return SCREENS[(index + step + SCREENS.length) % SCREENS.length]!.id;
}

/** 自動めくりの次の画面。タイマーは操作する画面なので飛ばす。 */
export function nextAuto(screen: ScreenId): ScreenId {
  const next = neighbor(screen, 1);
  return next === "timer" ? neighbor(next, 1) : next;
}

/** 次の自動めくりまでの時間。めくらないときは`null`。 */
export function autoDelay(state: DemoState): number | null {
  if (!state.auto || state.sheet || state.screen === "timer") return null;
  return state.held ? HOLD_MS : DWELL_MS;
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case "touch":
      return { ...state, touches: state.touches + 1, held: true };
    case "go":
      return { ...state, screen: action.screen, sheet: false };
    case "swipe":
      return { ...state, screen: neighbor(state.screen, action.step) };
    case "autoAdvance":
      return { ...state, screen: nextAuto(state.screen), held: false };
    case "design":
      return { ...state, design: action.design };
    case "source":
      return { ...state, source: action.source };
    case "toggleAuto":
      return { ...state, auto: !state.auto };
    case "toggleDim":
      return { ...state, dim: !state.dim };
    case "sheet":
      return { ...state, sheet: action.open };
  }
}

/** 横に大きく動かしたときだけスワイプとみなす（px）。 */
const SWIPE_MIN_PX = 80;
export function swipeStep(dx: number, dy: number): 1 | -1 | null {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 2)
    return null;
  return dx < 0 ? 1 : -1;
}
