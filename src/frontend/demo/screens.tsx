// デモ画面の各画面の中身。デザインごとの違いはdemo.cssだけで付け、ここでは内容だけを書く。
import { useState, type ReactNode } from "react";
import { useClockText } from "../clock/useClockText";
import { WeatherIcon } from "../icons/WeatherIcons";
import type {
  ScheduleView,
  Staleness,
  TimedRow,
} from "../schedule/schedule-state";
import type { SignageModel } from "../signage-model";
import {
  WEATHER_NAMES,
  type PartView,
  type RainView,
  type TodayWeatherView,
} from "../weather/weather-state";
import {
  calendarEvents,
  dayRows,
  daysUntil,
  monthCells,
  monthDay,
  monthStart,
  nextGarbage,
  PAYMENTS,
  addDays,
  SHOPPING,
  weekdayName,
  weekdayOf,
} from "./demo-data";
import type { DataSource } from "./demo-state";
import { DemoIcon } from "./icons";
import {
  TIMER_PRESETS,
  timerLeft,
  timerText,
  type TimerAction,
  type TimerState,
} from "./timer";

export type ScreenProps = {
  readonly model: SignageModel;
  readonly source: DataSource;
  /** JSTの今日（YYYY-MM-DD）。 */
  readonly today: string;
};

function Card({
  name,
  title,
  demo = false,
  stale = null,
  children,
}: {
  readonly name: string;
  readonly title?: string;
  /** 合成データで表示しているカード。「デモデータ」の札を付ける。 */
  readonly demo?: boolean;
  readonly stale?: Staleness;
  readonly children: ReactNode;
}) {
  return (
    <section className={`d-card d-card-${name}`}>
      {(title !== undefined || demo || stale) && (
        <header className="d-card-head">
          {title !== undefined && <h2>{title}</h2>}
          {stale && (
            <span className="d-chip is-stale">
              ↻ 更新待ち・{stale.since}時点
            </span>
          )}
          {demo && <span className="d-chip">デモデータ</span>}
        </header>
      )}
      {children}
    </section>
  );
}

const Message = ({ children }: { readonly children: ReactNode }) => (
  <p className="d-message">{children}</p>
);

const partMessage = (view: PartView<unknown>, subject: string) => (
  <Message>
    {view.kind === "loading"
      ? `${subject}を取得しています`
      : `${subject}を取得できません`}
  </Message>
);

const staleOf = (
  view: PartView<unknown> | ScheduleView | RainView,
): Staleness => ("stale" in view ? view.stale : null);

function Clock() {
  const { date, time } = useClockText();
  return (
    <section className="d-card d-card-clock">
      <div className="d-clock-date">{date}</div>
      <div className="d-clock-time">{time}</div>
    </section>
  );
}

/** ホーム以外の画面の上に、常に時計を出す。 */
export function MiniClock() {
  const { date, time } = useClockText();
  return (
    <div className="d-mini-clock">
      <b>{time}</b>
      <span>{date}</span>
    </div>
  );
}

function rainText(view: RainView): string {
  switch (view.kind) {
    case "loading":
      return "雨の予報を取得しています";
    case "unavailable":
      return "雨の予報を取得できません";
    case "waiting":
      return `雨の予報は更新待ち（${view.since}時点）`;
    case "shown":
      if (view.band.kind === "none") return "1時間以内の雨の予報はありません";
      if (view.band.kind === "passed") return "雨の予報時刻を過ぎました";
      return view.band.remaining === null
        ? view.band.text
        : `${view.band.text}（${view.band.remaining}）`;
  }
}

function Rain({ view }: { readonly view: RainView }) {
  const wet = view.kind === "shown" && view.band.kind === "rain";
  return (
    <div className={`d-rain ${wet ? "is-wet" : ""}`}>
      <WeatherIcon category={wet ? "rain" : "cloudy"} night={false} />
      <span>{rainText(view)}</span>
      {view.kind === "shown" && view.stale && (
        <small>↻ {view.stale.since}時点</small>
      )}
    </div>
  );
}

