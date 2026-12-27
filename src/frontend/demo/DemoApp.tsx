import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { useTimeAvailability } from "../clock/useTimeAvailability";
import { fitScreen } from "../layout/scale";
import {
  useMinuteNow,
  usePublishedStates,
} from "../published-state/usePublishedStates";
import { tokyoDate } from "../schedule/schedule-state";
import { signageModel } from "../signage-model";
import { demoSnapshot } from "./demo-data";
import {
  autoDelay,
  demoReducer,
  DESIGNS,
  initialState,
  parseSettings,
  SCREENS,
  SETTINGS_KEY,
  swipeStep,
  type DemoAction,
  type DemoState,
  type ScreenId,
} from "./demo-state";
import { DemoIcon, type DemoIconName } from "./icons";
import {
  CalendarScreen,
  HomeScreen,
  MemoScreen,
  MiniClock,
  ScheduleScreen,
  TimerScreen,
  WeatherScreen,
  WeekScreen,
} from "./screens";
import {
  INITIAL_TIMER,
  timerDone,
  timerLeft,
  timerReducer,
  timerText,
} from "./timer";

const ICONS: Readonly<Record<ScreenId, DemoIconName>> = {
  home: "home",
  schedule: "list",
  weather: "sun",
  week: "week",
  calendar: "calendar",
  memo: "memo",
  timer: "timer",
};

function loadSettings() {
  try {
    return parseSettings(window.localStorage.getItem(SETTINGS_KEY));
  } catch {
    return parseSettings(null);
  }
}

/** 画面のウィンドウへの合わせ方は通常画面（layout/scale.ts）と同じ。 */
function useFit() {
  const current = () => fitScreen(window.innerWidth, window.innerHeight);
  const [fit, setFit] = useState(current);
  useEffect(() => {
    const onResize = () => setFit(current());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return fit;
}

/** 単調時計（ms）。`active`の間だけ、0.25秒ごとに更新する。 */
function useMonotonic(active: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/** デモ画面（docs/demo-screen.md）。通常画面とは別の入口（/demo.html）で開く。 */
export function DemoApp({ onExit }: { readonly onExit: () => void }) {
  const [state, dispatch] = useReducer(demoReducer, null, () =>
    initialState(loadSettings()),
  );
  const [timer, timerDispatch] = useReducer(timerReducer, INITIAL_TIMER);
  const [bought, setBought] = useState<ReadonlySet<string>>(new Set());
  const fit = useFit();
  const live = usePublishedStates();
  const tick = useMinuteNow();
  const time = useTimeAvailability();
  const mono = useMonotonic(timer.endsAt !== null);

  const now = Math.max(tick, live.at, time.changedAt);
  const { source, design, auto, screen, touches } = state;
  const model = useMemo(
    () => signageModel(source === "demo" ? demoSnapshot(now) : live, now),
    [source, live, now],
  );
  const current = model.todayWeather.current;
  const sky =
    current.kind === "shown"
      ? `${current.value.category}${current.value.night ? "-night" : ""}`
      : "cloudy";

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ design, source, auto }),
      );
    } catch {
      // 保存できなくても、表示と操作は続ける。
    }
  }, [design, source, auto]);

  const delay = autoDelay(state);
  useEffect(() => {
    if (delay === null) return;
    const id = window.setTimeout(
      () => dispatch({ type: "autoAdvance" }),
      delay,
    );
    return () => window.clearTimeout(id);
  }, [delay, screen, touches]);

  // 長押しのメニューを出さない（ピンチの拡大はCSSのtouch-actionで止める）。
  // touchmoveも止める。止めないと、Chromiumが素早いスワイプを慣性スクロールとみなし、
  // その後の1秒ほど、最初のタップをclickにしない。
  useEffect(() => {
    const prevent = (event: Event) => event.preventDefault();
    window.addEventListener("contextmenu", prevent);
    window.addEventListener("touchmove", prevent, { passive: false });
    return () => {
      window.removeEventListener("contextmenu", prevent);
      window.removeEventListener("touchmove", prevent);
    };
  }, []);

  const press = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const onPointerDown = (event: PointerEvent) => {
    press.current = { x: event.clientX, y: event.clientY };
    swiped.current = false;
    dispatch({ type: "touch" });
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = press.current;
    press.current = null;
    if (start === null || state.sheet) return;
    const step = swipeStep(event.clientX - start.x, event.clientY - start.y);
    if (step === null) return;
    swiped.current = true;
    dispatch({ type: "swipe", step });
  };

  const toggleBought = (item: string) =>
    setBought((set) => {
      const next = new Set(set);
      if (!next.delete(item)) next.add(item);
      return next;
    });

  // 実データのときは、通常画面と同じく、時刻を確認できるまで日付に関わる内容を出さない（R-01）。
  const timeOk = source === "demo" || time.availability === "available";
  const props = { model, source, today: tokyoDate(now) };
  const content = () => {
    if (screen === "timer")
      return <TimerScreen timer={timer} now={mono} dispatch={timerDispatch} />;
    if (!timeOk)
      return (
        <section className="d-card d-card-notice">
          <h2>時刻を合わせています</h2>
          <p>ネットにつながると自動で表示します</p>
          <button
            type="button"
            onClick={() => dispatch({ type: "source", source: "demo" })}
          >
            デモデータで表示する
          </button>
        </section>
      );
    switch (screen) {
      case "home":
        return <HomeScreen {...props} />;
      case "schedule":
        return <ScheduleScreen {...props} />;
      case "weather":
        return <WeatherScreen {...props} />;
      case "week":
        return <WeekScreen {...props} />;
      case "calendar":
        return <CalendarScreen {...props} />;
      case "memo":
        return (
          <MemoScreen
            today={props.today}
            bought={bought}
            onToggle={toggleBought}
          />
        );
    }
  };

  return (
    <main
      className={`d-screen d-${design} sky-${sky} on-${screen}`}
      style={{
        transform: `translate(${fit.offsetX}px, ${fit.offsetY}px) scale(${fit.scale})`,
      }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (press.current = null)}
      onClickCapture={(event) => {
        // スワイプの終わりを、ボタンのタップとして扱わない。
        if (swiped.current) event.stopPropagation();
        swiped.current = false;
      }}
    >
      <nav className="d-nav" aria-label="画面の切替">
        {SCREENS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-current={s.id === screen ? "page" : undefined}
            onClick={() => dispatch({ type: "go", screen: s.id })}
          >
            <DemoIcon name={ICONS[s.id]} />
            {s.id === "timer" && timer.endsAt !== null
              ? timerText(timerLeft(timer, mono))
              : s.label}
          </button>
        ))}
        <button
          type="button"
          className="d-nav-design"
          onClick={() => dispatch({ type: "sheet", open: true })}
        >
          <DemoIcon name="palette" />
          デザイン
        </button>
      </nav>
      <div className="d-main">
        {screen !== "home" && (
          <header className="d-head">
            <h1>{SCREENS.find((s) => s.id === screen)?.label}</h1>
            {timeOk && <MiniClock />}
          </header>
        )}
        <div key={screen} className="d-content">
          {content()}
        </div>
      </div>
      {state.dim && <div className="d-dim" />}
      {state.sheet && (
        <Sheet state={state} dispatch={dispatch} onExit={onExit} />
      )}
      {timerDone(timer, mono) && (
        <button
          type="button"
          className="d-alarm"
          onClick={() => timerDispatch({ type: "reset" })}
        >
          <b>時間です</b>
          <span>タップで止める</span>
        </button>
      )}
    </main>
  );
}

