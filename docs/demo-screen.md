# デモ画面

通常の画面とは別に、タッチで操作できるデモ用の画面。通常の画面の表示・動作は変えない。設計の正本（要件・UI設計等）には含めず、使ってみた結果を後のIssueの検討に使う。

## 1. 内容

- 入口：`http://127.0.0.1/demo.html`（通常の画面は`/`のまま）
- 画面（7つ）：ホーム・予定・天気・週間・カレンダー・くらし（買い物メモ・ごみの日・支払い）・タイマー
- デザイン（4つ。内容は同じ）：よる・かみ・そら・ポップ

| 操作                 | 動き                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------- |
| 画面の名前のボタン   | その画面を開く                                                                         |
| 左右のスワイプ       | 隣の画面へ動く                                                                         |
| 「デザイン」のボタン | デザイン、自動めくり、画面を暗く、予定と天気のデータ、デモの終了を選ぶシートが開く     |
| 何もしない           | 10秒ごとに次の画面へ動く。触った後は30秒待つ。タイマーの画面とシートを開いた間は止まる |

デザイン・データの種類・自動めくりの設定は、Chromiumのプロファイルに残る。買い物のチェックとタイマーは、開き直すと元に戻る。タイマーの終わりは画面の表示だけで知らせる（音は出ない）。

## 2. データ

- 時計・予定・天気は、通常の画面と同じ表示用APIの実データ。取得できないときは、その旨を表示する（デモデータへ自動では切り替えない）。時刻を確認できない間は、時計・予定・天気を表示しない。
- カレンダーの予定・買い物メモ・ごみの日・支払いは合成データで、「デモデータ」の札を付ける。
- 「予定と天気」を「デモデータ」にすると、予定・天気も合成データになる。人に見せるときに自分の予定を出したくない場合や、ネットワークがない場所で使う。このときの時計は、Piの時計をそのまま表示する（時刻の正しさは確認しない）。

## 3. Piで開く・戻す

`signage`として、SSHで実行する。

開く（Piを再起動すると、通常の画面に戻る）：

```sh
systemctl --user set-environment HDS_KIOSK_SCREEN=demo
systemctl --user restart home-digital-signage-kiosk
```

通常の画面へ戻す：

```sh
systemctl --user unset-environment HDS_KIOSK_SCREEN
systemctl --user restart home-digital-signage-kiosk
```

画面の「デザイン」→「デモを終える」でも、通常の画面を表示できる。左上の「デモへ戻る」を押すと、デモ画面に戻る（動いていたタイマーは止まる）。環境変数が残っている間は、Kioskを再起動するとデモ画面が開く。

電源を入れ直してもデモ画面を開きたいとき（キーボードやSSHを使えない場所へ持っていくとき）：

```sh
mkdir -p ~/.config/systemd/user/home-digital-signage-kiosk.service.d
printf '[Service]\nEnvironment=HDS_KIOSK_SCREEN=demo\n' > ~/.config/systemd/user/home-digital-signage-kiosk.service.d/demo.conf
systemctl --user daemon-reload
systemctl --user restart home-digital-signage-kiosk
```

やめるときは、`demo.conf`を削除して、`daemon-reload`とKioskの再起動を行う。

## 4. 開発

- コードは`src/frontend/demo/`と`src/frontend/demo.html`。デザインの違いは`demo.css`だけで付ける。デザインを足すときは、`demo-state.ts`の`DESIGNS`と、`demo.css`の`.d-<id>`・`.d-swatch-<id>`を足す。
- `npm run dev:frontend`の後、`http://localhost:5173/demo.html`で開く。
- `npm run build:frontend`は、通常の画面のBuildの後に、デモ画面のBuildを同じ出力先へ書き足す。Buildを分けているのは、通常の画面の成果物を、デモ画面の有無で変えないため。
- 配置・切替・切戻しは[運用手順書 4章](operations.md)と同じ。