function CurrentWeather({ view }: { readonly view: TodayWeatherView }) {
  const { current, highLow } = view;
  return (
    <>
      {current.kind === "shown" ? (
        <div className="d-now">
          <WeatherIcon
            category={current.value.category}
            night={current.value.night}
          />
          <b>{current.value.temperature}°</b>
          <div>
            <strong>{WEATHER_NAMES[current.value.category]}</strong>
            {highLow && (
              <span>
                最高 {highLow.max}°<br />
                最低 {highLow.min}°
              </span>
            )}
          </div>
        </div>
      ) : (
        partMessage(current, "現在の天気")
      )}
      <Rain view={view.rain} />
    </>
  );
}

function Row({ row, big }: { readonly row: TimedRow; readonly big?: string }) {
  return (
    <li className={`d-row is-${row.phase} ${big ? "is-big" : ""}`}>
      {big && <em>{big}</em>}
      <time>{row.time}</time>
      <span>
        {row.title}
        {row.until}
      </span>
    </li>
  );
}

function scheduleMessage(view: ScheduleView): string | null {
  switch (view.kind) {
    case "loading":
      return "予定を取得しています";
    case "unavailable":
      return "予定を取得できません";
    case "empty":
      return "本日の予定はありません";
    case "list":
      return null;
  }
}