function Sheet({
  state,
  dispatch,
  onExit,
}: {
  readonly state: DemoState;
  readonly dispatch: (action: DemoAction) => void;
  readonly onExit: () => void;
}) {
  const demo = state.source === "demo";
  return (
    <>
      <button
        type="button"
        className="d-sheet-back"
        aria-label="閉じる"
        onClick={() => dispatch({ type: "sheet", open: false })}
      />
      <section className="d-sheet" aria-label="デザインと設定">
        <div className="d-designs">
          {DESIGNS.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`d-swatch-${d.id}`}
              aria-pressed={d.id === state.design}
              onClick={() => dispatch({ type: "design", design: d.id })}
            >
              <b>{d.label}</b>
              <span>{d.note}</span>
            </button>
          ))}
        </div>
        <div className="d-options">
          <button
            type="button"
            aria-pressed={state.auto}
            onClick={() => dispatch({ type: "toggleAuto" })}
          >
            自動めくり
            <span>{state.auto ? "オン" : "オフ"}</span>
          </button>
          <button
            type="button"
            aria-pressed={state.dim}
            onClick={() => dispatch({ type: "toggleDim" })}
          >
            画面を暗く
            <span>{state.dim ? "オン" : "オフ"}</span>
          </button>
          <button
            type="button"
            aria-pressed={demo}
            onClick={() =>
              dispatch({ type: "source", source: demo ? "live" : "demo" })
            }
          >
            予定と天気
            <span>{demo ? "デモデータ" : "実データ"}</span>
          </button>
          <button type="button" onClick={onExit}>
            デモを終える
            <span>いつもの画面へ</span>
          </button>
          <button
            type="button"
            className="is-primary"
            onClick={() => dispatch({ type: "sheet", open: false })}
          >
            閉じる
          </button>
        </div>
      </section>
    </>
  );
}
