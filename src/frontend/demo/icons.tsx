// デモ画面の操作用のアイコン。この画面のために描いた単純な線画（天気は通常画面と同じものを使う）。
const PATHS = {
  home: ["M4 11l8 -7l8 7", "M6 10v10h12v-10", "M10 20v-6h4v6"],
  list: ["M9 6h11", "M9 12h11", "M9 18h11", "M4 6h1", "M4 12h1", "M4 18h1"],
  sun: [
    "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0 -8",
    "M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6l1.4 1.4M19 5l-1.4 1.4M6.4 17.6l-1.4 1.4",
  ],
  week: ["M5 20v-7", "M10 20v-12", "M15 20v-9", "M20 20v-15"],
  calendar: ["M4 6h16v14h-16z", "M4 11h16", "M8 3v4", "M16 3v4"],
  memo: ["M6 3h12v18h-12z", "M9 8h6", "M9 12h6", "M9 16h3"],
  timer: ["M12 6a7.5 7.5 0 1 0 0 15a7.5 7.5 0 1 0 0 -15", "M12 9v5", "M9 2h6"],
  palette: [
    "M12 3a9 9 0 1 0 0 18c1.5 0 2 -1 1.5 -2.2c-.6 -1.5 .3 -2.8 2 -2.8h2.5a3 3 0 0 0 3 -3a9 9 0 0 0 -9 -10",
    "M8 10v.01M12 7.5v.01M16 10v.01",
  ],
  check: ["M5 12l5 5l9 -10"],
  left: ["M15 5l-7 7l7 7"],
  right: ["M9 5l7 7l-7 7"],
} as const;
export type DemoIconName = keyof typeof PATHS;

export function DemoIcon({ name }: { readonly name: DemoIconName }) {
  return (
    <svg
      className="d-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