export function HomeScreen({ model, source, today }: ScreenProps) {
  const demo = source === "demo";
  const { schedule, todayWeather } = model;
  const message = scheduleMessage(schedule);
  const list = schedule.kind === "list" ? schedule.list : null;
  const upcoming = list
    ? [...list.ongoing, ...(list.next ? [list.next] : [])]
    : [];
  return (
    <div className="d-home">
      <Clock />
      <Card
        name="weather"
        title="いまの天気"
        demo={demo}
        stale={staleOf(todayWeather.current)}
      >
        <CurrentWeather view={todayWeather} />
        {!demo && <Attribution />}
      </Card>
      <Card
        name="schedule"
        title="つぎの予定"
        demo={demo}
        stale={staleOf(schedule)}
      >
        {message !== null ? (
          <Message>{message}</Message>
        ) : upcoming.length === 0 ? (
          <Message>このあとの予定はありません</Message>
        ) : (
          <ul className="d-rows">
            {upcoming.slice(0, 2).map((row) => (
              <Row
                key={row.id}
                row={row}
                big={row.phase === "ongoing" ? "進行中" : "次の予定"}
              />
            ))}
          </ul>
        )}
      </Card>
      <Card name="garbage" title="ごみの日" demo>
        <ul className="d-garbage">
          {nextGarbage(today, 2).map((g) => (
            <li key={g.date}>
              <em>{daysUntil(today, g.date)}</em>
              <span>{g.kind}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

const MAX_ROWS = 9;

export function ScheduleScreen({ model, source }: ScreenProps) {
  const view = model.schedule;
  const message = scheduleMessage(view);
  const list = view.kind === "list" ? view.list : null;
  const { rows, hidden } = list
    ? dayRows(list, MAX_ROWS - (list.allDay.length > 0 ? 1 : 0))
    : { rows: [], hidden: 0 };
  const focus = list
    ? [...list.ongoing, ...(list.next ? [list.next] : [])].slice(0, 3)
    : [];
  return (
    <div className="d-split">
      <Card name="focus" title="いま・つぎ">
        {focus.length > 0 ? (
          <ul className="d-rows">
            {focus.map((row) => (
              <Row
                key={row.id}
                row={row}
                big={row.phase === "ongoing" ? "進行中" : "次の予定"}
              />
            ))}
          </ul>
        ) : (
          <Message>{message ?? "このあとの予定はありません"}</Message>
        )}
      </Card>
      <Card
        name="day"
        title="今日の予定"
        demo={source === "demo"}
        stale={staleOf(view)}
      >
        {message !== null && <Message>{message}</Message>}
        {list && list.allDay.length > 0 && (
          <div className="d-all-day">
            {list.allDay.slice(0, 3).map((chip) => (
              <span key={chip.id}>
                {"終日\u3000"}
                {chip.title}
                {chip.until}
              </span>
            ))}
          </div>
        )}
        <ul className="d-rows">
          {rows.map((row) => (
            <Row key={row.id} row={row} />
          ))}
        </ul>
        {hidden > 0 && <p className="d-more">ほか {hidden}件</p>}
      </Card>
    </div>
  );
}

const Attribution = () => (
  <p className="d-attribution">Weather data by Open-Meteo.com</p>
);

export function WeatherScreen({ model, source }: ScreenProps) {
  const demo = source === "demo";
  const { hourly, current } = model.todayWeather;
  return (
    <div className="d-split">
      <Card name="weather" title="いま" demo={demo} stale={staleOf(current)}>
        <CurrentWeather view={model.todayWeather} />
        {!demo && <Attribution />}
      </Card>
      <Card
        name="hourly"
        title="これから12時間"
        demo={demo}
        stale={staleOf(hourly)}
      >
        {hourly.kind === "shown" ? (
          <ol className="d-hours">
            {hourly.value.map((slot) => (
              <li key={slot.validAt} className={slot.dayStart ? "is-day" : ""}>
                <time>{slot.label}</time>
                <WeatherIcon category={slot.category} night={slot.night} />
                <b>{slot.temperature}°</b>
                <span className={slot.wet ? "is-wet" : ""}>
                  {slot.precipitation}%
                </span>
              </li>
            ))}
          </ol>
        ) : (
          partMessage(hourly, "時間ごとの天気")
        )}
      </Card>
    </div>
  );
}

export function WeekScreen({ model, source }: ScreenProps) {
  const demo = source === "demo";
  const view = model.weeklyWeather;
  return (
    <Card name="week" title="週間天気" demo={demo} stale={staleOf(view)}>
      {view.kind === "shown" ? (
        <ol className="d-week">
          {view.value.map((day) => (
            <li key={day.date} className={day.today ? "is-today" : ""}>
              <strong className={day.weekend ? `is-${day.weekend}` : ""}>
                {day.label}
              </strong>
              <small>{day.monthDay}</small>
              <WeatherIcon category={day.category} night={false} />
              <span>{WEATHER_NAMES[day.category]}</span>
              <b>{day.max}°</b>
              <i>{day.min}°</i>
              <span className={day.wet ? "is-wet" : ""}>
                {day.precipitation}%
              </span>
            </li>
          ))}
        </ol>
      ) : (
        partMessage(view, "週間天気")
      )}
      {!demo && <Attribution />}
    </Card>
  );
}

export function CalendarScreen({ today }: ScreenProps) {
  const [months, setMonths] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const first = monthStart(today, months);
  const selected = picked ?? today;
  const events = calendarEvents(selected);
  const move = (step: number) => () => setMonths((m) => m + step);
  return (
    <div className="d-split d-split-calendar">
      <Card name="month">
        <div className="d-month-head">
          <button type="button" aria-label="前の月" onClick={move(-1)}>
            <DemoIcon name="left" />
          </button>
          <h2>
            {Number(first.slice(0, 4))}年{Number(first.slice(5, 7))}月
          </h2>
          <button type="button" aria-label="次の月" onClick={move(1)}>
            <DemoIcon name="right" />
          </button>
        </div>
        <div className="d-month">
          {["日", "月", "火", "水", "木", "金", "土"].map((name, i) => (
            <span
              key={name}
              className={i === 0 ? "is-sun" : i === 6 ? "is-sat" : ""}
            >
              {name}
            </span>
          ))}
          {monthCells(first).map((date, i) =>
            date === null ? (
              <span key={`blank-${i}`} />
            ) : (
              <button
                key={date}
                type="button"
                aria-pressed={date === selected}
                className={[
                  date === today && "is-today",
                  weekdayOf(date) === 0 && "is-sun",
                  weekdayOf(date) === 6 && "is-sat",
                  calendarEvents(date).length > 0 && "has-event",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => setPicked(date)}
              >
                {Number(date.slice(8, 10))}
              </button>
            ),
          )}
        </div>
      </Card>
      <Card
        name="picked"
        title={`${monthDay(selected)}（${weekdayName(selected)}）`}
        demo
      >
        {events.length === 0 ? (
          <Message>予定はありません</Message>
        ) : (
          <ul className="d-picked">
            {events.map((event) => (
              <li key={event}>{event}</li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export function MemoScreen({
  today,
  bought,
  onToggle,
}: {
  readonly today: string;
  readonly bought: ReadonlySet<string>;
  readonly onToggle: (item: string) => void;
}) {
  return (
    <div className="d-memo">
      <Card name="shopping" title="買い物メモ" demo>
        <div className="d-checks">
          {SHOPPING.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={bought.has(item)}
              onClick={() => onToggle(item)}
            >
              <i>{bought.has(item) && <DemoIcon name="check" />}</i>
              {item}
            </button>
          ))}
        </div>
      </Card>
      <Card name="garbage" title="ごみの日" demo>
        <ul className="d-garbage">
          {nextGarbage(today, 3).map((g) => (
            <li key={g.date}>
              <em>{daysUntil(today, g.date)}</em>
              <span>{g.kind}</span>
              <small>
                {monthDay(g.date)}（{weekdayName(g.date)}）
              </small>
            </li>
          ))}
        </ul>
      </Card>
      <Card name="payment" title="支払い・締切" demo>
        <ul className="d-garbage">
          {PAYMENTS.map((p) => {
            const date = addDays(today, p.after);
            return (
              <li key={p.title}>
                <em>{daysUntil(today, date)}</em>
                <span>{p.title}</span>
                <small>
                  {monthDay(date)}（{weekdayName(date)}）
                </small>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

const RADIUS = 140;
const AROUND = 2 * Math.PI * RADIUS;

export function TimerScreen({
  timer,
  now,
  dispatch,
}: {
  readonly timer: TimerState;
  /** 単調時計（ms）。 */
  readonly now: number;
  readonly dispatch: (action: TimerAction) => void;
}) {
  const left = timerLeft(timer, now);
  const running = timer.endsAt !== null;
  return (
    <div className="d-split d-split-timer">
      <Card name="dial">
        <div className="d-dial">
          <svg viewBox="0 0 320 320" aria-hidden="true">
            <circle cx="160" cy="160" r={RADIUS} />
            <circle
              className="is-left"
              cx="160"
              cy="160"
              r={RADIUS}
              strokeDasharray={AROUND}
              strokeDashoffset={AROUND * (1 - left / timer.total)}
            />
          </svg>
          <b>{timerText(left)}</b>
        </div>
      </Card>
      <Card name="keys">
        <div className="d-presets">
          {TIMER_PRESETS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => dispatch({ type: "set", minutes })}
            >
              {minutes}分
            </button>
          ))}
        </div>
        <button
          type="button"
          className="is-primary"
          onClick={() => dispatch({ type: "toggle", now: performance.now() })}
        >
          {running ? "一時停止" : "スタート"}
        </button>
        <div className="d-presets">
          <button
            type="button"
            onClick={() =>
              dispatch({ type: "addMinute", now: performance.now() })
            }
          >
            ＋1分
          </button>
          <button type="button" onClick={() => dispatch({ type: "reset" })}>
            リセット
          </button>
        </div>
      </Card>
    </div>
  );
}
