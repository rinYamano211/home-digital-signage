// デモ画面の合成データ（docs/demo-screen.md）。実際の予定・地点・支払いは使わない。
import type { PollingSnapshot } from "../published-state/polling";
import type { PublishedState } from "../published-state/schema";
import type { ScheduleEvent } from "../schedule/schedule-data";
import { tokyoDate, type ScheduleList } from "../schedule/schedule-state";
import type { TimedRow } from "../schedule/schedule-state";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();
/** JSTの`date`の0時（ms）。Asia/Tokyoは夏時間がない。 */
const dayStart = (date: string) => Date.parse(`${date}T00:00:00+09:00`);
export const addDays = (date: string, days: number) =>
  tokyoDate(dayStart(date) + days * DAY);
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;
/** 曜日（0が日曜）。 */
export const weekdayOf = (date: string) =>
  new Date(dayStart(date) + 9 * HOUR).getUTCDay();
export const weekdayName = (date: string) => WEEKDAYS[weekdayOf(date)]!;
export const monthDay = (date: string) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

function state(now: number, data: Record<string, unknown>): PublishedState {
  return {
    data,
    meta: {
      dataUpdatedAt: iso(now - 2 * MIN),
      expiresAt: iso(now + 6 * HOUR),
      lastAttemptAt: iso(now - 2 * MIN),
      lastAttemptResult: "success",
      publishedAt: iso(now - 2 * MIN),
      dataSource: "externalApi",
    },
  };
}

/** 今日の予定。3時間の区切りを基準にし、いつ開いても進行中・次の予定が出るようにする。 */
export function demoEvents(now: number): ScheduleEvent[] {
  const today = tokyoDate(now);
  const start = dayStart(today);
  const anchor = Math.floor(now / (3 * HOUR)) * 3 * HOUR;
  const timed = (id: string, title: string, from: number, hours: number) => ({
    id,
    title,
    allDay: false as const,
    startAt: iso(anchor + from * HOUR),
    endAt: iso(anchor + (from + hours) * HOUR),
  });
  return [
    {
      id: "demo-all",
      title: "図書館の本の返却日",
      allDay: true,
      startDate: today,
      endDateExclusive: addDays(today, 1),
    },
    ...[
      timed("demo-1", "洗濯", -5, 0.5),
      timed("demo-2", "オンライン会議", -2, 1),
      timed("demo-3", "大掃除", 0, 3),
      timed("demo-4", "荷物の受け取り", 3.5, 0.5),
      timed("demo-5", "夕食の買い出し", 4.5, 1),
      timed("demo-6", "映画の時間", 6, 2),
    ].filter((e) => {
      const at = Date.parse(e.startAt);
      return at >= start && at < start + DAY;
    }),
  ];
}

/** 表示用APIと同じ形の合成データ。表示の組み立ては通常画面と同じ関数（signageModel）を使う。 */
export function demoSnapshot(now: number): PollingSnapshot {
  const today = tokyoDate(now);
  const first = Math.ceil(now / HOUR) * HOUR;
  const hour = new Date(now + 9 * HOUR).getUTCHours();
  return {
    status: "received",
    at: now,
    states: {
      schedule: state(now, { date: today, events: demoEvents(now) }),
      currentWeather: state(now, {
        temperatureC: 9.2,
        weatherCode: 1,
        isDay: hour >= 6 && hour < 18,
        validAt: iso(Math.floor(now / (15 * MIN)) * 15 * MIN),
      }),
      hourlyWeather: state(now, {
        hours: Array.from({ length: 24 }, (_, i) => {
          const h = new Date(first + i * HOUR + 9 * HOUR).getUTCHours();
          return {
            validAt: iso(first + i * HOUR),
            temperatureC: 7 + 5 * Math.cos(((h - 14) / 24) * 2 * Math.PI),
            weatherCode: [1, 2, 61, 61, 3, 2, 1, 0][i % 8]!,
            precipitationProbability: [10, 30, 70, 60, 40, 20, 10, 0][i % 8]!,
          };
        }),
      }),
      rainForecast: state(now, {
        status: "dry",
        intensity: "light",
        rainStartAt: iso(now + 40 * MIN),
        rainEndAt: null,
        forecastUntil: iso(now + 60 * MIN),
      }),
      weeklyWeather: state(now, {
        days: Array.from({ length: 7 }, (_, i) => ({
          date: addDays(today, i),
          weatherCode: [1, 0, 3, 61, 71, 2, 0][i]!,
          temperatureMaxC: [12, 13, 10, 8, 4, 7, 11][i]!,
          temperatureMinC: [3, 2, 4, 3, -1, -2, 1][i]!,
          precipitationProbability: [30, 0, 40, 80, 70, 20, 10][i]!,
        })),
      }),
    },
  };
}

