import { useState } from "react";
import { DemoApp } from "./DemoApp";

/**
 * デモ画面と、「デモを終える」の後の通常の画面を切り替える。通常の画面はiframeで開き、
 * 戻るボタンはデモの側で重ねる。キーボードがなくてもデモへ戻れ、通常の画面のコードも変えない。
 */
export function DemoRoot() {
  const [normal, setNormal] = useState(false);
  if (!normal) return <DemoApp onExit={() => setNormal(true)} />;
  return (
    <>
      <iframe
        className="d-normal"
        src="/"
        title="いつもの画面"
        onLoad={(event) => {
          // ピンチで拡大して戻るボタンが画面の外へ出ることと、長押しのメニューを防ぐ。
          const view = event.currentTarget.contentWindow;
          const prevent = (e: Event) => e.preventDefault();
          view?.addEventListener("touchmove", prevent, { passive: false });
          view?.addEventListener("contextmenu", prevent);
        }}
      />
      <button
        type="button"
        className="d-return"
        onClick={() => setNormal(false)}
      >
        ← デモへ戻る
      </button>
    </>
  );
}
