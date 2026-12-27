import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  addDays,
  dayRows,
  daysUntil,
  demoEvents,
  demoSnapshot,
  monthCells,
  monthStart,
  nextGarbage,
} from "../../src/frontend/demo/demo-data";
import {
  autoDelay,
  DEFAULT_SETTINGS,
  demoReducer,
  DESIGNS,
  DWELL_MS,
  HOLD_MS,
  initialState,
  neighbor,
  nextAuto,
  parseSettings,
  SCREENS,
  swipeStep,
  type DemoAction,
  type ScreenId,
} from "../../src/frontend/demo/demo-state";
import { HomeScreen, WeatherScreen } from "../../src/frontend/demo/screens";
import {
  INITIAL_TIMER,
  timerDone,
  timerLeft,
  timerReducer,
  timerText,
} from "../../src/frontend/demo/timer";
import { parsePublishedStates } from "../../src/frontend/published-state/schema";
import { scheduleList } from "../../src/frontend/schedule/schedule-state";
import { signageModel } from "../../src/frontend/signage-model";

const H = 3_600_000;
const NOW = Date.parse("2026-12-27T11:42:00+09:00");

describe("demo state", () => {
  const run = (...actions: DemoAction[]) =>
    actions.reduce(demoReducer, initialState(DEFAULT_SETTINGS));

  it("offers at least three designs with the same screens", () => {
    expect(DESIGNS.length).toBeGreaterThanOrEqual(3);
    for (const { id } of DESIGNS)
      expect(
        run({ type: "go", screen: "week" }, { type: "design", design: id }),
      ).toMatchObject({ design: id, screen: "week" });
  });

  it("moves to the neighbouring screen by swipe and wraps around", () => {
    expect(neighbor("home", 1)).toBe("schedule");
    expect(neighbor("home", -1)).toBe("timer");
    expect(neighbor("timer", 1)).toBe("home");
    expect(swipeStep(-200, 20)).toBe(1);
    expect(swipeStep(200, 20)).toBe(-1);
    expect(swipeStep(-60, 0)).toBeNull();
    expect(swipeStep(-120, 100)).toBeNull();
  });

  it("goes round every screen but the timer automatically", () => {
    const seen: ScreenId[] = ["home"];
    for (let s = nextAuto("home"); s !== "home"; s = nextAuto(s)) seen.push(s);
    expect(seen).toEqual(SCREENS.map((s) => s.id).filter((s) => s !== "timer"));
  });

  it("waits longer after a touch, and stops on the timer and the sheet", () => {
    expect(autoDelay(run())).toBe(DWELL_MS);
    expect(autoDelay(run({ type: "touch" }))).toBe(HOLD_MS);
    expect(autoDelay(run({ type: "touch" }, { type: "autoAdvance" }))).toBe(
      DWELL_MS,
    );
    expect(autoDelay(run({ type: "go", screen: "timer" }))).toBeNull();
    expect(autoDelay(run({ type: "sheet", open: true }))).toBeNull();
    expect(autoDelay(run({ type: "toggleAuto" }))).toBeNull();
  });

  it("restores saved settings and ignores broken ones", () => {
    const saved = { design: "pop", source: "demo", auto: false };
    expect(parseSettings(JSON.stringify(saved))).toEqual(saved);
    for (const raw of [null, "", "{", "null", "1", '{"design":"x","auto":1}'])
      expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });
});

describe("demo timer", () => {
  it("counts down, pauses, resumes, and finishes", () => {
    let t = timerReducer(INITIAL_TIMER, { type: "set", minutes: 1 });
    t = timerReducer(t, { type: "toggle", now: 1000 });
    expect(timerLeft(t, 11_000)).toBe(50_000);
    t = timerReducer(t, { type: "toggle", now: 11_000 });
    expect(timerLeft(t, 99_000)).toBe(50_000);
    t = timerReducer(t, { type: "toggle", now: 100_000 });
    expect(timerDone(t, 149_999)).toBe(false);
    expect(timerDone(t, 150_000)).toBe(true);
    expect(timerReducer(t, { type: "reset" })).toEqual({
      total: 60_000,
      remaining: 60_000,
      endsAt: null,
    });
  });

  it("adds a minute while running, up to an hour", () => {
    let t = timerReducer(INITIAL_TIMER, { type: "toggle", now: 0 });
    t = timerReducer(t, { type: "addMinute", now: 60_000 });
    expect(timerLeft(t, 60_000)).toBe(180_000);
    for (let i = 0; i < 100; i++)
      t = timerReducer(t, { type: "addMinute", now: 60_000 });
    expect(timerLeft(t, 60_000)).toBe(H);
  });

  it("formats the remaining time", () => {
    expect([0, 1, 59_001, 185_000, 600_000].map(timerText)).toEqual([
      "0:00",
      "0:01",
      "1:00",
      "3:05",
      "10:00",
    ]);
  });
});