/** 一覧に出す行。多い日は、終わった予定を古い順に省き、それでも多ければ遅い予定を省く。 */
export function dayRows(
  list: ScheduleList,
  max: number,
): { readonly rows: readonly TimedRow[]; readonly hidden: number } {
  const rest = [
    ...list.ongoing,
    ...(list.next ? [list.next] : []),
    ...list.later,
  ];
  const endedRoom = Math.max(0, max - rest.length);
  const ended = endedRoom === 0 ? [] : list.ended.slice(-endedRoom);
  const rows = [...ended, ...rest].slice(0, max);
  return { rows, hidden: list.ended.length + rest.length - rows.length };
}

export type Garbage = { readonly date: string; readonly kind: string };
const GARBAGE: Readonly<Record<number, string>> = {
  1: "燃えるごみ",
  3: "プラスチック",
  4: "燃えるごみ",
  5: "びん・缶",
};
/** 今日からの、ごみの収集日。 */
export function nextGarbage(today: string, count: number): Garbage[] {
  const days: Garbage[] = [];
  for (let i = 0; days.length < count; i++) {
    const date = addDays(today, i);
    const kind = GARBAGE[weekdayOf(date)];
    if (kind !== undefined) days.push({ date, kind });
  }
  return days;
}
/** `今日`・`明日`・`あと3日`。 */
export function daysUntil(today: string, date: string): string {
  const days = Math.round((dayStart(date) - dayStart(today)) / DAY);
  return days === 0 ? "今日" : days === 1 ? "明日" : `あと${days}日`;
}

export const SHOPPING = [
  "牛乳",
  "たまご",
  "食パン",
  "トイレットペーパー",
  "みかん",
  "洗剤",
] as const;

export const PAYMENTS = [
  { title: "電気代", after: 3 },
  { title: "カードの引き落とし", after: 8 },
  { title: "ネット回線", after: 15 },
] as const;

const MONTH_EVENTS: Readonly<Record<number, readonly string[]>> = {
  3: ["10:00 歯医者"],
  8: ["19:00 友人と夕食"],
  12: ["09:30 健康診断", "18:00 買い物"],
  16: ["終日 出張"],
  17: ["終日 出張"],
  21: ["13:00 美容院"],
  25: ["18:30 誕生日会"],
  29: ["10:00 部屋の片付け", "15:00 荷物の受け取り"],
};
/** カレンダーの合成の予定。日にちだけで決まる。 */
export const calendarEvents = (date: string): readonly string[] =>
  MONTH_EVENTS[Number(date.slice(8, 10))] ?? [];

/** `YYYY-MM-DD`の月を`months`だけ動かした、その月の1日。 */
export function monthStart(date: string, months: number): string {
  const index =
    Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months;
  const month = String((index % 12) + 1).padStart(2, "0");
  return `${Math.floor(index / 12)}-${month}-01`;
}
/** 日曜始まりの月のマス。前後の月のマスは`null`。 */
export function monthCells(first: string): readonly (string | null)[] {
  const cells: (string | null)[] = Array<null>(weekdayOf(first)).fill(null);
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1))
    cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