describe("demo data", () => {
  it("has the shape of the real API at any hour of the day", () => {
    for (let h = 0; h < 24; h++) {
      const now = NOW + h * H;
      const { states, status } = demoSnapshot(now);
      expect(
        Object.keys(parsePublishedStates({ schemaVersion: 1, states }) ?? {}),
      ).toHaveLength(5);
      const model = signageModel({ states, status, at: now }, now);
      expect([...model.displayable].sort()).toEqual([
        "schedule",
        "todayWeather",
        "weeklyWeather",
      ]);
      expect(
        model.schedule.kind === "list" && model.schedule.list.ongoing,
      ).toHaveLength(1);
    }
  });

  it("keeps ongoing and later events when the day has too many rows", () => {
    const list = scheduleList(
      { date: "2026-12-27", events: demoEvents(NOW) },
      NOW,
    );
    expect(dayRows(list, 9)).toMatchObject({ hidden: 0 });
    const { rows, hidden } = dayRows(list, 4);
    expect(rows.map((r) => r.phase)).toEqual([
      "ongoing",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(hidden).toBe(2);
    expect(dayRows(list, 2)).toMatchObject({ hidden: 4 });
  });

  it("builds months across the year end and leap days", () => {
    expect(monthStart("2026-12-27", 1)).toBe("2027-01-01");
    expect(monthStart("2026-01-31", -1)).toBe("2025-12-01");
    const cells = monthCells("2028-02-01");
    expect(cells.length % 7).toBe(0);
    expect(cells.filter(Boolean)).toHaveLength(29);
    expect(cells.indexOf("2028-02-01")).toBe(2); // Tuesday
  });

  it("lists the next collection days from today", () => {
    expect(nextGarbage("2026-12-27", 3)).toEqual([
      { date: "2026-12-28", kind: "燃えるごみ" },
      { date: "2026-12-30", kind: "プラスチック" },
      { date: "2026-12-31", kind: "燃えるごみ" },
    ]);
    expect(daysUntil("2026-12-27", "2026-12-27")).toBe("今日");
    expect(daysUntil("2026-12-27", addDays("2026-12-27", 1))).toBe("明日");
    expect(daysUntil("2026-12-27", "2027-01-04")).toBe("あと8日");
  });
});

describe("demo markup", () => {
  const model = signageModel(demoSnapshot(NOW), NOW);
  const home = (source: "live" | "demo") =>
    renderToStaticMarkup(
      createElement(HomeScreen, { model, source, today: "2026-12-27" }),
    );
  const count = (html: string, text: string) => html.split(text).length - 1;

  it("marks synthetic cards, and credits Open-Meteo for real weather", () => {
    expect(count(home("demo"), "デモデータ")).toBe(3);
    expect(home("demo")).not.toContain("Open-Meteo");
    // Real data: only the garbage card stays synthetic.
    expect(count(home("live"), "デモデータ")).toBe(1);
    expect(home("live")).toContain("Weather data by Open-Meteo.com");
  });

  it("says so when the real data is missing, without falling back to demo data", () => {
    const missing = signageModel(
      { status: "neverReceived", states: {}, at: NOW },
      NOW,
    );
    const html = renderToStaticMarkup(
      createElement(WeatherScreen, {
        model: missing,
        source: "live",
        today: "2026-12-27",
      }),
    );
    expect(html).toContain("現在の天気を取得できません");
    expect(html).toContain("時間ごとの天気を取得できません");
    expect(html).not.toContain("デモデータ");
  });
});
