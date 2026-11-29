# 技術スタック選定

## 1. このドキュメントの目的

Raspberry Pi 5を使用する家庭用デジタルサイネージ（Home Digital Signage）の、Issue #4「[Research] 技術スタックを選定する」における技術の選定結果を記録する。

本書では、Frontend開発・Build環境、Build・Deploy方式に加え、nginxによるProduction Serving・Reverse Proxy、HTTP Polling、Published State APIの契約を記録する。Backend技術の正式採用・条件付き採用と具体的な実現方針も記録する（現在の総括は第24章）。確定事項・暫定採用・検討中の案は各節で区別する。Issue #4全体の技術選定完了を意味しない。

Issue #1〜#3の確定事項・関連文書を正本として扱う。Architectureはarchitecture.mdに従う。採用技術、比較済みの選択肢、判断理由と未決定事項を分けて記録する。

### 1.1 関連文書と役割

- [企画書](home-digital-signage-project-plan.md)：プロジェクトの目的・構想。
- [ハードウェア検討・選定結果](hardware.md)：Issue #1のハードウェア選定。
- [MVP要件](requirements.md)：Issue #2の機能・受け入れ条件。
- [システムアーキテクチャ](architecture.md)：Issue #3のLogical Architectureの正本。責務・依存方向・StateのOwnership・起動復旧方針。
- 本書：既存Architectureを実現する技術の選定結果。
- [学習記録](learning-log.md)：他プロジェクトでも再利用できる学び。

---

## 2. 前提・要件

### 2.1 プロジェクトと表示対象

Raspberry Pi 5 2GB上で、時計・日付・曜日を常時表示し、予定・本日の天気・週間天気を切り替える、軽量な単一画面のサイネージUIを構築する。
機能・受け入れ条件の詳細は要件定義に従う。

Frontendには、Component化、State管理、保守性に加え、将来的なレイアウト・Theme・Animation・天気表示等のカスタマイズに対応できる表現自由度を求める。
エコシステム・情報量・AI駆動開発との親和性も評価する。

将来の自由度を確保することは、Future機能をMVPで先行実装することを意味しない。Theme System、Animation Plugin System、Plugin Framework等を、Futureで使う可能性だけを理由にMVPへ導入しない。

### 2.2 維持するArchitecture

Issue #3では、Display側のデータ処理・描画を概念的に以下の流れで定義している。

```text
Shared State Store
  ↓ Display側のPublished State取得
Published State
  ↓ Component State生成
Component State
  ↓
Display Component
  ↓
Rendering
```

**Display ComponentはShared State Storeを直接参照しない。**
Published State取得・Component State生成を介する責務境界を維持する。
Reactの採用は、この責務境界、StateのOwnership、依存方向を変更するものではない。

Display Componentは「何を、どう表示するか」、ContentSwitcherは「切替対象の中から、いつ・どれを表示するか」、Layoutは「どこに、どの大きさで表示するか」を担う。Clock / Date / WeekdayはContentSwitcherを経由せず直接Layoutへ配置する既存方針を維持する。

---

## 3. Frontend開発・Build環境の選定結果

**状態：確定。React + TypeScript + Viteを採用する。**

| 技術 | 役割 | 採用理由の要点 |
|---|---|---|
| React | Component-based UI / Declarative UI。StateからRenderingへの変換 | Issue #3のComponent State → Display Component → Renderingと親和性が高い。Component追加や表示のバリエーションに対応しやすい |
| TypeScript | Type Safety / Data Contractの明確化 | Published State、Component State、Metadata、Config等を型として明示できる |
| Vite | Frontend開発・Build用ツール | Development Server・HMR・Module / Asset Handlingと、静的な本番配信用成果物の生成を担う |

React、TypeScript、Viteはそれぞれ別の責務を担う。React採用とNext.js採用、Build ToolとProduction Runtimeの選定は分けて考える。

---

## 4. 各技術の役割と選定理由

### 4.1 React

ReactはComponent-based UIとDeclarative UIを提供し、Stateに基づくRenderingを担う。
Issue #3のPublished State → Component State → Display Component → Renderingという流れと親和性が高いと判断した。

Component追加、レイアウト・Theme・Animation・天気表示等のカスタマイズに対応しやすいことを評価する。具体的なUI仕様や追加ライブラリは今回選定しない。

Vanilla TypeScriptでも表現自体は可能である。ただし、UI規模が拡大するとDOM更新やState同期を自前で管理する割合が増えるため、Component Modelを持つReactを選ぶ。

React Runtimeによる追加負荷はあるが、Raspberry Pi 5 2GB上の今回の軽量な単一画面のサイネージUIでは許容可能と判断した。これは選定時の判断であり、実機測定済みという意味ではない。CPU・メモリ・温度と72時間連続稼働の検証は既存要件・Issue #13に従う。

### 4.2 TypeScript

TypeScriptはType SafetyとData Contractの明確化を担う。
Published State、Component State、Metadata、Config、Data Contractを型として明示し、Architecture上の契約を実装で扱いやすくする。

今回の用途ではJavaScriptを単独採用する明確なメリットがないと判断し、TypeScriptを採用する。
Published Stateの共通構造・Metadataは第10章に選定状況を記録する。その他の具体Schema・Interface・型定義は未決定とする。

TypeScriptのソースはBuildによってJavaScriptへ変換される。Production環境のRaspberry Pi上でTypeScript Compilerを常時実行する構成を意味しない。

### 4.3 Vite

ViteはReact Frameworkではなく、**Frontend開発・Build用ツール**として採用する。

開発時には以下を担う。

- Development Server。
- Module Resolution。
- TS / TSX Transformation（Browserが扱える形への変換）。
- HMR（Hot Module Replacement：開発中の変更反映）。
- CSS / SVG / Asset Handling。

```text
React + TypeScriptのソース
  ↓ Vite Development Server
開発用Browser
```

Production Buildでは静的な本番配信用成果物を生成する。

```text
React + TypeScriptのソース
  ↓ Vite Build
dist/
```

生成物の概念例（実際のファイル名・配置はBuild設定による）：

```text
dist/
├── index.html
└── assets/
    ├── index-xxxxx.js
    ├── index-yyyyy.css
    └── ...
```

`src/`は開発用ソース、`dist/`はBrowserへ配信する本番配信用成果物として扱う。
Vite自体をProduction環境のRaspberry Pi上で常時動作させる必要はない。

---

## 5. 比較した選択肢

Frontendと開発・Build用ツールについて、以下の選択肢を比較した。

### 5.1 Frontend

| 比較対象 | 記録された判断 |
|---|---|
| Vanilla TypeScript | 実現可能だが、UI規模拡大時にDOM更新・State同期を自前で管理する割合が増える。ReactのComponent Modelを選ぶ |
| React + TypeScript | 採用。Architectureとの親和性、Component化・State管理、将来の表現自由度、型によるData Contractの明確化を評価 |
| Vue + TypeScript | 比較済み。今回はReact + TypeScriptを採用 |
| Svelte + TypeScript | 比較済み。今回はReact + TypeScriptを採用 |
| Next.js | 今回不要なFramework機能を持ち込むため非採用。理由は5.2に記録 |

### 5.2 Development / Build

| 比較対象 | 記録された判断・理由 |
|---|---|
| Vite | 採用。React + TypeScriptの標準的なSPAに必要な開発・Build機能を扱い、静的な本番配信用成果物を生成できる |
| Webpack | 高度なカスタマイズ性・大規模なエコシステムはあるが、今回特殊なBuild処理は不要。設定・学習・保守対象が増えるため非採用 |
| Parcel | Zero-configで実現可能だが、今回のSPA用途でViteを上回る明確なメリットがないため非採用 |
| Rsbuild / Rspack | Build性能に強みがあるが、今回のサイネージ規模ではBuild性能自体が要件ではないため非採用 |
| Next.js | React Framework。Routing、SSR、Server Components、Server-side functionality等を提供するが、今回のDisplayアプリケーションではSEO・SSR・Public Web Server・複雑なRouting・Server Componentsが不要であり、過剰な構成と判断して非採用 |
| Create React App | 過去の代表的なReact環境として比較。今回の新規プロジェクトで積極的に採用する理由がないため非採用 |

Next.jsの機能数ではなく、今回の要件に対する必要十分性で判断する。
Public Web Serverが不要という判断とローカルのHTTP配信は別である。Production Servingにはnginxを採用する（7.1）。

---

## 6. 開発環境

Frontend開発環境ではNode.js、npm、React、TypeScript、Viteを利用する。

| 要素 | 役割 |
|---|---|
| Node.js | Vite等の開発ツールを実行するRuntime |
| npm | React / Vite / TypeScript等のパッケージ管理 |
| package.json | プロジェクトの依存関係等の管理 |
| package-lock.json | npmの依存解決結果を記録し、依存関係の再構築に利用 |
| node_modules | パッケージの実体。通常Gitにはコミットせず、package.json / package-lock.json等から再構築 |

**ViteによるTS / TSX Transformationと厳密なType Checkは別責務**として扱う。
BuildできることをType Check完了と同一視しない。

開発品質はESLint、Prettier、tscによるType Check、Vitestを正式採用する。GitHub Actionsの標準Ubuntu RunnerでPR作成・更新時にLint / Format Check / Type Check / Testを自動検証する。無料枠内を基本とし、使用量・予算を確認する。Production Build / Deployは別とし、Buildは開発PC、PiへのDeployは手動とする。Workflow・npm scripts・設定・依存は未実装であり、CIへSecretを渡さない構成を後続で整備する。
実行順序・具体的な設定は実装時に確定する。Node.jsは24 LTSを選定し、その他の具体バージョン固定は後続で扱う。

---

## 7. Production ServingとPublished State取得

### 7.1 Production Serving

**確定事項**

- Production Servingに`nginx`を採用する。
- Development PCでViteによるProduction Buildを実行する。
- Build成果物の`dist/`をRaspberry PiへDeployする。
- Raspberry Pi上のnginxが静的ファイルをHTTP配信する。
- Chromium KioskがnginxからReact UIを取得・表示する。
- Production環境でVite Development Serverを常時稼働させない。

既存のBuild・Deploy方式（第8・9章）は維持する。

```text
Development PC
  React + TypeScript + Vite
    ↓ Production Build
  dist/
    ↓ scp
Raspberry Pi
  Release Directory
    ↓ current symbolic link
  nginx
    ↓ HTTP
  Chromium Kiosk
```

nginxの具体的な設定、Listen Port、Directory Pathは[第26章](#startup-recovery-operations)（Issue #12）で定めた。

### 7.2 React UIとPublished State APIの接続

**確定事項**

- nginxのReverse Proxyを利用する。
- React UIは同一OriginのHTTP APIからPublished Stateを取得する。
- nginxはAPI RequestをRaspberry Pi上のローカルなAPI提供処理へ転送する。
- React UIからShared State Storeの内部実装を直接参照しない。
- API提供処理はShared State StoreからPublished Stateを読み取り、API Responseへ変換する。
- Shared State Storeの内部構造とAPI ResponseのData Contractを分離する。
- Display ComponentはPublished State取得処理を直接担当せず、Component State生成の責務を介して表示する。

概念図：

```text
React UI（Chromium Kiosk） → nginx → API提供処理：HTTP Request
React UI（Chromium Kiosk） ← nginx ← API提供処理：HTTP Response
API提供処理 → Shared State Store：Published StateのRead
Weather Service / Schedule Service → Shared State Store：Published State公開

React UIのPublished State取得処理
    ↓ 取得したPublished State
Component State生成
    ↓
Display Component
```

図は概念的な責務と通信経路を示す。Backend技術の正式採用は第11章、MVP実行モデルはArchitecture第16章を参照する。具体的なAPI提供Process構成・Port番号は未決定。

Published State APIのEndpointは10.9節で定める。表示用時刻の利用可否は、別のEndpoint `GET /api/time-availability`で提供する（[第25章](#display-time-availability)）。

API提供処理のためだけに新しい独立Serviceを追加することは、現時点では決定していない。

### 7.3 Published Stateの取得方式

**確定事項**

React UIによるPublished Stateの取得には、HTTP Pollingを採用する。

SSEやWebSocketはMVPでは採用しない。

Polling仕様：

| 項目 | 決定内容 |
|---|---|
| 初回取得 | React UI起動直後に実行 |
| Polling間隔 | 前回Requestの完了から30秒後 |
| Request Timeout | 5秒 |
| 同時Request数 | 最大1件 |
| HTTP取得成功 | 保持しているstates Object全体を置き換え、正常Responseで省略されたStateも削除 |
| HTTP Request全体の失敗 | 最後に正常取得したResponseを保持し、各Stateの有効期限を評価 |
| Retry | 即時Retryなし |
| Backoff | MVPでは導入しない |
| 次回取得 | 成功・失敗にかかわらず、Request完了から30秒後 |
| Cleanup | ComponentのUnmount時にRequest・TimerをCancelし、重複Pollingを防止 |

補足：

- 30秒はRequest開始間隔ではなく、Request完了後の待機時間。
- Requestの処理時間に応じて、実際の開始間隔は30秒より長くなる。
- HTTP Polling間隔とBackendの外部API取得周期は別物。
- HTTP取得失敗時も、保持済みデータの`expiresAt`による有効期限判定を継続する。
- HTTP取得失敗をBackendの`lastAttemptResult`へ反映しない。
- Backendの外部API取得Retry方針は、React UIのPolling Retry方針とは独立して扱う。

取得成功・失敗にかかわらずFrontendは`now < expiresAt`の場合のみ期限内と判定し、`now >= expiresAt`のデータを表示しない。最後の外部取得結果が`failure`でも、有効期限内のデータは利用可能とする。

Runtime JSON Validationを必須とし、TypeBoxを正式採用する（第11章）。

Stateの保持は期限切れ情報の表示継続を意味しない。基本画面の起動はBackend/API取得完了を待たない既存方針を維持する。
Frontend BuildとProduction Runtimeの境界は維持する。BackendのNode.js RuntimeとMVP実行モデルは第11章・Architecture第16章の採用状況に従う。

---

## 8. Frontend Build実行場所

### 8.1 選定結果

**MVPでは、FrontendのProduction BuildをDevelopment PCで実行する。**
React + TypeScriptのソースからVite Buildで`dist/`を生成し、成果物をRaspberry PiへDeployする。

### 8.2 選定理由

- Raspberry Pi 5 2GBへ不要なBuild負荷をかけず、Production環境としての責務に集中させる。
- Node.js / npm / TypeScript / Vite等のBuild環境をProduction Piへ必須化せず、Build環境とProduction Runtimeを分離する。
- Development PCでのBuildは、開発中の試行錯誤が容易である。
- MVPでProduction Build / DeployのCI/CDを先行導入しない。PR検証CIは第6章のとおり正式採用する。
- 将来的なCI Buildへの移行を妨げない。

### 8.3 比較した選択肢

| 比較対象 | 判断・理由 |
|---|---|
| Development PC Build | 採用。PiへのBuild負荷を避け、開発中の試行錯誤を容易にする |
| Raspberry Pi Build | 非採用。PiへのBuild負荷、Build環境のProductionへの持ち込み、責務の混在を避ける |
| CI Build | Futureでは有力な候補。MVPのProduction BuildではArtifact・Deploy認証等の負担を避け採用しない。PR検証用GitHub Actionsとは区別 |

### 8.4 Futureとの境界

FutureではDevelopment PC BuildからCI Buildへの移行を検討する。
Build主体が変わっても、以下の成果物・Deployの境界を維持する。

```text
Build
  ↓
dist/
  ↓ Deploy
Raspberry Pi
```

PR検証CIは第6章で正式採用済み。具体Workflow設定と将来のProduction自動Build / Deployは区別し、後者はMVP対象外とする。

---

## 9. Raspberry PiへのDeploy方式

### 9.1 選定結果

**MVPでは、scp + Release Directory + symbolic linkを採用する。**

Development PCで生成した`dist/`を、SSH経由の`scp`でRaspberry Pi上の新しいRelease Directoryへ転送する。
転送完了後、Productionが参照する`current` symbolic linkを新Releaseへ切り替える。
Productionが参照しているDirectoryへ直接上書きしない。

以下は配置と切替の概念例であり、`/opt/signage/`やRelease名を実装上の確定値とするものではない。具体的なPath・命名・保持世代数・切替手順は[第26章](#startup-recovery-operations)に従う。

```text
Raspberry Pi
/opt/signage/
├── releases/
│   ├── release-A/  ← 現在のRelease
│   └── release-B/  ← 新しいdist/の転送先
└── current ──────→ releases/release-A/

転送完了後：currentの参照先をreleases/release-B/へ切替
```

### 9.2 選定理由

- Production Directoryへの直接上書きを避け、Deploy途中の不完全な成果物が表示対象になるリスクを抑える。
- 転送失敗時も既存Releaseを維持しやすい。
- 旧Releaseを保持することでRollback可能な構成にできる。
- Pi側でBuildする必要がない。
- DockerやBlue-Green Deploymentほど大きな構成をMVPへ持ち込まず、安全性を高められる。
- SSH / filesystem / symbolic link / permission / atomicな切替 / rollback等、Linux運用の学習につながる。
- FutureでCI/CDへ移行した場合も、同じDeploy境界を再利用しやすい。

### 9.3 転送方法の比較

| 比較対象 | 判断・理由 |
|---|---|
| scp | 採用。シンプルでMVP向き |
| rsync + SSH | 差分同期や不要ファイル削除に優れるが、Release Directory方式を採用する今回のMVPではscpで十分と判断 |
| Git pull | 非採用。ソース管理とBuild成果物のDeploy責務が混ざりやすく、Pi Buildへ戻る可能性がある |
| SFTP | 手動操作中心になりやすく、自動化・CI/CDへの発展性で劣るため今回は採用しない |
| tar/zip + scp | Artifact単位で扱えるが、今回の規模では追加手順に対するメリットが小さいため採用しない |
| CI/CDから直接Deploy | Future候補。MVPでは先行導入しない |

### 9.4 安全な切替方式の比較

以下の方式を比較した。

- Production Directoryへの直接上書き。
- Temporary Directoryからの切替。
- Release Directory + symbolic link。
- Blue-Green Deployment。
- Container/Image単位のDeploy。
- A/B・Canary Deployment。

1台のRaspberry Piによる家庭用サイネージでは、**Release Directory + symbolic link**が安全性と構成の単純さのバランスに優れると判断した。
atomicな切替やRollbackの具体的な実装は、後続の実装設計で扱う。

---

## 10. Published State APIのData Contract

### 10.1 一括取得方式

**確定事項**

- MVPでは複数のPublished Stateを1回のHTTP GETでまとめて取得する方式を採用する。
- 各Published StateはShared State Store内で独立して管理する。
- 一括取得APIを採用しても、複数State間の厳密なTransactional Snapshot Consistencyは要求しない。
- 一部のStateが未公開・利用不能でも、他のStateを取得できる構成とする。
- 将来、必要に応じて個別State取得APIを追加できるようにする。

一括APIの取得成功・失敗時のFrontend更新ルールは7.3、公開・省略ルールは10.7に従う。

### 10.2 Published Stateの共通構造

**確定事項**

各Published Stateを以下の構造とする。

```typescript
type PublishedState<T> = {
  data: T | null;
  meta: PublishedStateMetadata;
};
```

- `data`：Domain Data
- `meta`：共通Metadata

Domain固有の情報は`data`へ保持する。

Metadataには共通の意味を持つ情報のみを保持し、Domain固有の項目を無理に共通化しない。

### 10.3 Published Stateの情報単位

既存Architectureで決定済みの以下の情報単位を維持する。

Weather Service：

- CurrentWeather
- HourlyWeather
- RainForecast
- WeeklyWeather

Schedule Service：

- Schedule

各情報単位は独立した鮮度・有効期限・取得失敗状態を管理する。

Service境界とPublished State境界、Display Component境界を無理に一致させない。

### 10.4 共通Metadata：確定した6項目

**確定事項**

```typescript
type PublishedStateMetadata = {
  dataUpdatedAt: string | null;
  expiresAt: string | null;
  lastAttemptAt: string | null;
  lastAttemptResult: "success" | "failure" | null;
  publishedAt: string;
  dataSource: "externalApi" | "cache" | null;
};
```

| 項目 | 型 | 意味 |
|---|---|---|
| `dataUpdatedAt` | `string \| null` | 外部データを正常取得・検証・採用した時刻 |
| `expiresAt` | `string \| null` | 採用したデータの有効期限 |
| `lastAttemptAt` | `string \| null` | 最後に完了した外部取得試行の開始時刻 |
| `lastAttemptResult` | `"success" \| "failure" \| null` | 上記取得試行の結果 |
| `publishedAt` | `string` | Published StateのSnapshot生成時刻 |
| `dataSource` | `"externalApi" \| "cache" \| null` | 保存Snapshotでは生成時に採用した供給経路、表示用API Responseでは現在提供するデータの供給経路 |

日時はRFC 3339形式のUTCとする。`publishedAt`はStoreへの書込み完了時刻ではなく、Snapshot生成時刻を表す。

`lastAttemptAt`は完了済みの最後の外部取得試行を対象とし、その試行の開始時刻を記録する。`lastAttemptResult`は同じ試行の結果を示す。両項目は試行完了後にセットで更新し、進行中の試行について先行更新しない。

#### dataSourceと保存Snapshot・表示用APIの区別

保存Published StateのSnapshotでは、`dataSource`はSnapshot生成時に採用したデータの供給経路を表す。期限切れデータが内部に残っている場合も、元の供給経路を保持できる。

- `externalApi`：外部APIから取得したデータを使用。
- `cache`：Backend内に保持している取得済みデータを再利用した。専用のBackend Cache（`backend_cache`）からの読み出しに加え、MVPのCoordinatorが取得失敗時に既存のPublished State Snapshotのデータを再公開する場合も含む（Issue #87）。
- `null`：表示用APIで提供するデータが存在しない。

表示用API Responseでは、`dataSource`は現在APIで提供するデータの供給経路を表す。期限切れで`data: null`へ変換するときは、`dataSource`も`null`へ変換する（10.8）。
`dataSource`と`lastAttemptResult`は独立した情報である。最後の外部取得が失敗していても、有効Cacheからデータを提供できる。取得結果だけでCache由来を判定しない。
`dataSource`は供給経路だけを表す。データを最初に取得した経路、データの有効性、最新の外部取得の成功は保証しない。取得失敗時のCoordinatorは有効期限を判定せず、期限切れのSnapshotでも保存側は`cache`とする。期限切れデータをConsumerに提供しないことは、表示用APIのMask（10.8）で保証する。

### 10.5 外部データ取得時の更新ルール

**確定事項**

| 状況 | データ・取得履歴・供給経路の更新 |
|---|---|
| 正常取得・検証・採用 | データ、`dataUpdatedAt`、`expiresAt`を更新。試行完了後に`lastAttemptAt`と`lastAttemptResult: "success"`を更新し、`dataSource: "externalApi"`とする。Snapshot生成時に`publishedAt`を更新 |
| 取得失敗・有効Cacheあり | 有効Cacheのデータを使用。`dataUpdatedAt`と`expiresAt`は元の値を維持。試行完了後に`lastAttemptAt`と`lastAttemptResult: "failure"`を更新し、`dataSource: "cache"`とする。Snapshot生成時に`publishedAt`を更新 |
| 取得失敗・有効Cacheなし | 表示用APIでは利用可能データを提供しない。内部に期限切れデータが残っていても、APIでは`data: null`、`dataSource: null`とする。最終正常取得履歴を維持し、完了した最後の試行の開始時刻と結果（`failure`）を反映 |
| Backend停止 | 停止だけを理由に既存Metadataを変更しない |
| Store書込み失敗 | Store上では以前のSnapshotを維持する。表示用APIの期限判定は保存されたSnapshotに対して実施 |

取得内容が前回と同じでも、新たに正常取得・検証・採用した場合は`dataUpdatedAt`を更新する。
Cacheから既存データを読み出しただけの場合は、`dataUpdatedAt`を新しい取得時刻にせず、元の`expiresAt`も延長しない。

外部APIが返す観測時刻・予報対象時刻・予定日時と、共通Metadataの更新時刻は区別する。Architectureの概念項目`dataTimestamp`と`dataUpdatedAt`を無条件に同一視しない。
取得成功だけで古い元データを延命しない既存原則を維持する。

### 10.6 表示用API ResponseのMetadata整合条件

**確定事項**

- `data === null`でも、`dataUpdatedAt`と`expiresAt`が非`null`の場合がある。期限切れデータをResponseから除外しても取得履歴は維持する。
- 一度も正常取得していない場合、`dataUpdatedAt`と`expiresAt`は両方`null`。
- 正常取得履歴がある場合、`dataUpdatedAt`と`expiresAt`は両方非`null`。
- `data !== null`の場合、`dataUpdatedAt`と`expiresAt`は両方非`null`。
- 表示用API Response生成時点で`data !== null`の場合、`now < expiresAt`が成立する。
- `lastAttemptAt`と`lastAttemptResult`は両方`null`、または両方非`null`。
- API Responseに含まれるPublished Stateの`publishedAt`は非`null`。
- `data === null`なら`dataSource === null`。
- `data !== null`なら`dataSource`は`externalApi`または`cache`。
- 各Timestamp間に無条件の前後関係は強制しない。`publishedAt < expiresAt`や`expiresAt > dataUpdatedAt`をすべてのケースに要求しない。
- 正常取得したScheduleが空の場合は`data: {date, events: []}`とし、利用可能データのない`data: null`と区別する。

State自体が未公開であることと、公開済みStateのデータが未取得であることは区別する。公開・省略ルールは10.7に従う。

`status`、`isValid`、`isExpired`など、既存情報から導出できる項目は追加しない。
`errorCode`、`lastSuccessAt`、`ttl`なども、明確な要件がない段階で共通Metadataへ追加しない。

### 10.7 API Response JSON構造と公開・省略ルール

**確定事項**

- トップレベルに`schemaVersion`を配置し、初期値は数値の`1`とする。
- `states`はPublished Stateを格納するObjectとする。
- 対象State Keyは`currentWeather`、`hourlyWeather`、`rainForecast`、`weeklyWeather`、`schedule`の5種類。
- 各Stateは`data`と`meta`で構成する。
- State単位の`schemaVersion`は設けない。
- 未公開Stateは`states`からKey自体を省略する。
- 公開済みだが一度も正常取得していないStateは`data: null`で返す。この場合、`dataUpdatedAt`、`expiresAt`、`dataSource`は`null`で、`publishedAt`はSnapshot生成時刻を持つ。
- 各Published Stateの更新は独立しており、全Stateが同一時刻のSnapshotであることは要求しない。

公開済み・未取得StateのResponse例：

```json
{
  "schemaVersion": 1,
  "states": {
    "currentWeather": {
      "data": null,
      "meta": {
        "dataUpdatedAt": null,
        "expiresAt": null,
        "lastAttemptAt": null,
        "lastAttemptResult": null,
        "publishedAt": "2026-10-11T03:00:00Z",
        "dataSource": null
      }
    }
  }
}
```

Schedule Domain Dataは18.1、CurrentWeatherは第19章、HourlyWeatherは第20章、RainForecastは第21章、WeeklyWeatherは第22章で設計方針を定義済みである。Endpointの正式なPathは10.9節で定める（`GET /api/published-states`）。
FrontendのResponse取得・更新ルールは7.3に従う。

### 10.8 期限切れデータの表示用APIでの扱い

**確定事項：B案（期限切れデータを表示用APIでは公開しない方式）を採用する。**

Backend Cacheでは期限切れデータを保持してもよい。保存Published Stateも、期限切れを理由に直ちに削除・変更する必要はない。
表示用API Response生成時に保存Snapshotの期限を評価し、`now >= expiresAt`の場合は以下の変換を行う。

- Responseの`data`と`dataSource`を`null`にする。
- `dataUpdatedAt`と`expiresAt`は最終正常取得履歴として維持する。
- `lastAttemptAt`と`lastAttemptResult`を維持する。
- `publishedAt`は元のSnapshot生成時刻を維持する。

Scheduleについては、API Response生成時にも`data.date`とAsia/Tokyo基準の今日を照合する。日付が一致しない場合はTTL内でも`data: null`、`dataSource: null`とし、旧日の予定を公開しない。この変換でも`dataUpdatedAt`、`expiresAt`、`lastAttemptAt`、`lastAttemptResult`、`publishedAt`の既存値を維持する。
API Response生成時の期限・Schedule日付判定による変換だけでは、新しいSnapshotを生成したものとは扱わない。
APIから期限切れデータを除外しても、Frontendでの`expiresAt`判定は引き続き必須とする。API取得後に期限を迎えたデータも表示に利用しない。


### 10.9 Database全体利用不能時のAPI応答

SQLite全体が利用不能な場合、Published State APIは`503 Service Unavailable`を返す。DB破損・Schema非互換によるBLOCKEDも503とし、DB障害を`200 OK`と空データで表現しない。

SQLiteが正常な場合、State単位の未公開・期限切れ・不正は既存契約に従い、正常な他Stateの提供を妨げない。Frontendは503をPolling失敗として扱い、保持済みの有効なComponent Stateを既存TTLルールに従って利用する。

PR-Aの`/ping`は疎通確認専用であり、DB HealthやReadinessを意味しない。Published State APIは`GET /api/published-states`とする。503時のBodyは`{ "error": "database_unavailable" }`とし、`states`を含めない。

---

## 11. Backend技術スタック

### 11.1 正式採用一覧

以下は技術選定として**正式採用**であり、実装・実機検証済みを意味しない。Raspberry Pi 5 2GB上の性能・互換性は未検証である。FrontendのReact + TypeScript + Viteと、第7・10章の確定API契約は維持する。

| 分野 | 技術・方式 | 役割・採用理由 |
|---|---|---|
| Runtime | Node.js 24 LTS | 非同期取得TaskとAPI提供を実行する共通Runtime |
| Language | TypeScript | Domain Data・Metadata・Module間の型契約を明示 |
| API Framework | Fastify | nginxの転送先となるHTTP API提供処理 |
| Database | SQLite | Published State・Cache・取得制御をローカルDBで永続化し、短いTransactionで更新 |
| SQLite Driver | better-sqlite3 | Node.jsからSQLiteへアクセス。Native Dependencyの配置条件を確認する必要がある |
| Runtime Validation | TypeBox | FrontendのRuntime JSON Validation、BackendのSchema Validation、Config検証。DomainのSemantic Validationとは分離 |
| Scheduler | 標準setTimeout | Stateごとの非同期取得・待機を実行する標準機構 |
| HTTP Client | Node.js標準fetch | 外部HTTP取得。Domainの変換・Cache採用判断は担当しない |
| Process管理 | systemd | Backendの自動起動・再起動 |
| Package Manager | npm | Node.js依存Packageの管理 |
| Backend Build | tscによるCompile、原則Bundlingなし | 開発PCでTypeScriptをCompileし、Runtime依存を分けて配置 |
| Module System | ESM | BackendのModule方式 |
| Test | Vitest | State契約・取得制御・永続化・Recoveryの検証 |
| Logging | Pino + journald | Structured JSON LoggingとOS側のログ収集 |
| Config | systemd EnvironmentFile + TypeBox Validation | 一般Configを供給し起動時検証。変更はBackend再起動で反映。SecretはGit・Release外のアクセス制限付き専用ローカルファイル |

### 11.2 比較上の判断と制約

Backend Buildは原則Bundlingせず、開発PCでCompileする。Native Dependencyまで開発PCの成果物だけで完結させず、Pi側でnpm ci --omit=devによりProduction DependencyをInstallする方式を正式採用する。
Scheduler・HTTP Clientは標準機構を利用し、汎用Pipeline FrameworkやPlugin Framework、不要な独立ServiceをMVPへ追加しない。
SQLiteはローカル保存とTransactionの実現手段として正式採用し、物理故障への自動復旧を保証するものとは扱わない。

本書では、BuildのBundling有無・Native Dependencyの配置、標準機構と汎用Frameworkの導入、Backup APIとDB本体の単純コピーの比較判断を記録する。

### 11.3 Backend Build / Deploy

**正式採用方式（未実装・実機未検証）**

1. 開発PCでTypeScriptを`tsc`によりCompileする。
2. SSHでRaspberry Piへ成果物を転送する。
3. Release Directoryとsymbolic linkによる切替を使用する。
4. better-sqlite3等のNative DependencyはPi側でnpm ci --omit=devを実行し準備する。
5. Backendの再起動・自動起動をsystemdで管理する。

永続DBはRelease Directoryの外に配置する。Deploy失敗時に旧ReleaseへRollbackできる構成を目指す。
Directory Path、Unit定義、Port、Deploy Script・切替の手順は[第26章](#startup-recovery-operations)（Issue #12）で定めた（未実装・Pi実機で未確認）。新Release準備失敗時は旧Releaseを維持し、RollbackはDB Schema互換性を確認してから行う。DB変更時はBackup / Restoreと整合させる。MVPは手動Deployとし、自動Deployは導入しない。

### 11.4 Backendの責務分担

HTTP Client、Scheduler / Retry実行機構、Cache I/O、Store I/O、Config、Logging、TimeをCommon Moduleとして扱う。
Weather・Schedule固有のValidation、Data変換、Cache採用、Freshness、Published State生成はDomain側が担当する。
MVPの実行モデル・State Ownership・取得制御・Recoveryは[Architecture第16章](architecture.md#16-issue-4backendの具体的な実現方式)を参照する。

### 11.5 Stateごとの暫定取得周期・有効期限

[要件定義 R-07](requirements.md)の暫定値を維持する。Provider条件・実機評価を踏まえて確定する。

| Published State | 外部取得周期（暫定） | 有効期限（暫定） |
|---|---|---|
| CurrentWeather | 15分 | 2時間 |
| HourlyWeather | 30分 | 2時間（第20章で暫定値を更新） |
| RainForecast | 5分 | 30分 |
| WeeklyWeather | 6時間 | 12時間 |
| Schedule | 10分 | 6時間 |

Frontendの30秒Pollingとは別の設定である。5 Stateは独立して更新・復元・公開でき、複数State間の厳密な同時点整合性は要求しない。

---

## 12. SQLiteの保存・WAL運用

### 12.1 保存方針と採用状況

SQLite・better-sqlite3は正式採用とする（Pi性能・ARM64互換性は未検証）。Published State、Backend Cache、Acquisition Control Stateを1つのDatabaseの別Tableとして管理し、Published StateのDataとMetadataを1つのJSON Snapshotとして保存する。

| 論理Table | 保存対象 |
|---|---|
| published_state_snapshots | 最新・直前のPublished State Snapshot |
| backend_cache | Published State単位のBackend Cache |
| acquisition_control | Backendの取得制御用永続状態 |
| state_generation_counters | State単位の最終Generation（内部管理） |

初期Schemaは上記4 Tableを正式採用する。最初の3 Tableは既存の論理State、4つ目はGeneration用の内部管理である。将来の全永続データを網羅するものではない。Tomorrow.ioのProvider単位Quota履歴はTx-Qに従って別途具体化し、acquisition_controlへ組み込むか専用Tableを追加するかは未決定とする。
Published Stateは**最新1世代＋直前1世代＝合計2世代**と世代別Row方式を正式採用する。DataとMetadataを1 JSONで一体保存し、State単位に管理する。初期DDL・Index・Generationは12.6〜12.8、VersionとMigration方式は12.4に従う。
State単位のAtomicityを確保し、複数State間の厳密なAtomicityは必須としない。Tx-Q / Tx-A / Tx-P / Tx-C分離とState単位の部分成功はArchitecture 16.4に従う。

### 12.2 SQLite設定・注意点

SQLiteの実現方式として以下を採用方針に記録する。Database技術は正式採用だが、実測前である。

- `journal_mode=WAL`。既存v1 / v2実装は`synchronous=NORMAL`。C-Impl-5B-4のLifecycle / History耐久方針では`FULL`への変更を設計採用し、Migration書込み前と共有Connectionで設定・検証する（[23.11](#pr-c-c-impl-5b4-history-restart)）。FULL対応は未実装である。
- SQLite標準の自動Checkpointを利用し、`wal_autocheckpoint=1000`。
- 定期的な強制TRUNCATE Checkpointは実施しない。
- WAL肥大化時は原因調査のうえ、必要時に手動対応する。
- 原則としてBackend内で共有DB Connectionを使用する。
- `foreign_keys=ON`と`busy_timeout=5000ms`は初期設定候補。特にbusy_timeoutは実測に応じて見直す。

既存WAL + NORMALは直近Commitの電源断耐久性を完全保証しない。従来SnapshotでのCommit喪失許容をQuota / Lifecycleの耐久条件の代用にせず、C-Impl-5B-4ではWAL + FULLを要求する。FULLでもStorage全体の故障を保証対象へ拡張せず、不完全なSnapshotは公開しない。
CheckpointによってWALの物理ファイルサイズが必ず縮小するわけではない。Lock・Checkpoint異常時の詳細運用は未決定である。
microSD自体の物理故障からの自動復旧は保証しない。


### 12.3 初回DB Provisioningと通常起動

初回DB作成は、管理者が明示的に実行するProvisioningだけで許可する。通常Backend起動はbetter-sqlite3の`fileMustExist: true`を用い、DBを自動新規作成しない。

Provisioning時に既存DBがあれば上書きせず中止する。失敗後にDBが残っても、自動削除・再作成しない。初期Schema・Index・Schema VersionはTransactionで整合性を保って構築する。

DB欠損時は既存DB消失・Mount異常・権限異常等を考慮し、無条件に初回起動とは判断しない。ファイルの存在だけで正常とせず、VersionとSchema構造を確認する。

DBはRelease Directory外に配置し、`/var/lib/home-digital-signage/signage.db`を本番のPathとする（[第26章](#startup-recovery-operations)、Issue #12）。Provisioning CLI名・実装詳細は未決定である。Directoryの作成・Permission・既存DBの移行・実機Deploy手順は第26章に従う。

**単一専用LockファイルのLinux flock排他Lock（EX）＋SQLite Transaction**を正式採用する。Backendは起動から終了までEXを保持し、同じLockで多重起動も防ぐ。ProvisioningはDB作成・初期化中、MigrationはBackend起動時のEX保持中に実行する。共有Lock（SH）、EX→SH変換、別のInstance Lockは使用しない。旧共有／排他方式を置き換える決定であり、PoCの履歴は[検証記録](poc/linux-flock-validation.md)に残す。

ShellでファイルをOpen → `flock -x`で有界Timeout付き取得 → execで同じFDをNode.jsへ継承し、Node.jsが稼働中保持する。FD番号や具体Script・Timeout値は実装時に具体化する。Lock取得失敗はDB Open前に起動中止し、LockなしでDEGRADED起動しない。Lock競合・操作失敗はSQLite障害と区別する。Node.js Logger生成前に失敗し得るため、Shell側では失敗種別ごとの定義済み終了コードと機密を含まないstderrを基本とし、systemd等が収集する。Pino初期化前のPino出力を必須としない。

Lockファイルは安全な管理Directoryに配置し、稼働中に削除・置換しない。ファイルの存在だけで保持判定しない。systemd・手動・Provisioningを含む全起動経路で同一Lockを必須とし、迂回する直接起動を許可しない。子・孫への不用意なFD継承を防ぎ、正常終了・SIGTERM・SIGKILL後に別ProcessのFD保持が残らないようにする。FD所有と終了順序はArchitecture 16.8に従う。

OS Lockはadvisoryであり、協調しないProcessのDB操作まで防止しない。DBファイルの排他的作成とは別の保証である。Path・Directory・Permission・Symlink対策、Lock付き起動経路の具体Script、CLI名・配置、Timeout値、Shell側終了コードの具体値・stderr形式は実装前に定義・検証する。既存DB・Secret等のPathやPermissionを今回新たに固定しない。

Provisioningは次の順序とする。

1. 明示的な管理コマンドからBackendと同一LockのEXを取得する。
2. EX取得後にDB存在を再確認し、既存DBがあれば上書きせず拒否する。
3. Node.jsの`fs.open(dbPath, "wx", 0o600)`で排他的に作成し、作成用FDをCloseする。
4. SQLiteでOpenし、初期4 Tableと`user_version=1`を同一Transactionで設定する。
5. 完了後にSchemaを検証し、SQLite ConnectionをCloseしてからLockを解放する。

途中失敗で不完全DBが残っても自動削除・再作成しない。`wx`はDB完成や安全な親Directoryを保証しないため、DB・LockのPathと権限・Symlink対策を整合させる。

### 12.4 Schema VersionとMigration

初期MVP Schema Versionは**1**とし、C-Impl-3でVersion **2**への拡張を設計・実装した（[23.11](#pr-c-c-impl-3-quota-persistence)参照）。PR #45で単体・Linux CI検証を経てmainへ反映済みだが、実運用DBへのMigration適用・実機検証とは区別する。C-Impl-5B-4では明示v2→v3とLifecycle Markerを設計採用したが、現行コードはv2のままである（[23.11](#pr-c-c-impl-5b4-history-restart)）。SQLiteの`PRAGMA user_version`をDB Schema Version管理に採用する。APIやCache EntryのschemaVersionとは区別する。Version 0を無条件に新規DBと判断せず、現在VersionとSchema実態を確認する。通常起動で既存Version 0を自動初期化しない。Table欠損・不正構造を検出し、state_generation_countersのTable欠損はDB全体のBLOCKEDとする。Counter Rowの整合性・State隔離とは区別する。

- 明示的に登録された個別MigrationのAllowlist方式を正式採用する。既知Version間で旧Releaseとの読出し・書込み互換性を検証済みのMigrationのみ、通常Backend起動時の自動適用を許可する。Backend起動時のEX保持中に実行し、適用前後にVersionとSchema実態を検証する。
- DDLとVersion更新は同一Transactionで行う。DDL失敗・Rollback成功時は、DBのVersionとSchema実態を再検証し、失敗原因を分類する。
- Rollback失敗時は、DBの整合性を確認できるまでDB利用機能を停止し、正常扱いにしない。
- Commit結果不明時はVersionとSchema実態の両方を照合し、Migrationが適用済みか未適用かを確認する。Rollback失敗・Commit結果不明時は、根拠なくMigrationを再実行しない。
- Migration定義・SQL自体の不正は自動再試行せず、BLOCKEDとして手動確認を要求する。
- 未知・新しすぎるVersion、Schema不整合はBLOCKEDとする。一時的なSQL障害はRecovery対象として分類する。
- 旧Releaseとの読出し・書込み互換性を確認できないMigrationは自動実行しない。
- 自動Downgrade MigrationはMVPでは実装しない。非互換MigrationはBackup・Deploy・Rollback手順と連携して別途管理する。

自動適用の可否はDDLの種類だけで決めず、個別Migrationの検証結果で判断する。汎用Migration Frameworkは導入しない。Version 1の初期DDLは12.6に維持し、C-Impl-3のv1→v2設計は23.11に従う。C-Impl-3で旧Releaseのv1限定検証がv2を拒否することを確認したため、通常起動の自動Migration Allowlistは空のままとし、v1はBLOCKEDとする。v2への適用はBackend停止・整合するDB / WAL Backup・非互換Rollbackの管理者確認を伴う明示管理Upgradeに限定する。具体手順は[検証・引継ぎ](verification/c-impl-3-quota-persistence.md#v1からの適用条件)を参照する。継続的なRecoveryの詳細実装はPR-Eへ引き継ぐ。

### 12.5 Lifecycleの技術的制約と後続工程

ConnectionはBackendStoreが所有し、起動・終了順序と工程ごとの責務は[Architecture 16.8](architecture.md#168-sqlite初期化とbackend-lifecycle)に従う。PR-AのShutdown契約を維持するが、better-sqlite3の同期APIを長時間実行するとEvent LoopやShutdown Timerをブロックし得る点を考慮する。

B-1では初期化時の障害分類までを定義する。継続的なRecovery・再試行・復旧後の再検証はPR-E、Schedulerと終了順序はPR-C、実機設定・受入試験はIssue #12・#13へ引き継ぐ。


### 12.6 初期DDL

以下をB-2で確定した初期Schema設計とする。SQLite上で実装・検証済みという意味ではない。

```sql
CREATE TABLE published_state_snapshots (
    state_key TEXT NOT NULL CHECK (length(state_key) > 0),
    generation INTEGER NOT NULL CHECK (generation > 0),
    snapshot_json TEXT NOT NULL,
    PRIMARY KEY (state_key, generation)
);

CREATE TABLE backend_cache (
    state_key TEXT PRIMARY KEY NOT NULL
        CHECK (length(state_key) > 0),
    cache_json TEXT NOT NULL
);

CREATE TABLE acquisition_control (
    state_key TEXT PRIMARY KEY NOT NULL
        CHECK (length(state_key) > 0),
    control_json TEXT NOT NULL
);

CREATE TABLE state_generation_counters (
    state_key TEXT PRIMARY KEY NOT NULL
        CHECK (length(state_key) > 0),
    last_generation INTEGER NOT NULL
        CHECK (last_generation >= 0)
);
```

state_keyは空文字列禁止、Generationは正の整数、最終採番値は0以上、各JSONはNULL禁止とする。State識別子の許可リストは原則アプリケーション側で検証し、JSON構造はTypeBox Schema ValidationとSemantic Validationで検証する。JSON内のMetadataは第10章の既存契約を維持する。`json_valid()`等の追加SQLite制約は実行環境の互換性確認前に必須化しない。DDLの制約に加え、整数性・範囲を含むアプリケーション側Validationとの整合は実装時に検証する。

### 12.7 Indexと想定Query

MVPは主キーに対応するIndexを基本とし、追加の明示的Indexは原則設けない。State単位の最新・直前Snapshot取得、古い世代削除、Cache・Acquisition Control・最終Generation取得を想定する。

```sql
SELECT generation, snapshot_json
FROM published_state_snapshots
WHERE state_key = ?
ORDER BY generation DESC
LIMIT 2;
```

実装時にSQLite Query PlanでIndexの利用を検証する。

### 12.8 GenerationとCounterの不変条件

GenerationはState単位の正の整数で、新しい公開Snapshotほど大きくする。Stateごとの最終採番値を永続化し、Snapshotが0件でも保持する。新Snapshotの保存Transaction内で採番し、Snapshot追加・Counter更新・保持数超過分の削除を同一Transactionで行う。最新SnapshotはState内のGeneration最大Rowである。

- Snapshotが存在するStateにはCounterが存在する。
- `last_generation >= MAX(generation)`。古いSnapshot削除等によりCounterが最大Generationより大きい場合は許容する。
- Snapshotが存在する特定StateのCounter Row欠損、保存済みGenerationより小さいCounter等の値不整合は、そのStateのみ隔離する。Counterを無条件に再作成・リセットしない。
- SnapshotとCounterの両方が存在しないAllowlist登録済みStateは、初回Tx-P内でAtomicに初期化可能とする。既存StateのCounter欠損を新規Stateと混同しない。
- Counterだけが存在するStateは最終採番値を保持し、Generationの連続性を維持する。
- Generationは1以上、Counterは0以上のJavaScript安全整数とし、上限は`Number.MAX_SAFE_INTEGER`（9,007,199,254,740,991）とする。SQLite INTEGERは`bigint`で読出し・検証し、安全範囲確認後に`number`へ変換する。上限到達・範囲外では安全側で採番を停止し、リセット・循環しない。

Counter整合性異常とSnapshot JSONのState単位Validation失敗を区別する。既存L1〜L4に従い、DB全体の破損・Schema非互換はBLOCKED、State固有JSON不正は対象State隔離とする。Counter Table自体の欠損は12.4のSchema不整合としてDB全体BLOCKEDとする。Counter TableのSchema破損もDB全体BLOCKEDとする。一方、特定StateのCounter Row異常はそのStateのみ隔離し、正常な他Stateへ波及させない。Counter Row整合性チェックはB-3A-1に含めず、B-3BのRepository実装で行う。Counter不整合ではSnapshot Fallbackを行わない。

GenerationはSnapshotの保存・公開順序であり、外部Dataの鮮度や取得結果の新旧を示さない。永続取得識別子・同値時処理・Pending P-04 / P-05の比較は23.5〜23.6に従い、Generation単独では古い結果の上書きを防げない。

### 12.9 B-3A-1の実装範囲と検証条件

B-3A-1はSQLite永続化基盤の実装であり、PR-B全体の完了ではない。

| 区分 | 内容 |
|---|---|
| 対象 | 単一EX・Shell exec FD継承・多重起動防止、Provisioning CLI、BackendStoreの単一Connection、WAL / NORMAL、初期4 Table・Version 1・Schema検証、Migration Allowlist基盤、起動・Shutdown連携、DB障害分類、Unit Test・Linux Process結合テスト |
| 対象外 | Published State API、Generation採番・Snapshot世代管理・Counter Row整合性チェックの実装、Cache TTL / Fallback、Scheduler、Quota Guard、Pending Publication、継続Recovery・Backup、Pi実機運用検証完了 |

第10章のAPI・503契約やSnapshot等の既存設計は維持し、実装対象外という理由で削除・変更しない。PR-CのScheduler、PR-Eの継続Recovery・Backupの責務は維持する。

実装時に以下を検証する。

- 正常ProvisioningとBackend起動、既存DBの上書き拒否、同時Provisioning競合。
- Backend多重起動拒否、稼働中のProvisioning拒否、Lock取得TimeoutとDB操作抑止。
- 正常終了・SIGTERM・SIGKILLでの解放、Lock FDの子孫への意図しない継承防止、Connection・FD・Processの後始末。
- DB欠損時の自動作成禁止、不完全DBの自動削除・再作成禁止。
- Schema Version・DDL構造、Table欠損・Counter Table欠損、WAL / NORMAL、DDL・Version初期化のAtomicity。
- Migration失敗時のRollbackと12.4の安全側処理。

Linux固有Lock結合テストはMockだけで完了判定せず、実Processで行う。PoCの成功は本実装検証の代わりとしない。Raspberry Pi OS・ARM64・systemd・電源断はIssue #12・#13等の実機確認へ引き継ぐ。


### 12.10 B-3B Repository・Transaction・Generation設計

以下はB-3Bの確定設計である。B-3B-1の保存系実装はPR #31でMerge済みだが、B-3B-2のRead・Validation・Fallback・条件付き保存はInterface設計段階であり、実装・テスト完了を意味しない。既存BackendStoreの単一Connectionを利用し、独立Connectionや別Storeを導入しない。Storeの内部ConnectionをRepositoryへ接続する具体Interfaceは実装時に整理する。

#### Repository責務とValidation

Published State RepositoryはSnapshot保存・取得、Generation、Counter整合性、Tx-P、最大2世代保持を担当する。既存5 StateのKey Allowlistを検証し、共通・Domain固有Validatorを利用する。Domain固有ルールのOwnership、外部HTTP・Domain変換・採用判断・Scheduler・TTL判定・表示用API生成はApplication側に維持する。

JSON Parse・Schema・Semantic Validationの失敗を区別してログへ記録し、Snapshot不正のFallback判定に使用する。State固有異常は対象Stateを隔離し、DB全体破損・Schema非互換はBLOCKED、一時SQL・DB利用不能は既存L1 / L2に従う。隔離専用Tableは追加せず、整合性再確認で解除し、時間経過だけでは解除しない。Counterを自動修復・リセットしない。

#### Tx-Pと同一Stateの直列化

公開候補の事前Validation・Domain変換・外部HTTPはTransaction外で行う。State単位の単一Transaction内で、次の順序をAtomicに実行する。

1. Counter・Snapshot整合性を検証する。
2. 次Generationを採番する。
3. state_generation_countersを更新する。
4. published_state_snapshotsへ確定済みSnapshot JSONをINSERTする。
5. 最新＋直前の最大2世代を残して旧SnapshotをDELETEする。
6. Commitする。

途中失敗で部分更新を残さない。backend_cache・acquisition_controlはTx-Pに含めず、Tx-Q / Tx-A / Tx-P / Tx-Cの分離を維持する。新SnapshotはCommit成功確認後だけ公開する。同一StateのTx-Pは直列化し、結果不明の照合が終わるまで後続Tx-Pを開始しない。共有ConnectionのTransaction状態が不明なら通常処理へ戻さず、安全に処理できる正常な別Stateのみ可能な範囲で継続する。Pendingと新規取得の競合制御はPR-C・PR-Dに維持する。

#### 保存・照合結果の契約

結果は以下の3分類を区別する。具体的なType名やInterfaceは実装時に整理し、失敗と結果不明を単一の失敗へ潰さない。

| 結果 | 判定・呼出し側の扱い |
|---|---|
| 成功 | Commit完了または下記照合で保存成功を確認。公開可能な保存結果として返す |
| 失敗確定 | Rollback等と照合によって未保存を確認。既存Snapshotを維持し、再試行可否は既存採用条件・障害分類に従う |
| 結果不明 | 保存されたか未判定。同一Stateの後続Tx-Pを止め、無条件の再試行・公開をしない |

Commit例外だけでRollback確定と判断しない。例外後はSQLite Transaction状態を確認して必要に応じRollbackを試みる。Transaction状態不明のConnectionを通常処理へ戻さない。

照合用にState Key、保存前Counter、候補Generation、保存予定Snapshot JSON、保存前Snapshotの世代構成・内容を保持し、照合時点のCounter・Snapshotと比較する。候補確定後のSnapshot JSONは保持した同じ内容を使用し、照合時に再生成しない。

- 成功判定は、SQLite Transactionが未完了・状態不明ではなく解決済みであり、DB照合結果が一貫していることを前提とする。Counterが候補Generationと一致し、該当Snapshot JSONが保存予定内容と一致することに加え、保存前Snapshotの世代構成・内容を基準に、今回のTx-PによるINSERT・DELETE後に期待される保持・削除結果を照合する。保存後の世代構成が最新＋直前の最大2世代保持と整合し、期待する保存後状態に矛盾がない場合だけ成功とする。Counter・候補Snapshotだけの部分一致では成功確定しない。
- Counter・Snapshot構成・内容が保存前と一致し、未完了Transactionが存在しないことを確認できれば未保存とする。
- 不一致・想定外Generation・DB照合不能は判定不能として保留し、自動再試行・公開しない。

MVPではTx-P専用の永続操作IDを追加しない。Process Crashや外部DB変更をまたぐ操作単位の完全識別は保証しない。照合設計は取得結果の新旧を証明する仕組みではなく、Pending P-04 / P-05の再起動をまたぐ順序識別・同値処理を解決しない。

#### 復元結果とFallback

Repositoryの復元結果は以下を区別する。いずれも表示用API Responseではなく、Applicationが期限・利用可能性を判断するための結果である。

| 結果 | 条件・扱い |
|---|---|
| 最新候補 | Counter整合性と最新SnapshotのParse・Schema・Semantic Validationが正常。期限切れでも、その理由だけでは直前へ戻さない |
| 直前候補 | Counter正常、最新がParse・Schema・Semantic Validationで不正、直前が正常 |
| Snapshotなし | Snapshotが存在しない。12.8に従い新規StateまたはCounterのみを区別 |
| State隔離 | Counter不整合、両世代Snapshot不正等。Counter不整合ではFallbackしない |
| DB全体障害 | Schema非互換・DB破損等はBLOCKED、利用不能等は既存分類に従う。State単位の空データと混同しない |

復元だけではGeneration・publishedAt・dataUpdatedAt・expiresAtを変更しない。不正Snapshotを自動削除・無条件修復しない。最新正常なら最新候補を返し、Applicationが既存APIの期限Mask等を適用する。

Fallback中の新規Tx-Pは、次のすべてを満たす場合だけ許可する。

1. DB全体が利用可能でSchema整合性を確認できる。
2. Counter Rowが正常で最大Snapshot Generation以上である。
3. 最新不正がState固有のJSON・Schema・Semantic Validation異常に限定される。
4. 新候補のSchema・Semantic Validationが成功する。
5. 既存採用条件に基づき新しい取得結果と確認できる。
6. 同一Stateに未解決のCommit結果不明操作がない。
7. Tx-P内でCounter整合性を再検証できる。

新旧比較不能なら自動保存を許可しない。不正な最新Snapshotから取得順序・鮮度比較に必要な情報を信頼できる形で取得できなければ、候補が新しいと推測しない。既存のState固有採用条件に基づいて新旧比較を検証できない場合は、新規Tx-Pの自動実行を保留する。Generation・publishedAtだけを取得順序の証拠としない。これは上記7条件の明確化であり、条件を満たすFallback中の保存を全面禁止するものではない。最大2世代保持により新規Tx-Pが唯一正常だった直前Snapshotを削除し得る。これは保存方針の制約として明記し、後述のテストで確認する。

#### B-3B-2 ValidatorとRead Interface

ValidatorはApplicationが所有し、Read時の引数としてRepositoryへ渡す。以下は概念Interfaceであり、TypeScript実装を追加するものではない。

```ts
type ValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; reason: string };

interface SnapshotValidator<T> {
  schema(value: unknown): ValidationResult<T>;
  semantic(value: T): ValidationResult<T>;
}

type ValidationStage = "json_parse" | "schema" | "semantic";

type ReadResult<T> =
  | {
      outcome: "latest";
      generation: number;
      snapshot: T;
    }
  | {
      outcome: "previous";
      generation: number;
      snapshot: T;
      latestInvalid: {
        generation: number;
        stage: ValidationStage;
        reason: string;
      };
      evidence: ReadEvidence;
    }
  | { outcome: "empty"; kind: "new" | "counter_only" }
  | { outcome: "isolated"; reason: string }
  | {
      outcome: "database_error";
      reason: string;
      layer: "L1" | "L2" | "L3" | "L4";
    }
  | {
      outcome: "validator_error";
      stage: "schema" | "semantic";
      reason: string;
    };
```

RepositoryはJSON Parse → schema() → semantic()の順で実行し、失敗段階を区別する。Validatorは同期・副作用なし・DB再入なしとし、Domain固有ルールはApplicationが所有する。schema()またはsemantic()の予期しない例外は、該当stage（schema / semantic）とreasonを持つvalidator_errorとして返す。valid: falseによる通常の検証失敗やdatabase_errorとは区別する。Validator例外だけで直前SnapshotへFallback・State隔離せず、ReadEvidenceも発行しない。例外詳細はログで調査可能にするが、機密情報やSnapshot全文を無条件に出力しない。

ReadEvidenceは、最新Snapshotが通常のValidation失敗で不正・直前Snapshotが正常なpreviousのRead時だけ発行する。latest・empty・isolated・database_error・validator_errorでは発行しない。emptyはSnapshotとCounterが両方ないAllowlist登録済みのnewと、Counterのみ存在するcounter_onlyを区別する。Counter不整合ではFallbackしない。正常な最新はTTL切れだけでpreviousにせず、TTL判定・期限Mask・API生成はApplicationに維持する。隔離専用Tableを追加せず、再Read時に整合性を再確認し、時間経過だけで隔離を解除しない。Read・復元でGeneration・Metadataを書き換えず、不正Snapshotを自動削除・修復しない。

#### ReadEvidenceの意味と有効範囲

ReadEvidenceはRead時と条件付き保存時のDB状態一致を確かめる不透明な証跡であり、取得結果の鮮度・新旧を証明しない。

```ts
declare const evidenceBrand: unique symbol;

interface ReadEvidence {
  readonly [evidenceBrand]: true;
}

interface EvidenceRecord {
  connection: Database.Database;
  stateKey: StateKey;
  image: StateImage;
  source: "previous";
  consumed: boolean;
}
```

Repositoryがpreviousの正常Readで発行し、呼出し側の任意生成・改変は拒否する。内部記録に発行元sourceを保持し、previous由来であることを実行時にも検証する。TypeScriptのBrandだけに依存せず、WeakMap等の内部管理で実行時の正当性を検証し、既存Connection共有Coordinationと整合させる。同一Process・同一Connection・同一Stateでのみ有効とする。imageにはCounter Rowの有無・値、Snapshot件数・各Generation・保存済みJSON文字列を対応付ける。

証跡は原則1回使用とし、Tx-P保存試行で消費する。保存成功・Rollback・DB状態不一致・Commit結果不明の後は再利用不可とする。Connection終了・Process再起動後は無効で、永続化しない。時間経過だけを失効条件にせず、DB変更はTx-P内の再照合で拒否する。

#### 一貫したReadと条件付き保存

短いSQLite Read Transaction内でSchema・Counter・Snapshotを取得し、CounterとSnapshotを同一DB状態から観測する。共有Connectionの排他管理を適用し、Transaction終了後に取得済みJSONへValidatorを実行する。ValidatorからのDB再入は禁止する。ReadでDB更新は行わず、Transaction終了状態が不明ならReadEvidenceを発行せず、未解決Connectionを通常処理に戻さない。

```ts
type AdoptionDecision =
  | { outcome: "newer" }
  | { outcome: "not_newer" }
  | { outcome: "unknown" };

interface ConditionalSaveRequest {
  stateKey: StateKey;
  snapshotJson: string;
  evidence: ReadEvidence;
  adoption: AdoptionDecision;
}
```

概念的なRepositoryメソッドは`saveConditionally(request: ConditionalSaveRequest): SaveResult`とし、previous由来の有効な証跡のみを受け付ける。Applicationが候補Validationと既存Domain採用条件による新旧判定を行い、newerだけを保存候補とする。not_newer・unknownは保存しない。Repositoryは新旧判定の正しさ自体を保証しない。

最新不正Snapshotから必要情報を信頼できる形で比較できなければ保存せず、正常な直前より新しいというだけで最新不正Snapshotより新しいと推測しない。Generation・publishedAtだけを根拠にせず、Fallback中は既存7条件をすべて要求する。

条件付きTx-Pは以下の順序とする。

1. Applicationが候補Validation・新旧比較を完了する。
2. Repositoryが証跡の正当性・previous由来・State・Connection・未解決操作を確認する。
3. BEGIN IMMEDIATEを実行する。
4. Schemaを確認する。
5. Counter・Snapshotを再読出しする。
6. 証跡のimageと完全一致することを確認する。
7. 一致時だけGenerationを採番する。
8. Counterを更新する。
9. SnapshotをINSERTする。
10. 最大2世代保持のDELETEを行う。
11. Commitする。
12. 既存SaveResult契約に従って結果を返す。

完全一致はCounter Rowの有無と値、Snapshot件数、各Generation、保存済みJSON文字列を対象とする。不一致なら保存せずnot_savedと専用理由（例：stale_read_evidence）を返し、Applicationへ再Read・再判定を要求する。Commit結果不明時はB-3B-1の保存前後照合・Transaction状態確認を維持し、無条件再試行・公開をしない。

#### 既存save()との互換性と制約

既存`save(stateKey, snapshotJson)`・`reconcile()`の契約とB-3B-1テスト・挙動を維持し、条件付き保存は専用経路として追加する。Fallback中のApplication経路ではprevious由来の証跡でsaveConditionally()を使う。通常の最新Snapshot更新は既存save()とApplication側採用条件に従い、B-3B-2では通常更新全体へ楽観的競合制御を導入しない。将来の拡張は否定しないが、今回の完成条件に含めない。通常save()を直接呼び出してFallback条件を迂回できる可能性は既知のInterface制約であり、Repository単体で完全防止を保証しない。Application統合時に保存呼出しを一元化し、迂回がないことを検証する。

#### B-3B-2 Interfaceのテスト受入条件

以下は未実装のB-3B-2の受入観点であり、検証結果ではない。既存B-3B-1の保存・照合テストを回帰確認に利用し、観点は削除しない。

| ID | テスト観点 |
|---|---|
| I-01 | JSON Parse・Schema・Semanticの順序と失敗分類 |
| I-02 | schema / semanticの予期しない例外はvalidator_error。通常Validation失敗・DB障害と区別し、Fallback・隔離・証跡発行を行わない |
| I-03 | 最新正常・TTL切れでもlatestを返し、ReadEvidenceは発行しない |
| I-04 | 最新が通常Validationで不正・直前正常の場合のみpreviousへFallbackし、ReadEvidenceを発行 |
| I-05 | 両世代不正でState隔離 |
| I-06 | Counter不整合でFallback禁止 |
| I-07 | Read時に一貫したDB状態を取得 |
| I-08 | 偽造証跡・別Stateへの流用・previous以外に由来する証跡を拒否 |
| I-09 | 別Connection・消費済み証跡を拒否 |
| I-10 | Read後のCounter・Snapshot変更を検出 |
| I-11 | 新旧比較不能なら保存禁止 |
| I-12 | previous由来の有効な証跡とFallback保存7条件を満たす場合のみ条件付き保存を許可 |
| I-13 | Commit結果不明の既存照合契約維持 |
| I-14 | 正常な別Stateへの障害非波及 |
| I-15 | 最大2世代保持による直前Snapshot削除 |
| I-16 | 通常save()・reconcile()の既存契約を維持し、通常更新全体を証跡必須へ変更しない |

#### 実装PR分割とテスト受入条件

| 工程 | 設計上の予定範囲 |
|---|---|
| B-3B-1（PR #31で実装済み） | Repository基盤、Counter Validation、Generation採番、Tx-P Atomic保存、2世代保持、Commit結果不明照合、保存系Unit / SQLite統合テスト |
| B-3B-2（Interface設計・未実装） | 最新・直前Read、JSON / Schema / Semantic Validation、State隔離、Fallback候補、Fallback中の条件付き保存、読出し・復元系テスト |

以下はB-3B全体の設計上の受入条件である。B-3B-1の実装・検証記録はIssue #16の完了記録を参照し、B-3B-2のRead・Fallback等は未実装として区別する。B-3B-2の受入観点は未検証であり、B-3B-1の検証成功だけで充足扱いにしない。

- 初回・連続採番、State間独立性、Counterのみ存在する場合、Counter欠損・不整合・安全整数上限超過、初回Tx-P内のAtomic初期化。
- Tx-P途中失敗のRollbackと部分更新防止、成功・未保存・結果不明の照合、Commit成功後の例外通知で重複保存しないこと、DB照合不能時のFail Closed。
- 最新＋直前の最大2世代、最新不正のFallback、正常最新が期限切れでもFallbackしないこと、両世代不正のState隔離。
- Fallback中の条件付き保存、新旧比較不能時の保存禁止、新規保存で唯一正常な直前世代が削除されるケース。
- 他Stateへの障害非波及、DB全体のSchema不整合・利用不能、Process Crash後の永続操作ID不在による識別制約。

SCH-07は保存失敗・結果不明、SCH-11は最新不正時Fallback、SCH-12は正常な別Stateの継続という既存観点の具体化として扱い、別の矛盾する条件を追加しない。Domain固有の新旧比較・Scheduler・Pendingの完成をB-3Bだけで保証しない。Quota Guardの保存構造・具体SQL、Cache・TTL・Fallback、継続Recovery・Backupは後続工程に維持する。



### 12.11 B-3C Backend Cache Repository設計

B-3Cは設計レビュー完了・実装未着手とする。B-3B-1 / B-3B-2はPR #31 / #33で実装済みであり、Published StateのInterface・Generation・最大2世代・条件付き保存を変更しない。CacheEntryはArchitecture 16.5の既存構造、Cache固有schemaVersion: 1、backend_cache Tableを維持し、専用Generation / Revisionを追加しない。外部ProviderのRaw Responseを一律保存せず、Published State単位で保存する。

#### 責務とRead契約

Application / 各Backend ServiceはDomain Schema・Semantic Validation定義、TTL設定、Cache採用・新旧比較・Fallback可否、Published State再生成、Tx-P成功結果とTx-C候補の対応確認を担当する。共通Cache Moduleは共通CacheEntry構造・Version、期限判定、Repository Read結果を用いた利用可否判断、不正と期限切れの区別を担当する。RepositoryはSQLite Read・条件付きSave、JSON Parse・Validator実行、既存5 State Keyの検証、証跡・DB状態確認、Tx-C・照合・障害分類を担当する。Module / Repositoryの独立Class・ファイル分割は今回固定しない。

```ts
type CacheEntry<T> = {
  schemaVersion: 1;
  data: T;
  dataUpdatedAt: string;
  expiresAt: string;
};

type CacheReadResult<T> =
  | {
      outcome: "found";
      entry: CacheEntry<T>;
      evidence: CacheReadEvidence;
    }
  | {
      outcome: "invalid";
      stage: "json_parse" | "schema" | "semantic";
      reason: string;
      evidence: CacheReadEvidence;
    }
  | { outcome: "empty"; evidence: CacheReadEvidence }
  | {
      outcome: "validator_error";
      stage: "schema" | "semantic";
      reason: string;
    }
  | {
      outcome: "database_error";
      layer: "L1" | "L2" | "L3" | "L4";
      reason: string;
    }
  | {
      outcome: "pending";
      reason: "commit_result_unknown";
    };
```

JSON Parse → Cache共通Schema・Domain Schema → Semantic Validation → 共通Cache ModuleでTTL判定、の順とする。Repository Readにexpiredを追加せず、TTL切れだけでinvalidにしない。Validator例外は通常Validation失敗と分離し、validator_error / database_error / pendingでは証跡を発行しない。invalidの証跡はDB Row同一性の確認専用であり、Fallback利用の根拠ではない。不正Cache・期限切れCacheは公開用Fallbackに使わない。

dataUpdatedAt・expiresAtは元の値を保持し、Cache更新・FallbackによってTTLを延長しない。APIの期限Mask・Metadata保持・publishedAt更新条件は既存契約に従う。

#### CacheReadEvidenceの拘束と消費

CacheReadEvidenceは、Applicationが内部状態を参照・偽造できない不透明トークンとする。Repository内部でConnection識別、State Key、Read時のRow存在有無、存在時のcache_jsonの正確な文字列、消費状態、Process内での有効性を管理する。found / invalid / emptyの場合のみ発行し、同一Connection・同一Stateに拘束する。同じConnectionを共有する別のCache Repositoryインスタンスでも安全に照合できるようにし、別Connection・別Stateへの流用、偽造、消費済み証跡を拒否する。Process再起動後は復元しない。

入力の共通検証・採用判断・証跡の事前検証で拒否され、保存試行を開始しない場合は、有効な証跡を消費しない。事前検証通過後、Transaction開始を試みる前に証跡を消費して保存試行を開始する。その後はTransaction開始失敗を含む成功・失敗・結果不明のいずれでも再利用せず、unchangedでも消費する。invalid由来の証跡はRow同一性だけを示し、データの正当性や新旧を保証しない。B-3Bのprevious専用ReadEvidence契約は変更しない。

#### 条件付き保存とunchanged

```ts
type CacheAdoptionDecision =
  | { outcome: "adopt" }
  | { outcome: "reject" }
  | { outcome: "unknown" };

interface CacheConditionalSaveRequest<T> {
  stateKey: StateKey;
  entry: CacheEntry<T>;
  evidence: CacheReadEvidence;
  adoption: CacheAdoptionDecision;
}

type CacheSaveResult =
  | { outcome: "saved"; reconciled: boolean }
  | { outcome: "unchanged" }
  | {
      outcome: "not_saved";
      scope: "input" | "state" | "database";
      reason: string;
      layer?: "L1" | "L2" | "L3" | "L4";
    }
  | {
      outcome: "unknown";
      scope: "state" | "database";
      reason: string;
    };
```

保存候補のDomain Schema・Semantic Validation、Domain固有の取得順序・新旧比較、Cache採用判断、Tx-P成功結果と候補の対応確認はApplicationが担当する。Repositoryは保存時にDomain Validatorや採用判断を重複実装しない。

RepositoryはTransaction開始前にState Key Allowlist、JSONとしての直列化可能性、CacheEntry共通構造、schemaVersion: 1、必須Field、dataUpdatedAt・expiresAtの共通日時形式を検証する。日時は既存のUTC / ISO 8601契約に従うUTC RFC3339形式とし、独自形式を設けない。ApplicationのDomain Validatorが省略しても、Repositoryの共通構造検証は必ず行う。共通検証に合格した保存予定JSONを一度確定し、Tx-CとCommit照合で同じ文字列を再利用して再生成しない。証跡とDB状態の一致はTx-C内でも検証し、Atomicに保存する。

概念Interfaceであり、具体Type名・Reasonは実装時に既存コードと整合させられるが、結果の意味上の分類を統合・削除しない。通常更新の無条件Blind Saveは設けない。

保存には、正常候補、Applicationのadopt判断、有効なCacheReadEvidence、Tx-C内でRead時Rowと現在Rowが一致、同一Stateに未解決Tx-Cなし、共有Connectionの正常な利用可能性をすべて要求する。reject / unknownでは採用しない。証跡の偽造・別State / Connection流用・消費済み再利用を拒否する。証跡はDB状態一致を確認するもので、Domainの鮮度を保証しない。

| ケース | 保存条件 |
|---|---|
| 初回 | Read時・Tx-C時ともRowが存在しない場合のみ |
| 不正Cache置換 | 正常候補で、Applicationが信頼できる情報から置換の安全性を確認できる場合のみ。不正Cacheの元の取得順序が不明なら、正常なPublished Stateがあるだけで新しいと推測しない |
| 通常更新 | Domain固有の採用条件を満たし、Read時のRow有無・保存済みJSONと現在Rowが一致する場合のみ |

dataUpdatedAtだけを普遍的な新旧条件にしない。比較不能はFail Closed、Read後のRow変更は保存拒否とする。Read後確認だけで保存せず、書込み前のTx-C内再確認でTOCTOUを防ぐ。

adopt・有効証跡・Read時と現在Row一致を確認し、保存予定JSONと現在JSONが完全一致するときだけ書込みを省略してunchangedを返す。unchangedは「今回保存した」ではなく「同じ内容が既に保存されている」を意味し、証跡はこの場合も消費する。

#### Tx-C Atomic保存とCommit照合

Cache Rowの保存はTx-CとしてAtomicに行い、Tx-P・Tx-A・Tx-Qと統合しない。保存試行ごとにState Key、保存前Rowの有無・保存前JSON・保存予定JSONをRepository内部に保持する。保存予定JSONは一度確定し、照合時に再生成しない。

Commit例外だけで未保存と判断せず、Transaction状態確認 → 必要時Rollback → 解決済み確認 → 保存前・保存予定・現在状態の照合を行う。成功・未保存の確定には、Transaction解決、保存前後を区別可能、対象Stateへの別書込み排除、DB照合結果の一貫性を要求する。

| 照合結果 | 扱い |
|---|---|
| 一意に保存済みと判定可能 | saved（照合で確定した場合はreconciledを示す） |
| 一意に未保存と判定可能 | not_saved |
| 不一致・照合不能等で判定不能 | unknownを維持し、自動再書込みしない |

unknown時は同一Stateの後続Tx-Cに加え、通常Cache ReadもFail Closedとする。Readはpending（reason: commit_result_unknown）を返し、CacheEntry・ReadEvidenceを返さず、未確定CacheをFallbackに使わない。pendingは内容不正やDB障害そのものではなく、そのStateのTx-C保存結果が未解決であることを示す。Pending Publicationとは別の結果区分である。

Read-only reconcile()は同一Stateの未解決Attemptの保存前後情報を使って照合し、保存を再実行しない。成功または未保存が確定した場合のみ通常Readを再開し、判定不能ならpendingを維持する。Connection正常時は他Stateの通常Read・Tx-Pを不必要に停止しない。Connection自体のTransaction状態が未解決なら、既存方針どおり全Repositoryの通常DB操作を停止する。

Process再起動でAttempt情報が失われても、保存結果を自動的に成功・未保存と断定しない。再起動時の復旧・再評価の具体処理は後続Recovery工程とし、Process Crash・外部DB変更をまたぐ操作単位の完全識別はMVPで保証しない。

Tx-P成功確定後にTx-Cへ進むが、Tx-C失敗でCommit済みPublished StateをRollbackしない。Tx-CはPublished State Generationを変更せず、Tx-P成功結果とTx-C候補の対応確認はApplication / PR-D側が所有する。Cache証跡はPublished Stateの採用条件・鮮度を保証せず、Cache由来のPublished State公開も既存の条件付き保存契約に従う。

#### 共有Connection排他・障害分類・Delete

既存Published State RepositoryのWeakMapを共通内部Coordinationへ抽出する最小変更案を基本とする。共通化対象はConnection単位のbusy・connectionUnresolved・DB全体blockedとし、Tx-P / Tx-Cの未解決Attemptと各ReadEvidenceはRepository固有に管理する。

同じConnectionでTransactionを重複させず、ValidatorからのDB再入を拒否する。BackendStoreが唯一のConnection所有者であることと、Tx-P / Tx-Cの独立性を維持する。State固有異常とDB全体障害は既存L1〜L4・scopeに基づいて区別し、Layer番号だけで影響範囲を決めない。Connection正常時はState単位Tx-C未解決を正常な別Stateへ無条件に波及させず、Connection未解決なら全Repositoryを保護する。

B-3C必須Interfaceにdelete()は含めない。不正Cacheの物理削除は未決定であり、無条件DeleteはRead後の新規更新を削除し得る。将来導入時は証跡を用いた条件付きDeleteを検討するが、今回は確定しない。

#### B-3Cテスト受入条件

以下は設計上の32観点であり、実施結果ではない。Vitest・実SQLite統合・Fault Injection・既存回帰テストを想定するが、32個の独立テスト関数を要求しない。

| ID | 分類 | 条件・期待結果 |
|---|---|---|
| C-01 | Read・Validation | Row未存在 → empty＋証跡 |
| C-02 | Read・Validation | 正常Cache → found＋検証済みEntry＋Connection・State・Read時Row有無／正確なJSONに拘束された証跡 |
| C-03 | Read・Validation | JSON構文不正 → invalid(json_parse) |
| C-04 | Read・Validation | Schema不正・Version不一致 → invalid(schema) |
| C-05 | Read・Validation | Semantic不正 → invalid(semantic) |
| C-06 | Read・Validation | Validator例外 → validator_error、証跡なし |
| C-07 | Read・Validation | DB Read失敗 → database_error、証跡なし |
| C-08 | 条件付き保存・競合 | 初回保存成功。共通構造・Version・必須Field・UTC日時・直列化可能性をTransaction前に必須検証し、Domain Validatorによる省略を許さない |
| C-09 | 条件付き保存・競合 | 初回Read後の他処理によるRow作成を検出 |
| C-10 | 条件付き保存・競合 | 採用条件を満たす不正Cache置換 |
| C-11 | 条件付き保存・競合 | 不正Cacheの新旧比較不能時は保存拒否 |
| C-12 | 条件付き保存・競合 | 新しい候補を条件付き更新 |
| C-13 | 条件付き保存・競合 | 古い候補の保存拒否 |
| C-14 | 条件付き保存・競合 | 新旧比較不能時の保存拒否 |
| C-15 | 条件付き保存・競合 | Read後のCache Row変更を検出 |
| C-16 | 条件付き保存・競合 | 偽造・別Connection・別State・消費済み証跡を拒否。同一Connectionの別Cache Repositoryでは照合可能。入力拒否時は未消費、保存試行開始後は結果を問わず消費 |
| C-17 | Commit・照合 | 通常Commit成功 |
| C-18 | Commit・照合 | 同一JSONはunchanged、証跡を消費 |
| C-19 | Commit・照合 | Tx-C途中失敗でRollback・旧Cache維持 |
| C-20 | Commit・照合 | Commit成功後の例外通知を、共通検証後に確定した保存予定JSONを再生成せず再利用して照合 |
| C-21 | Commit・照合 | Commit未成立を照合 |
| C-22 | Commit・照合 | 判定不能はunknown、通常ReadはpendingとなりEntry・証跡を返さずFallback禁止 |
| C-23 | Commit・照合 | reconcile()はRead-onlyで再書込みなし。成功・未保存確定後のみ通常Read再開、判定不能ならpending維持 |
| C-24 | 共有Connection・障害 | Tx-P中のTx-C重複開始を防止 |
| C-25 | 共有Connection・障害 | Tx-C中のTx-P重複開始を防止 |
| C-26 | 共有Connection・障害 | ValidatorからのDB再入を拒否 |
| C-27 | 共有Connection・障害 | State単位pendingを局所化し、Connection正常時は他Stateの通常Read・Tx-Pを継続 |
| C-28 | 共有Connection・障害 | ConnectionのTransaction未解決時は全Repositoryの通常DB操作を停止・保護 |
| C-29 | 共有Connection・障害 | State固有異常とDB全体障害を区別 |
| C-30 | TTL・回帰 | RepositoryはTTLを判定せず、Cache Moduleで期限判定 |
| C-31 | TTL・回帰 | Tx-C失敗でもPublished State維持 |
| C-32 | TTL・回帰 | 既存B-3Bの全テスト契約を維持 |

#### 実装への引継ぎ

Domain固有の取得順序・新旧比較、再起動をまたぐ同値・順序識別、Scheduler / Acquisition Control、全Txオーケストレーション、Pendingとの対応、CacheからのPublished State再公開、継続Recovery・Backup、不正Cache物理削除、Pi実機検証は後続工程とする。これらをB-3Cの実装完了条件へ拡大しない。


---

## 13. Backup方式

SQLite Backup APIは正式採用する。頻度・保持数等は下表の初期方針であり、実装・復元検証は未完了である。

| 項目 | 方針 |
|---|---|
| 方式 | SQLite Backup API |
| 頻度 | 1日1回 |
| 保存先 | 同一microSD内の専用Directory |
| 保持数 | 3世代 |
| 復元 | 手動 |
| 検証 | Backup作成後に整合性確認 |
| 物理故障対策 | MVP対象外 |

稼働中のSQLite DB本体だけを単純コピーする方式は採用せず、WALと整合する方法で取得する。
同一microSDのBackupは物理故障対策ではない。Database HealthとBackend Service Healthを分け、一時障害は第23章のRecoveryで可能機能を継続する。DB破損・Schema非互換等はBLOCKEDとし、安全性確認・手動復元を行う。
実行時刻・Path・Backup用Scheduler・失敗時再試行・復元コマンドは未決定とする。

---

## 14. Logging・Test・運用

### 14.1 Logging

Pino + persistent journaldを正式採用する。Structured JSON LoggingでService / Taskの識別情報を記録し、Secret・Tokenは出力しない。
API取得失敗、Fallback、Validation失敗、Recovery、Transaction失敗、Backup失敗、WAL異常を調査可能にする。
journald容量100MiB・保存7日・Production INFO以上は実機前の初期設定案であり、性能保証値ではない。具体Rate Limit等は第24章の引継ぎ事項とする。

### 14.2 Testの観点

Vitestを正式採用する。以下は検証すべき観点であり、実装・試験完了を意味しない。

- Published State / CacheのSchema ValidationとSemantic Validation。
- Expiry境界（`now == expiresAt`）、Cache Fallbackと鮮度期限の非延長。
- Backoff復元、正常なControl StateのnextAttemptAt尊重。
- 分離TransactionごとのCommit / Rollback、複数State生成時の部分成功、Tx-C失敗時の公開継続。Scheduler異常系観点は23.8を参照。
- 最新Snapshot不正時の旧世代復元、2世代とも不正な場合の隔離。
- Database利用不能時の異常扱い。
- 起動時の復元と外部取得待ちなしのAPI提供、Graceful Shutdown。
- Backup作成・整合性確認・手動復元、WAL運用。
- Raspberry Pi実機での再起動・電源断・72時間連続稼働（Issue #13）。

---

## 15. 採用状況と今後の検討事項

### 15.1 確定・暫定採用・候補の区別

| 状態 | 対象 |
|---|---|
| 確定 | Frontend / Build / Deploy、nginx / Reverse Proxy / Polling、Published State API契約（第3〜10章）、Google Calendar + Service AccountによるSchedule取得方針（第17章） |
| 設計方針：HourlyWeather | Domain Data・24〜36枠の連続採用・採用直前の再確認・Frontend再選択（第20章）。Provider・周期・TTLは暫定 |
| 設計方針：CurrentWeather | 4項目Domain Data・State全体の採用／不採用・取得時鮮度と公開TTLの分離（第19章）。Provider・取得周期・未来許容は暫定 |
| 設計方針：Schedule Step 5 | Schedule Domain Data・全ページ取得と正規化・JST日付制御・Cache条件（第18章）。未確定詳細は18.6に区別 |
| 正式採用 | Backend主要技術・Build / Deploy、Config / Secrets方式、開発品質 / PR検証CI、Pino / persistent journald・OS標準監視、SQLite Backup API（第24章） |
| 正式採用：Snapshot世代管理 | 最新1世代＋直前1世代＝合計2世代、世代別Row、State単位Generation Counter（12.1・12.8・Architecture 16.6） |
| 暫定採用：Backend実行・取得制御 | 1 Backend Process内の複数非同期Task、State単位の独立Scheduler、即時Retryなし・有界指数Backoff（Architecture 16.1・16.3） |
| 暫定採用：Transaction | Tx-Q / Tx-A / Tx-P / Tx-Cの分離、複数State生成時の部分成功（Architecture 16.4・第23章） |
| 暫定採用：検証・Recovery | State単位のApplication Data検証・隔離、Control State不正・欠損時の保守的待機、Database利用不能時は正常稼働扱いにしない方針（Architecture 16.6・16.7） |
| 暫定値・初期候補 | State取得周期・有効期限、foreign_keys / busy_timeout初期設定候補 |
| 正式採用：CurrentWeather Provider | Open-Meteo（第19章）。実装・実機検証は未完了 |
| 正式採用：WeeklyWeather | Open-Meteo Daily Forecast。周期6時間・TTL12時間はMVP暫定値（第22章） |
| 正式採用：HourlyWeather | Open-Meteo（第16・20章）。周期・TTLは暫定 |
| 条件付き正式採用：RainForecast | Tomorrow.io Timelines API、rainIntensity、1m。周期5分・TTL30分・表示鮮度10分は暫定（第21章） |
| MVP運用設計方針：Provider取得制御 | Tomorrow.ioのQuota Guard・送信前SQLite永続記録・Provider同時取得最大1件（16.4） |
| MVP正式運用設計値：Quota安全上限 | ローリング24時間400回・60分20回・1秒1回。Provider契約保証とは区別（16.4・23.11） |
| 合意済み詳細設計 | Tx-Q / Tx-A / Tx-P / Tx-C、SQLite障害Recovery、Scheduler時刻・Backoff・HTTP10秒・429、Pending Publication（第23章）。未実装・未検証 |
| 未決定 | 下記の実装詳細・条件付き採用の条件確認・具体値 |

技術の正式採用、既存詳細設計の合意状態、運用値・実装方式の暫定状態を区別する。現在の横断採用状況は第24章に従う。設計内容は既存本文・Architectureの記載を維持し、具体値・実装詳細の未決定事項と区別する。確定API契約はこれらの暫定採用に依存して変更しない。

### 15.2 Build・Deployの実装詳細

- Release Directoryの具体Path・命名方式・保持世代数、Deploy Script・symbolic link切替コマンド・Chromium Reload方法、systemd Unit・Portは[第26章](#startup-recovery-operations)（Issue #12）で定めた。
- SSH認証、Production自動DeployはMVP対象外。PR検証Workflow等の具体設定は後続実装。

### 15.3 Backend・外部連携の未決定事項

- Open-Meteoの追加・長期検証と商用利用時の利用条件再確認、Tomorrow.ioの降雨時予測品質・独立した分単位予測精度・降り始め／降り終わり推定精度。
- Tomorrow.ioの無料枠超過時の課金条件、正式なリセット境界、継続的な無料利用条件。
- Google Calendarの秘密鍵配置・アクセス制御・失効／ローテーション、API／認証エラー復旧、取得中変更の一貫性・未検証status・日付競合の実装詳細・大量予定の取得制御、無料利用条件、長期無人運用、個別予定の非公開設定時の挙動（17.4）。
- Provider正式Rate Limit仕様・Quota GuardのSQLite DDL／具体SQL、1 HTTP Responseと複数Stateの対応、Provider単位の詳細Backoff。Open-MeteoのRequestは共有しない（16.6で確定）。Tomorrow.ioのMVP運用設計方針と外部仕様の保証境界は第16章・23.11。
- WeeklyWeatherは第22章の設計方針・未検証事項に従う。RainForecastは第21章の設計方針・残課題に従う。HourlyWeatherは第20章、CurrentWeatherは第19章、Scheduleは第18章の設計方針と残課題に従う。取得成功だけで古いデータを延命しない。
- 個別Migration・単一EXの具体ScriptとFD番号・Timeout値・起動経路の迂回防止、Provisioning CLI、DB・Lockの具体Path・Permission・Symlink対策、503時のJSON Error Schema、Quota履歴のTable構成・具体SQL。初期DDL・Index方針・Generationは12.6〜12.8で設計済みだが実装未検証。 PendingのP-04 / P-05用永続取得識別子・同値処理は未決定（23.5）。Tx-P単体のCommit結果不明時照合は12.10で設計済みだが実装未完了であり、Crashをまたぐ完全識別は保証しない。
- Cache不正時の物理削除。
- Backoff・HTTP Timeout・429・Control State待機は第23章に具体化済み。SCH-01〜33は23.8に個別定義済み。Recovery・競合制御は未実装・未検証。
- Backend ModuleのDirectory構成、API提供Processの詳細構成、Health Check Endpoint。
- API Endpoint正式Path。nginx設定は[第26章](#startup-recovery-operations)（Issue #12）で定めた。
- Backup実行時刻・Path・Scheduler・失敗時再試行・復元コマンド。
- SQLite Lock・Checkpoint異常時の詳細運用。
- Config・Secret詳細管理、Runtime変更への適用方式。
- Log Rotation等の実装、初期保持値の実機確認・Rate Limit、未選定の別領域の詳細・具体バージョン。ESLint / Prettier等は正式採用済みで設定は未実装。

Future機能を先行実装しない。Issue #4のClose前には文書・Issue間の整合性を確認する。

---

## 16. Weather API選定とTomorrow.ioの取得制御

### 16.1 Provider採用状態

家庭用MVPでは月額0円で継続運用できるAPIを優先し、一般的な天気予報と短時間降雨予測を別Providerから取得することを許容する。
当初の暫定候補比較を経て、CurrentWeather / HourlyWeather / WeeklyWeatherのOpen-Meteoは正式採用、RainForecastのTomorrow.ioは条件付き正式採用とする（第24章）。取得周期・TTL等の合意値と暫定状態は維持する。

| Published State | Provider候補 | 取得周期（暫定） | TTL（暫定） |
|---|---|---|---|
| CurrentWeather | Open-Meteo | 15分 | 2時間 |
| HourlyWeather | Open-Meteo | 30分 | 2時間（第20章） |
| RainForecast | Tomorrow.io | 5分 | 30分 |
| WeeklyWeather | Open-Meteo | 6時間 | 12時間 |

Open-Meteoを基本的な天気予報の取得候補、Tomorrow.ioを分単位降雨予報の取得候補とする。
Open-Meteo currentの限定的な手動検証は19.7に記録する。第20・22章にも限定的な検証記録がある。長期安定性等の追加検証は未完了であり、将来の商用利用時は条件を再確認する。
既存Published Stateの論理分割を維持し、外部HTTP Requestとの1対1対応は要求しない。Open-MeteoのRequestは共有せず、Stateごとに独立させる（16.6で確定、Issue #9）。

R-03の分単位短時間降雨予測、雨の降り始め・降り終わりの見込みというMVP要件は維持する。1時間単位の予報を単に分換算したものは要件を満たす短時間降雨予測と扱わない。
Frontendの30秒Pollingは変更しない。

### 16.2 Tomorrow.ioの検証実績と未検証事項

**ユーザーによる検証実績**：Windows PowerShellの検証スクリプトからTimeline APIを呼び出し、日本国内の指定地点について以下を確認した。

- 5分間隔・1分間隔の将来予報レコード取得に成功。
- `precipitationIntensity`に対応する数値を取得し、検証時は0mm/h。
- API Keyによる認証に成功。

API Response取得と時間間隔指定は実証済みだが、降雨時の予測品質、分単位データの独立した予測精度、降り始め・降り終わりの推定精度は未検証である。
これはユーザーの検証結果の記録であり、今回の文書更新でAPIへアクセスしたものではない。API Key・認証情報・正確な地点は記載しない。

### 16.3 利用枠の確認内容

本プロジェクトのTomorrow.io無料プラン利用アカウントのダッシュボードで、ユーザーが以下を確認した。利用アカウントでの確認値であり、一般的な契約保証や将来の継続条件を最終確認したものではない。

| 項目 | ユーザー確認値 |
|---|---|
| API Server Calls / day | 500回 |
| API Server Calls / hour | 25回 |
| API Server Calls / second | 3回 |
| 利用可能Data Layers | Core、Severe Weather Hazards |

RainForecastを5分周期・1 Request / 取得で運用すると、通常取得分は288回/日・12回/時となる。
無料利用を優先するが、無料枠超過時の課金条件、制限のリセット境界、継続的な無料利用条件は未確認である。枠内であれば無条件に継続無料と保証しない。

### 16.4 Quota GuardのMVP運用設計方針

以下を**MVPの正式な運用設計方針**として採用し、既存SQLite Acquisition Control・Scheduler・Backoffへ組み合わせる。実装・受入検証の完了を意味しない。Quota GuardはProvider単位の送信許可であり、State単位の取得制御や取得失敗後のRetry / Backoffとは別の責務である。

- Tomorrow.ioの通常取得周期は5分、Providerへの同時取得は最大1件とする。
- 即時Retryは行わず、Request送信前にQuota Guardを通す。
- 送信予定をSQLiteに永続記録してからHTTP Requestを開始する。
- 通信失敗・Timeoutでも、消費枠を安易に取り消さない。
- Backend再起動後も送信履歴・Backoff・取得制御状態を復元する。
- 日次・時間・秒間の制限をそれぞれ判定する。
- Backend側のローリングウィンドウで保守的に管理し、Providerの固定窓へ厳密に追従する追加機構はMVPに導入しない。
- Quota不足による送信抑止と、実際に送信したHTTP Requestの失敗を区別する。
- HTTP 429は取得失敗とし、BackoffとRetry-Afterの遅い方まで待機する。具体ルールは23.3に従う。

送信前の永続記録は、外部HTTPをDB Transactionの外で行う既存境界を変更しない。Tx-Qによる送信前Commitと解除時刻判定は第23章に従う。具体SQL・DDLは未決定である。

| 対象 | 利用アカウントのダッシュボード確認値 | Backend安全上限（MVP正式運用設計値） |
|---|---|---|
| 24時間 | 500回 | 400回 |
| 60分 | 25回 | 20回 |
| 1秒 | 3回 | 1回 |

Backend上限400 / 20 / 1は、利用アカウントの確認値500 / 25 / 3に対して余裕を持たせた、MVPの正式な運用設計値とする。ローリング24時間・60分・1秒の管理をProvider側の正式な窓定義・リセット仕様と同一視せず、契約適合の実証・保証とも扱わない。未確認事項は23.11の保証境界に残す。

Backend外で同一API Keyを利用するRequest数は、このBackendのSQLiteだけでは把握できない。手動検証、複数インスタンス、他のAPI経路による消費は運用上の制約として扱う。

### 16.5 既存契約と後続設計

API停止中もCacheのTTL・有効CacheのFallback・Metadata・期限切れMaskを維持する。Quota不足やBackoffを理由に古いデータの期限を延長しない。
Startupは外部取得完了を待たず保存Stateを復元してAPI提供を開始し、利用可能データは期限内に限って提供する。

詳細Domain Schema、SQLite DDL、Quota Guard具体SQL、Provider正式制限は後続確認とし、429待機計算は23.3に従う。CurrentWeather Domain Dataの設計方針は第19章を参照する。
State単位の取得制御とProvider単位のRate Limitの区別はArchitecture 16.3に従う。
Open-MeteoのRequestは共有せず、Stateごとに独立させる（16.6で確定、Issue #9）。

<a id="weather-issue-9-design"></a>

### 16.6 Issue #9 実装設計：Open-Meteo（実装済み・実機確認済み、一部繰越）

[Issue #9](https://github.com/rinYamano211/home-digital-signage/issues/9)の実装前に確定した設計である。対象はCurrentWeather・HourlyWeather・WeeklyWeatherの3つ。RainForecast（Tomorrow.io）は[Issue #93](https://github.com/rinYamano211/home-digital-signage/issues/93)に切り出した（MVPの表示要求のまま。#93が終わるまでの表示はUI設計 6.5）。第19〜22章のDomain Schema・Validation・周期・TTL、第10章のAPI契約、Architecture 16章の責務分担は変更しない。実装はPR #95・#96で行った。CI・Raspberry Pi・実APIでの検証結果と、確認していない事項・繰越事項は[Issue #9の検証記録](verification/issue-9-weather.md)に記す。

#### 責務と変更範囲

| 対象 | 担当 |
|---|---|
| Weather Service（`src/backend/weather/`、新規） | Open-MeteoのURL組み立て、Response Validation、Domain変換、2段階Validation、Domain Schema / Semantic Validation |
| Acquisition Coordinator・共通HTTP Adapter（既存） | 変更しない。周期・Backoff・Tx-A・Tx-P・Abort・Timeout・Body上限は既存のまま |
| Frontend | 天気3StateのDomain検証、表示、巡回への参加（[Frontend開発手順 第12章](frontend-development.md#12-天気の表示issue-9)） |
| #93 | RainForecast（Tomorrow.io、Send Gate経路のAbort、F-01の管理経路） |
| #87 | 取得失敗時の`dataSource`。#9では修正しない |

#### Provider Interface

- 3つとも既存の複数HTTP型（`MultiHttpProvider.acquire`、18.7）を使う。HTTPは各試行で1回だけで、複数HTTP型を1回のHTTPで使ってよい。取得開始時刻（`startedAt`）を2段階Validationの基準にするため、単一HTTP型（`StateProvider.parse`）は使わない。`StateProvider`とCoordinatorのInterfaceは変更しない。
- HTTPは`ctx.http()`（共通HTTP Adapter）で行う。Providerは、HTTPの後と採用の前に`ctx.signal.aborted`を確認する。Abortした試行は保存されない（18.7の既存動作）。
- `nextPeriodMs`（JST 0時の再取得）は使わない。時間別・週間はFrontendが現在時刻で選び直す（20.5・22.5）ため、0時に空白ができない。取得中の正時・日付の変化は、採用直前の再検証で扱う（20.2・22.4）。Scheduleの「破棄」は使わず、再検証で不足なら失敗とする。

#### Request

Stateごとに独立したRequestとし、共有しない（従来15.3・16.1・16.5で後続確認とされていた事項を確定）。State単位の周期・Backoff・保存（Architecture 16.3）と合わせるため。Request共有のためのCoordinator変更や共通Cacheの追加はしない。

| 項目 | CurrentWeather | HourlyWeather | WeeklyWeather |
|---|---|---|---|
| URL | `https://api.open-meteo.com/v1/forecast` | 同左 | 同左 |
| 共通パラメータ | `latitude`・`longitude`（Config）、`timezone=Asia/Tokyo` | 同左 | 同左 |
| 固有パラメータ | `current=temperature_2m,weather_code,is_day` | `hourly=temperature_2m,weather_code,precipitation_probability`、`forecast_days=3` | `daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max`、`forecast_days=9`（22.1） |
| 取得周期・TTL | 15分・2時間（19.4） | 30分・2時間（20.1） | 6時間・12時間（22.1） |

- 定期取得は約148回/日（96＋48＋4。Backoff・再起動による追加は含まない）。Open-Meteoの無料APIの制限（2026-11-08に[公式](https://open-meteo.com/en/terms)で確認：600回/分・5,000回/時・10,000回/日・300,000回/月）に対して十分小さい。
- 障害中はBackoff（上限5分、23.3）により、1 Stateあたり最大12回/時で試行する。3 Stateが同時に失敗し続けても最大36回/時・864回/日で、上記の制限に対して十分小さい。
- `forecast_days=3`は今日のJST 00:00から72時間を返す。23時台の開始でも、次の正時から36枠を確保できる。`forecast_hours`（Open-Meteo側の現在の時から数える）は、正時の前後でサーバーの時計とずれると必要な枠が欠けるため使わない。
- 有効期限は取得完了時刻＋TTL（Scheduleと同じ）。
- Body上限は既存の1MiB。Open-Meteoの応答に含まれる格子点の`latitude`・`longitude`等は読まず、Domain Data・ログに入れない。

#### 時刻・Validation

第19〜22章のValidation（配列の存在・型・要素数、null・非数値・非有限値の拒否、時刻の連続性・重複・逆順、降水確率0〜100、最高 >= 最低、必須範囲・余裕範囲）を維持する。以下はOpen-Meteo固有の解釈と、未記載だった細部の記録である。

- 時刻：`timezone=Asia/Tokyo`の応答はオフセットなしのローカル日時（例：`2026-11-08T15:00`）。JST（+09:00）として解釈し、UTCへ変換する。応答の`utc_offset_seconds`が`32400`でなければ、応答全体を不正とする。
- 公開するUTC時刻（`validAt`）は`Date#toISOString()`の形式（例：`2026-11-08T06:00:00.000Z`）に統一する。Frontendの検証もこの形式だけを有効とする（Scheduleと同じ規則）。週間の`date`はJST暦日の`YYYY-MM-DD`のまま（22.2）。
- CurrentWeather：`validAt = current.time`。Open-Meteoは`time`を「データが有効な時刻」、`interval`を後ろ向きの集計期間（秒）としている。採用時に`validAt`が現在の過去30分〜未来5分にあることを確認する（19.3）。`current.interval`は正の整数であることだけを確認し、900秒に固定しない。
- HourlyWeather：取得開始時刻の次の正時（正時ちょうどはその時刻）から最大36枠を保存対象とする。採用直前に、その時点の次の正時から24枠が連続して正常であることを再確認する（20.2・20.3）。取得中に正時をまたいでも、採用時に過去になった枠は削らない。Frontendは現在時刻で12枠を選び直す（20.5）。
- HourlyWeatherの`precipitationProbability`は、Open-Meteoでは**その時刻の直前1時間**の降水確率である（公式：Preceding hour probability）。`temperatureC`・`weatherCode`はその時刻の値。たとえば`15時`の枠の降水確率は14〜15時を表す。対応付け（20.1）と表示は変えず、意味だけを記録する。
- WeeklyWeather：取得開始時のJST暦日から連続7日を必須、8〜9日目を余裕とし、採用直前の暦日から連続7日を再確認する（22.3・22.4）。開始日Dで採用時の日付がD＋1なら、8日目が正常である必要がある。Frontendは現在のJST暦日から選び直す（22.5）。
- 未知の整数天気コードは保持する。Frontendで`天気不明`と表示する（UI設計 5.4）。
- TTL内に将来の時間別枠が12未満、週間が7日未満になるのは、時計の異常時に限られる（TTL 2時間＜必須24枠、TTL 12時間＜必須7日）。Frontendの1〜11枠・1〜6日の表示（20.5・22.5）は合成データで確認する。

#### 対象地点（Config）

| 環境変数 | 内容 |
|---|---|
| `SIGNAGE_WEATHER_LATITUDE` | 緯度。−90〜90 |
| `SIGNAGE_WEATHER_LONGITUDE` | 経度。−180〜180 |

| 状態 | 動作 |
|---|---|
| 両方未設定 | Weather Providerを登録しない。Backendは起動する |
| 片方だけ設定 | 不正Configとして起動しない（exit 1） |
| 数値の形式でない・範囲外・空文字 | 不正Configとして起動しない（exit 1） |
| 両方正常 | 3つのWeather Providerを登録する |

- 形式は10進の小数（符号は`-`のみ、整数部1〜3桁、小数部は任意で1〜6桁）に限る。指数表記・`Infinity`・`NaN`・前後の空白・`+`は拒否する。
- 小数点以下2桁（約1km）への丸めは、位置情報のプライバシーを守るための**利用者の運用ルール**とする。BackendのConfig Validationは2桁への丸めを強制せず、上記の形式（小数部1〜6桁）を許容する。Backendは自動で丸めない。
- 地点は自宅の位置のため、Git・Issue・PR・ログ・Published Stateに書かない。地点を含むRequest URLは共通HTTP Adapterの既存方針どおりログに出さない。`config/backend.env.example`には値を書かない。
- Secretは使わない（Open-MeteoはAPIキー不要）。読み込みは起動時に1回で、変更はBackend再起動で反映する（24.2）。

#### ログ

固定のEvent名と分類コードだけを記録する。地点・Request URL・Response Body（400の`reason`を含む）は記録しない。

| 種別 | Event・分類コード |
|---|---|
| Provider | `weather_provider_enabled`、`weather_provider_disabled`（`location_unset`） |
| 取得失敗 | `weather_acquisition_failed`（`stateKey`と、`rate_limited`（429）・`server_error`（5xx）・`http_error`（その他のHTTPステータス。不正なパラメータの400を含む）・`network_error`・`timeout`・`invalid_response`（応答の構造・値・オフセットの不正）・`stale_data`（Currentの鮮度外、時間別・週間の必須範囲の不足）） |
| 取得成功 | `weather_acquired`（debug、`stateKey`と件数） |

- 429とRetry-Afterは既存の共通処理（`AcquireResult`の`httpStatus`・`retryAfter`、Architecture 16.3）でBackoffに渡す。Open-Meteoの429の仕様は公式に記載がない。
- Shutdownで中止した取得は記録しない（Scheduleと同じ）。

#### dataSourceと更新待ち

18.7と同じ規則を天気にも適用する。Frontendの「更新待ち」は`data !== null && lastAttemptResult === "failure"`で判定し、`dataSource`の値に依存しない（取得失敗時の`dataSource`はIssue #87で修正済み。18.7）。TTL切れは既存のAPI契約（10.8）どおり`data: null`になり、「取得できません」と表示する。

#### 出典表示（利用条件）

- Open-Meteoの無料APIは非商用に限る。個人のホームオートメーションは非商用の例として[公式の規約](https://open-meteo.com/en/terms)に挙げられている（2026-11-08確認）。APIキーは不要。
- データはCC BY 4.0で提供され、出典の表示が必要とされている（[公式のライセンス](https://open-meteo.com/en/licence)）。画面には`Weather data by Open-Meteo.com`を表示する（UI設計 5.2・5.3）。サイネージではリンクを押せないため、URLとライセンスへのリンクは[README](../README.md)に記載する。
- 未確認：Open-Meteoが利用する元データ提供者（気象庁等）について、追加のクレジットが必要かどうか。ライセンスページは各提供者のライセンスへのリンクを示すだけで、要否を明記していない。将来の商用利用時の条件（24.7）も未確認のまま残す。

#### 実装PRと完了条件

| PR | 内容 | 依存 | 完了条件 |
|---|---|---|---|
| 1 `docs:` | 本設計の反映 | なし | ユーザーの承認・Merge |
| 2 `feat(backend):` | Weather Service（3 Provider）、Config（地点）、ログ、起動時の登録 | 1 | 合成データによる単体テスト（2段階Validation・正時・0時・鮮度の境界・失敗の分類・429）、ログ・Published Stateに地点が出ないこと、Coordinator・SQLiteとの結合、CI成功 |
| 3 `feat(frontend):` | 天気3StateのDomain検証、今日の天気・週間天気のパネル、アイコン、出典表示、巡回への組み込み、取得中の判定の暫定除外（UI設計 6.5）、検証画面の合成データ、仮パネル前提の既存テストの更新 | 1（2と並行可） | 単体テスト、検証画面での目視 |
| 4 `docs:` | 検証記録 | 2・3、実機確認 | Windows・CI・Pi・実APIの結果を区別して記録 |

#### 検証の区分

| 区分 | 範囲 |
|---|---|
| Windows | Backend：URL組み立て、Domain Validation、時刻の境界（正時・0時、Fake Timer）、異常系、Config。Frontend：表示状態の遷移、部分失敗・全失敗、巡回、検証画面の目視 |
| Linux CI | 全テスト |
| Raspberry Pi・実API（ユーザー） | BackendのAPIを`curl`で確認、PCのVite開発サーバーからSSHのポート転送でPiの実データを表示、Piで合成データの検証画面（Chromium Kiosk。nginxでの配信は#12） |

TTL切れは合成データで確認する。実機で通信を切る確認は、「更新待ち」になり他のコンテンツ・時計が止まらないことまでを基本とする（TTLが2時間・12時間と長いため）。Piのシステム時計は変更しない（18.7と同じ理由）。

---

## 17. Schedule API選定

### 17.1 正式採用方針

| 項目 | 選定内容・状態 |
|---|---|
| 予定管理サービス | Google Calendar：正式採用方針 |
| 対象カレンダー | サイネージ専用の非公開カレンダー |
| 認証方式 | Google Cloud Service Account |
| 共有権限 | reader |
| API Scope | calendar.events.readonly |
| 取得API | Google Calendar API events.list |
| 登録・編集 | GoogleカレンダーのWeb・スマートフォンアプリ |
| Backend取得 | Node.js / TypeScriptから取得。Backend技術スタックの正式採用状態は11.1に従う |
| 取得周期・TTL | 10分・6時間：既存の暫定値 |
| 保存 | 既存SQLite構成に従う。SQLiteは正式採用、実機検証は未完了 |

Published State `Schedule`、Frontendの30秒Polling、取得・Cache・Recovery・Metadata契約は変更しない。
API接続検証の成功と、長期無人運用の検証完了は区別する。Issue #4全体は未完了である。

### 17.2 ユーザーによる実動作検証

2026年10月12日、日本時間を対象としてWindows PCで検証した。
環境はWindows PowerShell、Node.js v24.14.0、google-auth-library、Google Cloud Service Account、Google Calendar APIである。これは検証環境の記録であり、依存Libraryの正式選定や今回の実装を意味しない。

- Service Account認証、専用カレンダーへのアクセスに成功。
- `accessRole: reader`を確認。
- `events.list`で以下の予定をすべて`status: confirmed`として取得。

| 種別 | 検証結果（日本時間） |
|---|---|
| 通常予定 | 2026/10/12 19:00〜20:00 |
| 終日予定 | 2026/10/12。API終了日付は10/13で排他的 |
| 繰り返し予定 | 2026/10/12 12:00〜12:30のインスタンス |
| 日付またぎ予定 | 2026/10/11 23:00〜10/12 01:00 |

MVPに必要な基本予定種別の取得を実証した。その後のT01〜T07検証は第18章に記録する。長期無人稼働は引き続き未検証である。
予定タイトル・参加者・カレンダーID・認証情報は記載しない。

### 17.3 選定理由と代替案

- 専用非公開カレンダーで、個人の他の予定と分離できる。
- reader共有権限と読み取り専用Scopeで最小権限にできる。
- 個人アカウントのOAuth Refresh TokenをBackendで管理せずに済む。
- 既存のWeb・スマートフォンUIで予定を登録・編集でき、専用入力画面の自作が不要。
- Raspberry Piの無人定期取得に適した構成で、R-02 / R-10に適合する。
- 実際にAPI接続と主要予定種別の取得に成功した。

| 比較対象 | 判断 |
|---|---|
| Google Calendar + Service Account | 正式採用方針 |
| ユーザーOAuth 2.0 | 代替候補として残す |
| 公開カレンダー | プライバシー保護の観点で非採用 |

Service Account採用でも秘密鍵の安全な管理は必要であり、認証情報の保守が不要になるわけではない。

### 17.4 残課題

以下を実装・運用設計へ引き継ぐ。

- Service Account JSON秘密鍵の安全な配置・アクセス制御・失効・ローテーション。
- APIエラーと認証エラーの検出・復旧。
- ページネーションの基本動作は18.2で検証済み。取得中の変更に対する一貫性、予定件数・ページ数上限は未決定。
- 繰り返しの時刻変更・別日移動・削除、通常予定削除は18.2で検証済み。イベント自体のstatus:tentativeは未検証。
- 終日・日付またぎの正規化と日付制御は第18章の方針に従う。競合防止の実装詳細・時刻同期未完了時の復旧は未決定。
- 無料利用条件の最終確認、長期無人運用の確認。
- 個別予定の非公開設定時の取得挙動。
- Schedule Domain Schema・取得制御は第18章に記録。JSON Schemaバリデータ設定・実装検証、Timeout等の具体値は後続確認。

取得周期10分・TTL6時間は暫定値のまま維持する。Weather API候補・Tomorrow.io Quota Guardは第16章の採用状態と方針を変更しない。

---

## 18. Step 5：Schedule Domain Data・詳細取得制御

本章はGoogle Calendarの検証とSchedule設計レビューに基づく設計方針を記録する。アプリ実装・バリデータ実装検証の完了を意味しない。

### 18.1 Schedule Domain Data Schema

```typescript
type ScheduleData = {
  date: string; // YYYY-MM-DD、Asia/Tokyo基準の表示対象日
  events: ScheduleEvent[];
};

type ScheduleEvent =
  | {
      id: string;
      title: string;
      allDay: false;
      startAt: string; // UTC RFC3339
      endAt: string;   // UTC RFC3339
    }
  | {
      id: string;
      title: string;
      allDay: true;
      startDate: string;        // YYYY-MM-DD
      endDateExclusive: string; // YYYY-MM-DD
    };
```

`date`は取得日ではなく、JST基準の表示対象日である。MVPでは今日のみを対象とする。
正常な0件は`data: {date, events: []}`、取得不可は`data: null`とする。従来のSchedule正常空データ`data: []`をこのDomain構造へ更新する。他Stateの契約・共通Metadataは変更しない。
時刻指定と終日はallDayで判別し、時刻指定日時をUTC RFC3339へ正規化する。終日終了日は排他的に扱う。

JSON Schema Draft 2020-12を想定する。ScheduleDataのdate・events、各イベントのid・title・allDayと分岐ごとの日時をrequiredとする。
イベント分岐はoneOfとallDayの固定値で表現し、ScheduleDataと各イベントObjectにadditionalProperties:falseを適用する。
date・startDate・endDateExclusiveはdate形式、startAt・endAtはdate-time形式として、実在する日付・UTC RFC3339を検証する。format検証の有効化・設定・実装確認は未完了である。

Schema Validationに加え、以下のSemantic Validationを行う。

- 時刻指定はstartAt < endAt、終日はstartDate < endDateExclusive。
- 時刻指定・終日とも、実際の期間がJSTの対象日と重なること。
- data.dateが取得試行のtargetDateに一致し、採用時に今日であること。
- events内のID一意性。同時刻でも異なるIDは保持する。

### 18.2 Google Calendar取得・正規化と実測

- events.listでsingleEvents=trueとして繰り返し予定を展開する。
- showDeleted=falseを基本とし、cancelledイベントは通常イベントの日時必須検証より前に除外する。
- nextPageTokenで全ページを取得し、完了後に一括で正規化・検証・反映する。途中ページ失敗は取得試行全体の失敗とする。
- 識別にはevent.idを用いる。同時刻の異なるIDは両方保持し、同じIDの重複は整合性エラーとする。
- 繰り返し変更・別日移動は実際のstart / endを使う。originalStartTimeを対象日判定に使わない。
- 参加者のresponseStatus:tentativeは除外条件にしない。
- summary欠落時はtitleを空文字へ正規化する。
- 時刻指定・終日ともJST対象日に重なるイベントを含める。正常イベントの日時不正は原則として取得試行全体の失敗とする。
- iCalUID、recurringEventId、originalStartTime、attendeesはMVP公開Domain Dataに含めない。

**ユーザーによる実API検証：全7ケースPASS。**

| ケース | 確認内容 |
|---|---|
| T01 | 同時刻の異なる予定2件 |
| T02 | 繰り返し予定の1回だけ時刻変更 |
| T03 | 繰り返し予定の1回だけ別日移動 |
| T04 | 繰り返し予定の1回だけ削除 |
| T05 | 通常予定の削除 |
| T06 | 参加者の未定回答がattendees[].responseStatus:tentativeとなる |
| T07 | 14件を7ページで取得し、1ページ取得時とID集合が一致 |

event.status:tentative自体は未実測であり、参加者のresponseStatus:tentativeと混同しない。複数ページ取得中の予定変更に対する一貫性も未検証である。

### 18.3 JST日付切替・競合制御

表示対象はAsia/Tokyoの今日とする。JST 0時に前日のSchedule Snapshotを公開対象から除外し、新日の取得を開始する。
前日開始の予定でも新日に実際の期間が重なるイベントは、新日の取得・正規化の対象である。
API Response生成時もdata.dateとJSTの今日を照合し、不一致ならTTL内でもdata:null、dataSource:nullとする。Metadataの既存値を維持する変換は10.8に従う。

取得試行は開始時に確定したtargetDateを保持する。23:59開始・00:01完了の旧日取得結果を、新日のPublished Stateとして採用しない。
同一対象日の競合でも古い取得結果が新しい結果を上書きしないようにする。防止の具体的実装は[18.7](#schedule-issue-10-design)で定めた。
Frontendもdata.dateと今日のJST日付を照合する。Piのシステム時刻を表示に使えない間（表示用時刻の利用可否が`unavailable`。第25章）は、FrontendがScheduleを表示しない（#65）。Backendの取得・保存・Cache採用は利用可否で判定せず、時刻の復旧後は表示の時点の期限・日付の判定とSchedulerの再評価で正常状態へ戻る（[25.5](#backend-time-dependency)）。

### 18.4 Cache・取得失敗・Frontend表示

通常取得10分・Cache TTL6時間は暫定値を維持する。Cache採用には以下すべてを要求する。

- data.dateが今日のJST日付に一致。
- TTL内。
- 保存DataのSchema・Semantic Validationに合格。
- 表示の時点で、表示用時刻の利用可否が`available`である。Frontendが判定し、Backendの取得・保存・Cache採用では判定しない（[25.5](#backend-time-dependency)）。

取得失敗時は同日の有効Cacheを公開し、有効Cacheがなければdata:null、dataSource:nullとする。前日のCacheを今日へ流用しない。
失敗でdataUpdatedAt・expiresAtを延長しない。lastAttemptAt・lastAttemptResultは試行完了時に更新し、publishedAtはSnapshot生成時刻とする。
全ページ取得・正規化・検証成功前に既存Cacheを部分上書きしない。保存・公開は既存Transaction境界に従う。

| Frontendが利用できる状態 | 表示 |
|---|---|
| 今日の有効data、events:[] | 本日の予定はありません |
| 今日の有効data、events:[...] | 予定一覧 |
| data:null | 予定を取得できません |

日付照合・期限判定はFrontendでも継続する。前日Dataを今日の予定や正常な0件として表示しない。

### 18.5 障害監視

MVPではPinoログと既存Published State Metadataで管理する。必要に応じて対象日、試行開始時刻・処理時間、件数・ページ数、HTTPエラー・Timeout・Validationエラー、Cache Fallback状況を記録する。
外部メール・スマートフォン通知はMVPに追加せず、Published Stateのstatus・errorCodeも追加しない。
認証情報・アクセストークン・Service Account秘密鍵をログや文書へ出力しない。

### 18.6 未検証・詳細設計待ち

- event.status:tentativeの実API動作。
- 複数ページ取得中に予定が変更された場合の一貫性。
- Retry回数・Timeout・ページ数上限の具体値。既存Backendの即時Retryなし・有界Backoff方針は維持する。
- 日付変更・同日取得結果の競合防止の実装詳細。
- 時刻同期未完了時の具体的復旧処理。
- JSON Schemaバリデータ設定・実装検証。

Step 5のSchedule設計記録までを対象とし、別Domainの詳細設計やコード実装には進まない。

上記のうち、Retry・Timeout・ページ数上限、日付変更・同日競合の防止、バリデータ（TypeBox）は18.7で具体化した。event.status:tentativeの実API動作、複数ページ取得中の変更に対する一貫性、時刻同期未完了時の復旧は引き続き未検証・未決定である。

<a id="schedule-issue-10-design"></a>

### 18.7 Issue #10 実装設計（実装済み・実機確認済み）

[Issue #10](https://github.com/rinYamano211/home-digital-signage/issues/10)の実装前に確定した設計である。18.1〜18.5、第10章のAPI契約、Architecture 16章の責務分担は変更しない。実装はPR #88・#89・#91で行った。CI・Raspberry Pi・実APIでの検証結果と、確認していない事項は[Issue #10の検証記録](verification/issue-10-schedule.md)に記す。

#### 責務と変更範囲

| 対象 | 担当 |
|---|---|
| Schedule Service（`src/backend/schedule/`、新規） | Google認証、events.list・ページング、Response Validation、正規化・当日抽出、Domain Schema / Semantic Validation |
| Acquisition Coordinator（既存） | Control State、周期・Backoff、Tx-A・Tx-P、Abort・破棄時の保存抑止 |
| 共通HTTP Adapter（既存） | Timeout 10秒・Body上限・ログ非露出。POSTを追加する |
| Frontend | Polling、Published Stateの検証、日付・期限の照合、表示（[Frontend開発手順 第11章](frontend-development.md#11-予定の表示issue-10)） |
| #16 | 共通基盤。下記の拡張以外の変更、PR-D・PR-Eは#10で扱わない |
| #65 | 表示用時刻の利用可否の判定。#10は待たずに実装・Mergeできる |
| #9 | 拡張後のProvider InterfaceとFrontend Pollingを利用する |

ProviderはDBを直接操作しない。Schedule固有の処理は共通Moduleへ移さない。

#### Provider Interfaceの拡張

既存の`StateProvider`（固定URLへのGET 1回 → `parse()`）は維持し、Quotaを使わないProvider向けに、1回の取得試行をProviderへ任せる型（複数HTTP型）を追加する。

- 複数HTTP型はQuotaなしのProviderに限る。Tomorrow.ioのSend Gate・Tx-Q・Permitの契約は変更しない（Gateは1回の予約につきHTTP 1回）。
- 複数HTTP型も、すべてのHTTPを共通HTTP Adapterで行う。fetchを直接呼ばない。Adapterは呼び出しごとに生成する（既存の単一HTTP型はStateごとに再利用）。
- 共通HTTP Adapterにmethod・bodyを追加し、POSTを可能にする。既存のURL検証・Timeout・Body上限・ログ非露出・Lifecycle確認は維持する。
- 取得結果は共通の形にする：成功（`data`・`expiresAt`）、失敗（失敗したRequestのHTTPステータス・`Retry-After`）、破棄（下記）。HTTP 429とRetry-AfterはArchitecture 16.3のBackoffへ渡す。
- 取得開始時刻、対象日、AbortSignalをProviderへ渡す。
- 成功時の周期はProviderが開始時刻から決められるようにする（下記「JST 0時」）。

#### Shutdown・Abort

[PR-C統合受入](verification/pr-c-6-integration.md)で「本番Provider登録前に必須」とされたShutdown時のHTTP Abortと停止期限を、本Issueで実装・検証する。

- CoordinatorがAbortControllerを持つ。Shutdownでは、`main.ts`の`onClose`で`scheduler.stop()`より前にAbortを通知する。SchedulerのInterfaceは変更しない。
- Abortは共通HTTP Adapterの`start(signal)`に渡す。ProviderはAwaitのたびにAbortを確認し、次のRequest（次のページ等）を開始しない。
- Abortされた試行は、Tx-A・Tx-Pを行わない。失敗回数・Backoff・`lastAttemptAt`・`lastAttemptResult`を更新しない（停止は取得の失敗ではない）。再取得も予約しない。
- Shutdown開始後は新規取得を開始しない（既存の`beginShutdown`・Scheduler停止を維持）。
- SQLite処理は同期であり、Abortで中断されない。Transactionの整合性は既存契約のまま維持される。
- HTTP Timeout 10秒、Shutdown Timeout 10秒は変更しない。Adapterの終了確認（通信終了・Body解放）を待ってからDB Closeへ進む。終了確認が完了しない場合は既存どおり`shutdown_timeout`（exit 1、安全側の強制停止）となる。
- Adapterの契約違反等で終了を証明できないHTTP（`lifecycleEnded`未通知）は、その試行を通常の失敗（Tx-A）として扱い、終了するまで同じStateの新しいHTTPを始めない（Control Stateは変えず、60秒後に再評価）。Send Gateの占有と同じ考え方で、Quotaなしの経路にも適用する。
- Shutdownは`scheduler.stop()`の後、Coordinatorの`drain()`で、QuotaなしのすべてのHTTPの終了を待ってからDB Closeへ進む。
- Tomorrow.ioの経路（Gateの停止は`scheduler.stop()`の後）は対象外とし、Tomorrow.ioの本番登録前に確認する。担当は[Issue #93](https://github.com/rinYamano211/home-digital-signage/issues/93)（[21.9](#rainforecast-issue-93-design)）。

#### JST 0時の再取得

- 取得開始時のJST日付を対象日（targetDate）として固定する（18.3）。
- 成功時は、`nextControlState()`へ渡す周期を「min(通常周期, 次のJST 0時 − 開始時刻)」とする。`nextControlState()`とBackoffの共通契約は変更しない。再起動後は保存済みの`nextAttemptAt`で引き継ぐ。
- 失敗時は既存のBackoffを優先し、0時の再取得を強制しない。0時直前の失敗では、最大5分程度（Backoff上限、23.3）、新しい日の予定を表示できない場合がある（MVPで許容）。
- 取得完了時のJST日付が対象日より**進んでいた**場合、結果を**破棄**する。Tx-A・Tx-Pを行わず、Control Stateも変更しない。Coordinatorは`scheduled`（既存どおり現在＋1秒以上に切り上げた`recheckAt`）を返し、Schedulerは約1秒後に**Coordinatorの再評価**（`runOnce()`）を予約する。予約するのは再評価であり、取得の許可ではない。
  - 再評価では通常どおりControl Stateを読み、`nextAttemptAt`・Backoff・Published Stateの読取り・初回保存の条件を判定する。破棄ではControl Stateを変えないため、`nextAttemptAt`が到来していれば新しい日の取得を開始し、未到来なら（日付変更とは無関係に）その時刻まで待つ。
  - 取得を無条件に強制する経路は作らない。`requestRecheck()`も既存どおり取得条件を迂回しない（Architecture 16.3）。
  - 時計が進む方向に日付をまたぐのは1日1回であり、連続取得にならない。
- 取得完了時のJST日付が対象日より**前**（時計が戻った）場合は、通常の失敗としてBackoffをかける。
- Shutdownによる破棄（再評価を予約しない）と、日付変更による破棄（再評価を予約する）は区別する。Shutdown中はSchedulerが停止しているため、Coordinatorの戻り値にかかわらず再評価は予約されない（既存`StateScheduler`は停止後に`arm`しない）。
- 同一対象日の古い結果による上書きは、同一Stateの取得を同時に1件に限る既存の排他（SchedulerのinFlight、Acquisition Controlの`beginAttempt()`）で防ぐ。
- 表示用API（10.8）とFrontendは、引き続き`data.date`とJSTの今日を照合する。

#### Google認証

- Service AccountのJWT Bearer方式。`node:crypto`でRS256署名し、Token EndpointへPOSTする。認証用の依存Packageは追加しない（Google公式Libraryは17.2の検証でのみ使用）。
- 起動時に鍵の形式（`client_email`・`private_key`、`createPrivateKey`）を検証する。
- アクセストークンはメモリにCacheし、有効期限の60秒前を目安に再取得する。Token Cacheは単一のProviderインスタンスが持ち、同一Stateの排他（上記）に依存する。専用の排他機構は設けない。
- Abort・失敗したToken取得の結果はCacheしない。
- Calendar APIが401を返したらToken Cacheを破棄し、その試行は失敗とする。同一試行内で再認証・再試行はしない。次の試行（Backoff後）で再認証する。
- 403等も動作は通常の失敗（Backoff）と同じ。区別はログの分類だけで行い、エラーBodyは解析・記録しない。

#### events.list

| 項目 | 値 |
|---|---|
| 期間 | `timeMin`＝対象日のJST 00:00、`timeMax`＝翌日のJST 00:00（期間が重なる予定が返る） |
| パラメータ | `singleEvents=true`、`orderBy=startTime`、`showDeleted=false`、`maxResults=250`、`fields`で必要項目に限定 |
| ページ数上限 | 10ページ。超過は取得試行全体の失敗 |
| Body | 各ページ・Token応答とも既存の1MiB上限 |
| 検証 | Google応答をTypeBoxで検証してから正規化する。cancelledは日時の検証より前に除外する（18.2） |
| 公開 | 全ページの取得・正規化・検証が完了した場合のみ成功。途中失敗・上限超過で部分データを公開しない |
| 有効期限 | 取得完了時刻＋6時間（11.5） |

- `summary`がない予定は`title: ""`に正規化する（18.2）。表示は[Frontend開発手順 第11章](frontend-development.md#11-予定の表示issue-10)。
- `events`の配列順は表示用APIの契約にしない。表示順はFrontendで決める（UI設計 5.1）。
- 表示件数による切り捨てはBackendで行わない。

#### Config・Secret

- 鍵：Service AccountのJSON鍵をそのまま`/etc/home-digital-signage/secrets/schedule.json`（0600）に置く。既存Secret Loader（固定ディレクトリ・Domain固定のファイル名・リンク拒否・mode / UID検査）を変更しない。鍵のパスを環境変数で指定する方式は採用しない。
- カレンダーID：一般Config `SIGNAGE_SCHEDULE_CALENDAR_ID`（backend.env）。
- 読み込みは起動時に1回。変更はBackend再起動で反映する（24.2）。

| 状態 | 動作 |
|---|---|
| カレンダーID未設定 | Schedule Providerを登録しない。Backendは起動する |
| カレンダーIDが空文字等の不正値 | 既存のConfig検証規則どおり起動しない（exit 1） |
| Secretが読めない・鍵が不正 | Schedule Providerを登録しない。他StateとBackendは継続する |

Provider未登録でも、保存済みのSnapshotは表示用APIから返り、10.8の期限・対象日の照合を受ける。Snapshotがなければ`schedule`はAPIから省略される。Frontendは未登録を区別しない（`errorCode`等を追加しない。10.6）。

#### ログ

固定のEvent名と分類コードだけを記録する。鍵・トークン・カレンダーID・Secretのパス・予定のタイトル・エラーBodyは記録しない（18.5）。

| 種別 | 分類コード |
|---|---|
| Provider無効化 | `calendar_id_unset`、Secret Loaderの分類（`missing`・`permission`・`unsafe_path`・`invalid_json`・`invalid_object`・`read_failed`）、`invalid_credentials` |
| 取得失敗 | `auth_failed`（Token取得の失敗、Calendar APIの401）、`forbidden`（403・404）、`rate_limited`（429）、`server_error`（5xx）、`http_error`（その他のHTTPステータス）、`network_error`、`timeout`、`invalid_response`（応答・正規化・Validationの失敗、ページ数上限超過）、`clock_moved_back`（取得中に時計が戻った） |

Event名は[Backend開発手順](backend-development.md)の「Schedule Service／ログ」に記録した（PR3で`http_error`・`clock_moved_back`を追加）。

#### dataSourceと更新待ち

取得失敗時の`dataSource`は、#10の時点では前のSnapshotの値（`externalApi`）が残っていた。Issue #87（PR #131）で修正し、保持していたデータを再公開するときは`cache`とするようにした（10.4・10.5）。
Frontendの「更新待ち」は`data !== null && lastAttemptResult === "failure"`で判定し、`dataSource`の値に依存しない。正常な0件（`events: []`）は取得成功として扱う。

#### 残存リスク・保証範囲

- 設定不備でProviderが未登録になっても、当日分の有効なSnapshotは、最大6時間（TTL）または0時まで、「更新待ち」なしで通常表示される。最後の`lastAttemptResult`が`success`のままのため。ログで検知する（UI設計 6.6）。
- OS時刻が誤っている場合の「今日」・対象日・有効期限・進行中等の判定は保証しない。18.3・18.4の時刻の条件は#65（Frontendの非表示）と[25.5](#backend-time-dependency)（#108）で扱い、#10では実装しない。RTCだけで誤った時刻のまま起動すると、別の日の予定を今日の予定として表示しうる。
- Commit結果不明（`unknown`）後に`suspended`になったStateは、PR-E（再開）までBackend再起動が必要。Pending（Tx-A成功・Tx-P失敗）は次の取得で回復する。PR-D・PR-Eは#10の前提にしない。

#### 実装PRと完了条件

| PR | 内容 | 依存 | 完了条件 |
|---|---|---|---|
| 1 `docs:` | 本設計の反映 | なし | ユーザーの承認・Merge |
| 2 `feat(backend):` | Provider Interfaceの拡張、POST、失敗時のHTTPステータス伝搬、Abort、破棄、0時の周期、テスト用Provider注入（`StartupOptions.providers`。既存`initializeStore`と同じテスト専用の口） | 1 | 応答しないLoopback HTTPに対し、停止要求からDB Closeまでが10秒より十分短く終わり、Abortした試行が状態を保存しない。破棄・時計の巻き戻り・429の伝搬・既存Providerの互換性。既存テストを含めCI成功 |
| 3 `feat(backend):` | Google Calendar Provider、Config・Secret、ログ | 2 | 合成データ（テスト用に生成した鍵）による単体テスト、ログに秘密が出ないこと、CI成功 |
| 4 `feat(frontend):` | Polling、Published State検証、予定パネル、取得中表示、巡回への組み込み | 1（2・3と並行可） | 単体テスト、検証画面での目視 |
| 5 `docs:` | 検証記録 | 3・4、実機確認 | Windows・CI・Pi・実APIの結果を区別して記録 |

#### 検証の区分

| 区分 | 範囲 |
|---|---|
| Windows | Frontend単体テスト、Backendのテスト（better-sqlite3 13の同梱バイナリにより、SQLiteを使うCoordinator・Scheduler・Shutdown経路も実行できる。PR #88で確認）、検証画面の目視 |
| Linux CI | 全テスト。Linux専用のテスト（mode・Signal等）を含む |
| Raspberry Pi・実API | BackendのAPIを`curl`で確認、PCのVite開発サーバーからSSHのポート転送でPiの実データを表示、Piで合成データの検証画面（nginxでの配信は#12） |

JST 0時の境界はFake Timer等の自動テストで確認し、Piのシステム時計は変更しない（Clock Trust・RTCへ影響するため）。実機では実際の0時を観察する。時刻未同期・時計の巻き戻り・飛び越しでの表示は#65・#13の範囲として未検証と記録する。

---

## 19. CurrentWeather Domain Data設計

### 19.1 目的・Providerと採用状態

MVPでは、単一の自宅周辺エリアの屋外現在気温と天気アイコンを表示する。
Open-Meteoは技術選定として**正式採用**する。長期安定性・Pi実機検証の完了とは扱わない。Forecast APIのcurrentを使用し、temperature_2m、weather_code、is_day、current.time、current.intervalを取得対象とする。
本章は合意済み設計の記録であり、アプリ実装・異常ケース検証完了を意味しない。

### 19.2 Domain Data Schema

```typescript
type CurrentWeatherData = {
  temperatureC: number;
  weatherCode: number;
  isDay: boolean;
  validAt: string;
};
```

4項目すべて必須で、MVPではnullを許容しない。追加のProviderフィールドは無視し、必要項目のみを変換する。

| 項目 | 意味・変換 |
|---|---|
| temperatureC | 摂氏の現在気温 |
| weatherCode | Open-MeteoのWMOベース天気コード。未知の整数コードも保持可能 |
| isDay | 昼夜区分。APIの数値0 / 1をbooleanへ変換 |
| validAt | 気象Dataの対象時刻。Providerタイムゾーンを考慮しUTC RFC3339へ正規化 |

current.intervalはProvider Response Validationに使い、Domain Dataには含めない。
validAtと、Backendが外部Dataを正常取得・検証・採用した時刻dataUpdatedAtは別の意味である。

### 19.3 ValidationとState単位の採用

| API項目・観点 | 条件 |
|---|---|
| temperature_2m | 有限の数値 |
| weather_code | 整数。未知の整数コードも許容 |
| is_day | 数値の0または1 |
| current.time | 実在する正しい日時で、タイムゾーンを考慮してUTC RFC3339へ変換可能 |
| current.interval | 正の整数。900秒には固定しない |
| 取得時鮮度 | validAtが取得時点の過去30分〜未来5分以内 |

null、型不正、必須項目欠損、実在しない日時はValidation失敗とする。未来5分の許容は時刻ずれ等への対処としての暫定値である。

必須項目の1つでも不正ならCurrentWeather全体を不採用とし、正常な気温だけの部分採用は行わない。
これはCurrentWeather内部の採用方針であり、他のPublished Stateの正常取得・更新を停止させない。複数Stateを生成する取得結果の保存は既存Transaction・部分成功方針に従う。

### 19.4 取得周期・Cache・鮮度判定

| 項目 | MVP運用値・状態 |
|---|---|
| 取得周期 | 15分（暫定） |
| Cache TTL | 2時間 |
| 取得時の過去方向許容 | 30分 |
| 取得時の未来方向許容 | 5分（暫定） |

第11.5・16.1の共通表は従来の暫定値の記録であり、CurrentWeatherについては本章の運用値・採用状態を参照する。他Stateの暫定値は変更しない。
取得時はvalidAtで採用可否を判断し、公開時は既存Published StateのexpiresAtとCache TTLに従う。公開時に取得時の30分制限を再適用しない。
失敗時は期限内Cacheを利用し、TTLを延長しない。期限切れは既存API契約に従いdata:null、dataSource:nullへMaskし、既存Metadataを保持する。

### 19.5 取得失敗とFrontend表示

通信失敗、Response異常、Validation失敗、鮮度失敗はいずれもCurrentWeatherの取得失敗として扱い、新Dataを採用しない。
期限内Cacheがあれば維持し、なければdata:nullとする。lastAttemptAt・lastAttemptResult等は既存契約に従って更新し、既存CacheのdataUpdatedAt・expiresAtを延長しない。

| 状態 | 表示方針 |
|---|---|
| 正常取得 | 気温と天気アイコン。更新日時は表示しない |
| 直近取得失敗・TTL内Cacheあり | 気温・天気アイコンを維持し、「更新待ち」と最終更新日時を両方表示 |
| TTL切れ・有効Cacheなし | 「取得できません」 |
| 未知の整数天気コード | 「天気不明」。取得失敗とは扱わない |
| 更新時刻 | 正常時には表示せず、取得異常時に有効Cacheを表示する場合は最終更新日時を表示 |

isDayは昼夜アイコン選択に利用する。「更新待ち」は最後の取得が失敗して有効Cacheを表示する場合の案内である。
約3mから気温・天気を読めることを意識し、アイコンデザイン・Component実装は今回対象外とする。

最終更新日時にはPublished State Metadataの`dataUpdatedAt`（Backendが外部Dataを正常取得・検証・採用した時刻）を使用する。気象Dataの対象時刻`validAt`とは区別する。具体的な表記・位置・文字サイズはIssue #5で決定する。

**既存要件との整合確認：解消済み。** 取得異常時の有効Cache表示で「更新待ち」と最終更新日時を両方表示する合意により、R-07およびArchitecture 5.6との整合を確認した。「更新時刻を常時表示しない」は正常時の方針であり、異常時の日時表示は維持する。

### 19.6 Future

項目単位の部分採用、欠損表示・Fallback、体感温度・湿度・風速等の追加、詳細画面の更新時刻表示、運用実績による周期・TTL・鮮度閾値調整はFutureの検討事項とする。MVP必須機能へ追加しない。

### 19.7 実API検証範囲と残課題

既に実施された限定的な手動検証として、次を記録する。今回API検証は再実行していない。

- Open-Meteo currentから必要な基本項目を取得し、型・存在を確認。
- Asia/Tokyoの日時をUTCへ変換できた。
- 15分の時刻境界をまたぐ複数回の取得を確認。
- 観測サンプルでは未来時刻の返却は発生しなかった。

長期安定性、全気象条件、すべての異常ケースは未検証である。将来的な商用利用条件の再確認、Validation実装・時刻設定の詳細は後続へ残す。異常時日時表示の具体的な表記・配置・文字サイズはIssue #5で決定する。
Issue #4全体は未完了であり、CurrentWeather設計の完了扱いはGitHub差分のChatGPTレビュー合格後とする。

---

## 20. HourlyWeather Domain Data設計

### 20.1 SchemaとProvider

```typescript
type HourlyWeatherData = {
  hours: HourlyWeatherItem[];
};

type HourlyWeatherItem = {
  validAt: string;
  temperatureC: number;
  weatherCode: number;
  precipitationProbability: number;
};
```

全フィールド必須でMVPではnullを許容しない。hoursは時刻昇順、採用時は24〜36枠とする。
単一のdateは設けず、各枠のvalidAtで日付を管理する。

| 項目 | 条件・意味 |
|---|---|
| validAt | 予報対象時刻。実在する日時をUTC RFC3339へ正規化 |
| temperatureC | 摂氏気温。有限数値 |
| weatherCode | WMOベース整数コード。未知の整数も許容 |
| precipitationProbability | 0〜100の有限数値。降水確率 |

Open-Meteoの`precipitation_probability`は、その時刻の直前1時間の降水確率である（16.6）。

Open-Meteoは技術選定として**正式採用**する（運用値・実装検証は未完了）。
取得対象はhourly.time、hourly.temperature_2m、hourly.weather_code、hourly.precipitation_probabilityとする。

| 項目 | 方針・採用状態 |
|---|---|
| API取得周期 | 30分（暫定） |
| Cache TTL | 2時間（暫定） |
| Backend保持範囲 | 取得基準時刻から最大36枠 |
| Frontend選択範囲 | 現在時刻の次の正時から最大12枠（2026-11-02、Issue #5で24枠から変更） |
| 同時表示枠数・レイアウト | 12枠を6枠×2段（[UI設計](ui-design.md)） |

36枠は経過時間への余裕を含む保持範囲であり、すべてを同時表示する意味ではない。
R-07のHourlyWeather暫定TTLを3時間から2時間へ更新し、本章との不一致は解消済みとする。取得周期30分・TTL2時間の最終運用検証は未完了である。

### 20.2 取得基準時刻と切り出し

1. API取得処理の開始時刻を取得基準時刻として固定する。
2. timezone=Asia/Tokyoを指定し、hourly.timeをJSTとして解釈してUTC RFC3339へ変換する。
3. 取得開始時点の次の正時から最大36枠を切り出す。正時ちょうどならその時刻を含める。
4. 取得中に正時・日付をまたいでも取得基準時刻を変更しない。
5. 採用直前に、その時点の現在時刻を基準とする必要24枠が連続して存在し、正常であることを再確認する。

例：10:25開始なら11:00〜翌22:00の36枠を抽出する。
10:59:58開始・11:00:03採用判定では、取得基準を固定したまま、採用時に12:00以降の24枠を再確認する。
UTC / JSTの混同や日付またぎを避け、時刻比較は正規化済み時刻で行う。

### 20.3 Provider Response Validation

**第1段階：配列構造**

hourly.time、hourly.temperature_2m、hourly.weather_code、hourly.precipitation_probabilityの4配列について存在・配列型・要素数一致を確認する。
構造不正はHourlyWeather全体を不採用とする。配列長が一致して36枠未満でも、それだけを理由に不採用としない。

**第2段階：時間枠**

- 必要な先頭24枠は1時間間隔で連続し、すべての必須値が正常であること。
- 24枠内の欠損・不正値・時刻不連続はState全体の不採用とする。
- 25〜36枠は正常な連続範囲だけ採用し、余裕枠で最初の異常が見つかった時点で打ち切る。
- 欠損時刻を詰めず、前回Cacheから個別枠を補完しない。
- 気温は有限数値、天気コードは整数（未知も許容）、降水確率は0〜100の有限数値。
- null・欠損・型不正・実在しない日時は認めない。

取得開始時の必要24枠と採用直前の必要24枠の両方が正常であることを採用条件とする。
配列構造のValidationと各枠の値・時間的連続性を分けて確認する。

### 20.4 State更新とCache

HourlyWeather単位で検証・採用する。不採用時は新Dataへ置換せず、TTL内の正常Cacheを維持する。
失敗でdataUpdatedAt・expiresAtを延長せず、lastAttemptAt・lastAttemptResult等は既存API契約に従う。
他Stateの正常更新を妨げず、TTL切れはdata:null、dataSource:nullとして扱う。
採用時の24枠確保と、経過後のFrontendで利用できる枠数は区別する。

### 20.5 Frontend表示

現在時刻を基準として次の正時から最大12枠を再選択する。正時ちょうどではその時刻を含める。

| 状態 | 表示方針 |
|---|---|
| 正常取得・将来12枠以上 | 最大12枠を選択。更新日時は表示しない |
| 取得失敗・TTL内Cacheあり | 有効予報を維持し、「更新待ち」と最終更新日時を両方表示 |
| TTL内・将来1〜11枠 | 存在する将来予報のみ表示。取得失敗中なら更新待ち・最終更新日時も表示 |
| TTL内・将来0枠 | 「取得できません」 |
| TTL切れ・初回未取得 | 「取得できません」 |

最終更新日時はMetadataのdataUpdatedAtを用い、各予報対象時刻validAtを最終更新日時として使わない。
予報枠不足とAPI取得失敗は内部状態として区別し、枠不足だけを取得失敗と扱わない。
表示情報は天気アイコン・気温・降水確率。アイコン、同時表示枠数、日時表記・配置・文字サイズは[UI設計](ui-design.md)で決定した。
R-07・Architecture 5.6の正常時注記なし、取得異常時の更新状態・最終更新日時、有効期限評価を維持する。

**要件との整合確認：解消済み。** R-03を翌日を含む将来24時間の時間別予報へ更新し、本章の選択範囲と整合した。その後、2026-11-02にIssue #5でFrontendの表示範囲を将来12時間へ変更した。Backendの採用時24枠検証・最大36枠保持は変更しない。R-04の「今日の天気」はコンテンツ名として維持し、予報期間を当日内に限定しない。巡回構成は変更しない。

### 20.6 未検証・後続確認

- Open-Meteoは正式採用済み。将来的な商用利用条件は再確認する。
- API周期30分・TTL2時間の運用値最終検証（R-07との値の整合は解消済み）。
- 実APIのResponse形式・配列・時刻境界の検証。
- 異常系を含む実装・テスト。
- Issue #5のFrontend同時表示枠数・レイアウト・日時等の表示詳細（2026-11-02決定、[UI設計](ui-design.md)）。

今回、実API検証・実装・テストは実施していない。HourlyWeather設計の完了扱いはGitHub実差分のChatGPTレビュー合格後とし、Issue #4全体も未完了である。

---

## 21. RainForecast設計

### 21.1 Provider・API・採用状態

Tomorrow.ioを**条件付き正式採用**とする。プラン・無料枠／課金・Rate Limit・継続条件・規約／商用条件・予測品質／安定性を確認し、条件不成立なら代替Providerを再検討する。Timelines APIのPOST /v4/timelinesを利用し、timestepは1m、unitsはmetric、startTimeはnow、endTimeはnowPlus65mを要求する。
雨に対象を絞るためrainIntensityを使用する。precipitationIntensityも取得可能だが、MVP判定には使わない。
採用時点から将来60分間を必要とし、取得周期5分、Cache TTL30分、表示鮮度制限10分はいずれも暫定値である。Quota Guardは第16章を維持する。

### 21.2 ユーザーによる疎通検証

2026年10月21日、Windows PowerShellから取得済みAPI Keyを用いて検証した結果を記録する。今回API呼出しは実施していない。

| 確認項目 | 結果 |
|---|---|
| HTTP | 200 |
| スロット数 | 66件 |
| 間隔・連続性 | 連続1分間隔、時刻連続性True、Basic interval check PASS |
| 先頭時刻 | 2026-10-21T13:20:00Z |
| 先頭5件の強度 | rainIntensity・precipitationIntensityとも数値0 |
| 時刻形式 | UTC RFC3339 |

使用したAPI Keyで1分間隔予報を取得できたことは確認済みである。API Key・位置・認証情報は記載しない。
全66件の強度正常性、採用時点から厳密に将来60分を確保できること、実降雨時の正値、5分Polling長期運用の制限・エラー、プラン／仕様変更の制約は未検証とする。疎通PASSをこれらの検証完了と扱わない。

### 21.3 Domain Data Schema

```typescript
type RainForecast = {
  status: "dry" | "raining";
  intensity: "light" | "moderate" | "heavy" | null;
  rainStartAt: string | null;
  rainEndAt: string | null;
  forecastUntil: string;
};
```

| 項目 | 意味 |
|---|---|
| status | 採用時点の起点予報スロットによる現在降雨状態の近似。実測値ではない |
| intensity | 対象となる直近降雨イベントの予測範囲内最大強度の分類。イベントなしはnull |
| rainStartAt | 次の降り始め、または短い途切れ後の再開見込み。現在降雨中はnull |
| rainEndAt | 対象イベントの終了見込み。予測範囲内で確定できなければnull |
| forecastUntil | 検証・採用した予報期間の排他的終端 |

時刻はBackendでUTC RFC3339へ正規化し、FrontendでJST表示する。Domain内のstatusは降雨状態であり、共通Metadataへのstatus追加ではない。
rainResumeAt追加や強度推移の時系列表示はFuture候補とし、今回は追加しない。

### 21.4 降雨イベント判定

降雨イベント判定は検証・採用した有効な予報範囲内に限定する。範囲外の降雨・再開・強度を推測せず、イベント統合は取得済みスロットで確認できた情報だけで行う。intensityはその範囲内の対象イベントの最大強度から算出する。

0.1 mm/h以上を雨、未満を雨なしとする。閾値はMVP暫定値である。
連続降雨を1イベントとし、5分未満の雨なしの途切れは同一イベントに統合、5分以上は別イベントとする。
扱うのは直近1件のみで、現在降雨中は現在イベント、雨なしなら次イベントを対象とする。
短い途切れ中はstatusをdryとし、rainStartAtには次の再開見込みを設定する。イベント統合と現在statusは分離し、雨なしスロットをrainingへ変えない。

rainEndAtは、止まり始めから5分以上連続して閾値未満であることを確認できた場合に、止まり始めの時刻を設定する。
5分未満で再開した場合はイベント継続、終端で確認不足または終端まで降雨が続く場合はnullとする。nullは「止まらない」ではなく「終了時刻を確定できない」を意味する。

| intensity | 対象イベントの予測範囲内最大降水強度 | 表示 |
|---|---|---|
| light | 0.1以上、1.0 mm/h未満 | 弱い雨 |
| moderate | 1.0以上、10.0 mm/h未満 | 普通の雨 |
| heavy | 10.0 mm/h以上 | 強い雨 |

MVP独自の表示区分であり、気象庁公式区分ではない。最大がheavyでも降り始めから強いとは限らず、UIで誤認を避ける。

例：予報範囲が13:00まで（排他的）で、12:55・12:56は雨、12:57〜12:59が雨なしなら、確認できる雨なしは3分間だけである。この場合rainEndAt:nullとし、intensityは範囲内の対象イベントの最大強度から算出する。13:00以降の再開・強度・終了時刻は推測しない。

### 21.5 時刻処理・Validation

API Request開始時刻を記録する。現在時刻が分境界ならその分、それ以外は次の分境界を起点とし、連続60個の1分スロットを必要とする。
forecastUntilは最後の採用スロットの終了時刻とする。 判定範囲はこの排他的終端までとし、その外を補完しない。終端までに5分連続の閾値未満を確認できなければrainEndAt:nullとする（21.4の境界例参照）。
採用直前に採用時点の時刻で将来60分間を再検証し、必要期間不足は取得失敗とする。statusは採用時点の起点スロットの強度で近似する。

必須60スロットを以下の条件で検証する。

- 強度は0以上の有限数値。null・欠損・文字列・NaN・Infinity・負数は不正。
- 時刻は1分間隔で連続し、欠損・重複・逆順がない。
- 必要な将来60分間をカバーする。

必須Dataに1件でも異常があればRainForecast全体を取得失敗とし、補間・推測・0置換は行わない。
60分超の返却Dataは採用に必要な範囲を検証し、余剰処理はAdapterで整理する。Providerの時刻が表す期間・スロット境界・単位もAdapterで扱い、設計上の1分スロットとして正しく解釈できるか実装時に確認する。

### 21.6 Cache・Frontend鮮度

State単位の独立更新、取得失敗時のTTL内Cache維持、失敗によるTTL非延長、期限切れMaskを維持する。
期限切れはdata:null、dataSource:nullとし、既存6項目Metadata契約に従う。
表示鮮度はdataUpdatedAtを基準とし、Frontendは表示中も時間経過を評価する。

| 状態 | RainForecast表示方針 |
|---|---|
| 取得から10分未満・直近更新成功 | 通常の降雨予報。異常注記・最終更新日時は表示しない |
| 取得から10分未満・直近更新失敗 | 有効予報＋「更新待ち」＋最終更新日時 |
| 取得から10分以上30分未満 | 予報非表示。「更新待ち」＋最終更新日時 |
| TTL30分以上 | 予報非表示。「取得できません」 |

10分経過だけではBackend Cacheを削除しない。表示鮮度とTTLは別の概念である。
statusは採用時の予報に基づき、Frontendは時間経過で再計算せず、定期取得で更新する。

**既存要件との整合確認：解消済み。** R-07でCache TTLと情報種別ごとの表示鮮度制限を区別し、RainForecastのみ10分以上の実データ非表示を許容した。最終更新日時はdataUpdatedAtを使用する。他Stateへの自動適用は行わない。Backendがdataを返していてもFrontendは10分以上の予報を現在状態・今後の見込みとして表示せず、再取得待ちなしで時間経過を評価する。「更新待ち」「取得できません」は仮文言とし、最終文言・レイアウトはIssue #5で決定する。

### 21.7 更新競合・原子性

Request開始順を判定する単調増加連番を推奨する（具体実装の確定ではない）。
新結果採用後に到着する古い結果は破棄し、古い成功でdataを、古い失敗でlastAttemptAt・lastAttemptResultを上書きしない。
成功・失敗に同じ競合制御を適用し、RainForecast更新をState単位で原子的に行う。他Stateには影響させない。

### 21.8 後続確認

21.2の未検証事項、Providerの期間・スロット境界・単位の解釈、余剰Data処理、Issue #5の表示詳細、競合制御実装を後続へ残す。
今回の対象はRainForecast設計Markdownのみであり、WeeklyWeatherやBackend残詳細には進まない。Issue #4全体およびRainForecastの最終レビュー完了を意味しない。

<a id="rainforecast-issue-93-design"></a>

### 21.9 Issue #93 実装設計：Tomorrow.io（Backend・Frontend実装済み・Pi実機確認済み。降雨時の値は未確認）

[Issue #93](https://github.com/rinYamano211/home-digital-signage/issues/93)の実装前に整理した設計である（2026-11-09）。実装はPR #101（Shutdown Abort）・#102（Provisioning CLI）・#103（Provider）・#104（Frontendの降雨帯）で行い、Pi・実APIの検証を2026-11-14に行った（記録：[issue-93-rainforecast.md](verification/issue-93-rainforecast.md)、PR #106）。21.1〜21.8のDomain Schema・判定・Validation・周期・TTL・表示鮮度、第16章のQuota Guard、23.11のSend Gate・Tx-Q・F-01〜F-03は変更しない。Tomorrow.ioの仕様は、**公式ドキュメント（AIが2026-11-09に閲覧）の記載**と**実APIでの確認**を区別する。公式の記載があっても、実APIで確認できていない項目は「未確認」とし、確定事項として扱わない。実APIでの確認の結果は、下記「実機検証の結果（PR 6）」に記す。降雨時の値は#13で確認する。

#### 責務と変更範囲

| 対象 | 担当 |
|---|---|
| Tomorrow.io Provider（`src/backend/weather/`に追加。Quota対象の単一HTTP型`StateProvider`） | Request構築、Response Validation、降雨イベント判定、Domain Data生成（21.3〜21.5） |
| Acquisition Coordinator | 取得時刻の管理、Gate・Tx-Q経由の送信、Tx-A・Tx-Pによる保存。Shutdown中の結果破棄をQuota経路にも適用（下記） |
| Send Gate・Quota Repository・Quota Guard | 変更しない |
| 初回Provisioning管理コマンド（`scripts/`・`src/backend/storage/`） | F-01の管理者確認と`provisionProvider()`の呼び出し |
| Frontend | RainForecastのDomain検証、降雨帯の表示（UI設計 5.2・6.5） |
| #16 | PR-D（Pending・Tx-C・Commit結果不明の照合）、PR-E（継続Recovery・Backup）。#93の前提にしない |
| #13 | 実降雨の品質、Quota安全余裕の実機妥当性、72時間試験 |
| #65 | 表示用時刻の利用可否の判定。#93は現行のFrontend（`time="available"`固定）に従う |

#### 利用条件の確認（実装前・ユーザー）

次を実装前に確認し、結果を記録する（Issue #93のコメントまたは本節の更新）。APIキー・地点は記録しない。

- Timelines APIの利用権限と、1分間隔`rainIntensity`の提供（フィールド名・単位・時刻境界）
- 日本国内の地点での利用可否
- 無料枠・超過時の課金、日・時間・秒単位のRate Limit、継続利用条件、規約・商用条件
- 同一APIキーを他のSenderが使っていないこと（F-01の前提）

条件が成立しない場合は、本番Providerを登録せず、代替Providerを別途検討する（24.1）。既存のBackend安全上限（400 / 20 / 1。16.4）は変えない。通常の5分周期は288回/24時間。

##### PR 0 確認結果（2026-11-09）

Issue #93のPR 0（ユーザーによる利用条件・APIキーの確認）の結果を記録する。**PR 4（Providerの実装・本番有効化）を無条件で承認するものではない。** アカウント識別情報・APIキー・地点・スクリーンショットは記録しない。

| 項目 | 結果 | 確認元 |
|---|---|---|
| 契約プラン | FREE PLAN（アカウント画面に明記。有料プランへの案内あり） | ユーザーがアカウント画面で確認 |
| API利用上限 | 500回/日、25回/時、3回/秒（16.3の確認値と同じ） | 同上 |
| Backend安全上限との関係 | 400 / 20 / 1（16.4）は変更しない。通常の5分周期は288回/24時間 | 既存設計 |
| 過去の実API疎通 | 2026-10-21の結果（21.2）を、過去の検証証跡として引き続き扱う。今回の確認で新たに検証したものではない | 21.2 |
| Rate Limit超過時 | HTTP 429。待ってバックオフして再試行する前提で、恒久的なブロックではない。応答に残数・リセットを示すHeaderが付くと記載されているが、Header名は記載がない | 公式FAQ（Rate Limiting）。AIが2026-11-09に閲覧 |
| 利用上限の公開情報 | Freeプランの公開上限が500 / 25 / 3で、アカウント表示と一致 | ユーザーが公式ページ（Free API Plan Rate Limits）で確認。AIは再確認できなかった（HTTP 403） |
| Freeプランの想定用途 | 開発・テスト・評価・小規模利用向けのFreeプランとして案内されている | ユーザーが公式の料金説明（Pricing Overview）で確認。AIは再確認できなかった（HTTP 403）。製品ページ（Weather API）では「個人またはチーム向け」の記載のみで、個人・商用の可否と呼出し数の上限は記載がない |

参照した公式ページ：Weather API FAQ（`https://www.tomorrow.io/faq/weather-api/`）、Rate Limiting FAQ（`https://www.tomorrow.io/faq/weather-api/what-is-rate-limiting-in-the-context-of-a-weather-api/`）、Free API Plan Rate Limits（`https://support.tomorrow.io/hc/en-us/articles/20273728362644-Free-API-Plan-Rate-Limits`）、Weather API（`https://www.tomorrow.io/weather-api/`）、Pricing Overview（`https://support.tomorrow.io/hc/en-us/articles/23554984091156-Tomorrow-io-Pricing-Overview`）、アプリケーションでの利用FAQ（`https://www.tomorrow.io/faq/weather-api/how-can-i-use-a-weather-api-in-my-application/`）。

**利用目的と判断**：個人開発、家庭内のデジタルサイネージ、Raspberry Pi、降雨予報の表示、非商用で、有料サービスとしての提供・再販売は想定しない。現在確認できた公式情報とFreeプランの条件を前提に、**個人・非商用のMVPでTomorrow.ioを使う条件付き採用（24.1）を継続する**。これは公式規約に関する法的な保証ではない。商用化・公開サービス化・用途の変更を行う場合は、利用条件を再確認する。

**未確認（確認済みにしない。残存リスクとして維持する）**

- Freeプランの上限超過時に自動課金が発生しないこと
- Freeプランの継続的な提供の保証
- 家庭用サイネージ用途に対する個別の明示的な許諾（個別条項は確認していない）
- 将来の料金・利用制限が変わらないこと（保証なし）
- Rate Limitの残数Headerを、このアカウントで取得できること（Header名も未確認。23.11の「Enterprise向け」という記載との関係は未整理）
- 実降雨時の予報の品質・長期安定性（#13で検証）
- 21.2の未検証事項（全66件の強度、厳密な将来60スロットの確保、実降雨時の正値、5分周期での長期運用、時刻境界・Responseの詳細）

ユーザーはTomorrow.ioへの問い合わせを行わない方針であり、上記は未確認のまま残す。

**同一APIキーの利用状況：未確認。** 同じAPIキーを他のSenderが使っていないことは、今回確認していない。F-01の初回Provisioning（管理者確認の4項目）の実行前に、ユーザーが確認する。16.2・23.11には、プロジェクト初期のPowerShell検証で数回使用したという記録がある。

**実API検証（PR 6・#13）で確認すること**（PR 6での確認結果は「実機検証の結果（PR 6）」に記す。未確認の項目は#13へ繰り越す）：Request・Responseの実際の形式（認証、本文、フィールド名・単位）、時刻境界（先頭スロットと`requestStartedAt`の関係）、単一Sender前提、実降雨時の値。

**公式ドキュメントの記載（2026-11-09にAIが閲覧。実APIでの確認ではない）**

- 認証：`apikey`クエリパラメータだけが記載されている（Header指定の記載はない）。実装はこれに従い、URLにAPIキーを入れる（ユーザーが2026-11-09にPR 4の設計案として承認）。
- `POST /v4/timelines`の本文：`location`、`fields`（必須）、`units`（`metric`）、`timesteps`（`1m`を含む）、`startTime`（`now`）、`endTime`（`nowPlusXm/h/d`の形式）。`nowPlus65m`は一覧に明記がないが、この形式に合う。
- 応答：`data.timelines[].intervals[]`が`startTime`と`values`を持つ。`rainIntensity`の単位はmm/hr。1分粒度はFreeプランで±6時間、1回の呼出しは24時間以内。

**未確認（実APIで確認できていない）**：`startTime: "now"`を分に丸めるか、`intervals[].startTime`が分境界にそろうか（公式の記載なし）、`rainIntensity`指定時の`values`の形式、実降雨時の値。2026-10-21の疎通（21.2）は、HTTP 200・66スロット・連続1分間隔・先頭が分境界（`13:20:00Z`）・先頭5件が数値0までの確認であり、認証方式の検証や上記の確認を兼ねない。実装は、分境界にそろわない応答を不正として扱い（Fail Closed）、取得失敗は`weather_acquisition_failed`で検知できる。

ProviderのHTTP設定（`HttpAdapterConfig`）は、URLにAPIキーを含むため、ログ・Published State・エラーメッセージに含めない（共通HTTP Adapterも`config.url`をログに出さない）。

#### Provider Interface

- Quota対象は引き続き単一HTTP型（`StateProvider`）とする。複数HTTP型はQuotaなしのProvider専用で、Gateは1回の予約につきHTTP 1回（18.7）。
- `parse(outcome)`は`parse(outcome, context)`へ拡張する（既存Providerは第2引数を使わない）。`context`は最小限とする。
  - `requestStartedAt`：API Request開始時刻（UTC RFC 3339）。21.5の「API Request開始時刻」を変更せず、実際のHTTP開始に対応させる。
  - `now()`：採用直前の現在時刻を取得する関数。21.5の2段階目のValidationに使う。
- **API Request開始時刻の取得方法（実装済み。ユーザーが2026-11-09にPR 4の設計案として承認）。** Coordinatorの`startedAt`は`cycle()`内でGate・Tx-Qより前に取る取得サイクルの開始時刻であり、F-02の「Tx-Q後1秒以内」はTx-Qの計測起点からfetch呼出しまでの制約なので、`startedAt`からHTTP開始までの差を保証しない。そのため`startedAt`を21.5の開始時刻の代わりにしない。Coordinatorの`acquire()`が、Gateの`start()`が`started`を返した直後（Gateがfetchを同期で呼んだ直後）に`Date.now()`を記録し、`requestStartedAt`として`parse`に渡す（Gate・Quotaの変更なし）。
  - 実際のHTTP開始との関係：fetchの呼出しより後で、応答より前。差は同期処理の分だけ（ミリ秒以下を想定。実機での計測は未実施）。HTTP開始そのものの物理的な時刻の保証ではない（F-02と同じ境界）。
  - 分境界：起点は`requestStartedAt`以降の最初の整数分（分境界ちょうどならその分）。Provider側の「now」は`requestStartedAt`より遅れて処理されるため、`requestStartedAt`が分境界の直前（通信遅延以内）にあり、Providerの最初のスロットが次の分から始まる場合は、起点のスロットがなく`invalid_response`（起点の欠損）として失敗する。失敗した場合は1回分のQuotaを使い、既存のBackoffに従う。発生の頻度は実APIで確認する（**未確認**）。
  - 採用時点の再検証との関係：採用直前に`now()`から同じ検証を行う。HTTPに時間がかかり起点の分が進んだ場合は、`now()`以降の60スロットが必要になる。Providerは66スロットを返すので（疎通の記録）、最大約6分の遅れまで足りる。足りなければ`stale_data`で失敗する。
  - 先頭スロットの許容幅は、実APIの確認後に確定する（**未確認**）。必要期間が不足すれば取得失敗とする（補間・推測なし）。
- **余剰スロットの扱い（21.5の「余剰処理」）。** 検証するのは、採用する連続60スロットだけである。採用するスロットの時刻・順序（欠損・重複・逆順）・強度値は厳格に検証し、1つでも異常なら全体を取得失敗とする。採用範囲の前後にある余剰スロットは採用しないので、時刻や値の異常があっても、正常な60スロットを拒否しない。ただし、採用範囲を安全に特定できない場合は取得失敗とする：①分境界にそろった時刻のスロットが1つもない、②起点のスロットが使えない（次に使えるスロットが起点ではない）。起点より前の異常なスロットは、起点の特定に使わないので無視する。Request開始時の範囲では余剰でも、採用時の範囲に入ったスロットは採用対象となり、検証する（2段階Validation）。
- Provider登録の条件：地点（Config）とAPIキー（Secret）の両方が正常なとき。どちらかが欠落・不正なら、Tomorrow.io Providerだけを登録しない。BackendとOpen-Meteo・Scheduleは動作を続ける。Providerが無いとGateにHTTP Adapterが付かず、送信は常に拒否される（Fail Closed）。

#### Config・Secret

- 地点は、既存の`SIGNAGE_WEATHER_LATITUDE`・`SIGNAGE_WEATHER_LONGITUDE`（16.6）を再利用する。Open-Meteoと同じ地点で、新しい環境変数は追加しない。地点はGit・Issue・PR・ログ・Published Stateに出さない。
- APIキー：`/etc/home-digital-signage/secrets/weather.json`（0600）。形式は`{"tomorrowIoApiKey":"..."}`の1項目で、キーは`[A-Za-z0-9_-]{8,128}`に限る（URLに入れるため。ユーザーが2026-11-09にPR 4の設計案として承認。キーの実際の形式との適合は実機で確認する）。既存Secret Loader（`loadSecret("weather")`）を変更しない。読み込みは起動時に1回で、変更はBackend再起動で反映する（24.2）。
- ログ：固定のEvent名と分類コードだけ（Open-Meteoと同じ方針）。APIキー・地点・Request URL・本文を記録しない。

#### 初回Provisioning（F-01）の管理経路

- Backend停止中に実行するオフラインCLI（案：`npm run provision:quota`。`scripts/with-backend-lock.sh`に`provision-quota`を追加）。Backendと同じ排他Lockを使い、稼働中のBackendとは同時に動かない。
- 管理者が次の4項目を**個別に**確認する。明示的な`yes`だけを受理し、1項目でも不成立なら何も書かない。①Clock Trustが成立している（OSの時刻同期）②過去のAPI使用がQuota判定期間の外にある ③安全余裕がある ④同じAPIキーを他のSenderが使っていない。
- 実行は既存の`QuotaRepository.provisionProvider()`を呼ぶ。Metadataまたは履歴が既にあれば拒否し、再実行しても初期化し直さない。APIキー・Secretを表示・記録しない。
- UDS等の管理APIは追加しない。UDS管理者認可（D-04）は異常終了後のHistory復旧用で、F-01とは別の手続きである。
- `npm run provision:backend`はDBファイルの初期作成用として維持する。DBを削除・再作成した場合は、Quota履歴の安全性を再確認して、Provisioningをやり直す。
- **確認状況（2026-11-14のPR 6時点。実装段階の検証項目の整理）**：
  - 実装・テストで確認済み（PR #102）：①CLIは、Backendと同じ排他Lock下で、`provision.ts`と同様の直接接続（`new Database`と`QuotaRepository.provisionProvider()`）を使い、Startup Transactionを実行しない（`src/backend/storage/provision-quota.ts`）。この経路は、ユーザーがPR 3の設計案として実装前に承認した。4項目の個別確認、1項目でも不成立なら何も書かないこと、再実行の拒否、v3以外のSchemaの拒否、DBがないときの拒否、非対話端末の拒否は`tests/backend/provision-quota.test.ts`で確認した。②Provisioning後の起動（`PROVISIONED/0`）は、同テストの結合テスト（時計は差し替え）で、65分・25時間の待機なしに、約5分の観測期間でClock Trustが成立し、送信可能になることを確認した。
  - 実機で確認済み：Provisioning後にBackendが起動し、降雨の取得が行われた（[検証記録](verification/issue-93-rainforecast.md)のB）。
  - 未確認のまま：空履歴での待機の、実機での所要時間（Provisioning直後の起動から最初の予約までを、記録していない）。CLIがGenerationを進めないことは、コードの読解で確認しただけで、直接検証するテストは確認できていない（確認先は未定。必要になれば別途の検証とする）。
  - 安全性が確認できない場合はFail Closedを維持し、自動で送信を開始しない（変更なし）。

#### Shutdown時のAbort

[PR-C統合受入](verification/pr-c-6-integration.md)で「本番Provider登録前に必須」とされた、Gate経路のShutdown時HTTP Abortと停止期限を、本Issueで実装・検証する。

- `onClose`の論理順序：Shutdown状態への遷移 → Quotaなし経路のAbort → **Gateの停止（`stopControl("global").stop()`。Gateを同期で閉じ、実行中のQuota対象HTTPへAbortを要求する）** → `scheduler.stop()` → `drain()` → 監視停止・Gate dispose → DB Close。
- 結果の扱いは既存契約（HTTP-02・03・07、F-03、U-08）に従い、最初に確定した終端結果を一度だけ採用する。制御Abort（Shutdown）が先に確定した場合（HTTP結果が`aborted`）だけ、Tx-A・Tx-Pを行わず、失敗回数・`nextAttemptAt`を変更せず、再取得を予約しない（HTTP-03）。HTTP成功が先なら後続のAbortで変更せず、Timeoutが先なら既存のTimeout失敗処理（C-2）を適用する。いずれも保存直前に停止理由・DB安全性・Evidence・Authorizationを再確認し、Shutdown後の初回INSERTは行わない（HTTP-07）。Tx-Qで消費済みのQuotaは取り消さない。開始済みのDB Transactionは既存の整合性契約に従う。
- 現行のCoordinatorはQuotaなし経路で、結果の種類にかかわらずShutdown中の結果を破棄する（18.7）。Quota経路の破棄条件を上記（`aborted`のとき）にそろえるか、Quotaなし経路と同じにするかは、HTTP-02・03・07との整合を確認してPR 2の設計で確定する。
- HTTP Timeout 10秒、Shutdown Timeout 10秒は変更しない。受入条件は#10と同じ：応答しないLoopback HTTPに対し、停止要求からDB Closeまでが10秒より十分短く、Abortした試行が状態を保存しない。

#### 降雨帯の表示規則（Frontend）

Domain Data（21.3）は変更しない。表示規則はUI設計 5.2に従う。

- `status`はFrontendで変更しない。鮮度は`dataUpdatedAt`で判定する（21.6。10分未満・10分以上30分未満・30分以上）。
- 「あと約N分」は、表示中も現在時刻から再計算する。5分単位に丸め、5分未満は「まもなく」とする。
- 予測時刻（`rainStartAt`・`rainEndAt`）を過ぎた場合は、降雨状態を推測せず、時刻が過ぎたことと更新待ちを示す（文言・レイアウトはUI設計 5.2）。
- 時刻の信頼性が不明な場合の扱いは#65の範囲。

#### 実機検証の結果（PR 6）

2026-11-14に、Raspberry Pi 5・実際のTomorrow.ioで確認した。詳細は[検証記録](verification/issue-93-rainforecast.md)に従う。Tomorrow.ioの仕様のうち、この節で「確認済み」とするのは、実機で観測した事項だけである。

| 区分 | 内容 |
|---|---|
| 実機で確認済み | 認証（`apikey`をクエリで渡す）、POSTと固定の本文、`[A-Za-z0-9_-]{8,128}`の形式のキーでの取得成功、応答の検証と公開（Tx-A・Tx-P）、5分周期の取得、直近60分のQuota予約が20件以内、初回Provisioning後の起動（`PROVISIONED/0`）で取得が始まったこと（空履歴での待機の所要時間は記録していない）、通信の遮断中のBackoff（4・8・16・30分を時刻の差で実測）と復旧、画面の表示（実データ・合成データ） |
| 未確認のまま | `startTime: "now"`の丸め、`intervals[].startTime`の整列の細部、実降雨時の`values`の値と表示（実降雨がなかった。#13）、同一APIキーを他のSenderが使っていないこと、Backoffの1分・2分の実測（単体テストでは確認済み）、障害中の画面の実時間変化（10分・30分の境界）、取得中のShutdown Abortの実機（CIの結合テストで確認済み） |
| 記録していない | `requestStartedAt`が分境界の直前にあるときの`invalid_response`（起点スロットの欠損）の発生頻度。実機の取得失敗の理由の内訳。`requestStartedAt`とHTTP開始との差（実機での計測は未実施） |

##### 再起動後のQuota待機（#117で廃止）

2026-11-14の実機検証時点では、再起動後のQuotaはD-03の「旧履歴の保守的な計上」に従っていた。旧履歴（`cutoffSequence`以前の消費履歴）を全件その窓へ計上し、窓ごとの待機（1秒窓=1分、60分窓=65分、24時間窓=25時間）が終わるまで取得を抑止した。

| 旧履歴 | 再起動後の降雨（廃止前の動作） |
|---|---|
| 20件未満（約100分未満の稼働） | 60分窓は止まらない。Gate・Clock Trustの再開待ち（最大約10分）だけ。2026-11-14 13:30ごろの再起動で観測 |
| 20件以上 | 約65〜70分、取得できない。**実機で2回確認**（15:06→16:16、18:07→19:17） |
| 400件以上（約33時間の稼働） | 約25時間、取得できない。2026-11-21の#12の実機検証で、再起動（14:13:38）の後90分以上取得しないことを観察した |

- 影響を受けるのは降雨（Tomorrow.io）だけである。Schedule・Open-Meteoの3つはQuota対象外で影響しない。降雨帯は、取得できなくなってから10分で更新待ち、30分で「取得できません」になる。
- 当初は方針A（確認した制限として受け入れる。2026-11-14）としていた。
- 2026-11-21のユーザー判断で、家庭用MVPとして過剰な設計とし、[Issue #117](https://github.com/rinYamano211/home-digital-signage/issues/117)で窓別の待機を廃止した。
- 新しい規則は[Q-01](#quota-simplification-issue-117)に従う。Clock TRUSTEDの下で、全Consumptionを`reserved_at_ms`と暫定2秒マージンで評価する。未来の時刻の行は、対称の窓（`|now − t| ≤ 窓幅 + 2秒`）で数える。
- 再起動後の降雨は、各窓の上限に達していなければ、Clock Trust・Gate・Recoveryの再開条件の成立後すぐに取得できる。PR #119（`6eee07f`）で実装し、2026-11-21にRaspberry Piで、再起動から約5分後に取得が再開したことを確認した（[検証記録](verification/issue-117-quota-restart.md)）。
- 残るリスク（確認した制限）：時計が遅れていた時期の行を少なく数え、Provider側のQuota制限に抵触する可能性がある。429を受信した場合は既存のBackoffで扱うが、Provider側の拒否の動作や利用制限の詳細は保証しない（[Q-01](#quota-simplification-issue-117)）。
- 旧記録の「案C（未採用）」は、Q-01の検討で、より簡素な規則に置き換えた。

##### 運用上の注意

- `npm run start:backend`は、`backend.env`を自動では読み込まない。本番は、systemdの`EnvironmentFile`で渡す（#12）。手動起動では、`set -a; . <backend.envのパス>; set +a`で読み込んでから起動する。`backend.env`・`weather.json`の内容は、表示・記録しない（AGENTS.md 6）。
- 再起動後の降雨取得の窓別の待機は、#117で廃止した（[Q-01](#quota-simplification-issue-117)。PR #119で実装済み）。再起動の後は、Clock Trustの安定とRecoveryの条件が成立してから取得を再開する（実機では約5分）。

#### MVPで許容する簡略化

| No. | 簡略化 | 再検討の条件・記録先 |
|---|---|---|
| 1 | 実降雨の品質確認は#13 | #13の受入で確認 |
| 2 | Quota安全余裕（1秒・2秒・5秒）の実機妥当性は#13 | F-02、#13 |
| 3 | PR-D・PR-Eは#93の対象外。Tx-P失敗（`not_saved`・`unknown`）時は、Pending（PR-D）が未実装のため降雨データを保存せず失う（設計上はHTTP-06・SCH-27でPending保持）。CoordinatorがSchedulerへ`blocked`／`suspended`を返し、そのState（DB障害なら全体）は再起動まで再取得しない。Tx-Aで保存済みの`nextAttemptAt`は再起動後も有効で、再起動後すぐには再取得しない | #16。予報が古くなれば、10分でFrontendが非表示、30分で「取得できません」にする |
| 4 | 管理APIなし。オフラインCLIのみ | 管理APIが必要になった場合は#16 |
| 5 | Secretは1項目のJSON | 複数キーの切替は対象外（23.11） |
| 6 | Tomorrow.ioの窓定義へ厳密には追従しない | 16.4 |
| 7 | DBを再作成したら再Provisioning | 上記 |
| 8 | Process再起動でCooldown（5秒）を復元しない | F-02 |
| 9 | 再起動後のQuotaは、窓別の待機なしで全Consumptionを時刻で評価する（[Q-01](#quota-simplification-issue-117)）。時計が遅れていた時期の行を少なく数えるリスクを受け入れる | #117で実装・実機確認済み（PR #119・PR #120）。Tomorrow.ioの429が頻発する場合に再検討 |

簡略化しても、Quota履歴、Clock・History Trust、Fail Closed、送信前のTx-Q記録は維持する。

#### 実装PRと完了条件

| PR | 内容 | 依存 | 完了条件 |
|---|---|---|---|
| 0（ユーザー） | 利用条件・APIキーの確認 | なし | 結果の記録 |
| 1 `docs:` | 本設計の反映 | なし（未確認事項は「未確認」と明記する。PR 0の結果は、確認後に本節を更新するPRで反映する） | ユーザーの承認・Merge |
| 2 `feat(backend):` | Gate経路のShutdown Abort、Coordinatorの制御Abort適用、Coordinatorのコメント更新 | 1 | 応答しないLoopback HTTPで停止が10秒より十分短い、Abort試行が状態を保存しない、失敗回数が変わらない、既存テスト成功 |
| 3 `feat(backend):` | Provisioning CLI | 1 | 4項目の拒否・成功・履歴ありの拒否、秘密が出ない、`PROVISIONED/0`起動後の動作確認、CI成功 |
| 4 `feat(backend):` | Tomorrow.io Provider、`parse`の拡張、Secret・Config・ログ、起動時の登録 | 2・3、PR 0（API仕様の確認）と再承認 | 合成データの単体テスト（60スロット、途切れ統合、閾値、強度分類、不正値、429）、Quota 400 / 20 / 1を超えない、ログに地点・キーが出ない、CI成功。POST（method・body・headers）：Loopbackの実Adapterで、GateがPOSTと固定の本文を送れること、本文・Header・URLがログ・Published State・エラーに出ないこと、Gate・Quotaのコードが無変更であること、Body上限1MiB。`requestStartedAt`の取得方法（上記）の確認 |
| 5 `feat(frontend):` | 降雨帯のDomain検証・表示、取得中判定で`rainForecast`を数えない扱いの恒久化（UI設計 6.5。承認済み）、定数名・コメントの見直し、既存テスト更新 | 1（4と並行開発可） | 単体テスト、検証画面の目視 |
| 6 `docs:` | 検証記録 | 2〜5、実機確認 | Windows・CI・Pi・実APIを区別して記録 |

PR 4の本番登録（有効化）は、PR 2・3の後で、PR 0（API仕様と利用条件の確認）の結果を反映し、再承認を得てから行う。PR 1（本設計）のMergeはPR 0を待たない。

`rainForecast`は、Tomorrow.io未設定・Secret不正・Provisioning未完了・Trust成立前の環境では省略されたままになる。取得中の1枚表示の判定（表示できるコンテンツが0件のとき。UI設計 6.5）で数えると、起動直後が「取得しています」ではなく「取得できません」になる。そのため、Issue #93で本番Providerを登録した後も、`rainForecast`は全コンテンツの取得中／取得不可を決める1枚表示の判定に**恒久的に数えない**（MVPの正式仕様。2026-11-09に承認。UI設計 6.5）。#9の時点で記した「本番登録時に除外をなくす」は、この決定で変更した。API契約（Published State API・Metadata）は拡張せず、Frontendの定数で扱う。`rainForecast`自体の取得状態は無視せず、降雨帯に取得中・更新待ち・取得不可を個別に表示する。他のStateの取得失敗・省略は除外しない。表示鮮度10分・TTL30分、`status`をFrontendで再計算しない規則は変えない。PR 5では、定数名・コメントの「未実装State」を、全体の取得中判定から除外するStateを表す名称に見直し（命名はPR 5で決める）、`rainForecast`のみ未設定・取得不可でも他の正常な情報が表示されることをテストする。

---

## 22. WeeklyWeather設計・API検証

### 22.1 Provider・取得仕様

Open-Meteo Forecast APIのDaily Forecastを**正式採用**する。
GET https://api.open-meteo.com/v1/forecast にtimezone=Asia/Tokyo、forecast_days=9を指定し、緯度・経度は既存の設定地点を使用する。今回のユーザー検証ではAPI Keyは不要だった。
Provider固有の配列はBackend Adapterで検証・変換し、FrontendへDomain Dataを公開する。

| Providerフィールド | Domain Data |
|---|---|
| daily.time | date |
| daily.weather_code | weatherCode |
| daily.temperature_2m_max | temperatureMaxC |
| daily.temperature_2m_min | temperatureMinC |
| daily.precipitation_probability_max | precipitationProbability |

precipitation_probability_maxは日内最大降水確率であり、「その日に一度でも雨が降る確率」と同義に扱わない。
取得周期6時間・Cache TTL12時間はMVP暫定値とする。Backendは最大9日、Frontendは今日（JST）から最大7日を対象とする。共通API・Metadata契約は維持する。

### 22.2 Domain Data Schema

```typescript
type WeeklyWeatherData = {
  days: WeeklyWeatherItem[];
};

type WeeklyWeatherItem = {
  date: string;
  weatherCode: number;
  temperatureMaxC: number;
  temperatureMinC: number;
  precipitationProbability: number;
};
```

全項目必須でnullは許容しない。dateは予報対象のJST暦日（YYYY-MM-DD）で、UTC日時へ変換しない。
weatherCodeはWMOベース整数（未知整数も許容）、気温は℃、precipitationProbabilityはその日の最大降水確率（%）を示す。未知コードの表示FallbackはIssue #5で扱う。

### 22.3 Provider Response Validation

第1段階では22.1の5配列について存在・配列型・要素数一致を確認する。配列構造不正はWeeklyWeather全体を不採用とする。

第2段階は取得開始日のJST暦日から連続7日を必須範囲、8〜9日目を余裕範囲とする。

- 必須7日は全項目正常、日付昇順・1日間隔とする。欠損・重複・逆順・不正値はState全体の不採用。
- 欠損日を詰めず、前回Cacheから個別日を補完しない。
- 余裕日は正常な連続範囲だけ採用し、最初の不正日で打ち切る。
- 8日目正常・9日目不正なら8日を採用。8日目不正なら9日目が正常でも7日までとする。
- 余裕日個別の不正だけで正常な必須7日を破棄しない。配列全体の構造不正とは区別する。

| 項目 | 正常条件 |
|---|---|
| date | 実在するJST暦日、YYYY-MM-DD |
| weatherCode | 整数。未知コードも許容 |
| temperatureMaxC | 有限数値 |
| temperatureMinC | 有限数値、temperatureMinC <= temperatureMaxC |
| precipitationProbability | 0〜100の有限数値 |

null・欠損・型不正・非有限数値は不正。正常系実API検証では最高／最低の大小関係に問題はなかったが、あらゆる条件で保証されたとは扱わない。

### 22.4 取得開始時・採用直前の2段階Validation

1. API取得開始時刻を記録し、その時点のJST暦日を取得基準日として固定する。
2. 基準日から9日分を要求し、必須7日を検証する。余裕2日は正常な連続範囲のみ採用候補にする。
3. 採用直前に現在のJST暦日を再評価し、その日から連続7日が採用候補内で正常に存在することを確認する。
4. 取得開始時・採用直前の両条件に合格した場合だけ採用し、不足は取得失敗とする。

例：2026-10-21 23:59:58 JST開始なら必須範囲は10/21〜27。10/22 00:00:03 JSTの採用判定では10/22〜28を再確認する。取得中の日付変更で開始時の基準日を書き換えない。

### 22.5 Frontend表示

現在のJST暦日から連続する最大7日をdaysから選択する。日付変更時はAPI再取得を待たず再選択する。

- 今日から7日あれば7日表示し、1〜6日なら存在する連続日数だけ表示する。
- 今日から連続する予報が0日なら「取得できません」とする。
- 過去の日を今日として表示せず、欠損日を飛ばして詰めたり推測・補完したりしない。
- 予報日数不足だけでAPI取得失敗とは判定しない。
- 取得失敗・TTL内有効Cacheありでは、R-07に従い有効予報＋「更新待ち」＋最終更新日時を表示する。
- 最終更新日時はdataUpdatedAtを使い、予報対象日dateとは混同しない。
- TTL切れ・初回未取得は「取得できません」。正常時は異常注記・最終更新日時なし。

表示は天気アイコン・最高／最低気温・降水確率。アイコン対応表・レイアウト・文字サイズ・最終文言はIssue #5で決定する。
RainForecast固有の10分表示鮮度制限は適用しない。

### 22.6 State更新・Cache・競合制御

WeeklyWeather単位で独立取得・検証・採用する。不正時は新Dataを採用せずTTL内正常Cacheを維持する。
失敗でdataUpdatedAt・expiresAtを延長しない。TTL切れはdata:null、dataSource:nullとし、lastAttemptAt・lastAttemptResult等は共通Metadata契約に従う。他Stateの正常更新を妨げない。

開始順を管理して古い成功結果によるdata上書き、古い失敗による試行Metadata巻き戻りを防ぐ。成功・失敗に同じ制御を適用し、State単位の整合した原子的更新を行う。単調増加連番等の具体実装は実装段階で決定する。

### 22.7 2026-10-21ユーザー実API検証

ユーザーがWindows PowerShellからOpen-Meteo Forecast APIを呼び出した正常系検証の記録である。今回API再呼出しは行っていない。

| 項目 | 実測 |
|---|---|
| HTTP Status | 200 |
| Timezone / UTC Offset | Asia/Tokyo / 32400秒 |
| Day Count | 9 |
| First / Last Date | 2026-10-21 / 2026-10-29 |

Daily Response：

```json
{
  "time": ["2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29"],
  "weather_code": [53, 2, 3, 63, 53, 80, 81, 3, 3],
  "temperature_2m_max": [28.7, 22.5, 22.1, 20.8, 23.3, 22.4, 27.2, 20.3, 18.0],
  "temperature_2m_min": [19.6, 14.8, 13.2, 16.3, 19.7, 19.7, 15.7, 9.0, 9.0],
  "precipitation_probability_max": [100, 35, 31, 100, 70, 76, 73, 8, 7]
}
```

5配列存在・各9件一致、JST日付昇順・連続、天気コード整数、気温有限値、最高>=最低、降水確率0〜100、必須7日・余裕2日の正常性はすべてPASS。
**正常系の実API疎通・Response検証はPASS**である。Backend Validation・Cache・競合制御の実装検証完了とは区別する。

### 22.8 未検証・後続テスト

以下は実装時のVitest単体テスト、および結合・運用テストへ引き継ぐ。

- 取得中のJST日付変更と2段階Validation。
- 必須7日の欠損・重複・逆順・不正値。
- 余裕8〜9日の不正時打ち切り。
- 最高気温が最低気温を下回る異常Data。
- 取得失敗時のCache維持・TTL非延長。
- 競合時の古い成功・失敗結果破棄。
- 6時間Polling・TTL12時間の長期運用。

今回コード実装・テストは行っていない。将来的な商用利用条件の再確認とIssue #5の表示詳細も後続に残し、Issue #4全体やWeeklyWeatherのレビュー完了と扱わない。

---

## 23. Backend Scheduler・SQLite Recovery・Pending Publication

本章はIssue #4で合意済みの詳細設計を記録する。Backend技術の正式採用・Tomorrow.io条件付き採用・Quota上限のMVP正式運用設計値と、その他の暫定値を区別し、実装・試験完了とは扱わない。Domain Data第18〜22章は変更しない。

### 23.1 SQLite障害分類とRecovery

Database HealthとBackend Service Healthを区別する。

| 分類 | 内容・方針 |
|---|---|
| L1 | 一時的SQL操作失敗（SQLITE_BUSY等）。外部取得失敗と区別 |
| L2 | 一時的Database全体利用不能。可能な機能は継続し、通常Schedulerを保留してRecoveryへ移行 |
| L3 | 整合性異常。State単位Snapshot不正とDB全体破損を区別。安全な自動復旧判断ができないDB破損・Schema非互換はBLOCKED |
| L4 | Storage / OS等の致命障害。安全な復旧を保証しない |

HEALTHY / DEGRADED / RECOVERING / BLOCKEDは概念状態であり、全Service共通のenumや具体型を追加する決定ではない。
一時障害でProcessを無条件終了せず、DBの自動削除・初期化・根拠のない修復は行わない。

- 復旧可能な障害は前回チェック完了から固定5秒後に再確認し、RecoveryをSingle-flightとする。
- 復旧可能なL2の確認回数に上限を設けない。
- 毎回重い整合性検査を行わず、同一障害ログの大量出力を抑制する。
- 接続・Schema互換性・Read・実際のWrite / Commit・Published State復元Validation・Acquisition Control State復元Validationを確認する。
- Quota永続履歴を安全に検証できるまでTomorrow.ioはFail Closed。
- SQLite利用可能後、原則1分以内のPublish / Read再開を初期目標とする。外部API成功・最新Data取得はDB復旧条件ではない。

### 23.2 Transaction分離

外部HTTP・Validation・Domain変換はSQLite Transaction外で行う。

| Transaction | 内容 | タイミング |
|---|---|---|
| Tx-Q | Tomorrow.io Quota消費予定の永続記録 | HTTP送信前 |
| Tx-A | Acquisition Control State更新 | HTTP取得・Validation後 |
| Tx-P | Published State Data＋Metadata保存 | Tx-A成功後 |
| Tx-C | Backend Cache更新 | Tx-P成功後 |

Tx-Q Commit失敗ならTomorrow.ioへ送信しない。Tx-A失敗ならTx-Pへ進まない。
Tx-P Commit成功後のみ新Stateを公開し、失敗時は旧Snapshotを維持する。Tx-C失敗でCommit済み公開を取り消さない。
Transaction失敗と外部API取得失敗は区別する。各Transaction内の変更は失敗時Rollbackするが、別Transactionの成功を一括取消ししない。
複数State生成時のDomain単位の部分成功は維持し、特定State失敗で正常Stateを一律に不採用としない。Cache I/O失敗でPublished State公開を妨げないArchitecture 8.5と整合させる。

### 23.3 Scheduler・nextAttemptAt・Backoff

MVPは単一Backend Process、5 Stateは論理的に独立取得・更新する。State単位setTimeoutで次回判定を予約し、発火時は保存状態と実際の現在時刻で再評価する。遅延Timerで予定時刻を現在時刻の代用にしない。
State単位inFlightで重複を防ぎ、Task終了後に解除して次回判定を予約する。SQLite利用不能時は通常Schedulerを保留し、Recoveryへ移る。Startupは強制取得せず通常判定を利用する。

nextAttemptAtは**次のHTTP取得を開始してよい最も早い時刻**とする。

| 結果 | nextAttemptAt・制御 |
|---|---|
| 成功 | 取得開始時刻＋取得周期 |
| 失敗 | 失敗処理完了時刻＋指数Backoff |
| Quota不足で送信抑止 | nextAttemptAt・失敗回数を変更しない |
| Tx-A成功後のTx-P失敗 | 取得成功として記録したnextAttemptAtを維持 |

未取得・期限切れ・周期到達等で取得対象を判定したうえ、Backoff・Quota・Provider制約・inFlightも確認する。
5 State共通Backoffは初回1分、係数2、上限5分（1、2、4、5、5分……）。MVPはJitterなし・即時Retryなし。上限はIssue #113で30分から変更した（Architecture 11.3。実装済み：#123。Piでの復旧時間の実測は#13）。上限5分はRainForecastの取得周期と同じで、障害が続いてもTomorrow.ioへの試行は通常時の頻度を超えない。
HTTP 429は失敗とし、通常BackoffとRetry-Afterの遅い方まで待つ。Retry-Afterは秒数・HTTP Date形式に対応し、有効値がBackoff上限を超えても尊重する。不正・欠損なら通常Backoffを適用する。

全Providerの外部HTTP Timeoutは10秒とし、Node.js標準fetchとAbortSignal.timeout()を使用する方針。Frontend Pollingの5秒Timeoutとは別である。
Timeoutは取得失敗とするがProvider処理・Quota消費取消しとは判断しない。周期を超えるTaskも重複起動せず、inFlightはTask終了後に解除する。
Task全体の一律TimeoutはMVPに導入せず、HTTP TimeoutとSQLite Transaction・同期処理の停止を同一視しない。

### 23.4 Tomorrow.io Quota判定

Provider同時取得最大1件、Tx-Q送信前記録、失敗・Timeout時の消費非取消し、再起動後の履歴復元を維持する。
Tx-Q失敗・履歴不正・確認不能ではFail Closed。
ローリング24時間・60分・1秒ごとに保存履歴から最早解除見込み時刻を求め、複数制限ではその最大値を次回判定に使う。Timer発火時に全条件を再評価する。
Quota不足だけではnextAttemptAt・失敗回数を変えない。
安全上限400回 / ローリング24時間、20回 / ローリング60分、1回 / ローリング1秒は**MVP正式運用設計値**であり、正式Provider制限や契約保証とは区別する（16.4・23.11）。

### 23.5 Pending Publication保持と再公開

Tx-A成功・Tx-P失敗時、Stateごと最大1件をメモリ保持する。永続Pending Queueは追加しない。
保持情報はstateKey、Validation済みDomain Data、dataUpdatedAt、expiresAt、attemptStartedAt、Process内の取得順序識別子を少なくとも含む。
元expiresAtを保持期限とし、Pending保持だけでは公開せず、Tx-P失敗だけで外部APIを即時再取得しない。

| 条件 | 再公開に必要な確認 |
|---|---|
| P-01 | SQLiteがHEALTHY |
| P-02 | PendingのSchema・Semantic Validation成功 |
| P-03 | now < expiresAt |
| P-04 | 既存Published Stateより古い取得結果ではない |
| P-05 | 同一Stateにより新しい取得結果がない |
| P-06 | State固有の採用条件を再確認可能 |

すべてを満たす場合のみ再公開し、Schedule・WeeklyWeather等は復旧時JST日付で再Validationする。

P-04・P-05は既存条件を維持する。publishedAtは既存契約どおりSnapshot生成時刻であり、取得順序の比較に単独使用しない。
dataUpdatedAtは取得Dataの鮮度比較に利用できるが、再起動・同時刻取得を含む厳密な順序比較は未決定である。Process内取得順序識別子だけでは再起動をまたぐ比較を保証できない。
Generation採番は12.8で定義するが、保存・公開順序であり取得順序の識別子ではない。Tx-P単体のCommit照合は12.10で定義するが、永続取得識別子・比較同値時の扱い・再起動をまたぐP-04 / P-05の取得順序比較は引き続き未決定である。安全に比較条件を検証できない場合、自動再公開を行わず古いPendingによる上書きを防ぐ。

SQLite復旧 → Published / Control State復元検証 → Pending検証 → Tx-P保存 → Commit後公開 → Tx-C Cache更新 → 通常Scheduler再開の順とする。同一StateのPending処理と新規HTTPは直列化する。

再公開では元dataUpdatedAt・expiresAtを維持し、lastAttemptAtは元試行開始、lastAttemptResultはsuccess、dataSourceはexternalApi、publishedAtは新Snapshot生成時刻とする。
再公開・Pending破棄だけでは失敗回数・nextAttemptAt・Quota消費を変更しない。

### 23.6 Pending障害・破棄

TTL切れ、Validation失敗、新しいSnapshot存在、固有採用条件不成立なら破棄する。
| Tx-P失敗原因 | 対応 |
|---|---|
| DB全体の一時的利用不能（L2） | Pending保持、通常Scheduler保留、SQLite Recoveryへ移行 |
| 一時SQL操作失敗（L1） | 原因分類後、適切な再確認・再試行経路へ移行。外部API即時再取得なし |
| State固有の制約違反・Validation不備 | DB全体を無条件に障害扱いせず、対象Stateを隔離・ログ記録 |
| Commit結果不明 | 同一Stateの後続Tx-Pを停止し、12.10のCounter・Snapshot照合で成功／未保存／判定不能を区別。判定不能では再試行・公開しない |
| DB全体破損・Schema非互換（L3） | BLOCKED。自動修復・初期化・再公開を行わない |

Tx-P失敗だけでProvider取得失敗回数を加算せず、Tx-AでCommit済みの取得成功記録をRollbackしない。新State公開はTx-P Commit成功後だけとし、旧SnapshotのTTL判定を継続する。PendingはStateごと最大1件とし、DB全体RecoveryとState隔離を分ける。L4の致命障害に安全な自動復旧を仮定しない。
Commit結果不明なら12.10の条件でDB照合し、未保存確認等の結果に基づいて再試行を判断する。判定不能では保留する。Process CrashでメモリPendingが消失したら通常Schedulerで再開する。

### 23.7 Control State復元

正常nextAttemptAtはStartup / Recovery後も尊重する。既存StateのControl State不正・欠損ではmin(acquisitionPeriod, 5分)の保守的待機を採用する。現行5 Stateでは5分となる。
真の新規Stateは通常Schedulerで初回取得を許可する。欠損・不正の待機はメモリ上で単調増加時計を用い、待機後に再Readする。欠損継続と不正継続を区別し、不正Rowを5分経過だけで修復・上書きしない。初回Authorization・新規性判定・再起動の詳細は[23.10](#pr-c-c2-acquisition-control)に従う。Quota履歴不正は5分経過だけでは解除せず、保存Backoff・Quota無視の強制取得をしない。

### 23.8 Scheduler異常系テスト観点

SCH-01〜SCH-33の33件をMVPの正式なテスト観点として扱う。33個の独立テスト関数を要求するものではない。今回試験は実施していない。

### A. HTTP取得・Timeout

| ID | テスト条件 | 期待結果 |
|---|---|---|
| SCH-01 | HTTP応答が10秒を超える | Timeoutとして失敗を記録し、Backoffを適用 |
| SCH-02 | HTTP 500が返る | 即時Retryせず、失敗回数を加算 |
| SCH-03 | HTTP 429、Retry-Afterあり | BackoffとRetry-Afterの遅い方まで待機 |
| SCH-04 | HTTP成功、Validation失敗 | 不正データを公開しない |
| SCH-05 | 取得Taskが通常周期を超える | 同一StateのTaskを重複起動しない |
| SCH-06 | HTTP成功後、Tx-Aが失敗 | Tx-Pに進まず、新Stateを公開しない |

### B. SQLite・Transaction

| ID | テスト条件 | 期待結果 |
|---|---|---|
| SCH-07 | Tx-PのCommit失敗・結果不明 | 失敗確定なら旧Published Stateを維持。結果不明は12.10で照合し、判定不能では再試行・公開しない |
| SCH-08 | Tx-CのCommit失敗 | Commit済みの新Published Stateを維持 |
| SCH-09 | SQLiteが一時的に利用不能 | 通常Schedulerを保留し、5秒間隔の復旧処理へ移行 |
| SCH-10 | SQLiteが復旧 | Snapshot・取得制御情報を検証し、通常Schedulerを再開 |
| SCH-11 | 最新Snapshotが不正、前世代が正常 | 前世代を復元し、期限は延長しない |
| SCH-12 | 一部StateのSnapshotのみ不正 | 他の正常Stateを継続して提供 |
| SCH-13 | DB全体の整合性異常 | 自動初期化・削除せず、BLOCKEDとして隔離 |

### C. Quota Guard

| ID | テスト条件 | 期待結果 |
|---|---|---|
| SCH-14 | 60分Quotaが上限到達 | HTTP送信せず、解除見込み時刻に再判定 |
| SCH-15 | 24時間・60分・1秒の複数制限に到達 | 最も遅い解除見込み時刻を採用 |
| SCH-16 | Quota履歴が不正・確認不能 | Fail Closed。HTTP送信しない |
| SCH-17 | Tx-QのCommit失敗 | HTTP送信しない |
| SCH-18 | HTTP Timeout後に再起動 | 送信前に記録したQuota消費を維持 |
| SCH-19 | Quota不足による取得抑止 | 失敗回数・nextAttemptAtを変更しない |

### D. Scheduler・再起動

| ID | テスト条件 | 期待結果 |
|---|---|---|
| SCH-20 | Timerが予定より遅れて発火 | 現在時刻で条件を再評価 |
| SCH-21 | Task中に再判定要求が発生 | inFlightにより重複実行を防止 |
| SCH-22 | Taskが例外終了 | inFlightを解除し、適切な次回判定または復旧処理へ移行 |
| SCH-23 | 保存済みnextAttemptAtが未来 | Startup直後も取得しない |
| SCH-24 | 既存Acquisition Control Stateが欠損・不正 | 5分の保守的待機を適用 |
| SCH-25 | 明示的ProvisioningとSchema検証を済ませた新規DBで取得制御記録が存在しない | 正常な初回起動として扱い、通常Schedulerで判定。DB欠損を自動新規作成する意味ではない |
| SCH-26 | 再起動時にPublished Stateが期限切れ | DataをMaskし、取得条件を再評価 |
| SCH-27 | Tx-A成功後、Tx-P失敗 | Provider取得成功と公開失敗を区別し、不要な即時再取得を防止 |

### E. 複合障害

| ID | テスト条件 | 期待結果 |
|---|---|---|
| SCH-28 | HTTP TimeoutとSQLite保存失敗が連続 | 保存できていないBackoffを信用せず、安全側に取得を保留 |
| SCH-29 | Quota不足中にBackend再起動 | SQLite履歴からQuota解除見込み時刻を再計算 |
| SCH-30 | SQLite復旧直後に複数Stateが取得対象 | State単位の重複を防ぎ、各取得制限を尊重 |
| SCH-31 | Tx-P失敗後にBackend再起動 | メモリ上の未公開データは失われても、通常Schedulerで再開 |
| SCH-32 | TTL切れと外部API障害が同時発生 | 期限切れDataを公開せず、Metadataを保持 |
| SCH-33 | 1つのStateの取得・Validation失敗 | 他のStateの正常な取得・公開を妨げない |

### Pending Publication関連の追加検証

次の内容を既存テストIDの詳細条件として追加してください。

**SCH-07**
- Tx-Pの失敗確定時は旧Snapshotを維持する。
- Commit結果不明は12.10の照合条件で判定し、Commit成功後に例外が通知されても重複保存・二重公開しない。判定不能ではFail Closedとする。
- SCH-11の不正最新からのFallback、SCH-12のState異常の非波及は12.10の読出し・隔離条件で具体化する。正常最新の期限切れだけではFallbackしない。

**SCH-27**
- Tx-A成功・Tx-P失敗時にPendingを最大1件保持する。
- 外部APIを即時再取得しない。
- SQLite復旧後、有効なPendingをTx-Pで公開できる。
- TTL切れ、Validation不正、JST日付変更、より新しいSnapshot存在時はPendingを破棄する。

**SCH-30**
- SQLite復旧後のPending再公開処理と通常Schedulerが競合しない。
- 同一Stateの新規取得とPending再公開を直列化する。

**SCH-31**
- Process再起動でPendingが消失する。
- 再起動後は保存済みnextAttemptAt・Backoff・Quotaを尊重し、通常Schedulerで再開する。


Vitest Fake Timer、HTTP Mock（Timeout / 429 / 500 / Validation）、SQLite統合Commit / Rollback、固定Quota履歴の境界値、Startup / Recovery再起動相当テスト、Pi実機Process Crash・systemd復旧・72時間試験を予定する。

<a id="pr-c-c1-scheduler"></a>

### 23.9 PR-C / C-1：Scheduler・Acquisition Coordinator設計

C-1の責務分離・論理Interfaceは設計確定とする。実装・受入検証は未実施であり、PR-C全体の実装完了を意味しない。23.2〜23.8の取得周期・Backoff・Quota・Transaction・Recovery契約は維持する。

#### 責務と公開Interface

| 対象 | 責務 |
|---|---|
| State Scheduler | State単位のsetTimeout、Timer予約・取消し・再予約、inFlightによる重複防止、再判定要求の集約、Lifecycle管理、Shutdown時の新規Task禁止・実行中Task終了待機 |
| Acquisition Coordinator | runOnce()による1回の取得判定サイクル、保存済みState・Control State・実際の現在時刻の再評価、取得周期・Backoff・Provider制約・Quotaの確認、必要な取得処理の調整、次回判定時刻または停止方針の返却。Acquisition Control・Quota Guard・後続公開処理へ委譲する |

SchedulerはHTTP結果、Backoff計算、Quota履歴、SQLite Transactionの詳細を解釈しない。runOnce()はHTTPを必ず1回実行するメソッドではなく、送信しない場合を含む取得判定サイクルである。5 Stateの論理的独立性を維持する。

```typescript
type RunOnceResult =
  | {
      kind: "scheduled";
      recheckAt: string;
    }
  | {
      kind: "suspended";
      scope: "state" | "global";
      reason: "database_unavailable" | "storage_unresolved";
    }
  | {
      kind: "blocked";
      scope: "state" | "global";
      reason:
        | "invalid_recheck_at"
        | "integrity_error"
        | "schema_incompatible"
        | "unexpected_error";
    };

interface AcquisitionCoordinator {
  runOnce(stateKey: StateKey): Promise<RunOnceResult>;
}

interface StateScheduler {
  start(): void;
  requestRecheck(stateKey: StateKey): void;
  stop(): Promise<void>;
}
```

StateKeyは既存の型を使う。型名・具体的なエラー表現は実装時に既存コードと整合させられるが、結果の意味論・責務境界は変更しない。

#### 判定結果と障害範囲

| 結果 | 意味 | Schedulerの動作 |
|---|---|---|
| scheduled | 通常Schedulerを継続可能 | recheckAtを予約時に検証し、Timerを予約（1回の待機は最長60秒。過去・現在のrecheckAtは60秒後に再評価。下記「recheckAt・Timer・時計変更」） |
| suspended / state | State単位の一時保留 | 該当Stateの通常Timerを停止 |
| suspended / global | 共有基盤の一時障害 | 全Stateの通常Timerを停止 |
| blocked / state | State固有の安全性・契約違反 | 該当Stateを停止 |
| blocked / global | 共通基盤の安全性を確認できない | 全Stateを停止 |

scheduledはHTTP成功を意味せず、取得周期未到達、Quota不足、HTTP失敗後のBackoffも含む。suspendedはRecovery等による安全な再開の可能性がある状態、blockedは安全確認なしに自動再開しない状態である。単なるTimer停止と既存Database Healthの分類を同一視せず、障害原因・scope・Transaction状態に従う。

scopeとreasonの組み合わせは任意ではない。共有SQLite Connection利用不能はglobal / database_unavailable、DB全体のSchema非互換はglobal / schema_incompatibleとする。storage_unresolvedは既存照合契約で対象Stateだけの未解決と確認できる場合にstate、ConnectionのTransaction状態も未解決ならglobalとする。integrity_errorはState固有と確認できる場合だけstateとし、DB全体の破損等はglobalで停止する。形式が不正なrecheckAtは原則state / invalid_recheck_atとして扱う（過去・現在の有効な日時は保留しない。下記「recheckAt・Timer・時計変更」）。予期しない例外の影響範囲を特定できない場合はglobal / unexpected_error相当で安全側に保留し、State固有と推測して継続しない。

想定済みHTTP失敗・Quota不足はCoordinatorが分類して返す。SchedulerはrunOnce()のRejectも捕捉し、inFlightを必ず解除する。即時Retryせず、影響範囲不明なら通常Scheduler全体を保留する。Commit結果不明は既存の照合・Fail Closedに従い、安全性が確認できるまで再実行しない。

global停止時はTimer取消しに加え、実行中の別Stateも新たなProvider送信へ進まない共通停止ゲートを必要とする。停止理由別のTx-A可否は[23.10](#pr-c-c2-acquisition-control)で定め、Provider送信開始との競合を防ぐ具体Permit方式・InterfaceはC-3で検討する。Boolean確認だけで競合防止済みとは扱わない。既に送信したHTTPの取消しやQuota消費取消しを意味しない。

#### recheckAt・Timer・時計変更

recheckAtはSchedulerの次回判定時刻であり、永続Control StateのnextAttemptAt（HTTP開始可能な最早時刻）とは別である。UTCを明示したRFC3339形式の実在する日時として厳密に検証する。Timer予約判断時点の実際の現在時刻と比べた扱いは次のとおりとする（Issue #108で、過去・現在の扱いを「保留」から「60秒後の再評価」へ変更した。実装済み：#126。Piでの確認は#13）。

| recheckAt | Schedulerの動作 |
|---|---|
| 形式が不正（不正文字列・実在しない日時等） | 契約違反として予約せず、原則該当Stateのみblocked相当（state / invalid_recheck_at）で保留し、調査可能なログを残す（従来どおり） |
| 有効な日時で、過去・現在 | 保留しない。警告ログを残し、**60秒後**に再評価（runOnce()）を予約する。即時Retryではない |
| 有効な日時で、未来 | 待機時間（recheckAt − 現在）でTimerを予約する。ただし1回の待機は**最長60秒**とし、それより長い待機は分割する |

- 過去・現在の有効なrecheckAtは、Coordinatorが返した後、Schedulerが検証するまでの間に時計が進んだ場合に生じうる（Coordinatorは現在＋1秒以上に切り上げて返す。18.7）。従来はこれを契約違反として保留したが、保留したStateは再起動まで再開できず（再開契約はPR-E）、時計の補正だけで取得が止まり続けるため、保留しない。
- **トレードオフ**：Coordinatorの不具合で過去・現在のrecheckAtが返る場合も、保留（永久停止）ではなく、警告ログを残して60秒ごとに再評価する方式になる。契約違反の検出は保留ではなく警告ログに頼る。60秒の間隔により、State単位の再評価は1分に1回までに限られ、短時間の連続実行・無限Loopにならない。取得の可否はCoordinatorが毎回、取得制約に従って判断する。
- 警告ログはState Keyと理由だけを含め、recheckAtの値は出さない。同じStateで過去・現在のrecheckAtが続く間は、最初の1回だけ警告し、未来のrecheckAtを受け付けたら解除する（同じ異常の繰り返しでログを増やさない）。イベント名等の具体形は実装PRで決める。
- 60秒の対象は**通常待機中のState**（Schedulerが動作中で、Shutdown中でなく、suspended・blockedで保留されておらず、inFlightでもなく、通常Timerで次回判定を待っているState）に限る。suspended・blockedのStateは通常Timerを持たず、再開は既存のRecovery契約（PR-E）に従う。inFlight中のTaskは終了後に次回判定を予約し、Taskの完了時刻は保証しない。60秒はTimer待機の分割上限であり、取得成功・データ更新完了の期限ではない。
- 60秒は、取得抑止中の再評価間隔（Quota・送信Gate・Request未終了時の60秒）と、[Architecture 11.3](architecture.md#113-recovery-escalationと初期目標)の1分目標にそろえたコードの固定値とし、Configにしない。
- Schedulerは独自に時刻を加算してrecheckAtを補正しない。60秒は「次に判断し直すまでの間隔」であり、nextAttemptAt・Backoff・Quotaの待機を短縮しない。
- StateごとのTimerは最大1個とし、inFlightでTask重複を防ぐ。発火時にはCoordinatorが保存状態と実際の現在時刻を再評価し、Timer予定時刻を現在時刻の代用にしない。
- Task終了後にinFlightを解除し、scheduledなら検証した次回判定を予約する。suspended・blockedでは通常Timerを予約しない。
- requestRecheck()は既存Timerの前倒し判定を要求できるが、取得制約を迂回する要求ではない。inFlight中は要求を集約して重複Taskを起動せず、終了後の判定に反映する。suspended・blockedの安全確認やRecovery再開契約を迂回しない。
- 取消し・再予約前の古いCallbackは世代識別子等で無効化する。60秒を超える待機は分割して途中で再評価する。これは取得制約の無視やHTTP送信許可を意味しない。途中の再評価では、取得条件を満たさなければCoordinatorはscheduledを返すだけで、Provider送信・Control State / Published Stateの書込み・失敗回数の変更を行わない（SQLiteの読取りとValidationだけ）。
- 時計が進んだ場合、通常待機中のStateは**最長約60秒で**現在時刻による取得条件の再評価を受ける（Issue #108）。即時の前倒しは保証しない。再評価で取得周期・Backoff・Quota・送信Gateを維持し、取得の完了時刻は保証しない。
- 時計が戻りnextAttemptAt未到達なら取得せず、Quota履歴を消去しない。現在時刻に基づき次回判定を予約する。MVPでは時計変更専用の監視機構を追加しない。この方針はSchedulerの時計変更イベント発行・専用再スケジュール機構に適用する。60秒ごとの再評価は時計の変化を検知するものではなく、時計の状態にかかわらず一定間隔で判断し直すものであり、この方針に反しない。Quota Guardの送信安全性確認用時計監視は23.11の別責務であり、Scheduler全体の再設計とはしない。
- 再評価時のSQLite読取りエラーは、既存どおりsuspended / blockedとして扱う（再開はPR-E）。60秒ごとの再評価で読取りの回数は増えるが、扱いは変えない。

#### Shutdown・Lifecycle

既存PR-AのinstallShutdown()とFastify Lifecycleを継続利用し、Scheduler専用SIGTERM / SIGINT Handlerは追加しない。Shutdown開始後は新規Task・新規HTTP送信とTimer再予約を禁止する。開始前から進行中のTaskの正常既存Control Rowに対する通常UPDATEのみ、23.10の全条件を満たせば既存Lifecycle内の終了処理として許可可能である。Shutdown中の初回Authorization発行・再発行と初回INSERTは禁止し、正常既存RowのUPDATE許可条件は[23.10](#pr-c-c2-acquisition-control)に従う。stop()は冪等で、新規Task禁止、Timer取消し、実行中Taskの終了待機を担う。Task終了前に通常のSQLite Closeを行わず、Close所有権はBackendStoreと既存Lifecycleに従う。

既存Shutdown全体の10秒制限を維持し、Scheduler専用に追加の10秒待機枠やTask全体Timeoutを設けない。期限内にTaskが完了しなければ正常終了を断念し、既存の異常終了経路へ移る。HTTP Timeout 10秒は個々のHTTPの制限であり、Shutdown全体制限やTask全体の停止保証とは別である。

better-sqlite3の同期処理はEvent Loopとアプリ内Timerをブロックし得る。既存Shutdown制限はJSが終了要求を処理した時点からであり、同期処理を強制中断する保証ではない。[12.5](#125-lifecycleの技術的制約と後続工程)と[Architecture 16.8](architecture.md#168-sqlite初期化とbackend-lifecycle)を維持し、OS / systemdの停止制御・実機検証はIssue #12・#13へ引き継ぐ。

#### 既存契約と未確定事項

成功時のnextAttemptAt＝取得開始＋周期、失敗時の指数Backoff、Quota抑止時のControl State維持を変更しない。Tomorrow.ioの送信前Tx-Q Commit・Provider同時最大1件・Quota履歴不正時Fail Closedを維持する。Tx-Q → HTTP / Validation → Tx-A → Tx-P → Tx-Cの順序、HTTP Timeout 10秒・Task全体Timeoutなしも変更しない。

| 工程 | 設計状況・未確定／実装対象 |
|---|---|
| C-2 | Acquisition Control Repository・Tx-A・Backoffの設計とレビュー指摘3点の方針は23.10に確定。実装・受入検証は未着手 |
| C-3 | Quota Guardの具体Interface・Tx-Q実装、Provider送信とGlobal停止の競合を防ぐPermit方式。停止理由別Tx-A可否は23.10を参照 |
| PR-D | Pending Publication、Tx-Cとの連携、Commit結果不明時の照合・復旧の本格化（正常系のTx-A→Tx-P保存・公開はC-Impl-5C。[PR-C完成方針](#pr-c-completion-mvp)） |
| PR-E | 継続DB Recovery、安全確認後のScheduler再開Interface |
| Issue #12 / #13 | systemdの具体停止猶予・OS停止制御・実機検証 |

#### C-1受入条件とSCHとの対応

C1-01〜C1-29は設計上の受入条件であり、実装・テストは未実施。SCH-01〜SCH-33は23.8の既存観点を維持する。以下の対応は同じ契約の具体化・関連範囲を示し、C1とSCHを重複した独立テスト実装義務として数えない。C1のScheduler単体観点と、C-2 / C-3・PR-D / PR-Eの結合観点を区別し、後続機構を今回検証済みとしない。

| ID | 条件・期待結果 | 既存SCHとの対応・補足 |
|---|---|---|
| C1-01 | Startupで通常判定を使用し、保存済みnextAttemptAt・Control Stateを尊重。強制取得しない | SCH-23〜26 |
| C1-02 | 5 Stateを独立に判定し、正常StateのTimerを維持 | SCH-12・33 |
| C1-03 | 予約・再予約・取消しを通じてStateごとの有効Timerは最大1個 | SCH-20・21の具体化 |
| C1-04 | 遅延Timerは予定時刻でなく実際の現在時刻・保存状態を再評価 | SCH-20 |
| C1-05 | Taskが周期を超えてもState単位inFlightで重複起動しない | SCH-05・21 |
| C1-06 | inFlight中のrequestRecheckを集約し、重複Taskなしで終了後の判定に反映 | SCH-21 |
| C1-07 | Task終了時にinFlightを解除し、結果に従って次回予約または停止 | SCH-22 |
| C1-08 | scheduledをHTTP成功と誤認せず、周期・Backoff・Quota待機を維持 | SCH-02・03・14・15・19・23 |
| C1-09 | suspended / stateでは対象Timerのみ停止し、安全確認前に要求で再開しない | SCH-07・12の局所化 |
| C1-10 | SQLite利用不能・Schema非互換では通常Scheduler全体を停止・保留 | SCH-09・13。再開はPR-E |
| C1-11 | Shutdown開始後は新規Task・HTTP送信・Timer再予約を禁止し、予約を取り消す | Lifecycle追加観点。SCH-21・22に関連 |
| C1-12 | stop()は実行中Taskの終了を待ち、新規Taskを起動しない。既存TaskのTx-Aは23.10の停止理由・DB正常・終了待機内の条件で判定 | SCH-05に関連するLifecycle追加観点 |
| C1-13 | stop()を二重に要求しても停止・待機が冪等で不正な再予約を起こさない | Lifecycle追加観点 |
| C1-14 | Task終了待機後に既存所有権でDB Close。通常経路で早期Closeしない | 12.5・Architecture 16.8の追加具体化 |
| C1-15 | Task未終了でShutdown全体10秒を超えたら既存異常終了経路。追加10秒枠なし | 既存Shutdown契約。同期処理制約・実機確認は別 |
| C1-16 | HTTP Timeout 10秒とTask全体Timeoutなしを区別し、長時間Taskも重複しない | SCH-01・05 |
| C1-17 | installShutdown()・Fastify Lifecycleを利用し、専用Signal Handlerを増設しない | Architecture 16.8の追加具体化 |
| C1-18 | suspended / blockedで通常Timerを作らず、Recoveryの安全な再開を迂回しない | SCH-09・10・30。再開InterfaceはPR-E |
| C1-19 | 過去・現在の有効なrecheckAtで該当Stateを保留せず、警告ログ（連続中は最初の1回だけ。値は出さない）を残して60秒後に再評価する。時刻加算救済・即時Retryなし（Issue #108で変更。従来は拒否して保留） | SCH-20・22の具体化 |
| C1-20 | 不正な時刻文字列を厳密検証で拒否し、ログを残してTimerを作らない | SCH-22に関連するInterface追加観点 |
| C1-21 | 不正recheckAt等のState固有異常で他Stateの正常取得・Timerを止めない | SCH-12・33 |
| C1-22 | 共有DB障害時は全Stateを保留し、安全確認まで再実行しない | SCH-07・09・13・28 |
| C1-23 | 時計進行後、通常待機中のState（suspended・blocked・inFlightを除く）は最長約60秒で現在時刻と取得制約を再評価する。即時前倒しは仮定しない（Issue #108） | SCH-20・23、QuotaはSCH-14〜19 |
| C1-24 | 時計巻戻り後もnextAttemptAt・Backoff・Quota履歴を尊重し、消去・強制取得なし | SCH-23・29の時計変更時具体化 |
| C1-25 | runOnce Rejectを捕捉し、inFlightを必ず解除 | SCH-22 |
| C1-26 | 想定外例外で即時Retryせず、範囲不明なら全体保留 | SCH-22・28 |
| C1-27 | 取消し・再予約後の古いTimer Callbackを無効化 | SCH-20・21の具体化 |
| C1-28 | 1回の待機を最長60秒に分割し、途中で状態・時刻を再評価する。途中の再評価で取得条件を満たさなければ、Provider送信・DB書込み・失敗回数の変更をしない（Issue #108で上限を変更） | SCH-03・15・20に関連 |
| C1-29 | global停止後、実行中の別Stateも新たなProvider送信へ進まない | SCH-09・13・16・17。Tx-A可否は23.10、送信PermitはC-3 |

SCH-04・06〜08・11・17・18・24〜32等のValidation・Transaction・復元・Pending・Quotaの詳細は既存正本と後続工程で検証し、Schedulerへ責務を移さない。C1の対応表はSCHの観点を削除・置換せず、C1の受入条件確定をテスト成功とは扱わない。


<a id="pr-c-c2-acquisition-control"></a>

### 23.10 PR-C / C-2：Acquisition Control Repository・Tx-A・Backoff設計

C-2の以下の設計方針は確定、実装・受入検証は未着手とする。Shutdown中の初回INSERT禁止、新規Stateの判断条件、Commit照合の確定条件を含めて本節を正本とする。C-1のScheduler / Coordinator分離、PR-Bの保存・Read Evidence・Commit照合、BackendStoreの単一Connection所有権を変更しない。

#### 保存構造・責務・論理Interface

既存12.6のacquisition_control（state_key主キー、control_json NOT NULL）と12.7のIndex方針を維持する。物理カラム・専用Versionカラム・新規永続Tableを追加せず、JSONの論理構造は次の2項目とする。

```typescript
type AcquisitionControlState = {
  consecutiveFailures: number;
  nextAttemptAt: string;
};

interface AcquisitionControlRepository {
  read(stateKey: StateKey): ControlReadResult;
  saveConditionally(request: ControlSaveRequest): ControlSaveResult;
}

type ControlSaveRequest =
  | {
      mode: "update";
      stateKey: StateKey;
      evidence: ControlReadEvidence;
      nextState: AcquisitionControlState;
    }
  | {
      mode: "initialize";
      stateKey: StateKey;
      evidence: ControlReadEvidence;
      authorization: InitialControlSaveAuthorization;
      nextState: AcquisitionControlState;
    };
```

StateKeyは既存型を使う。上記は論理Interfaceであり、型名・結果の具体表現・照合操作の公開名は実装時に既存コードと整合させる。ControlReadEvidenceとInitialControlSaveAuthorizationは不透明な型であり、Applicationから内部記録を参照・偽造できない。保存・照合結果の意味論を統合・省略しない。

RepositoryはState Key Allowlist、JSON Parse → Schema → Semantic Validation、保存値の整合性を検証する。consecutiveFailuresの非負整数性、nextAttemptAtの有効なUTC日時等を確認し、既存UTC / ISO 8601・RFC3339契約に従う。nextAttemptAtは保存済み取得制約であり、Read時に過去というだけでは不正ではない。C-1の「予約時点より未来」というrecheckAt条件を流用しない。

Coordinator / Applicationが取得試行の識別・直列化、HTTP結果の分類、Backoff計算、新規性・待機完了の判定、初回保存許可管理を担当する。RepositoryはHTTP・Backoff計算を実行せず、HTTP・候補Validation・Backoff計算・保存予定JSONの確定をTransaction外で行う。Tx-A内では保存前Rowの再照合とAtomic保存を担う。

| Read結果の意味 | 返す情報・証跡 |
|---|---|
| 正常Row | 検証済みControl Stateと有効なControlReadEvidence |
| 欠損Row | Row不存在を示すControlReadEvidence。欠損だけでは新規Stateと判定しない |
| 不正Row | 不正の理由。通常保存用Evidence・初回Authorizationを発行しない |
| DB障害 | 既存分類に従う障害。正常・欠損・不正Rowと混同せずEvidenceなし |
| 同一Stateの未解決Tx-A | 通常Read・Evidence発行を保留。保存結果を確定できるまで正常Row等として返さない |

#### ControlReadEvidenceとAtomic保存

Read時のRow存在有無と、存在する場合の保存済みcontrol_jsonの正確な文字列を内部レジストリへ記録する。Evidenceは同一Process・同一Repository・同一Connection世代・同一Stateだけで有効とする。時間経過だけでは失効しないが、対象取得試行の終了、Connection再生成、Process再起動で失効する。初回Authorizationとの対応を含め、取得試行との関係を内部で管理する。別Repositoryへの流用は許可しない。これはCacheの同一Connection上の別インスタンス利用契約とは異なるControl固有の制約であり、PR-Bの契約は変更しない。

候補の事前検証・保存予定JSON確定・Evidenceと必要なAuthorizationの検証を経て、保存試行開始時（BEGINを試みる前）にEvidenceを消費する。初回はAuthorizationもともに消費する。試行開始後はBEGIN失敗・Rollback・成功・unchanged・unknownのいずれでも再利用しない。入力の事前拒否と保存試行開始は区別し、未開始なら消費せず、別途の失効条件は常に適用する。

同一Stateの取得・保存を直列化する。Tx-AはBEGIN IMMEDIATEで開始し、保存前Rowを再ReadしてEvidenceのRow有無・正確なJSONと一致した場合だけINSERTまたはUPDATEする。既存の共有Connection排他と未解決Transaction保護に従い、Repositoryが新Connectionを所有・Closeする設計にしない。

MVPは単一Writerと管理されたDBアクセスを前提とする。Row一致だけでは外部Processの直接変更や、同じJSONへ戻るABAを完全検出できない。専用Revision・操作ID・永続Tableを追加して解決済みとせず、EvidenceをDomainの鮮度や外部取得順序の証明として扱わない。

#### 初回保存Authorization

InitialControlSaveAuthorizationはApplication層の初回保存許可管理責務が発行する。独立Processや新規永続Tableは追加しない。初回保存にはRow不存在の有効Evidenceと、同一State・同一取得試行に紐づく有効Authorizationの両方を要求する。HTTP送信の許可とは別であり、Authorizationを根拠にHTTPを送信しない。

HTTP結果確定後、Tx-A直前に以下すべてを満たす場合に発行する。

- State KeyがAllowlistに存在し、下記の永続情報・State構成の確認によって真の新規Stateと判断できる、または新規性不明を含む既存State相当の保守的待機完了を確認できる。
- HTTP結果が取得制御上の成功・失敗に分類済みで、保存予定Control Stateが正常。
- 保存直前の再ReadでRow不存在を確認し、そのEvidenceを使用する。
- DB・Connectionが正常、同一Stateに未解決Tx-Aがなく、停止ゲートが当該Tx-Aを禁止していない。
- Shutdownが開始していない。開始後は新規発行・再発行しない。

AuthorizationはEvidence、State、Connection世代、取得試行へ拘束し、Evidenceとともに保存試行時に消費する。試行終了、Global停止による新規Tx-A禁止、Shutdown開始、Connection変更、Process再起動で失効する。Shutdown開始時点の既発行Authorizationも失効させ、その後の新規発行・再発行を禁止するため、Shutdown中の初回INSERTは実行しない。偽造・別試行や別Stateへの流用・消費済み再利用を拒否する。

initializeはINSERTのみで、既存RowをUPSERTで上書きしない。保存直前Read後にRowが出現した場合もTx-A内照合・INSERT競合で保存拒否とする。updateは既存の正常RowとEvidence一致を必要とし、欠損Rowを自動作成したり不正Rowを上書きしたりしない。

#### 既存Stateの欠損・不正と保守的待機

新規性の判定はApplication / Coordinatorが既存の永続情報とState構成を確認して行い、RepositoryはRowの存在・不存在・不正と保存を担当する。Control Row不存在だけで真の新規Stateと判定せず、少なくとも以下すべてを確認して初回取得と判断できる場合だけ新規Stateとして扱う。

- State KeyがAllowlistに存在する。
- 対象StateのControl Rowが存在しない。
- Published State / Snapshot / Generation Counter等の既存永続情報に、過去の取得・保存を示す記録がない。
- 初期化・Migration・Recoveryの途中ではない。
- DB・Schema・Connectionが正常である。
- 新規性判断に必要な情報が欠落・不正・読取不能ではない。正常に確認したRow不存在と、判定材料を確認できないことを区別する。

これらのRowがないことだけでは、過去のデータ消失がないと厳密には証明できない。既存情報から新規性を確実に判断できない場合は即時取得を許可せず、既存StateのControl Row欠損と同じ保守的待機へ進む。専用Table・VersionカラムやSnapshot / CounterのSchema変更で証明を補わない。DB・Connectionの安全性が確認できない場合は、待機だけで停止条件を解除せず、既存Global停止・Fail Closedを優先する。

既存Stateの欠損・不正、およびControl Row欠損で新規性を確定できない場合はmin(acquisitionPeriod, 5分)の保守的待機をメモリ管理する。現行5 Stateでは5分であり、待機中はHTTP送信・Control Rowの自動修復を行わない。待機時間は単調増加時計で測り、Process再起動後は保存状態を再Readして、必要なら待機を最初から開始する。待機完了はRowの正常性やQuotaの成立を保証しない。

待機終了後は再Readする。正常Rowなら保存済み取得制約を尊重し、欠損継続なら他の取得条件と初回Authorization発行条件を満たした後の初回保存経路へ進める。これは新規性の証明ではなく、既存State相当の保守的待機を経た経路である。不正継続なら対象Stateだけを保留し、自動削除・上書き・通常保存用Evidence発行・初回Authorization発行をしない。不正Rowの修復はPR-Eへ引き継ぐ。Quota履歴の不正・未確認は5分経過で解除しない。

#### Tx-Aの保存・Commit照合

1. HTTP結果・Validationを確定する。
2. 成功・失敗に応じてControl Stateを計算する。
3. 候補を検証し、保存予定JSONを一度確定する。
4. Evidence・必要なAuthorizationと失効・停止条件を検証する。
5. 保存試行を開始し、トークンを消費してBEGIN IMMEDIATEを試みる。
6. 保存前Rowを再Readし、Evidenceと再照合する。
7. initializeならINSERT、updateならUPDATEする。
8. Commitする。
9. 保存結果を分類する。

| 保存結果 | 意味・制約 |
|---|---|
| saved | Commit成功を直接確認できる、またはTransaction解決済み・対象Stateへの競合書込み排除・保存前後の区別可能性と一貫した照合により、今回の保存の反映を一意に確定できる |
| unchanged | 既存Rowと保存予定値が同一で、Evidence・保存条件を確認し、安全に書込み省略できる。証跡は消費する |
| not_saved | 保存前の拒否、今回の未Commit TransactionのRollback成功等により、今回の保存が反映されていないと確定できる。外部HTTP失敗と区別する |
| unknown | Transaction未解決、照合不能、競合書込み排除不能、保存前後の区別不能など、今回の保存結果を一意に確定できない。再保存・後続公開へ進まない |

初回INSERTの未実行をunchangedとしない。Commit例外だけで失敗確定とはせず、Transaction状態確認 → 必要なRollback試行 → 解決確認 → 保存前Row・確定済み保存予定JSON・保存後RowのRead-only照合を行う。Transaction未解決のConnectionで新しいTransactionを開始しない。保存予定JSONを照合のために再生成せず、無条件の再INSERT・再UPDATEもしない。Rollback操作が返っただけで未保存とせず、今回の保存が反映されていないと確定できることを要求する。

保存後RowのJSONと予定値が一致しても、同じJSONへの別書込みやABAがあり得るため、今回のTx-AがCommitされた証明にはならない。Transaction解決済み・対象Stateへの競合書込み排除・保存前後の区別可能性・照合結果の一貫性を満たして一意に判定できる場合だけ、照合によるsaved / not_savedを確定する。外部Writerや再起動をまたぐ操作識別には限界があり、今回の結果を一意に示せない場合はunknownを維持する。

unknownでは同一Stateの後続Tx-A、通常Read・Evidence発行を保留し、Tx-Pへ進まない。無条件再保存・HTTP即時再送を行わず、保持したAttemptの保存前後情報でRead-only照合する。結果確定後の再評価も保存済みControl Stateを尊重し、新たな保存には有効な証跡・必要な許可を要求する。Transaction状態未解決なら共有Connection全体を保護する。正常Connection上のState単位保留を正常な他Stateへ無条件に波及させない。既存L1〜L4と原因・scopeに従い、Layer番号だけで全体障害へ昇格させない。

PR-BのTx-P / Tx-C・Read Evidence・照合成功条件は変更しない。Tx-Aの照合は保存再実行を伴わず、再起動や外部Writerをまたぐ完全な操作識別を保証しない。Tx-A成功後の公開連携は正常系をC-Impl-5C、Pending・Tx-C連携・Commit結果不明時の本格的な照合・復旧はPR-D、継続RecoveryはPR-Eが担当する。

#### nextAttemptAt・Backoff

23.3の計算契約を維持する。成功時はHTTP取得開始＋周期、失敗時は失敗処理完了＋指数Backoff（1、2、4、5分、以後5分上限。Issue #113で30分上限から変更）、Jitterなし。HTTP 429は通常Backoffと有効Retry-Afterの遅い方とし、Backoff上限を超えても尊重する。不正・欠損Retry-Afterは通常Backoffに従う。

Quotaによる送信抑止ではControl Stateを更新しない。Tx-A成功後にTx-Pが失敗しても取得成功記録を維持し、Provider失敗として加算しない。Tx-A保存失敗を理由にHTTPを即時再送しない。Coordinatorが判定・計算し、SchedulerはrecheckAtによる次回判定予約だけを担う。

#### Global停止ゲート・Shutdown

| 停止理由・状況 | 新規取得・Provider送信 | Tx-Aの扱い |
|---|---|---|
| Shutdown開始 | 新規取得試行・HTTP送信は禁止 | Authorizationは既発行分も失効し、新規発行・再発行・初回INSERTは禁止。正常な既存Control Rowの通常UPDATEだけ、下記の全条件成立時に終了処理として許可可能 |
| DB利用不能・Transaction未解決・Schema非互換・共有DB整合性不明 | Global停止後の新規送信禁止 | 新規Tx-A禁止。未解決Transactionは既存の安全側処理に従う |
| State固有の不正Control Row | 対象Stateを保留、正常な他Stateは継続可能 | 対象Stateの保存禁止・自動修復なし |

停止ゲートは停止理由を区別してTx-A実行可否を制御する。Shutdown中の通常UPDATEは以下すべてを満たす場合に限り許可可能とする。

- Shutdown前から開始済みの取得試行である。
- DB・Connection・Transaction状態が正常である。
- 有効なRead Evidenceが存在する。
- Global停止理由にDB安全性の問題がない。
- PR-Aの既存Shutdown終了待機時間内である。
- 保存が既存Lifecycleの終了処理として実行される。

Shutdownで新規取得を禁止することと、開始済みTaskの正常既存RowへのUPDATEを許可可能なことを混同しない。C-1のstop()・Task終了待機・DB Close順序・Shutdown全体10秒の内側で扱い、追加猶予やTask全体Timeoutを設けない。中止した初回INSERTの未保存HTTP結果を理由に即時再送せず、再起動後はState分類・必要な5分待機・Quota等の取得条件を再評価する。

Global停止確定後は新たなProvider送信を開始しない。送信開始との競合を防ぐ具体Permit方式・InterfaceはC-3へ残し、単純なBoolean確認で競合防止が完成したとはしない。Tx-Q Commit後に送信を中止しても、Quota履歴を取り消さない。PR-Bの共有Connection CoordinationはDB利用保護であり、それだけでProvider送信Permitが実装済みとは扱わない。

#### C-2受入条件と既存観点の対応

以下は設計上の受入条件であり、実装・テストは未実施。既存SCH・C1の具体化・結合観点を含み、ID数を独立テスト関数の数や重複実装義務として扱わない。PR-Bの既存回帰も維持する。

| ID | 条件・期待結果 | 関連する既存観点 |
|---|---|---|
| C2-01 | 正常RowをParse・Schema・Semantic検証し、過去の正常nextAttemptAtをrecheckAt違反と誤認しない | SCH-23、C1-01・19 |
| C2-02 | Allowlist・Control不存在・Published State / Snapshot / Counter等に過去記録なし・初期化等の途中でない・DB正常・判断情報の正常性をApplicationが確認。Row不存在だけで新規性を証明したとせず、確定できなければ欠損相当の待機 | SCH-24・25、C1-01 |
| C2-03 | 偽造Evidenceを拒否しDBを変更しない | PR-B証跡観点のControl固有具体化 |
| C2-04 | 別Process・Repository・Connection世代・StateへのEvidence流用を拒否 | PR-B証跡観点。Controlは同一Repository限定 |
| C2-05 | Evidenceは時間経過だけで失効しないが、試行終了・Connection変更・再起動で失効 | SCH-23・29、取得試行との結合 |
| C2-06 | 保存試行開始時にEvidenceを消費し、BEGIN失敗・Rollback・unknown・unchanged後も再利用不可 | PR-B使い捨て観点 |
| C2-07 | 初回AuthorizationはHTTP分類後・Tx-A直前、確認できた新規性または保守的待機完了を含む全発行条件が成立し、Shutdown未開始の場合だけ発行 | SCH-24・25、初回許可追加観点 |
| C2-08 | Authorizationの偽造・別State／試行／Evidence流用、消費済み再利用を拒否 | 初回許可追加観点 |
| C2-09 | 試行終了・Tx-A禁止Global停止・Shutdown開始・Connection変更・再起動でAuthorization失効。Shutdown中の新規発行・再発行・初回INSERTは禁止 | C1-11〜15・22。Shutdownの初回保存禁止を確認 |
| C2-10 | 初回保存は不存在Evidenceと対応Authorizationの両方必須。保存試行時に同時消費 | SCH-25 |
| C2-11 | 既存State欠損・不正と新規性不明の欠損で、単調増加時計による保守的待機。待機中送信・修復なし、再起動で必要なら待機再開始 | SCH-24、C1-01・24 |
| C2-12 | 待機後に再Read。正常Rowは保存制約尊重、欠損継続は他の取得条件とAuthorization条件成立時のみ初回保存経路、不正継続はState保留 | SCH-24・25 |
| C2-13 | 不正Row継続はState単位保留、Evidence・Authorizationなし、正常な他Stateは継続 | SCH-12・33、C1-21 |
| C2-14 | 初回INSERT前に他Row作成を検出・拒否し、UPSERTで上書きしない | Atomic保存競合観点 |
| C2-15 | updateでRead後のRow不一致・消失を検出し保存拒否 | Atomic保存競合観点 |
| C2-16 | BEGIN IMMEDIATE内のTx-A Atomicity・失敗時Rollback・旧値維持。HTTP・計算はTransaction外 | SCH-06・28 |
| C2-17 | 同一既存値の安全な書込み省略のみunchanged、初回INSERT未実行は該当しない | PR-B unchangedとの役割比較 |
| C2-18 | Commit直接成功、またはTransaction解決・競合排除・保存前後区別と一貫したRead-only照合で今回の反映を一意に確認した場合のみsaved。Rollback等で非反映確定時はnot_saved | SCH-06・28、Commit照合追加観点 |
| C2-19 | 予定JSONを再生成せず保存前／予定／保存後を使用。同じJSONへの別書込み・ABA・外部Writer・再起動の限界があり、JSON一致だけでは成功確定せず、一意に判定不能ならunknown | Commit照合追加観点 |
| C2-20 | unknown Stateの後続Tx-A・通常Read・Evidence発行・Tx-Pを保留し、Read-only照合のみ。無条件の再INSERT・再UPDATEなし | SCH-06・28、C1-09 |
| C2-21 | Transaction未解決Connectionで新Transactionを開始せず共有DB全体を保留。正常ConnectionのState固有保留は局所化 | SCH-09・13・33、C1-21・22 |
| C2-22 | 成功時の周期計算、失敗Backoff・上限・Jitterなし・429 Retry-Afterを維持 | SCH-01〜03・23、C1-08 |
| C2-23 | Quota抑止でControl更新なし、履歴不正は5分で解除せず、Tx-Q後送信中止でも履歴維持 | SCH-16〜19・29 |
| C2-24 | Tx-A失敗・unknownでTx-Pへ進まず即時HTTP再送なし。Tx-P失敗で取得成功・Backoffを改変しない | SCH-06・27・28 |
| C2-25 | Shutdown中は新規HTTP・初回Authorization発行／再発行・初回INSERT禁止。開始済み試行の正常既存Row UPDATEのみ、DB・Connection・Transaction正常、有効Evidence、DB安全性の停止なし、既存終了待機内・Lifecycle終了処理の全条件で許可可能。DB Close順序維持 | C1-11〜15・29 |
| C2-26 | Global停止後に新規Provider送信なし。停止理由別Tx-A禁止とPermit競合対策を区別 | C1-22・29、SCH-09・13・17。具体PermitはC-3 |

#### レビュー指摘の解消・後続工程

- Shutdown中の初回Authorization発行・再発行と初回INSERTは禁止として確定した。開始済みTaskの通常UPDATEだけを上記全条件のもとで許可可能とし、初回保存の要確認事項は解消した。
- 新規性はApplication / Coordinatorが既存永続情報・State構成から判断し、確定できない場合は欠損相当の保守的待機へ進む方針で確定した。既存Row不存在だけで過去データ非消失を厳密に証明できない限界を残し、専用Table・VersionカラムやSnapshot / Counter Schemaは追加・変更しない。
- C-3：Quota Guard・Tx-Qの具体Interfaceと、Provider送信開始に対する停止ゲートのPermit・競合対策。C-2で定めた停止理由別Tx-A可否を接続する。
- PR-D：Tx-Cとの連携、Pending・採用候補対応、Commit結果不明時の照合・復旧の本格化（正常系のTx-A確定後のTx-P保存・公開はC-Impl-5C）。PR-E：不正Control Row修復、継続Recovery、再起動時再評価、安全なScheduler再開。
- 単一Writer前提、外部Writer・ABA・再起動をまたぐ完全操作識別の限界を維持する。具体SQL・トークン管理・照合の実装検証は未実施であり、既存DDL・Schema Versionを変更しない。


<a id="pr-c-c3-quota-send-gate"></a>

### 23.11 PR-C / C-3：Quota履歴・Tx-Q・Provider Send Gate・Startup / Recovery

本節はC-3/01〜C-3/04の設計検討結果と、その後の詳細化・実装状況を区別して記録する。送信前の永続消費、送信権限の失効、Trust不明時のFail Closedを維持する。C-Impl-3はPR #44で設計確定後、[PR #45](https://github.com/rinYamano211/home-digital-signage/pull/45)でSchema v2・Migration・Quota Repository / Guard / Tx-Q・予約証拠を実装し、mainへ反映済み。C-Impl-4は[Step 1〜6](#pr-c-c-impl-4-send-gate-trust)の詳細設計確定であり、実装・テストは未実施。実運用DBへのMigration適用・実Provider統合・実機検証の完了を意味しない。時計関連の数値は実機前の暫定設定案として扱う。F-01は管理者確認による初回Provisioning、U-12はMVPのQuota運用方針として設計判断を確定した。F-02は固定安全余裕と送信直前の経過時間チェックを設計確定した。固定余裕・計測起点はC-Impl-3で実装済み、Gateの遅延判定・Cooldownと実機検証は未完了とする。F-03は管理停止とHTTP・Tx-A・Tx-P・Pending・停止完了の境界を設計確定し、実装・受入試験・実機検証は未完了とする。外部仕様の未確認事項は保証境界に残す。時計監視の責務・RTCとの境界・U-08の終端競合規則は下記の補足に従う。C-1 / C-2の既存契約を変更しない。

#### 採用状態・運用前提

| 区分 | 内容 |
|---|---|
| 設計方針 | Provider MetadataとQuota履歴の分離、送信前Tx-Q Commit、Process内Permit、停止理由の独立管理、Clock Trust / History Trust、安全確認前の送信禁止 |
| C-Impl-3実装・単体検証済み | PR #45をSquash Merge（`ce80959596e8ae9effebc37dc50ab0d589700603`）。Schema v2・2 Table・Index・明示管理Migration・Quota Repository / Guard / Tx-Q・予約証拠をmainへ反映。Linux CI 630件PASS・Skip 0。実運用DBへの適用・実機検証とは区別する |
| C-Impl-4詳細設計確定・未実装 | Provider Send Gate / Permit、停止競合・in-flight、Clock / History Trust、F-02遅延判定・Cooldown、T1〜T6。実装・受入試験・実機検証は未実施 |
| MVP正式運用設計値 | Tomorrow.ioは400回 / ローリング24時間、20回 / ローリング60分、1回 / ローリング1秒。利用アカウントの確認値500 / 25 / 3に余裕を持たせたBackend上限であり、正式契約値ではない |
| 実機前の暫定設定案 | 時計観測・同期確認の鮮度・安定観測、F-02の最大許容遅延1秒・各窓余裕2秒・超過後Provider待機5秒。実測保証・数学的安全保証ではない |
| 運用前提 | 単一Backend Process・管理されたWriterとAPIキー利用・管理Provisioning / Restore。外部消費や過去履歴を確認できなければFail Closed |
| 設計判断確定 | F-01：管理者確認による初回Provisioning。F-02：固定安全余裕と送信直前の経過時間チェック。F-03：管理停止時の保存・公開と厳格な停止完了。U-12：ローリング窓と400 / 20 / 1によるMVP運用方針。実装・実機検証・外部仕様の保証とは区別する |
| 未確定・未検証 | F-03の実装・受入試験・実機検証、F-02のGate遅延判定・Cooldown実装・数値妥当性・実機検証、時計関連の具体実装、外部仕様の未確認事項は後続へ維持する |

<a id="pr-c-c3-01-history"></a>

#### C-3/01：Quota履歴・Metadata

Tomorrow.ioのQuota消費履歴をSQLiteへ永続保存し、Provider Metadataとは分離する。Providerごとに連続したSequenceを管理し、Tx-QのTimestampをUTC epoch millisecondsで保存する。MVPでは履歴を自動削除・自動圧縮せず、Quota窓の外へ出た履歴も自動GCしない。

次の2 Table定義をC-Impl-3のSchema v2設計として採用する。既存12.6のVersion 1の4 Table定義は維持し、追加Index・Migration・検証の詳細は[C-Impl-3](#pr-c-c-impl-3-quota-persistence)に従う。設計確定後にPR #45で実装・単体検証を完了した。今回の更新は文書のみであり、実運用DBへのMigration適用・実機検証は行わない。

```sql
CREATE TABLE provider_quota_metadata (
    provider_key TEXT PRIMARY KEY,
    history_status TEXT NOT NULL
        CHECK(history_status IN ('ACTIVE', 'SUSPENDED')),
    initialized_at_ms INTEGER NOT NULL,
    last_sequence INTEGER NOT NULL DEFAULT 0
        CHECK(last_sequence >= 0)
);

CREATE TABLE provider_quota_consumptions (
    provider_key TEXT NOT NULL,
    sequence INTEGER NOT NULL CHECK(sequence > 0),
    reserved_at_ms INTEGER NOT NULL,
    PRIMARY KEY (provider_key, sequence),
    FOREIGN KEY (provider_key)
        REFERENCES provider_quota_metadata(provider_key)
);
```

検索IndexはC-Impl-3で下記の名前・定義を採用し、PR #45のSQLite単体テストでQuery PlanのIndex利用を確認した。長期運用・実機性能の実測は未実施である。

```sql
CREATE INDEX idx_provider_quota_reserved_at
ON provider_quota_consumptions (
    provider_key,
    reserved_at_ms
);
```

履歴の連続性、Metadataのlast_sequenceとの整合、Timestamp、Providerとの対応を検証する。Metadata欠損・履歴不正・時刻信頼性不明では送信しない。history_statusがACTIVEであることだけを安全性の証明にしない。

新規DBの空履歴はAPIキー未使用の証明ではない。APIキー変更には管理Provisioningが必要で、旧履歴を無条件に削除・初期化したり、新キーだから使用枠が確実に空いていると推測したりしない。F-01では以下の管理者確認による初回Provisioning方式を正式採用する。初期安全性が未確認ならFail Closedを維持する。APIキーやSecretそのものを文書・ログに記録しない。

F-01の前提として、本プロジェクトではTomorrow.io無料プランのアカウントとAPIキーを新規作成し、プロジェクト初期のWindows PowerShell検証で数回使用した後は使用していない（ユーザー確認）。16.2の認証・1分／5分間隔の将来予報・precipitationIntensity取得実績は維持する。

初回Provisioningでは取得済みのAPIキーを継続使用し、以下を成立条件とする。

1. 管理者が過去のAPI使用状況を確認する。
2. 信頼できる時刻と必要な安全余裕を踏まえ、過去の使用がQuota判定期間の外にあることを確認する。具体的な安全余裕の値は今回確定しない。
3. 同じAPIキーを使用する他のSenderが存在しないことを運用上の前提とする。
4. 上記を満たす場合に限り、明示的な管理Provisioningで空のQuota消費履歴から開始する。
5. 通常起動・再起動では既存履歴を初期化せず、初期化後の送信は既存Tx-Q・Quota Guard・Send Gateで管理する。

初回の管理者確認と通常運用時のHistory Trustは別である。空履歴・history_status=ACTIVEだけを安全性の証明にせず、Clock Trust / History Trustの独立評価、履歴欠損・不整合・DB障害・Commit unknown時の安全側停止、Tx-Q Commit成功前の送信禁止を維持する。管理外Restore・巻戻しを通常起動で自動修復せず、未記録の外部Sender消費の自動把握も保証しない。初回Provisioningだけのために証拠Table・専用Service・複雑な過去履歴復元機構を追加しない。

<a id="pr-c-c-impl-3-quota-persistence"></a>

#### C-Impl-3：Quota永続化 / Tx-Qの詳細設計（Step 1・Step 2確定）

PR #44で、C-Impl-2（PR #43）を前提に以下のStep 1・Step 2を設計確定した。F-01・F-02・F-03・U-12、C-1 / C-2、PR-Bの意味論を変更しない。その後PR #45で実装・単体検証を完了し、mainへ反映済み。検証範囲と未統合条件は[検証・引継ぎ](verification/c-impl-3-quota-persistence.md)を正本とする。実運用Migration・実Provider統合・実機検証は未完了であり、今回もMigrationを実行しない。

**Step 1：Schema / Migration（9項目）**

1. **Schema Version 2**：PRAGMA user_version=2を採用する。Version 1のpublished_state_snapshots・backend_cache・acquisition_control・state_generation_countersは列・制約・既存データを変更せず維持し、上記provider_quota_metadata・provider_quota_consumptionsの2 Tableを追加する。API / Cache EntryのschemaVersionとは別管理とする。
2. **Table・Index検証**：上記2 Table定義とidx_provider_quota_reserved_atの名前・定義を含むv2 Schemaを厳密に検証する。Indexはprovider_quota_consumptions(provider_key, reserved_at_ms)とし、同等に見える未確認構造を推測で許可しない。Quota専用の追加Version列・証拠Table・Permit Tableは導入しない。
3. **Timestamp**：initialized_at_ms・reserved_at_msはUTC epoch millisecondsのSQLite INTEGERとする。Application側で安全な整数範囲・意味的妥当性を検証し、不正値を安全とみなさない。単調増加時計の値はSQLiteへ保存しない。
4. **Atomic Migration**：既存Migration基盤を再利用し、v1→v2をBEGIN IMMEDIATE内で実行する。DDL適用とuser_version=2更新は同一Transactionに含め、Migration前後のSchema検証と既存v1データ保持を要求する。
5. **不明結果・不正DB**：12.4のRollback・VersionとSchema実態の照合を維持し、Commit不明のまま無条件再実行しない。既存v0 DBを自動Upgradeせず、未知Version・不正Schemaの自動修復・無条件再初期化をしない。
6. **新規初期化と実装**：明示Provisioningによる新規DBの初期化結果もv2とする。schema.ts・migrations.ts・store.tsはPR #45でv2対応済み。通常起動の自動DB作成禁止、Lock・単一Connection・Close所有権は維持する。
7. **DB移行とProvider許可の分離**：Migration時にProvider Metadataを自動ACTIVE化しない。v2へのMigration成功だけでProvider送信を許可せず、Metadata・履歴・Clock Trust / History Trust・Send Gate等の既存条件を引き続き要求する。
8. **明示的な初回Provisioning**：F-01どおり、管理者が過去API使用状況、信頼できる時刻・必要な余裕を踏まえたQuota窓外への経過、同一キーを利用する他Senderの不在を確認した後に実施する。通常起動・再起動・DB RecoveryでQuota履歴を自動初期化・修復しない。History Trust不成立なら送信禁止。初回専用証拠Table・複雑な自動復元機構を追加しない。
9. **回帰と適用条件**：PR #45でPR-B・C-Impl-1・C-Impl-2、v1データ保持、新規v2初期化、異常Migrationを検証済み。旧Releaseがv2を拒否するため自動適用せず、12.4の条件に従って明示管理Upgradeとする。Deploy / Rollback運用・実機適用の検証完了とはしない。

**Step 2：Quota Guard / Tx-Q（10項目）**

1. **責務分離**：Quota GuardはProvider単位のQuota窓、Metadata・履歴整合性、History Trustの安全側判定、抑止理由・再評価時刻の計算を担当する。Quota Repository / Tx-Qは共有BackendStore Connectionを借り、BEGIN IMMEDIATE内の再評価・Sequence採番・履歴INSERT・last_sequence更新・Atomic Commit・Read-only照合を担当する。事前のGuard判定だけで送信許可しない。
2. **4結果**：saved（当該予約のCommit成功確定）、quota_blocked（安全上限等で予約抑止）、not_saved（未保存確定）、unknown（一意に確定不能）を維持する。savedでもHTTPを直接許可せずC-Impl-4のSend Gate最終判定を要求する。unknownでは無条件再予約・再送信禁止、未解決Connectionでは別Transactionを開始しない。
3. **Quota Reservation Evidence**：Commit成功確定済みの予約を表すProcess内の不透明な証拠を導入する設計とする。単なるSequenceを送信権限にせず、別Attempt・Connection世代変更後・Process再起動後の流用を禁止する。Send Permitとは別であり、C-Impl-4で最終検証する。永続Evidence Tableを追加せず、具体的型名・内部実装は固定しない。
4. **Quota窓**：U-12の400回 / ローリング24時間・20回 / ローリング60分・1回 / ローリング1秒を維持する。F-02に従い各窓に暫定2秒の余裕を加え、境界ちょうどの履歴も消費に含める。複数窓で制限される場合、解除見込みの最も遅い時刻を再評価の目安とし、再評価時にも全条件を確認する。Providerダッシュボード確認値500 / 25 / 3とは区別し、2秒を実測値・数学的安全保証としない。
5. **Tx-Qの処理順序**：Provider・Attempt・Connectionの有効性 → Clock Trust / History Trust成立確認 → 単調増加時計の計測起点取得 → 直後のreserved_at_ms取得 → BEGIN IMMEDIATE → Metadata・履歴再読込／整合性・Quota窓再判定 → 上限未到達時のSequence採番・履歴INSERT・Metadata更新 → Commit結果確定 → saved時のみ予約証拠を次工程へ渡す。Quota不足では書込みせずquota_blockedとする。
6. **F-02の計測との接続**：計測起点はprocess.hrtime.bigint()、直後のTimestampはDate.now()とし、Process内Attemptへ計測情報を保持する。Timestamp取得処理・Tx-Q Commit中の時間を遅延計測から除外しない。最大許容1秒・各窓2秒・Provider再評価待機5秒は既存の暫定値を維持し、fetch直前の遅延判定・待機制御はC-Impl-4以降へ引き継ぐ。
7. **Commit不明の照合**：Transaction状態・Rollback結果、保存前Metadata／履歴、確定済み予定Sequence・Timestamp・内容、保存後Metadata／履歴を使ってRead-only照合する。予定内容を再生成しない。単なるRow・Sequence一致だけでsavedとせず、Transaction解決・競合書込み排除・保存前後の区別を含む当該Tx-Qへの一意な帰属が確認不能ならunknownを維持する。単一Writer・外部変更・ABA・再起動跨ぎの既存識別限界を解決済みにしない。
8. **Control State非更新**：Quota不足、Clock Trust不成立、History Trust不成立、Tx-Q失敗／unknown、HTTP未開始のSend Gate拒否、F-02遅延超過ではC-2のconsecutiveFailures・nextAttemptAtを更新しない。Provider通信失敗とは区別する。HTTP失敗・Timeout・Abort・未送信でもCommit済みQuota履歴を取り消さない。
9. **実装Interfaceと後続境界**：PR #45でQuotaRepository、QuotaGuard、QuotaReservationRequest / Result / Evidence、QuotaInspectionResultを実装した。reconcile()の4結果、recheckAtMs、停止スコープ等は実装・検証文書に従う。C-Impl-4は既存Interfaceとの接続を前提とし、Gate固有の型名・公開API細部を実装時に調整可能とする。C-1のRunOnceResultやC-2・PR-BのInterfaceへ変更を導入しない。
10. **後続境界・未完了**：C-Impl-4以降はOS同期状態を含むClock Trust具体監視、Provider Send Gate、Send Permit発行・失効、HTTP直前最終判定、Coordinator / Lifecycle、Management Stop / Startup統合を担当する。C-Impl-3のQuota永続化・Guard・Tx-Q・証拠生成は実装済みだが、送信制御・本番統合の完了とはしない。C-Impl-4の詳細設計は次節に記録する。PR-Dの公開・Pending、PR-Eの継続Recovery / Backup、Pi実機・暫定余裕の妥当性検証を先取りしない。Issue #16・PR-C全体は継続中とする。

既存QH・TQ・SG・CLK・REC・ADM・HTTP・KEY、SCH・C1・C2・F03の受入条件を維持する。C-Impl-3の単体検証・部分検証・後続統合待ちの区分は上記検証文書に従い、SG・実HTTP等までPASSとしない。今回テストコードの追加・実行、Migration実行、実APIアクセス、実機試験は行っていない。

<a id="pr-c-c-impl-4-send-gate-trust"></a>

#### C-Impl-4：Provider Send Gate / Permit / Trust / F-02詳細設計（Step 1〜6確定）

C-Impl-3のmain反映を前提として、以下を詳細設計として確定する。既存C-3/03、Clock / History Trust、F-02・F-03の契約を具体化するものであり、F-01・U-12、C-1 / C-2、PR-B・C-Impl-3は変更しない。**設計確定のみで、C-Impl-4の実装・テスト・実機検証は未実施**。

**Step 1：責務と既存Interfaceへの接続**

- Provider Send GateはBackend Process内の独立した責務を持つコンポーネントとする。新しい独立Process / Serviceではなく、Coordinator・Quota RepositoryへGateの責務を混在させない。
- Quota Repository / Guardは永続予約・Quota判定を担当する。Send Gateは送信直前の安全判定・Permit・停止状態・Provider in-flight・F-02 Cooldownを担当し、Clock TrustとHistory Trustは独立した確認責務とする。Schedulerの責務は移管しない。
- 既存の`beginAttempt()` → `reserve()` → saved時の`inspectReservation()` → `endAttempt()`との接続を前提とする。`inspectReservation()`は予約証拠に対応するProvider・Sequence・`measurementStartedNs`等を確認する境界であり、送信許可ではない。GateがAttempt・Connection世代・Send Epoch等も最終確認する。具体的な型名・公開API細部は既存コードと整合させて実装時に確定できる。
- C-Impl-3のTrust Callbackは信頼された確認事実を受け取る境界である。本番で任意のTrust入力や無条件TRUSTEDを供給して迂回する経路を設けず、具体的な本番結線は後続とする。実Provider HTTP Clientとの結線も今回の設計反映・独立制御実装の完了対象に含めない。

**Step 2：Send PermitとHTTP開始境界**

- PermitはProcess内の不透明Objectとし、WeakMap等によるObject identity・内部状態で検証する。永続Permit Table・署名付きTokenは採用しない。Quota Reservation EvidenceやSequence単体はSend Permitではない。
- 発行後は即時・一度だけ消費し、偽造、別Attempt / Provider / Sequence / Connection世代、旧Send Epoch、再利用を拒否する。
- 本番のHTTP開始経路ではSend Gateが信頼済みHTTP開始Adapterを使用する。AdapterはGateの最終判定・Permit消費の直後、awaitや非同期処理を挟まず同期的に`fetch()`を呼び、そのPromiseを返す。任意の外部Callbackを、本番の安全性を保証する境界として無条件に受け入れない。
- 同期例外でもPermitを再利用不可とし、Commit済みQuota履歴を取り消さない。同期Callbackの再入もテスト対象とする。
- TypeScriptの型だけではCallback内部の任意処理や同期開始を保証できない。信頼済みAdapterを使う実装上の呼出経路・コードレビュー・テストで上記契約を検証する。Adapterの具体的なAPI・型名・配置は既存実装と整合させて実装時に確定する。
- 保証対象はApplicationによるfetch呼出し開始の順序に限る。物理的なネットワーク送信時刻やProvider側のQuota計上時刻まで保証しない。

**Step 3：停止競合とProvider in-flight**

Global停止とProvider停止を独立管理し、停止理由の所有者以外が無条件に解除しない。一つの理由を解除しても他の理由は残す。Quota不足・F-02 Cooldownは永続的な管理停止とは別の一時抑止条件とする。

停止要求受付時にGateを同期的に閉じ、sendEpochを更新して旧Permit・Attemptを失効させる。停止確定がfetch開始より先なら新規fetchを禁止し、fetch開始が先なら既開始RequestとしてAbortを要求する。Abort要求だけで終了とはしない。Stop → Resumeで旧Attempt・Permitを復活させず、Connection世代変更後は旧Evidenceも利用しない。管理停止の永続化失敗・Commit unknownでは閉鎖を維持する。

| Providerの概念状態 | 意味 |
|---|---|
| IDLE | 未終了Requestなし |
| STARTING | 同期的な開始処理中 |
| IN_FLIGHT | 開始済み・Lifecycle未終了 |
| ABORT_REQUESTED | Abort要求済み・Lifecycle未終了。引き続き占有中 |

Providerごとの未終了Requestは最大1件とする。fetchのPromise resolveだけでResponse Bodyを含むRequest Lifecycle全体の終了とみなさない。管理停止の永続化、HTTP終端とTx-A / Tx-P / Pending、厳格な停止完了判定は[F-03](#pr-c-c3-f03-management-stop)と後続Lifecycle工程の責務を維持する。

**Step 4：Clock Trust / History Trust**

詳細と暫定値は[Clock Trust・History Trust](#pr-c-c3-clock-history-trust)を正本とする。Clock監視はBackend Process内でCommon Time ModuleのOS時刻・単調時計を利用する。起動時UNVERIFIED、TRUSTEDだけが送信条件を満たし、異常・観測欠落・確認不足・鮮度切れはFail Closed。Clock / History Trustの監視・判定責務と、Gateの送信権限制御責務を分離する。

- Trust監視・判定側は失効を検出した場合、Gateへ失効を通知し、Gateは通知に対して同期的に閉鎖する。Gate自身が送信直前の最終確認でTrust異常・鮮度切れを検出した場合も、新規送信を禁止して同じ閉鎖・旧権限失効処理を行う。
- 閉鎖時はGateがsendEpochを更新し、未使用Permit・旧Attemptを失効させる。Trust回復後も旧権限は復活させない。
- Trust起因の停止理由は、Global / Providerという既存の影響範囲上でも管理停止等の他理由と区別して保持する。各Trustの監視・判定責務が自身の理由を所有し、必要な確認条件が成立した場合に限り、その理由の解除を要求できる。他の責務による無条件解除や、一理由の解除による他理由の解除を認めない。Gateは再開前にも必要なTrust・鮮度と残る停止条件を確認し、未確定条件があれば閉鎖を維持する。具体的な管理確認・回復手順をここで追加決定しない。
- Trust失効による閉鎖時、対象Providerに開始済み・未終了のHTTP Requestがある場合、GateはAbortを要求する。失効がfetch開始に先行すれば新規開始禁止、fetch開始が先なら既開始RequestとするStep 3の順序を維持する。Abort要求だけで終了扱いせず、ABORT_REQUESTEDもin-flight占有中とし、Bodyを含むLifecycle終了確認は既存HTTP・F-03と後続Lifecycleの責務を維持する。

同期閉鎖は失効の検出・通知後のApplication内制御である。定期監視の観測間隔中に発生した未検出の時計異常や外部状態変化まで即時に把握し、完全に防止できるという保証はしない。

History Trustは内部整合性・Timestamp信頼性・履歴完全性の独立確認とし、C-Impl-4の既存Monitorが用いるUNVERIFIED / TRUSTED / SUSPENDEDをDBのhistory_statusと同一視しない。D-04で採用したHistory InterfaceはTRUSTED / CONSERVATIVE / BLOCKEDであり、既存Monitor実装と新Interfaceの結合は未実装である。時計の安定観測だけではHistory Trustを自動回復せず、不明履歴を削除・初期化しない。History Trustの管理確認・Restart Recoveryは[C-Impl-5B-4](#pr-c-c-impl-5b4-history-restart)で詳細設計を採用し、実装・検証は未完了。OS同期確認の取得方式とRTC-only送信の扱いは[C-Impl-5B-1](#pr-c-c-impl-5b1-os-sync)で採用した（MVP。本番配線・実機検証は未完了）。

**Step 5：F-02遅延判定とProvider Cooldown**

[F-02](#pr-c-c3-f02-delay-margin)の既存方式を詳細化する。C-Impl-3の`measurementStartedNs`からBigIntで直接差分を評価し、許容範囲は0〜1,000,000,000ns（両端を含む）。超過・負値・不正値・取得失敗は送信禁止。Timestamp取得・Tx-Q・Commit・待機を除外しない。最終判定からfetchまでawaitなしでも同期区間の実時間はゼロではなく、実機検証へ残す。

超過時は履歴を保持してAttempt・Permitを失効させ、同じEvidence・Sequenceを再利用しない。HTTP未開始なのでC-2 Backoff更新・Tx-A / Tx-P移行・Pending生成をしない。Provider単位5秒の単調時計CooldownをProcess内で管理し、期限ちょうどから再評価可能とする。DB保存・再起動復元は行わず、待機終了は送信許可ではない。待機中の新規Tx-Q抑止をCoordinatorへ接続する作業は後続統合とする。

**Step 6：テスト設計・完了条件**

以下は必須テスト群の設計であり、今回実施した結果ではない。既存SG・CLK・QH・TQ・F03等の受入条件を緩和せず、対応する単体範囲と後続統合範囲を区別する。

| 群 | 必須検証観点 |
|---|---|
| T1：Permit / Evidence | 偽造、別Attempt・Provider・Sequence・Connection世代、二重消費、旧Send Epoch、Tx-Q非saved結果を拒否 |
| T2：停止競合・in-flight | 停止先行・fetch先行、Abort要求後も占有、未終了Request、Stop → Resume。信頼済みAdapterの同期fetch開始、fetch前に非同期処理を挟む実装を本番経路として許可しないこと、同期例外・再入でもPermit再利用不可。保証対象は最終判定後のApplication内fetch呼出し開始順序 |
| T3：Clock / History Trust | 起動直後、観測欠落、OS確認期限切れ、時計前後ジャンプ、回復後60秒未満。監視側の失効検出・通知による同期閉鎖、Gate最終確認での異常・鮮度切れ検出、Send Epoch更新・旧Permit失効、回復後の旧Attempt / Permit再利用禁止、複数停止理由の独立性、既開始RequestへのAbort要求とin-flight維持。Clock回復後もHistory未確認なら送信禁止 |
| T4：F-02 / Cooldown | 0 / 999,999,999 / 1,000,000,000 / 1,000,000,001ns、負値・不正値・取得失敗、5秒境界、Provider共有待機、再起動非復元 |
| T5：Transaction / Quota非破壊 | Gate拒否・遅延超過・停止・Abort・fetch同期例外でも履歴保持。Tx-Q再予約・Sequence再利用なし |
| T6：既存回帰 | PR-B・C-1・C-2・C-Impl-3契約維持。HTTP未開始ではC-2 Backoff更新・Pending生成なし |

テスト用Clock・OS状態・HTTP Callbackの差し替えを、本番のTrust確認経路および信頼済みHTTP開始Adapterの経路から分離する。独立制御の実装完了と、OS確認・実Provider送信可能な本番統合完了を区別する。OS同期取得方法が未確定のまま、無条件TRUSTEDで統合完了扱いにしない。

**後続工程・未確定事項**

C-Impl-5以降へ実HTTP Client・Coordinator全取得フロー・Startup / Management Stop統合、正常系のTx-A→Tx-P保存・公開をC-Impl-5Cへ、Pending・Tx-C連携・Commit結果不明照合の本格化をPR-Dへ、PR-EへDB Recovery / Restoreを引き継ぐ。管理停止の永続化・停止完了APIとF-03の実連携は後続Lifecycle工程とする。History Trustの管理確認・Restart Recoveryは[C-Impl-5B-4](#pr-c-c-impl-5b4-history-restart)で詳細設計を採用し、実装・検証は未完了。OS同期確認の取得方式とRTC-only送信の扱いは[C-Impl-5B-1](#pr-c-c-impl-5b1-os-sync)で採用した（MVP。本番配線・実機検証は未完了）。Pi実機の時計・RTC・遅延測定、暫定値の妥当性、Quota履歴長期性能は未検証。独立制御の設計確定を、これらの完成・PASSとみなさない。

<a id="pr-c-c-impl-5a-http-lifecycle"></a>

#### C-Impl-5A：Node.js 24 HTTP Adapter / Lifecycle詳細設計（案A、実装前）

案AとしてHTTP AdapterがResponse BodyとLifecycleを単独所有する。Node.js 24標準fetch、HTTP全体10秒、同期開始、Provider最大1未終了Request、終了未確認時のFail Closedを維持する。AdapterはBackoff計算・Quota更新・Tx-A / Tx-P・Domain変換を行わない。本節は詳細契約と実装前の要確認事項の記録であり、本番Adapter・受入試験・本番結線の完了ではない。実測の証拠・制約・H5A対応は[専用検証文書](verification/c-impl-5a-http-adapter-lifecycle.md)を参照する。

**結果型と公開境界**

次を設計基準として採用する。Headers受信で取得できた安全なHttpMetadataをBody処理結果から独立して保持する。statusと未解釈のretryAfterだけを扱い、秒数・HTTP-dateの解釈はCoordinator側で行う。bodyは設定上限内のByte列とし、生のResponse・Stream・Reader・認証情報・例外オブジェクトは結果として渡さない。

```typescript
export interface HttpMetadata {
  status: number;
  retryAfter?: string;
}
export type HttpOutcome =
  | {
      kind: "response";
      http: HttpMetadata;
      body: Uint8Array;
    }
  | {
      kind: "body_error" | "body_too_large";
      http: HttpMetadata;
    }
  | {
      kind: "network_error" | "timeout" | "aborted";
      http?: HttpMetadata;
    };

export interface HttpStartAdapter {
  start(
    signal: AbortSignal,
    lifecycleEnded: () => void
  ): Promise<unknown>;
}
```

responseはBody読了またはBodyなしが確認された結果であり、2xxだけでなく429・500等も含む。Headersだけで終端確定・response配送しない。Headers前の通信失敗はnetwork_error、通常のBody読込失敗はbody_error、サイズ超過はbody_too_largeとする。Headers取得済みならtimeout / aborted等でも取得できたhttpを保持でき、body_error / body_too_largeではhttpを必須とする。204等はbodyなしのHTTP結果であり、Domain Dataの妥当性を保証しない。

| 最初に成立・確定した終端結果 | HttpOutcomeとCoordinatorの処理 |
|---|---|
| 429、Body正常終了 | response + http.status=429。有効Retry-Afterを適用 |
| 429、Body通常読込失敗 | body_error + 429メタデータ。有効Retry-Afterを適用 |
| 429、Bodyサイズ超過 | body_too_large + 429メタデータ。有効Retry-Afterを適用 |
| 500、Body失敗 | HTTPメタデータを保持し、通常失敗として扱う |
| 429受信後にTimeoutによる終了が先に確定 | timeoutを優先。429メタデータがあっても通常Timeout Backoff |
| 429受信後に制御Abortによる終了が先に確定 | abortedを優先。Control State非更新 |
| 終端確定後のAbort / Timeout | 確定済みの分類・メタデータを変更しない |

**今回の追加設計判断**として、通常Body失敗・サイズ超過でも429メタデータを保持し、有効Retry-AfterをCoordinatorが適用する優先順位を確定した。従来のC-2にこのBody失敗時優先順位まで明記されていたとは扱わない。待機計算そのものは23.3・23.10を維持し、通常Backoffと有効Retry-Afterの遅い方まで待つ。30分超も尊重し、欠損・不正値は通常Backoffとする。Adapterは解釈・計算・Tx-A・Quota・Control更新を行わない。

Timeout通知・Abort要求・Headers受信だけでは終端確定としない。実際に成立を確認した最初の終端結果を一度だけ確定し、分類と採用済みメタデータを固定する。サイズ超過後の後片付けAbortで結果を上書きせず、因果確認できない例外をsignal.abortedだけでtimeout / abortedへ変換しない。

正常な伝送失敗はHttpOutcomeによるFulfillで通知する。予期しない内部契約違反のRejectと混同せず、RejectはLifecycle終了や保存許可の根拠にしない。内部違反をRejectする場合も生のProvider情報・Secret・元の例外詳細を外部へ漏らさず、診断ログは必要な機密除去を行う。Body以外の副作用を増やさない。

**同期startとPromiseの意味**

GateはPermit検証・消費後にFlightをSTARTING登録し、同じ同期呼出しでAdapter.startを呼ぶ。Adapterはその同期区間でfetchを呼び、Promiseを返す。async startの最初のawaitより後にfetchを開始しない。生成時にURL・設定・Byte上限等を検証し、呼出しごとの最小Signal準備とfetch呼出しの間にもawaitを入れない。Headers以降の処理は内部の非同期処理として分離する。

Promise<HttpOutcome>はPromise<unknown>と型として整合し、現行Gateのinstanceof Promise判定・返却Promiseのcatchとは整合する。GateはそのPromiseの成否をFlight解放に使わない。ただし既存HttpStartAdapterのコメント・C-Impl-4説明には「fetchのPromiseを返す」という、native Headers Promiseそのものの返却と読める表現がある。案Aではnative fetch PromiseをAdapter内部で所有し、外部へは終了確認後のHttpOutcome Promiseを返すという意味へ明確化する必要がある。公開のstartシグネチャと同期fetch開始・Gateアルゴリズムは変更しない。実装時のInterfaceコメント・関連説明の整合修正事項として追跡し、今回はコードを編集しない。

**同期例外・再入・Gateの実際の後片付け**

- 生成時の設定不正はGate.start前に拒否する。start中にfetch呼出し前の失敗を扱う場合も、fetchを未呼出しであり所有処理が存在しないことを証明できる場合に限り終了確認が可能である。単なるcatchやnative fetch同期throwから未送信を推測しない。
- fetch開始済みの可能性が否定できない場合、既存http_start_failed・Abort要求・ABORT_REQUESTED・Flight保持を維持する。後日、全所有処理の終端を確認できた場合だけ通知可能とし、Promiseを作れなかったことを終了証明にしない。確認不能なら保持する。
- 現行finish()はstarting中にはfinishedを記録するだけで、Flightを解除しない。正常にPromiseを返してstarting=falseになった後、finishedなら解除・Attempt cleanupする。同期終了通知があってもstartの返却前に未登録状態には戻らない。
- startの同期throw時はcatchがstarting=false、ABORT_REQUESTED、Abort要求、Attempt失効・cleanupを行う。finishedが未通知ならFlightは残る。先に適法な同期終了通知があった場合だけfinishによる解除へ進む。通知前の再入はSTARTINGの占有で拒否される。
- Attempt cleanupはcleanupAttemptedで重複を抑止し、失敗はProvider停止理由に残る。Flightが解除されてもcleanup失敗・Trust・他停止理由が残れば新規送信を許可しない。AdapterがAttempt cleanupやQuota履歴削除を代行しない。

これらはコード読取りによる照合であり、C-Impl-5Aの実Gate結合テストを実施した結果ではない。現行Gateアルゴリズムを安全上必須で変更する根拠は今回確認していないが、同期通知・throw・再入・cleanup異常は実装時に結合検証する。

**HTTP終端の内部確定・Lifecycle・結果配送・Tx-A再判定の4段階**

U-08 / HTTP-02・03の「最初に成立を確認・確定した終端結果」はAdapter内部の一度限りの確定として保持する。Headers受信やAbort要求・Timeout発火は終端確定そのものではない。正常Body読了、実際のfetch / readの終了、確認済みサイズ超過等に基づいて分類し、後続イベントで書き換えない。結果分類が確定しても未解決のBody / cancel等があれば処理終了とはしない。

通常の終了確認済み経路は、次の4段階を設計契約とする。

1. **HTTP終端結果の内部確定**：Adapterが成立を確認した最初の結果を一度だけ確定し、後続イベントで分類・メタデータを変更しない。
2. **Lifecycle終了確認とGate通知**：Adapter所有のBody読込・Cancel等の終端を確認し、lifecycleEndedを最大1回通知する。Gateは既存規則でFlightを解放する。
3. **HttpOutcome Promiseの配送**：通常の確認済み経路では通知後にPromiseをFulfillし、Gateが返した同じ結果Promiseを経由してCoordinatorが受信する。
4. **Tx-A開始可否の再判定**：Coordinatorが停止状態・DB安全性・Evidence・必要なAuthorization・取得順序を再確認する。停止判定とTx-A開始登録・トークン消費を非同期処理が割り込まない境界で行い、BEGIN IMMEDIATEを試みる直前というF-03 / C-2の開始境界を維持する。

通知前に結果・drain状態を確定し、通知後からFulfillまで外部Callbackやawait等の追加処理を入れない。通知に失敗した内部違反を通常成功へ変換しない。内部確定・Gate解放・Promise受信を同一視せず、Promise受信だけでTx-A開始を許可しない。

現行Gateではstartから戻った後のfinish通知はFlightを同期解除し、Quota Attempt cleanupも行う。そのため通知後からPromise Fulfill／Coordinatorの継続処理までに、新しい取得が他経路から始まる可能性を排除できない。Gateの占有はHTTP多重起動防止であり、取得結果の新旧判定・Tx-A保存許可・State直列化の代替ではない。C-2の独立した取得試行・Evidence・Authorization、F-03の管理停止とTx-A開始競合、PR-Dの採用条件を維持する。

内部確定時点をPromise配送時点へ置き換えず、次の管理停止競合を扱う。

| 管理停止の成立境界 | 処理 |
|---|---|
| HTTP内部終端確定前 | 停止後に確定した結果から新規Tx-Aを開始しない |
| 内部確定後、Lifecycle通知前 | 終端結果は変更しない。新規Tx-Aは禁止 |
| Lifecycle通知後、Promise配送前 | Gate解放を保存許可とせず、新規Tx-Aは禁止 |
| Promise配送後、Tx-A開始前 | Coordinatorの停止再確認で新規Tx-Aを禁止 |
| 停止前に適法なTx-A開始登録・トークン消費済み | F-03の既存条件で結果確定を許容。Shutdown・DB安全性は優先 |

HTTP内部確定はAdapter、Lifecycle通知はAdapterからGate、結果PromiseはAdapterからGate経由でCoordinatorへ、停止再確認とTx-A開始競合制御はC-Impl-5CのCoordinator統合側が担当する。F-03のSUSPENDED Commit・厳格な停止完了追跡・開始済みTx-A / Tx-P / Pending再公開はC-Impl-5C以降の統合責務を維持する。新しい公開Callback、永続Table、独自の終端時刻Tokenは追加しない。具体的なCoordinator実装構造は今回固定しない。

終了未確認の場合、結果の候補・内部確定状態があってもlifecycleEndedを呼ばず、通常のHttpOutcome PromiseはPendingを維持する。これによりCoordinator await・Scheduler stopが完了しない可能性があるが、勝手なTask Timeoutや10秒後のFlight自動解放を追加しない。既存Shutdown全体10秒・異常終了・OS側の責務は維持する。

**終了通知の根拠と禁止事項**

| 経路 | 通知に必要な確認 |
|---|---|
| Body正常読了 | readerのdone:true、本来のStream終了と必要なBody処理完了、保留read / cancelなし |
| Bodyなし | Response.bodyがnullで、所有HTTP処理の終端を確認 |
| Abort / Timeout | Signal失効だけでなく、実際のfetch / readおよび所有する取消し処理の終端を確認 |
| Cancel / サイズ超過 | cancelの呼出しとPromise完了を分離し、保留read・本来のclosed状態・後片付けを確認 |
| 未解決・終端根拠不明 | 通知禁止・Pending維持・Gate占有継続 |

Headersだけ、abort()返却だけ、Timeout Signalだけ、reader.cancel()呼出しだけでは通知しない。releaseLockで人為的に生じたreader.closed拒否はTransport終了証拠ではない。Cancel PromiseのRejectも無条件に終了証拠にせず、実際のStreamエラーと残る所有処理を確認する。通知は一度だけとし、二重通知を実装で防ぐ。確認するのはApplication所有Lifecycleであり、TCP物理切断・Provider処理終了・Quota取消しを保証しない。

**Timeout・Body上限**

AbortSignal.timeout(10_000)とGate SignalのAbortSignal.any合成を基本案とし、同期start内でfetch開始に近接して用意する。同一SignalをHeaders後の必要Body読込みまで保持し、Headers受信時にTimeoutを解除・取り直さない。Timeout後も終端未確認ならFlightを保持し、Commit済みQuota履歴を取り消さない。Timeout・制御Abortの因果と最初の実際の終端を確認してU-08に従う。Timer・同期処理・Event Loop遅延による非厳密性、同期JSON解析の強制中断不能を区別する。

Bodyの最大Byte数はmaxBodyBytesとしてAdapter生成時に検証し、Providerごとの設定値はAdapter外側で選択する。次を実API計測前の暫定運用値として採用し、共通絶対上限を超える設定は禁止する。正式な最終運用値・実測保証値とは扱わない。

| 対象 | 暫定上限値 |
|---|---|
| Adapter共通絶対上限 | 1 MiB（1,048,576 bytes） |
| Open-Meteo（Current / Hourly / Weekly Weather） | 256 KiB（262,144 bytes） |
| Tomorrow.io（RainForecast） | 256 KiB（262,144 bytes） |
| Google Calendar | 1 MiB（1,048,576 bytes）／HTTP Response単位 |

実際に受信したUint8Array.byteLengthを累積し、上限ちょうどは許容、1 Byte超過でbody_too_largeとする。圧縮時はアプリケーションに渡される展開後Bodyを計測する。Content-Lengthは早期拒否の補助に留め、実Byte検査を省略しない。超過chunkを採用bufferへ追加せず、Abort / Cancel後も所有処理の終了確認前にLifecycle終了通知を行わない。Body上限は内部buffer・圧縮展開・JSON展開等を含むプロセス全体のメモリ上限を保証しない。BodyはAdapterのみが所有し、Response / Readerを外部へ渡さず、clone / tee / 二重消費を導入しない。JSON ParseとDomain Schema / Semantic Validationは後続責務とする。

Google Calendarの上限は各HTTP Responseに適用し、全ページ累積Byte数・最大ページ数・最大イベント数は後続のSchedule統合工程で検討する。実Provider接続時に、受信Byte数・応答サイズの変動・通信時間・メモリ使用量・上限境界値と、Calendarのページ単位／全ページ累積量を測定し、設定値の妥当性を再評価する。暫定値採用は実装・境界試験・実Provider計測の完了を意味しない。

**実測と実装前の未決事項**

Node.js 24.14.0 / Undici 7.21.0でEXP-01〜18（variant・Fault Injectionを含む35ケース）と独立Timeout追試3ケースを観測した。EXP-08では合成Signalの10秒失効後もread / closedが未解決となり、観測上限後の実験Server切断でTypeError拒否した。独立3ケースではTimeoutErrorで終了し、同じ未終了を再現していない。原因未特定であり、Node / Undiciの一般的欠陥や特定の修正策を断定しない。Signalだけで解放せず、未解決時に保持する設計を採用する。観測用の追加1秒上限は本番のTimeout・解放条件ではない。

C-Impl-5Aの正式なInterface受入条件はH5A-I01〜H5A-I12とし、既存SG-01〜09、HTTP-01〜07、TQ-04等、F03、C1・C2・SCH条件も正式契約として維持する。H5A-01〜23は正式本文がGitHubで確認できない過去の検討観点であり、独立した正式受入IDとはしない。検討内容は破棄せず、確認可能な観点を専用文書で正式条件へ対応付け、不明な個別対応は未照合とする。既存の正式IDの削除・再採番・意味変更をしない。

今回、HttpMetadataによるBody失敗時の429通知と分類優先順位、4段階の責務・停止競合、正式Interface受入条件を確定し、これらの未決扱いは解消した。本番Body Byte上限は上記の暫定値を採用済みで、実Provider計測による最終運用値の確認待ちとする。EXP-08の原因・Node / Undiciでの一般的再現性、Linux / Pi・実Provider / TLS / Proxy挙動は後続環境検証へ残す。Signal原因と実際の終了の因果を確認する実装条件は、上記の優先順位を守ってC-Impl-5AのFI・HTTP単体／Gate結合で検証する。Clock / History Trust本番配線はC-Impl-5B、Coordinatorの具体構造・Quota / SQLite・Tx-A開始・F-03統合はC-Impl-5C以降とし、推測で実装確定しない。

C-Impl-5A Adapter単体とGate結合、C-Impl-5B Trust本番配線、C-Impl-5CのCoordinator / Quota・SQLite / Tx-A / F-03統合、後続の実機・Provider検証を分ける。実Provider通信・Domain変換・本番Factoryの送信可能化・PR-D / PR-Eの実装は今回の対象外である。

<a id="pr-c-c3-02-tx-q"></a>

#### C-3/02：Tx-Q

HTTP送信前にQuota消費をSQLiteへCommitする。共有BackendStore ConnectionとBEGIN IMMEDIATEを使い、Provider単位のSequence採番・履歴追加・Metadata更新をAtomicに実行する。既存Tx-A・Tx-P・Tx-Cへ統合せず、HTTP・ValidationはTransaction外とする。reserved_at_msの取得と、Commit処理を含む送信前遅延の計測起点は[F-02](#pr-c-c3-f02-delay-margin)に従う。

| 結果 | 意味・送信可否 |
|---|---|
| saved | 当該Tx-QのCommit成功が確定。これだけで送信せず、C-3/03の最終Gate判定が必要 |
| not_saved | 未保存が確定。HTTP送信禁止 |
| unknown | 今回の保存結果を一意に確定できない。HTTP送信禁止、推測でsavedへ変換しない |
| quota_blocked | 安全上限等により送信抑止。Provider取得失敗とは区別し、C-2のControl Stateを更新しない |

Commit例外時はTransaction状態を確認し、必要なRollbackを試み、解決済みか確認する。未解決Connectionで別Transactionを開始しない。保存前Metadata / 履歴、確定した予定Sequence・Timestamp・保存予定内容、保存後Metadata / 履歴の証拠を使い、Read-onlyで照合する。予定内容を照合のために再生成しない。Transaction解決・競合書込み排除・保存前後の区別を含め、当該Tx-Qへの一意な帰属を確認できる場合だけ結果を確定し、単なるRow一致・Sequence一致を成功証明にしない。照合不能はunknownのままFail Closedとし、無条件再書込み・再送信をしない。

HTTP失敗・Timeout・Abort・Gateでの送信中止など、実際に送信しなかった場合もCommit済みQuota履歴を取り消さない。Process再起動後は旧Attemptを再送しない。保存済み履歴を復元して通常判定を行い、旧Sequenceを送信権限として再利用しない。単一Writer・操作識別・外部変更に関する既存の照合限界を維持する。

<a id="pr-c-c3-03-send-gate"></a>

#### C-3/03：Provider Send Gate・Permit

Providerの同時HTTP取得は最大1件とする。Tx-Q Commit成功後、HTTP開始直前にSend Gateで最終判定し、Process内のPermitを発行して即時消費する。永続Permit Tableは追加しない。

最終判定からfetch()呼出しまでの同期区間にawaitを挟まない。attemptId、quotaSequence、connectionGeneration、sendEpoch、使用状態を検証し、Commit成功確定・停止条件・Trust・同時取得制限に加え、[F-02](#pr-c-c3-f02-delay-margin)の経過時間チェックを満たす送信権限だけを使う。Permitの偽造・別Attempt / Sequence / Connection世代・失効済み権限・再利用を拒否する。Gateの具体的な型名・公開API細部は実装時に確定する。Object identity、信頼済みHTTP開始Adapter、Trust失効時の通知・同期閉鎖・旧権限失効は[C-Impl-4](#pr-c-c-impl-4-send-gate-trust)に従う。

Global停止理由とProvider停止理由を独立管理し、一方の解除で他方の停止を解除しない。停止・Recoveryで旧送信権限を失効させ、解除後も旧Attempt・旧Permitを復活させない。Connection世代変更後は旧予約・旧検証結果を使い回さない。

| 競合の確定順序 | 扱い |
|---|---|
| 停止確定 → fetch開始判定 | 新規fetch禁止。Tx-Q消費履歴は保持 |
| fetch開始確定 → 停止 | 既開始Requestとして扱い、Abortを要求する。消費履歴は保持 |

保証するのはApplicationによるfetch()呼出し開始の順序であり、物理的なネットワーク送信時刻ではない。単純なBoolean確認をawaitの前後で行うだけで、停止競合対策が完成したとはしない。PR-Bの共有Connection CoordinationはDB利用の保護であり、Provider送信Permitを代替しない。

Abort要求とRequestの実際の終了は別である。Abortを要求しただけでRequestが終了したと扱わず、Provider最大1件の制約を維持する。終了・結果分類とTx-Aの関係はC-3/04に従う。

<a id="pr-c-c3-04-lifecycle"></a>

#### C-3/04：Startup・Recovery・管理停止・Restore

**Startup**

Send Gateを閉じて開始する。DB・Schema・Transaction安全性、Provider Metadata・Quota履歴を検証し、管理停止状態を復元する。Clock Trust・History Trustを確認し、StateのAcquisition Controlを復元する。いずれかが未確認なら送信しない。強制HTTP取得はせず、C-1 / C-2の通常Scheduler・nextAttemptAt・Backoff・新規性判定・保守的待機を尊重する。

**DB Recovery**

23.1の前回確認完了から5秒間隔・Single-flight Recoveryを維持する。DB復旧後はProvider Metadata・履歴・Trust・管理停止を再検証する。Connection世代が変われば旧予約・旧検証結果・旧Permitは再利用しない。共有DB異常はGlobal保護、Provider固有の履歴異常はProvider保護と区別し、DB Recoveryだけで管理停止を解除しない。既存Pending処理と通常Scheduler再開順序は23.5〜23.6、継続Recoveryの実装責務はPR-Eに維持する。

**管理停止・Resume**

停止要求を受信した時点でProvider Gateを同期的に閉じ、既開始HTTPにAbortを要求する。SUSPENDEDのCommit成功確認は停止操作完了の必要条件であり、[F-03の厳格な停止完了条件](#pr-c-c3-f03-management-stop)もすべて満たす必要がある。Commit unknownではGateを閉じたまま保存前・予定・保存後とTransaction状態を照合し、未確定のまま停止成功とは報告しない。

Commit未確認の停止要求について、Process Crash後の永続停止は保証しない。再起動は閉じたGateから検証するが、未Commitの停止意図が復元できたとはしない。

Resumeは明示的な管理操作であり、ACTIVEのCommit成功を確認する。停止Commit unknownが未解決のままResumeで上書き・送信再開せず、安全側の照合を優先する。停止理由とTrustが解決していなければACTIVEだけでGateを開かない。Resume成功は即時HTTP取得を意味せず、通常Schedulerで全取得条件を再評価し、新たなAttemptで判定する。旧送信権限を復活させない。

**管理Restore**

通常DB RecoveryとRestoreを分離する。Restore中はBackendの自動再起動・新規送信を運用上禁止し、SQLite DB本体・WAL等の整合性を維持して復元する。Restore後はQuota履歴の完全性を再検証し、巻戻しを否定できなければ自動Resumeしない。管理外Restore・巻戻しの完全検出はMVP保証対象外とする。自動Restore機能は追加しない。

<a id="pr-c-c3-clock-history-trust"></a>

#### Clock Trust・History Trustと暫定設定

Provider送信用Clock Trustは、Backend Process内の監視コンポーネントがCommon Time ModuleのOS時刻・単調時計（Date.now()・process.hrtime.bigint()）を利用し、経過差分、観測欠落、OS時刻情報の信頼性・同期確認の鮮度を評価する。Quota Guardへ判定ロジック全体を混在させず、独立した確認責務とする。時計異常時はProviderの新規Tx-Q・HTTP送信を抑止し、その異常だけでC-2のnextAttemptAt・consecutiveFailuresを更新しない。独立Processや新しい常駐Serviceを追加しない。Clock Trustは起動直後UNVERIFIEDとし、TRUSTEDのみ送信条件を満たす。異常・観測欠落・確認不足はFail Closed、監視結果の鮮度をGate直前にも確認する。時計異常を含むTrust失効時の監視側通知・Gate最終確認・同期閉鎖・Send Epoch更新・旧権限失効・開始済みRequestへのAbort要求と停止理由の所有は[C-Impl-4 Step 4](#pr-c-c-impl-4-send-gate-trust)に従う。検出・通知後の制御であり、観測間隔中の未検出異常まで完全防止する保証ではない。

表示用時刻の利用可否は[Architecture 10.2](architecture.md#102-時刻同期rtcと利用可否)に従う。OS / RTCの利用可能な時刻は時計・日付表示に使え、現在ネットワーク同期できないことだけを理由に表示用時刻を無効化しない。一方、Provider送信用Clock TrustにはQuota窓を安全に判定するための追加確認が必要で、RTC時刻が表示に使えるだけでは送信を許可しない。RTCだけで送信許可できる具体条件やOS同期確認の実装方法は今回確定しない。

Clock TrustとHistory Trustを独立して評価する。壁時計が正常と見えることと、過去のQuota履歴が完全であることを区別し、History Trustは次の3要素をすべて評価する。いずれかを確認できなければFail Closedとする。

| 要素 | 確認する内容 |
|---|---|
| 内部整合性 | Provider Metadata、Sequence連続性、last_sequenceと履歴の対応等 |
| Timestamp信頼性 | 時刻を安全に使えるか。不確実TimestampはD-04の確定Range・完全性・分類証拠に基づいてWindow別保守計上し、Timestamp自体を信頼済みにしない |
| 履歴完全性 | Restore巻戻し・未記録消費等による履歴欠落を否定できるか |

既存History MonitorのUNVERIFIED / TRUSTED / SUSPENDEDと、D-04のHistory判定TRUSTED / CONSERVATIVE / BLOCKEDを区別し、SQLiteのprovider_quota_metadata.history_statusとも同一視しない。時計異常の影響が不明な履歴を自動修復・自動削除・初期化しない。時計が回復してもHistory Trustが回復したとは限らず、安全性を証明できなければ送信禁止を維持する。

| 項目 | 実機検証前の暫定設定案 |
|---|---|
| 時計観測周期 | 5秒 |
| 時刻差分の異常閾値 | 1秒 |
| 観測欠落の再検証閾値 | 15秒 |
| OS同期確認の鮮度上限 | 15秒 |
| 時計回復後の安定観測 | 60秒 |
| Quota窓の安全余裕 | 各窓2秒 |
| Tx-Qからfetch開始までの最大許容遅延 | 1秒 |
| 遅延超過後のProvider再評価待機 | 5秒 |

これらは数学的な安全保証・実測保証値ではない。安定観測60秒や各窓2秒の余裕だけで、時刻異常履歴や初期Quota使用状況が安全だと判断しない。F-02の方式は設計採用済みだが、1秒・2秒・5秒の安全性・妥当性は未検証である。時計異常の差分閾値1秒を絶対時刻誤差の上限と同一視しない。2秒が時刻誤差・計測誤差・送信開始遅延の合計に十分かも未実証で、詳細は[F-02](#pr-c-c3-f02-delay-margin)を実機検証する。History Trustの管理確認・Restart Recoveryは[C-Impl-5B-4](#pr-c-c-impl-5b4-history-restart)で詳細設計を採用し、実装・検証は未完了。OS同期確認の取得方式とRTC-only送信の扱いは[C-Impl-5B-1](#pr-c-c-impl-5b1-os-sync)で採用した（MVP。本番配線・実機検証は未完了）。確認不能なら送信禁止とし、本番で無条件TRUSTEDを返す設定や任意のTrust入力による迂回経路を設けない。

**C-1との責務境界（R-01）**：C-1はSchedulerの再スケジュールを目的とする時計変更監視を追加しない方針を維持する。C-3はQuota Guardの送信安全性専用の監視であり、時計変更イベントの発行やScheduler専用再スケジュール機構を追加しない。表示用時刻のRTC利用可否（R-02）とも別判定とし、既存C-1・C-2受入条件は変更しない。


<a id="pr-c-c-impl-5b1-os-sync"></a>

#### C-Impl-5B-1：OS同期確認Adapter（MVP）

Provider送信用Clock TrustのOS同期確認入力として、MVPでは次を採用する。表示用時刻の利用可否（Architecture 10.2・R-02）は変更しない。

| 項目 | 採用 |
|---|---|
| OS同期方式 | systemd-timesyncd（MVP採用。Pi OS実機での動作確認は後続の実機検証） |
| 取得方法 | Backend Processから`timedatectl show -p NTPSynchronized --value`を非同期で実行 |
| 判定 | 出力`yes`のみ同期確認成功。`no`は非同期。実行失敗・Timeout・不正出力は取得失敗 |
| 確認周期・Timeout | 5秒・3秒（暫定） |
| 鮮度 | 応答を検証した後に単調時計で記録し、既存の鮮度上限15秒を超えた結果は使わない |
| 対象外 | D-Busの直接実装、NTP品質（Offset・通信断等）の詳細監視、新規Config・外部依存 |

- Adapterは確認結果の取得・保持だけを担い、既存`ClockTrustMonitor`の同期Callbackへ結果を渡す。Clock Trust・History Trust・Quota Guardの判定、Trust Epoch、状態遷移は変更しない。
- `no`・取得失敗では以前の成功結果を破棄する。成功を生成するFallbackは設けない。確認できない場合はFail Closedとする。
- `NTPSynchronized=yes`は、直近のNTP通信成功や絶対時刻誤差の上限を保証しない。MVPはこの残余リスクを受け入れ、暫定値と同様に実機検証の対象とする。
- RTC-only送信は禁止する（RTCだけで同期確認成功としない）。Quotaの計数は[Q-01](#quota-simplification-issue-117)に従う（#117）。
- Adapterの実装と、Gate Factory・Startup等への本番配線は別工程とする。本節の採用だけでは本番送信を有効にしない。

<a id="pr-c-c-impl-5b4-history-restart"></a>

#### C-Impl-5B-4：History Trust / Restart Recovery詳細設計（P0・P1整合レビュー反映）

本節はC-Impl-5B-4の設計正本とする。基準main `8544d988db6af29ca7eb105f18bed271bcd4b6f8`を読み取り、P0・P1合意と採用済みR-01〜R-03を詳細化し、PR #51でmainへ反映した。今回D-01〜D-03を同PRのMerge Commit `96e29396b95a1ea02ee06589331230656ef77fd0`に基づいて追加確定する。**設計確定・実装と受入試験は未実施**であり、C-Impl-5Bの本番Trust配線・Restart Recoveryが実装済みという意味ではない。既存F-01〜F-03・U-12、C-1 / C-2、Tx-Q/A/P/C、PR-D / PR-Eの責務は維持する。現行実装との差・受入対応は[専用検証計画](verification/c-impl-5b4-history-trust-restart-recovery.md)に記録する。過去節のHistory管理回復手順「未確定」は本節の採用範囲について更新し、OS同期取得方式は[C-Impl-5B-1](#pr-c-c-impl-5b1-os-sync)で採用し、他の未決事項は残す。

**基本不変条件と残余リスク**

- Tomorrow.ioの内部Rolling Window上限400回 / 24時間、20回 / 60分、1回 / 1秒と各窓の暫定2秒マージンを維持する。U-12のダッシュボード確認値とは区別する。
- Provider計上遅延の上限は不明であり、以下の待機はProvider側の計上完了を保証しない。この残余リスクは**レベルBとして受容**する。計上遅延上限を推測した安全証明にはしない。
- HTTP未送信・Timeout・AbortでもCommit済みQuota消費は保持する。DB・Clock・Quota・Historyの必要条件が不確実ならFail Closed。待機だけでは欠損履歴や管理外Restoreを修復できない。
- Quota予約証拠、窓別待機証拠（#117で廃止。[Q-01](#quota-simplification-issue-117)）、管理者承認・隔離証拠、History Trustの確認事実は別物とし、単なるBooleanやSequence番号を送信許可にしない。

<a id="pr-c-c-impl-5b4-mvp-policy"></a>

**MVP適用方針：通常クラッシュの自動復旧と例外的手動対応**

今回の個人利用MVP方針として、前回RUNNING・OS Bootの変更だけを理由に毎回管理者承認・独立25時間隔離を要求しない。通常の停電・クラッシュ後も、以下がすべて成立すれば承認なしの自動復旧候補とする。Migration Gen 1の初回Provisioning、明示的な管理停止、重大不整合の隔離を通常復旧で迂回しない。

- DB Schema・Lifecycle・Startup Boundaryに構造的不整合がない。
- 必要な保存Fingerprintと対象履歴の再計算結果が一致する。
- Consumptionに欠落・重複・順序不整合がなく、過去消費を保守的に計上できる。
- Clock Trustが送信条件を満たし、SUSPENDED等の独立停止理由がない。
- 新規Quota予約Transaction内でも既存Quota Guardが成立する。

Startup成功と送信許可は別であり、上記が成立しても通常Scheduler・Tx-Q・Send Gateの判定を省略しない。再起動前の単調時計証拠は引き継がず、[Q-01](#quota-simplification-issue-117)の計数でQuotaを満たす範囲でのみ送信候補とする（Plan Dの全件計上は#117で廃止）。通常クラッシュには独立管理者隔離を追加しない。

Fingerprint不一致、履歴欠落・破損・分類不能、DB / Lifecycle / Boundary不整合は停止・診断・手動対応とする。Clock Trust不足やGuard確認不能でも送信は停止するが、Clock単独障害を一律に恒久的な管理者隔離へ昇格させず、既存Clock Recoveryで安全に確認できれば自動回復候補へ戻せる。

RecoveryAdminService・Token・UDS・復旧4状態と独立25時間隔離は、重大不整合に対する例外的な手動復旧経路として維持する。手動承認・待機だけで不整合を修復したとはしない。MVPは同じProvider APIキーを本サイネージ以外のSenderで使わない運用を前提とし、Fingerprintだけでその不在を証明しない。

H54-31は追加承認により本MVP方針へ正式変更した。前回RUNNING・OS Boot変更だけで管理者復旧を要求せず、上記の全条件を満たす自動復旧候補を期待結果とする。受入条件の変更は実装・試験PASSを意味しない。

**P0-1：Startup境界と2系統の待機**

**#117で改訂**：案Dの窓別待機は[Q-01](#quota-simplification-issue-117)で廃止した。以下の案Dの表と、管理者復帰の条件にある案Dの完了は適用しない。Startup境界と管理者承認後の独立25時間隔離（例外的な手動経路）は維持する。

Startupは閉じたSend Gate・新規Tx-Q禁止の状態で行い、共有BackendStore Connectionと既存排他規約の下でStartup Transactionにより起動境界を確定する。Providerごとの履歴Snapshot・cutoffSequenceと履歴Fingerprintを今回Process・boot_id・generationに拘束する。Commit未確定の境界は採用しない。Transaction確定後も、固定履歴境界・単調時計連続性・Window別開始時点の証拠を確認して初めて案D待機を開始する（D-04のR55-04）。`sequence <= cutoffSequence`を再起動前Consumptionとし、RowのTimestampだけで新旧を分類しない。

| 対象Quota窓 | 案Dの保守的待機 | 待機前後の計上 |
|---|---|---|
| 1秒 | 1分 | 完了前は旧Consumptionを全件計上、完了後はこの窓のみ除外可能 |
| 60分 | 65分 | 同上。1秒窓の完了を代用しない |
| 24時間 | 25時間 | 同上。短い窓の完了を代用しない |

（以下は#117で廃止した案Dの記録）各窓の証拠は独立し、Backend Process再起動で全失効する。通常復帰では窓別待機が未完了でも、旧履歴全件を各窓へ計上する保守的Quota評価を許容する。これは通常復帰の他の安全条件を省略する許可ではない。

前回RUNNING・OS Bootの変更だけでは管理者復帰へ進めず、上記MVP条件で独立検証する。重大不整合等で自動復旧できない場合のみ例外的手動対応へ進む。Marker不正・欠損・DB不整合はFail Closedとし、正常なRUNNINGと同一視しない。管理者承認成立後に**別起点の25時間隔離**を開始し、Provider HTTP・新規Tx-Qを禁止する。承認と隔離証拠は今回Processのメモリのみで保持し、再起動で失効する。案D待機の経過を管理者承認として流用せず、管理者隔離の経過を案Dの起動境界証拠として流用しない。

管理者復帰は、有効な承認 AND 管理者隔離25時間完了 AND ~~案Dの1分・65分・25時間すべて完了~~（#117で削除） AND 起動境界・単調時計・DB・Clock・History・Providerキー排他利用の再検証成功を要求する。通常Quota Guard・Tx-Q・Send Gate判定は迂回せず、管理停止SUSPENDED等の独立停止も解除しない。

**P0-2 / P1-3：Clock回復と履歴の保守的評価（案A）**

**#117で改訂**：以下の表の「各Quota窓での評価」は[Q-01](#quota-simplification-issue-117)で置き換えた。全区分をTimestampで評価する。

壁時計Trustのみの失効では、単調時計の継続性を確認できる限り管理者隔離25時間の待機証拠を保持する。Clock Trust回復とHistory Timestamp Trust回復は別判定であり、時計安定60秒だけで履歴を信頼済みにしない。

| 履歴区分 | 識別根拠 | 各Quota窓での評価 |
|---|---|---|
| H_old | Startup Snapshot以前、sequence <= cutoffSequence | 案Dの該当窓待機完了まで全件計上。完了後のみその窓から除外可能 |
| H_new_valid | 今回ProcessでClock Trust・Tx-Q Commit成功に基づくRuntime Valid証拠があるConsumption | Timestampと暫定2秒マージンで評価 |
| H_new_uncertain | 今回ProcessでTimestamp信頼性が不確実なConsumption | 固定したSequence範囲ごとの待機証拠により評価 |

今回ProcessのTimestamp信頼性が失われた場合は[D-03](#pr-c-c-impl-5b4-d03)のClock失効通知・同期Gate閉鎖・Runtime Valid凍結・Drain・境界検証・Range Commit確定後の待機開始に従う。Abort要求だけでDrain完了とせず、HTTP Adapter所有処理とQuota Transactionの終了を確認する。Drain不能・Commit unknown等でRange確定証拠を発行できなければFail Closed。

**R-02：複数Clock異常範囲（採用確定）**

**#117で改訂**：Rangeの記録は維持し、範囲ごとの窓別待機と、`C_w`の式は[Q-01](#quota-simplification-issue-117)で置き換えた。

H_new_uncertainは範囲ごとにProvider識別子・Process Generation・Range ID・startSequence・endSequenceの永続記録と、待機開始の単調時計証拠・窓別待機状態のRuntime記録を分離する（[D-03](#pr-c-c-impl-5b4-d03)）。具体的な型名は固定しないが、`cutoffSequence < startSequence <= endSequence`、不確実範囲相互の非重複、全Consumptionの一意な区分所属、分類漏れ・二重計数禁止を必須とする。確定した境界を後から都合よく変更せず、異なる範囲の証拠を流用しない。

異常時はClock Trust失効通知 → Gate閉鎖・新規Tx-Q / HTTP禁止 → Runtime Valid証拠凍結 → Quota / HTTPのDrain → Drain後のSequence境界取得・分類検証 → Range Transaction Commit成功確認 → 単調時計の窓別待機開始の順とする。検出時lastSequenceを最終境界にせず、Tx-Q Commitと検出の競合をDrain後に解決する。Drain・境界確定に失敗すればFail Closed。

実際のClock異常発生は検出より前の可能性がある。最後に信頼性を確認できたSequenceとの対応が保証される場合のみ、その対応を開始境界に使う。保証できなければ未確定の影響範囲を保守的に拡大し、壁時計Timestampの逆算だけでValid扱いしない。既存の固定範囲を変更・統合して辻褄を合わせず、安全な非重複分類を構築できなければ停止する。

各範囲は1分・65分・25時間を独立に待ち、未完了窓は範囲内全件を計上、完了窓だけ除外可能とする。履歴自体は保持し、待機完了・Clock回復でTimestampがValidになったとはせず、過去の不確実履歴をValidへ再分類しない。再発で新しい不確実Consumptionがあれば新範囲を作り、新規Consumptionがなければ空範囲を作らない。MVPでは範囲統合を行わない。単調時計継続性不明なら該当証拠失効、Process再起動では全範囲別証拠を失効し、次回Startupの案Dで全旧履歴を評価する。管理者25時間隔離はこれらと別条件である。

窓wごとに `C_w = C_old,w + C_valid,w + Σ C_uncertain_i,w` を計算する。旧履歴・不確実履歴の構造・完全性確認とTimestampを使う窓評価を分離する。Timestampが窓評価に不適格でも、構造不正まで許容する意味ではない。安全に評価可能というHistoryの証拠を生成せず、既存QuotaTrust.historyComplete等を固定trueに置換して通過させてはならない。Timestampの信頼を主張できない区分は、窓別の保守的評価証拠として扱うため、既存Guard / Trust受渡しの拡張が実装時に必要である。

MVPではPiを常時稼働させ、systemd等でOS Sleep / Suspendを無効化・抑止する運用を採用する。複雑な独自Suspend監視は新設しない。単調時計の逆行・取得失敗・継続性不明なら該当待機証拠を失効して未完了扱いとし、送信条件はFail Closedで再評価する。再起動前の証拠は引き継がない。Sleep抑止だけで連続性を証明したとはせず、OS設定・Pi時計挙動は後続実機確認とする。今回OSコマンド実行・実機検証は行わない。

**P0-3：CLEAN適格性とShutdown**

CLEANはHTTP全件成功の証拠ではなく、**今回ProcessのProvider影響操作が停止し、開始済みHTTPの可能消費が永続化済みQuota予約で保守的に管理され、次回自動復帰に必要なRecovery条件を満たした証拠**である。

`CanMarkClean = OperationallyDrained AND RecoveryCleanEligible`

OperationallyDrainedは、HTTP開始前のQuota予約Commit確定、Adapter所有処理の終了、再送・追加送信なし、Shutdown後の新規Tx-Q・HTTP禁止、未解決DB Transactionなし、正常なLifecycleを要求する。HTTP TimeoutでもこれらとRecovery条件を満たせばCLEAN候補にできる。Timeout通知・Abort要求だけ、Adapter未終了、未追跡HTTP、予約Commit unknown、Connection異常では禁止する。HTTP開始とQuota予約証拠は1対1とし、再送は別の永続予約を要求する。

RecoveryCleanEligibleは、管理者承認待ち・隔離25時間待機中・隔離後再検証待ち、History未確認・停止、Clock異常履歴の隔離未完了、DB・Quota・Lifecycle未解決のいずれでもfalseとする。例外的手動経路では隔離完了後の再検証成功・History復帰を要求する。通常クラッシュ復旧に管理者隔離完了を一律要求せず、D-04のMVP CLEAN条件（History TRUSTED等）を適用する。**隔離中の正常ShutdownでCLEANを発行し、同一OS Bootの次回起動で隔離を迂回することを禁止する**。Plan DでCONSERVATIVEの送信候補になっても、それだけでCLEAN適格とはしない。

**R-01：CLEAN Transaction・結果不明・次回起動（採用確定）**

CanMarkCleanを満たさなければCLEAN更新Transactionを開始しない。Runtime=STOPPING、Gate閉鎖、新規Tx-Q / HTTP禁止、Adapter所有処理Drain、Provider影響処理に未解決なし、必要なQuota予約永続化済み、Connection / Transaction正常、History / Recovery / Clock適格、今回ProcessのBoot ID・Generation一致を要求する。適格性確認からCommitまで新規送信が入り込まない停止境界を維持する。承認待ち・隔離中・再検証待ち・History UNVERIFIED / SUSPENDED・Clock不確実履歴未解決・DB / Quota / Lifecycle unknownでは禁止し、隔離中は正常DrainでもRUNNINGを維持する。

共有Connection CoordinationとLifecycle所有権に従い、専用Transactionで今回ProcessのRUNNINGからCLEANへ条件付き更新する。設計例は以下とし、D-01で確定したSingletonのlifecycle_key=1に限定する。開始には後述R-03のDeadline Gateも要求する。

```sql
BEGIN IMMEDIATE;
UPDATE backend_lifecycle
SET state = 'CLEAN'
WHERE lifecycle_key = 1
  AND state = 'RUNNING'
  AND boot_id = :process_boot_id
  AND generation = :process_generation;
-- 更新行数が正確に1件であることを検証してからCOMMITする。
COMMIT;
```

更新行数が0件・複数件、Boot ID / Generation不一致なら成功扱いせず、既存の安全なRollback・結果不明保護に従う。

| CLEAN保存結果 | 今回Processの扱い |
|---|---|
| Commit成功確定 | CLEAN成立。HTTP送信許可とは別 |
| Rollback確定 | CLEAN不成立、RUNNING維持 |
| Commit unknown | 正常終了未確定。無条件再試行・RUNNINGへの書戻し禁止。可能なら既存規則の安全な照合を行い、照合不能で成功推測しない |
| Connection / Transaction状態不明 | 新規Transaction禁止、Fail Closed |

次回Startup Transaction内では、前回ProcessのCommit戻り値ではなくDB上の前回Markerと既存の全自動復帰条件を検証する。

| 前回Markerと条件 | 次回起動の扱い |
|---|---|
| CLEAN + 同一OS Boot + Lifecycle / History / Quota / Clock等の全条件成立 | 自動復帰候補。前回Commit unknownでもDB検証を根拠に候補とできる |
| CLEAN + 異なるOS Boot | Boot差だけで管理者隔離せず、MVP自動復旧条件を独立検証 |
| RUNNING | MVP自動復旧条件がすべて成立すれば承認なしの候補。不整合は停止・手動対応 |
| Marker不正・欠損・DB不整合 | Fail Closed。正常なRUNNINGと同一視しない |
| CLEANでもHistory / Quota / Clock等の条件不成立 | 自動復帰禁止 |
| 今回Startup TransactionがCommit unknown | 今回の起動境界・証拠を採用せずFail Closed |

CLEANだけでHTTPを許可せず、Quota（[Q-01](#quota-simplification-issue-117)）/ Clock / History・独立停止の検証を維持する。Startup前Markerの検証と今回RUNNING境界の確定を分離し、今回ProcessのCLEAN結果不明を次回の無条件拒否・無条件許可のどちらにも変換しない。

**R-03：Shutdown Deadline Gate（採用確定）**

Shutdown開始時（既存PR-Aと同じくJSが終了要求を処理する時点）、単調時計で絶対Deadlineを定め、既存Shutdown全体10秒を共有する。HTTP / DB / Lifecycleごとの新しい10秒枠・Signal Handlerは追加しない。順序は以下とする。

1. RuntimeをSTOPPINGへ遷移しSend Gateを閉鎖、新規Tx-Q / HTTPを禁止する。
2. Scheduler・HTTP・DBをDrainし、永続予約対応・Transaction正常性を確認する。
3. CLEAN適格性を再検証する。
4. Shutdown Deadline Gateを判定する。
5. 条件成立時だけCLEAN Transactionを開始する。
6. 既存BackendStoreの所有権に従ってDB Close、最後に排他Lockを解放する。

`CanStartCleanTx = CanMarkClean AND DeadlineValid AND ConnectionHealthy AND NoPendingTransaction AND ShutdownOwnershipValid`

DeadlineValidは単に現在が期限内という判定ではなく、CLEAN Transaction・DB Close・Lock解放の開始余裕`B_clean`を要求する。B_cleanの具体値はPi 5実機検証後に決定し、未評価の固定値を置かない。単調時計・Deadline・必要余裕を検証できなければCLEAN開始を許可しない。

開始余裕不足・開始前Deadline超過・Drain未完了・Recovery未完了・単調時計異常・DB不明ではCLEANを開始せずRUNNINGを維持し、既存DB Close・Lock解放を可能な範囲で進める。全体Deadlineは延長せず、期限内終了不能なら既存異常終了経路へ進む。CLEAN成功後のDB Close失敗はCLEAN成立とClose失敗を区別して記録し、Markerを無条件に書き戻さない。

better-sqlite3の同期処理・開始後の同期COMMITが長時間停止し得る。JS Timerで安全に強制中断できるとせず、B_cleanを10秒以内完了の保証にしない。危険な強制Rollback・無条件再試行・成功推測は禁止し、Commit unknownはR-01に従う。現行installShutdown()のTimerと、今回採用する単調時計Deadline / CLEAN開始判定は実装状態を区別する。

HTTP開始権限取得とSTOPPINGを同じ同期境界で直列化し、開始先行ならIn-flightとしてDrain、STOPPING先行なら新規開始拒否とする。Quota Commit済み・HTTP未開始なら消費を保持して未送信終了できる。Fastify Lifecycle、Connection Coordination、DB所有権、F-03停止完了条件は維持し、Startup / Shutdown / Recoveryは同じ適格性・証拠失効条件を参照する。

<a id="pr-c-c-impl-5b4-d01"></a>

##### D-01：Lifecycle / Schema v3 / 明示Migration（確定設計・未実装）

PR #51反映済みmain `96e29396b95a1ea02ee06589331230656ef77fd0`を基準にD-01〜D-03を確定設計として記録する。v2の既存6 Table・Index・Quota Metadata / Consumptionを変更せず、v3で以下の4 Tableを追加する。DDLは今回承認された定義であり、実DBへの適用・実装・試験完了ではない。

```sql
CREATE TABLE backend_lifecycle (
    lifecycle_key INTEGER PRIMARY KEY NOT NULL
        CHECK (lifecycle_key = 1),
    state TEXT NOT NULL
        CHECK (state IN ('RUNNING', 'CLEAN')),
    boot_id TEXT NOT NULL
        CHECK (length(boot_id) > 0),
    generation INTEGER NOT NULL
        CHECK (
            typeof(generation) = 'integer'
            AND generation >= 1
            AND generation <= 9007199254740991
        )
);
```

lifecycle_key=1のSingletonとし、通常StartupでLifecycle行を自動生成・修復しない。Boot IDのUUID形式・正規化・比較はBackendで検証する。MigrationでRUNNING / Gen 1 / Migration時OS Boot IDを初期化し、Migration Gen 1にはStartup親を作成しない。Boot ID取得方式はPR-C-2A検討時に承認済みとし、Linuxの`/proc/sys/kernel/random/boot_id`を固定取得元とする。末尾の1改行を除去し、8-4-4-4-12桁の16進数UUID形式を検証して小文字化する。読取不能・不正値・Linux以外ではMigrationを拒否し、環境変数・固定値・乱数による代替はしない。初回StartupはGen 2、その後の通常StartupはGenerationを正確に1増加する。CLEAN更新では増加しない。上限9007199254740991に達したらStartupを拒否し、巻戻し・再利用しない。

CLEANは安全な停止とRecovery適格性のMarkerで、HTTP成功・送信許可ではない。R-01のBoot ID・Generation拘束・更新正確に1件・結果不明保護、CanMarkCleanとCanStartCleanTxを維持する。R-03の共有10秒単調時計Deadline・実機計測待ちB_cleanを維持し、同期COMMITの強制中断・期限内完了保証をしない。R-01のSQL例のlifecycle_keyパラメータは本DDLのSingleton値1に拘束する。

**v2→v3 Migration契約**

- 管理者の明示操作・専用EX Lock下でのみ実施する。通常Startupで自動Migrationしない。
- 既存v2 Schemaを事前検証し、書込み前にWAL + synchronous=FULLとFK有効化を設定・検証する。v3の共有ConnectionもFULLを要求する。
- 4 TableのDDL追加、LifecycleのGen 1初期化、user_version=3を同一Transactionで確定し、前後Schemaを検証する。Quota履歴・Metadataを削除・初期化しない。
- Commit unknownを成功と推測せず、Version・Schema・初期化状態とTransaction状態を既存規則で安全に照合する。不明なまま再実行・自動修復しない。旧Release非互換、DB / WAL Backup・Rollback管理条件は12.4を維持する。
- Schema Validatorは4 Tableの列・制約・PK / FKを厳密に検証する。backend_lifecycleとstartup_generationsのINTEGER PRIMARY KEYはSQLiteの自動Indexを生成しないため、現行「各TableにPK Indexが1件ある」前提をそのまま流用しない。複合PKとFKも定義に従って検証する（[SQLite CREATE TABLE](https://www.sqlite.org/lang_createtable.html)）。

FULLでもStorage故障・管理外Restore・Provider計上遅延の完全保証にはならない。新規DBの明示Provisioning手順と既存v2からのUpgradeを混同せず、通常起動の自動作成・履歴修復禁止を維持する。

<a id="pr-c-c-impl-5b4-d02"></a>

##### D-02：Startup親子・Generation・Startup Transaction（確定設計・未実装）

```sql
CREATE TABLE startup_generations (
    generation INTEGER PRIMARY KEY NOT NULL
        CHECK (
            generation >= 2
            AND generation <= 9007199254740991
        ),
    boot_id TEXT NOT NULL
        CHECK (length(boot_id) > 0),
    previous_state TEXT NOT NULL
        CHECK (previous_state IN ('RUNNING', 'CLEAN')),
    previous_boot_id TEXT NOT NULL
        CHECK (length(previous_boot_id) > 0),
    previous_generation INTEGER NOT NULL
        CHECK (
            typeof(previous_generation) = 'integer'
            AND previous_generation >= 1
            AND previous_generation <= 9007199254740990
        ),
    CHECK (generation = previous_generation + 1)
);
```

previous_state / previous_boot_id / previous_generationはStartup直前に取得した前回Lifecycle証拠であり、Recovery承認・送信許可ではない。Gen 2以降、Startupごとに親レコードを追加する。

startup_provider_boundariesの完全なCREATE TABLEは[D-04の正式統合DDL](#pr-c-c-impl-5b4-boundary-final-ddl)だけを正本とする。先行PR #52にある3カラム追加前の基準定義は同PRの履歴から参照できるが、本書に重複掲載せず実装対象としない。

追加3カラム、PK / FK / CHECKを含む4 Table構成は維持する。PR #52のBranch・PRを変更せず、PR #55内でBoundary DDLを一本化した。

Startup境界は確定後不変とし、後からUPDATEしない。全管理対象Providerについて次の分類を行い、UNPROVISIONED / NULLとPROVISIONED / 0を区別する。

| Metadata | Consumption | Startup境界 |
|---|---|---|
| なし | なし | UNPROVISIONED / NULL |
| あり・構造正常 | 0件以上、Sequence整合 | PROVISIONED / last_sequence |
| なし | あり | Fail Closed |
| あり・構造不正 | 任意 | Fail Closed |

**DDLとBackend検証の境界**：PROVISIONED分岐へのcutoff_sequence IS NOT NULL追加は今回のChatレビューで承認済みの正式採用であり、未決定事項ではない。UNPROVISIONED / NULLは許容し、PROVISIONED / NULLはDDLのCHECK制約で拒否する。PROVISIONEDは非NULLかつ0〜9007199254740991、他のprovider_stateは既存の列CHECKで拒否する。SQLiteではCHECK式がNULLでも制約違反にならないため、明示的な非NULL条件を要求する（[SQLite CHECK constraints](https://www.sqlite.org/lang_createtable.html)）。BackendでもProvider状態・cutoffの整数範囲・MetadataとConsumptionとの一致を独立に検証し、不正をFail Closedとする。DDL制約の成立だけではStartup履歴の完全性を証明しない。

Startup後F-01のCommit成功が確定した場合、永続Startup境界は更新せず、今回Process内にRuntime Provisioning境界cutoffSequence=0を生成する。F-01 Commit unknownではRuntime境界を発行せず対象ProviderをFail Closedとする。後続RangeのFKは元のStartup Provider境界を参照し、実効cutoffの評価だけRuntime境界を使用する。

**Preflight**

専用EX保持、厳密なSchema v3一致、WAL / FULL / FK有効、正常Connection・未解決Transactionなしを確認する。Lifecycleは正確に1行でState・Boot ID・Generationが妥当、OS Boot ID取得・検証成功を要求する。Startup親履歴がGen 2から現在Genまで連続しLifecycleと整合すること、管理対象Provider集合と履歴構造の整合、Generationの安全な+1、新規Tx-Q / Provider HTTP禁止を確認する。Gen 1はMigration直後で親なしというD-01の例外に従う。

**Transaction内の全履歴検証：案Aを採用**

BEGIN IMMEDIATEの単一Transaction内で以下を行う。事前Readだけで正当化せず、全Consumptionの構造・Sequence連続性をこのTransaction内で検証する。

1. 前回Lifecycleを再取得・検証する。
2. 全管理対象ProviderのMetadata・全Consumptionの構造とSequence連続性を検証する。
3. ProviderごとのStartup Cutoffを確定する。
4. Startup親へ今回Generation・前回Lifecycle証拠をINSERTする。
5. 全管理対象ProviderのStartup境界をINSERTする。
6. 境界件数と期待Provider集合の完全一致を検証する。
7. 前回State・Boot ID・Generationを条件にLifecycleを今回Boot ID・今回Generation・RUNNINGへUPDATEする。
8. UPDATE件数が正確に1件であることを確認する。
9. COMMITする。

Lifecycle更新・Startup親・全Provider境界はAtomicに確定する。Timestamp TrustとRecovery適格性はこの構造検証と混同せず、Post-Commitで別評価する。

| Startup結果 | 今回Processの扱い |
|---|---|
| Commit成功確定 | 今回Startup証拠を採用。これだけで送信しない |
| Rollback確定 | Startup失敗・送信禁止 |
| Commit unknown | 今回Startup証拠を採用せずFail Closed |
| Connection不明 | 新規Transaction禁止 |

同一ProcessでStartupを無条件再試行しない。次回StartupではLifecycle・Startup親子・Quota履歴を独立検証する。前回RUNNINGや前回CLEANのOS Boot差を理由に毎回管理者隔離せず、MVP自動復旧条件を独立検証する。CLEAN・同一OS BootでもClock / History / Quota等の必要条件は省略しない。DB / Lifecycle不整合はFail Closed。R-01の「前回CLEAN Commit unknownと次回DB検証の独立性」を維持する。

（#117で廃止した案Dの記録）案Dの旧履歴はStartup Commit成功に加え、固定境界・単調時計連続性・各Window開始時点の証拠を確認し、1分・65分・25時間を窓別独立管理する。証拠失効時は該当待機を未完了とする。Process再起動では待機証拠を引き継がない。現行は[Q-01](#quota-simplification-issue-117)に従う。管理者隔離25時間は別起点・別証拠のまま維持する。

<a id="pr-c-c-impl-5b4-d03"></a>

##### D-03：Clock異常Range・History分類・保守的Quota評価（確定設計・未実装）

**#117で改訂**：本節のうちQuotaの計数（H_old・Rangeの窓別待機と全件計上、`C_w`の式、各Rangeの待機）は[Q-01](#quota-simplification-issue-117)で置き換えた。Range・Gate閉鎖・Drainの手順は維持する。

```sql
CREATE TABLE history_uncertain_ranges (
    provider_key TEXT NOT NULL
        CHECK (length(provider_key) > 0),
    generation INTEGER NOT NULL
        CHECK (typeof(generation) = 'integer'),
    range_id INTEGER NOT NULL
        CHECK (
            typeof(range_id) = 'integer'
            AND range_id >= 1
            AND range_id <= 9007199254740991
        ),
    start_sequence INTEGER NOT NULL
        CHECK (
            typeof(start_sequence) = 'integer'
            AND start_sequence >= 1
            AND start_sequence <= 9007199254740991
        ),
    end_sequence INTEGER NOT NULL
        CHECK (
            typeof(end_sequence) = 'integer'
            AND end_sequence >= start_sequence
            AND end_sequence <= 9007199254740991
        ),
    PRIMARY KEY (provider_key, generation, range_id),
    FOREIGN KEY (generation, provider_key)
        REFERENCES startup_provider_boundaries(
            generation, provider_key
        )
);
```

**Rangeの永続境界とRuntime証拠の分離**

- RangeはProvider・Generation・Range IDで識別し、(generation, provider_key)の複合FKでStartup Provider境界に拘束する。FK有効化と検証は必須。
- 非空区間だけ永続化し、Range境界は確定後不変。通常運用でUPDATE・DELETE・統合しない。Range IDはProvider・Generation内で単調増加し、再利用しない。
- 非重複・Runtime Valid証拠との非重複・全Consumptionの一意分類はRepository Transaction内で検証する。DDLだけで保証済みとはしない。
- 登録条件は `cutoffSequence < startSequence <= endSequence <= lastSequence`。Startup時UNPROVISIONEDで後からF-01成功したProviderはD-02のRuntime Cutoff 0を使用する。
- 待機開始時刻、待機完了状態、Valid区間はDBへ永続化しない。R-02の範囲に紐づく窓別証拠は今回Process内だけで保持する（窓別証拠は#117で廃止）。

**Clock異常Rangeの検証・確定順序**

1. Clock Trustを失効させる。
2. Provider Gateを同期的に閉じ、新規Tx-Q / HTTPを禁止する。
3. Runtime Valid証拠を凍結する。
4. 進行中Tx-Q・HTTP Adapter所有処理をDrainする。
5. Drain後の最終Sequenceを取得する。
6. 全Consumptionを検証し、不確実Sequence区間を固定する。
7. 既存Range非重複、Valid証拠非重複、分類漏れなしを確認する。
8. RangeをTransactionでINSERTし、Commit成功を確認する。
9. ~~Range別・窓別の単調時計待機証拠を開始する。~~（#117で廃止。この手順は行わない）
10. Clock / History / Quota / Recoveryを再検証し、全条件成立時のみ再開候補とする。

開始境界は最後の信頼確認Sequenceとの対応が保証できる場合のみlastTrustedSequence+1を使用する。保証できなければ影響範囲を保守的に拡大し、安全な分類を構築できなければFail Closed。壁時計Timestampの逆算・検出時lastSequenceだけで境界を推測しない。

Drain失敗はRange確定禁止、Commit unknownはRange確定証拠を発行せずFail Closed。分類漏れ・未解決ConnectionもFail Closed。Range確定前のProcess停止はRUNNING維持とし、次回はStartupで履歴・境界を検証しPlan Dで保守計上する。確認できない不整合は手動対応とし、Clock回復だけで過去の不確実履歴をValidへ昇格させない。

**Runtime Valid証拠とQuota合算**

以下の表・式・待機は、Quotaの計数について[Q-01](#quota-simplification-issue-117)で置き換えた（#117）。

| 区分 | 証拠・窓評価 |
|---|---|
| H_old | 今回Startup Cutoff以前。案Dの各窓待機未完了では全件計上、完了窓だけ除外可能 |
| H_new_valid | 今回ProcessでClock TrustとTx-Q Commit成功に基づくRuntime Valid証拠がある履歴。Timestampと暫定2秒で評価 |
| H_new_uncertain | 確定Range内の履歴。範囲別・窓別の待機中は全件計上、完了窓だけ除外可能 |

Runtime Valid証拠はTx-Q Commit成功後にのみ生成し、Clock異常との競合を同期的に制御する。永続化せず、生成失敗・Commit unknownではValid扱いせずFail Closed。凍結・分類・Range登録の具体型は後続実装で詳細化し、固定historyComplete=trueで既存Guardを通過させない。

`C_w = C_old,w + C_valid,w + Σ C_uncertain_i,w`

各Rangeの待機は1秒窓=1分、60分窓=65分、24時間窓=25時間で独立する。Clock回復後の再開は**案Aを採用**し、Range待機未完了でも未完了分を全件計上した保守的Quota評価とClock / History / Recovery等の独立条件がすべて成立すれば送信再開候補にできる。管理者承認後25時間隔離中の送信・CLEAN禁止は別条件として維持する。再開候補とCLEAN適格性は同義ではなく、R-01のCLEAN条件を緩めず、D-04のU-02 / U-03に従い、送信再開候補と管理者隔離・CLEAN適格性を別々に判定する。

Clock再異常でも単調時計継続性が保証されれば既存Range待機証拠は維持可能、継続性不明なら失効する。新しい不確実Consumptionがあれば新Rangeを追加し、なければ空Rangeは作らない。既存境界を変更せず、Clock回復だけで失効証拠を復活させない。再起動ではRuntime証拠を引き継がず、旧履歴を新Startup Cutoffで案D評価する。旧Range記録がDBに残っても、前Processの待機完了を復元したとはしない。


Lifecycle / Startup / Rangeの各RepositoryはBackendStoreの単一Connectionを借用し、既存connection-coordination.tsのbusy / connectionUnresolved / blockedに従う。新しい専用DB Connectionや安全性を迂回するWriterを追加しない。

<a id="quota-simplification-issue-117"></a>

##### Q-01：Quota計数の簡素化（窓別の保守的待機の廃止）（[Issue #117](https://github.com/rinYamano211/home-digital-signage/issues/117)。設計確定・実装済み（PR #119）・Pi実機確認済み（PR #120））

本節は、D-03・D-04・P0-1・P0-2・R-02・R55-04・4B-3のうち、**Quota窓の計数**に関する規定を置き換える。本書の他の節にある案D（Plan D）の窓別待機・全件計上・`C_w = C_old,w + C_valid,w + Σ C_uncertain_i,w`の記述は、本節が優先する。

**背景**：2026-11-21、#12の実機検証中にBackendを再起動（14:13:38、手動のRollback）した後、90分以上、降雨を取得しなかった。旧履歴（`cutoffSequence`以前）を時刻を見ずに全件計上するため、400件以上（5分周期で約33時間の稼働）あると、24時間窓（上限400件）が埋まったとみなし、再起動のたびに約25時間取得しない。家庭用MVPとして可用性に欠ける過剰な設計と判断した（ユーザー判断、2026-11-21）。

**計数の規則**

| 項目 | 規則 |
|---|---|
| 評価の前提 | 現在の時計がClock TRUSTED（既存の送信条件）。TRUSTEDでなければ、今と同じく新規Tx-Q・HTTPを行わない |
| 対象の行 | Providerの全Consumption。H_old・H_new_valid・H_new_uncertain（Range内）を区別しない |
| 窓の評価 | 各行の`t = reserved_at_ms`と暫定2秒マージンで、対称の包含規則（`now`と`t`の差の絶対値が`窓幅 + 2秒`以下）により評価する。過去の行（`t ≤ now`）では、既存の規則（`now − t ≤ 窓幅 + 2秒`）と同じになる |
| 未来の時刻の行 | `t > now`の行は、`t − 窓幅 − 2秒`から`t + 窓幅 + 2秒`までの間だけ数える（1行が数えられる期間は、最長で窓幅の約2倍）。BLOCKEDにしない。窓幅より先の未来の行は、その時点では数えない |
| 時刻の値の検証 | Timestampの順序の逆転・未来・`initializedAtMs`以前を理由にBLOCKEDにしない。行ごとに評価する |
| 上限・マージン | 1秒1件・60分20件・24時間400件、暫定2秒は変更しない |

`C_w = |{ c ∈ 全Consumption : |now − c.reserved_at_ms| ≤ w + 2秒 }|`

未来の行の扱いは、ユーザー判断（2026-11-21、PR #118のレビュー）で対称の窓を採用した。不採用の`t = min(reserved_at_ms, now)`では、未来の行が時刻を過ぎるまで数え続ける。時計が進んでいた量をXとすると、1秒窓（上限1件）が約Xの間ふさがり、長時間待たないという#117の目的に合わない。

**廃止するもの**

- 案Dの窓別待機（1秒窓=1分、60分窓=65分、24時間窓=25時間）と、Range別の待機
- Wait証拠（`HISTORY_WAIT_MS`・`WindowWaitEvidence`）による行の除外と、それに必要な待機開始・失効の規則
- 管理者復帰の条件にある「案Dの1分・65分・25時間すべて完了」（案Dを廃止するため）

**維持するもの**

- Schema v3（**Schema変更・Migrationなし**）、Startup Boundary・Fingerprint（quota-history-v1）・Lifecycle
- Clock異常時のGate閉鎖・Drain・Rangeの記録の手順（D-03）。Rangeの記録は残すが、Quotaの計数には使わない
- 構造の検証（Sequenceの欠落・重複、Metadata・境界・DBの不整合）でのFail Closed
- Tx-Qでの送信前の記録、Tx-Q内の再評価、F-01（Provisioning）の確認
- CLEANの条件（R-01）、管理者認可・独立25時間隔離（D-04 U-03。重大不整合の例外的な手動経路で、未実装・Future）

**理由とトレードオフ**

- 取得は5分周期で、1時間12件・1日288件である。上限（20件・400件）に対して約1.4〜1.7倍の余裕がある。再起動しても保存済みの`nextAttemptAt`があるので、すぐには再取得しない。時刻が多少ずれても上限に届きにくい。
- Schema・Migrationが要らず、変更が最も小さい。待機の仕組み自体を撤去するコードの整理は、必要なら別のIssueとする。

**残るリスク（確認した制限）**

- 時計が遅れていた時期の行は、実際より古く見えるため、実際の消費量を少なく数えるおそれがある。この過少計上の可能性を受け入れる。
- 窓幅より先の未来の時刻の行（時計が大きく進んでいた時期の行）は、その時点では数えないため、同じく過少計上になりうる。
- 過少計上により、Provider側のQuota制限に抵触する可能性がある。HTTP 429を受信した場合は、既存のBackoff・Retry-Afterの処理で扱う。Provider側の拒否の動作や、利用制限・アカウントへの影響の詳細は保証しない。
- Tomorrow.ioの窓定義には厳密に追従しない（21.9の簡略化No.6）。

**検討して採用しなかった案**

| 案 | 内容 | 採用しない理由 |
|---|---|---|
| 封印 | 正常停止時に、Valid証拠のある行を永続化する | クラッシュ・電源断の後は25時間待つ |
| 単調時計＋予約時の証跡 | 同じOS Bootでは単調時計、それ以外は予約時のClock Trustの証跡で評価する | Schema v4・Migration・Fingerprint v2が必要で、MVPには過剰。移行後の1回は25時間待つ |
| 待機の短縮 | 案Dを残し、待機時間だけ短くする | 待機の仕組みと根拠のない待機時間が残る |
| 現行の維持（21.9の方針A） | 保守的な待機を受け入れる | 長時間稼働後の再起動で約25時間、降雨が出ない |

**時刻の進行と再評価（未来の時刻の行）**

対称の窓では、時刻が進むと件数が減るだけでなく、未来の時刻の行が`t − 窓幅 − 2秒`に達して窓に入ることで、件数が増える場合もある。この性質は次のように扱い、規則・上限・マージンは変えない。

| 観点 | 扱い |
|---|---|
| 上限の判定 | 予約の可否は、Tx-Q内の最新の`now`と全Consumptionで数えた件数で決める（U02-04）。事前評価・通知・`recheckAtMs`は送信許可ではない。各窓の件数が上限に達していれば、未来の行があっても予約しない |
| `recheckAtMs`の算出 | 上限に達している窓ごとに、数えている行を退出時刻（`t + 窓幅 + 2秒 + 1ms`）の早い順に並べ、件数が上限未満になる最初の退出時刻を求め、窓の間の最大値を使う（既存の`max`の扱いと同じ）。Timestampの順序はSequenceの順序と一致しないことがあるので、Sequenceの順序を時刻の順序とみなさない |
| 未来の行が後から入る場合 | 上の算出は、その後に窓へ入る行を考えないので、実際の解除時刻の下限になる。通知が早すぎることはあっても、遅すぎることはない。到達時になお上限なら、Tx-Q内で`quota_blocked`となり、その時点の`recheckAtMs`を算出し直す |
| 長時間の停止 | 未来の行1件が数えられる期間は最長で約`2 ×（窓幅 + 2秒）`なので、停止は有限である。`recheckAtMs`を算出できない場合は、契機C（5分）で再評価する |
| 予約後に入る未来の行 | 予約の時点で上限未満でも、その後に未来の行が窓へ入り、記録上の件数が一時的に上限を超えることがある。予約の時点の判定は守っているため、既存の過少計上のリスク（時計がずれていた行の扱い）に含めて受け入れ、先読みの判定は追加しない |

**Recovery・Lifecycle・Send Gateとの関係**

Q-01が廃止するのは、Quotaの計数に使う窓別待機だけである。Recovery・CLEAN・Send Gateの安全条件は緩和しない。

| 対象 | Q-01の後の扱い |
|---|---|
| Recovery完了・Send Gate開放 | 廃止前から、Wait完了は条件ではなかった（D-03の再開案A、4B-3「Wait全窓完了を一律の必須条件にしない」）。Drain完了、Range Commitの成功、History評価がBLOCKEDでないこと、RuntimeHistoryの再開、Clock TRUSTED、Recovery停止理由の解除、管理停止なしは、すべて維持する。Quotaに余裕があることだけを理由に、Recovery停止理由を解除せず、Gateを開かない |
| CLEAN適格性（R-01〜R-03） | 変更しない。History TRUSTEDは、旧履歴・不確実範囲がない分類に基づく判定であり、Waitの完了とは無関係である。RecoveryCleanEligibleの「Clock異常履歴の隔離未完了」・「Clock不確実履歴未解決」・「未完了Range」は、Rangeの確定（Drain・境界検証・Commit）が未完了であることを指す。CONSERVATIVEの送信候補とCLEAN適格性は、引き続き別に判定する |
| 管理者承認後の独立25時間隔離（D-04 U-03） | 維持する。廃止した案Dの24時間窓の待機（25時間）とは別の起点・証拠である。管理者復帰の条件から「案Dの全窓完了」だけを外し、承認・隔離25時間・再検証の条件は維持する |
| Wait Evidence | 後続の実装で、生成・検証を必須としない。`WindowWaitEvidence`・`HISTORY_WAIT_MS`・`recheckHint()`の待機期限（4B-3の再評価契機B）は、Quotaの計数に使わない。撤去するかどうかは実装PRの判断とし、範囲外の整理はしない |
| 再評価の契機 | 全Consumptionが時刻で評価されるので、Quota抑止の解除時刻は契機A（`recheckAtMs`）で算出する。算出できない場合は契機C（5分の周期）を使う |
| 計数規則の一致 | Gateの事前評価・Startup後の評価・Tx-Q内の再評価は、同じQ-01の規則で数える。事前評価だけで予約しない（U02-04）ことは維持する |

**受入条件（実装PR）**

既存の受入条件（D-03の手順、4B-3、[検証文書](verification/c-impl-5b4-history-trust-restart-recovery.md)）と重なるものは、回帰の確認として扱う。


- 400件以上の旧履歴がある再起動の後、各窓の上限に達していなければ、Clock TRUSTEDとGate・Recoveryの再開条件の成立後すぐに予約できる（窓別待機がない）
- 未来の時刻・順序が逆転した行があっても、BLOCKEDにならず、上の規則で数える
- 上限（1 / 20 / 400）を超える予約が起きないことを単体テストで確認する
- 構造の不整合では、今と同じくFail Closedになる
- Clock TRUSTEDからUNTRUSTEDへの遷移で、新規Tx-Q・HTTPが停止する（D-03の手順1〜3の回帰確認）
- Clock回復の後、Quota窓をQ-01の規則で再評価し、上限に達していなければ再開候補になる（Wait完了を待たない）
- Gateの事前評価・Startup後の評価・Tx-Q内の再評価で、同じ履歴に対する窓の件数が一致する
- 未来の時刻の行が`t − 窓幅 − 2秒`ちょうど・その1ms前・`t + 窓幅 + 2秒`ちょうど・その1ms後で、数える・数えないが規則どおりになる（1秒窓・60分窓・24時間窓）
- 事前評価の後、Tx-Qまでの間に未来の行が窓へ入って上限に達した場合、Tx-Q内の再評価で予約しない
- 上限に達している窓の`recheckAtMs`が、Timestampの順序がSequenceの順序と異なる履歴でも、退出時刻の順で正しく算出され、実際の解除時刻より遅くならない
- `recheckAtMs`の到達時に、未来の行が入って上限のままなら、送信せず次の`recheckAtMs`を算出する
- 未来の時刻の行があっても、対称の窓で数えた件数が上限に達していれば予約を許可しない。未来の行1件で、1秒窓が約6秒（2 ×（1秒 + 2秒））を超えて止まらない（境界値を含む）
- Recovery未完了（Drain・Range Commit・History再評価・RuntimeHistory再開のいずれかが未完了）の状態では、Quotaに余裕があっても、Send Gateを開かない（4B-3「Recovery停止理由の保持とGate開放」の回帰確認）
- Raspberry Piで、長時間稼働後の再起動から降雨の取得が再開することを確認し、`docs/verification/`へ記録する

<a id="pr-c-c-impl-5b4-d04"></a>

##### D-04：History Trust Interface・Restart Recovery・管理者認可（採用方針確定・実装未完了）

D-01〜D-03とR-01〜R-03を前提に、U-01 / U-02 / U-03およびD04-R01〜R07の採用方針を整理する。文書の設計確定とコード実装・受入試験・実機検証は区別する。先行PR #52のHead `d5eb375f3187c4a0bf5a71376ca3dd39a83b4f28`を基準とする積み重ねPRであり、PR #52の変更をmain反映済みとは扱わない。新しいTable、管理コマンド、独立管理Service、Web管理画面は追加しない。

**U-01：Schema / Migration / Startupの接続**

Schema v2の6 Tableを維持し、D-01〜D-03のbackend_lifecycle / startup_generations / startup_provider_boundaries / history_uncertain_rangesをv3に追加する。Migrationは専用EX下の明示操作に限定し、通常Startupで自動実行しない。WAL + synchronous=FULLを必要な書込み前に設定・検証する。Migration Gen 1は初期隔離用で、通常Startupの親を持たず、最初の通常StartupはGen 2を使用する。Generationを進めただけでRecovery承認・隔離・再検証を済ませたことにしない。

| 識別子 | 意味・責務 |
|---|---|
| OS Boot ID | OSの起動を識別する。Backend Process再起動とは別 |
| Process Instance ID | 今回Backend Processを識別し、メモリ証拠・Tokenを拘束する。OS Boot IDや永続Generationの代用にしない |
| Startup Generation | 成功確定したStartupの永続境界。D-01の安全整数範囲と正確な+1を維持 |

Startupは前回Lifecycleだけでなく過去Startup Boundaryと対応履歴を検証してから、今回RUNNING境界を保存する。過去不整合を新Boundaryの上書き・新Generation採番で解消しない（D04-R01）。Startup Generation・全Provider Boundary・Lifecycle更新をD-02の単一TransactionでAtomic確定する。Schema・履歴不整合、Commit unknownはFail Closed。境界Commit成功は送信許可でも過去Recovery制約解除でもなく、Post-CommitにClock・History・Quota・Recovery・管理停止を独立評価する（D04-R04）。

**Fingerprint照合範囲：案Aを正式採用**

個人利用MVPとして、Startup時のFingerprint再計算は原則Providerごとの直前の有効なStartup Boundaryに限定する。全世代それぞれについて全Consumptionを再Hashしない。D04-R01の過去検証は以下の範囲で行い、今回の境界保存前に確定する。

1. Startup Generationの親子関係・連続性とLifecycleの構造を検証する。
2. 各Providerの直前Startup Boundaryを特定し、構造と有効性を検証する。異常な直前Boundaryを飛ばして都合のよい古いBoundaryを選択しない。
3. 直前Boundaryの保存済みMetadata Snapshotとcutoff_sequenceを取得する。現在Metadataで過去値を代用しない。
4. cutoff_sequence以下のConsumptionをsequence昇順で読み取り、quota-history-v1の確定バイト列でSHA-256を再計算する。UNPROVISIONEDは既定のMetadata不在・COUNT 0を使用し、PROVISIONED / 0と区別する。
5. 保存済みhistory_fingerprintと照合し、不一致・欠落・再現不能はFail Closedとする。
6. cutoff後を含むConsumption全件の構造・Sequence連続性・履歴完全性・Metadata整合性をD-02のStartup Transaction内で検証する。
7. 直前cutoff後のConsumptionも含め、[Q-01](#quota-simplification-issue-117)の規則と既存Quota Guardで計上する。新規Quota予約Transaction内の全条件再評価を省略しない。

直前cutoff以前のConsumptionと保存Fingerprintの整合性を検証する一方、より古いBoundary Snapshot / Digest自体の改変を網羅的に検出するものではなく、古いBoundaryごとのFingerprint再計算は必須としない。直前cutoff後のConsumptionは当該Fingerprintの対象外であり、構造・Sequence検証と保守的Quota計上で扱う。形式を保った対象外履歴の改変までHashで検出できるとはしない。外部Sender不在・実HTTP送信回数も証明しない。個人利用MVPとしてこの保証上の限界を理解して案Aを採用し、新Table・カラム・キャッシュ・Versionを追加しない。

**U-01 / D04-R05：履歴Fingerprint**

以下は追加承認を含むD04-R05の最終符号化仕様であり、R55-01の統合DDLと併せて実装対象とする。**設計確定・実装未完了・検証未実施**を区別する。

| 項目 | 確定仕様 |
|---|---|
| Version / Hash | quota-history-v1 / SHA-256 |
| Metadata | provider_key、history_status、initialized_at_ms、cutoff時点のlast_sequence |
| Consumption | sequence、reserved_at_ms。sequence昇順、cutoffを超える行を含めない |
| 文字列 | UTF-8、Unicode正規化なし。Lengthは文字数ではなくバイト数 |
| 整数と件数 | 非負10進ASCII。ゼロは0、先頭ゼロ・プラス記号・小数点なし。SQLite INTEGERとJavaScript安全整数の共通範囲内 |
| フィールド符号化 | TypeTag（1バイト）+ Length（4バイト符号なしBig Endian）+ Value（Lengthバイト） |
| Digest表現・保存先 | 小文字64桁Hexをstartup_provider_boundaries.history_fingerprintへ保存 |

フィールド間へ区切り文字・空白・改行を挿入しない。整数はIEEE 754のバイナリ表現を使わずASCIIで符号化する。既存Timestamp・SequenceのSemantic Validationは緩めない。件数は実際に符号化するConsumption行数と一致させる。

| 型 | TypeTag | Value |
|---|---|---|
| STRING | 0x01 | UTF-8バイト列 |
| INTEGER | 0x02 | 非負10進ASCII |
| NULL | 0x03 | 空、Length=0 |
| METADATA_ABSENT | 0x04 | 空、Length=0 |
| COUNT | 0x05 | 非負10進ASCII |

NULLは `03 00 00 00 00`、METADATA_ABSENTは `04 00 00 00 00`。同じ長さ0でもタグが異なる。NULLを許可しないフィールドのNULLはFail Closedとし、Metadata不在を複数のNULLフィールドで代用しない。

**PROVISIONEDの符号化順序**

1. Version：STRING quota-history-v1。
2. provider_key：STRING。
3. history_status：STRING。
4. initialized_at_ms：INTEGER。
5. cutoff時点last_sequence：INTEGER（保存済みcutoff_sequence）。
6. Consumption件数：COUNT。
7. sequence昇順の各行でsequence：INTEGER → reserved_at_ms：INTEGER。

**UNPROVISIONEDの符号化順序**

1. Version：STRING quota-history-v1。
2. METADATA_ABSENT（Length=0）。
3. Consumption件数：COUNT、値0。

UNPROVISIONEDではMetadata4フィールドとConsumption行を出力しない。PROVISIONED / 0はMetadata4フィールドとCOUNT 0を符号化し、Metadata不在と区別する。

**過去値・保存・再計算**

過去Metadataは保存済みBoundary Snapshotから再構成する。provider_keyは既存列、history_statusはhistory_status_snapshot、initialized_at_msはinitialized_at_ms_snapshot、last_sequenceはcutoff_sequenceを使い、現在のMetadata値で過去値を代用しない。cutoffまでのConsumptionをsequence昇順で検証・符号化し、上記バイト列のSHA-256を小文字64桁Hexとしてhistory_fingerprintへ保存・照合する。

Snapshot・cutoff・Fingerprintは同一Startup TransactionでAtomic保存する。過去Fingerprintの照合は新Boundary保存前に行い、履歴欠落・不整合・再現不能・Digest不一致・Commit unknownはFail Closed。現在Metadataで推測Backfill、自動修復、境界上書きによる救済を行わない。

<a id="pr-c-c-impl-5b4-boundary-final-ddl"></a>

**R55-01：startup_provider_boundaries統合後の正式DDL（最終実装対象）**

D-01〜D-03節のDDLは先行PR #52の基準定義として維持する。以下は追加3カラムと承認済み制約を統合したD-04の正式CREATE TABLEであり、**実装・Schema Validator・明示v2→v3 Migrationが参照する最終定義は以下**とする。先行PR #52のBranch・DDL自体は変更しない。同じTableの別実体を作る指示ではない。

```sql
CREATE TABLE startup_provider_boundaries (
    generation INTEGER NOT NULL
        CHECK (typeof(generation) = 'integer'),
    provider_key TEXT NOT NULL
        CHECK (length(provider_key) > 0),
    provider_state TEXT NOT NULL
        CHECK (
            provider_state IN ('UNPROVISIONED', 'PROVISIONED')
        ),
    cutoff_sequence INTEGER,
    history_status_snapshot TEXT,
    initialized_at_ms_snapshot INTEGER,
    history_fingerprint TEXT NOT NULL
        CHECK (
            length(history_fingerprint) = 64
            AND history_fingerprint NOT GLOB '*[^0-9a-f]*'
        ),
    PRIMARY KEY (generation, provider_key),
    FOREIGN KEY (generation)
        REFERENCES startup_generations(generation),
    CHECK (
        (
            provider_state = 'UNPROVISIONED'
            AND cutoff_sequence IS NULL
        )
        OR
        (
            provider_state = 'PROVISIONED'
            AND cutoff_sequence IS NOT NULL
            AND typeof(cutoff_sequence) = 'integer'
            AND cutoff_sequence >= 0
            AND cutoff_sequence <= 9007199254740991
        )
    ),
    CHECK (
        (
            provider_state = 'UNPROVISIONED'
            AND history_status_snapshot IS NULL
            AND initialized_at_ms_snapshot IS NULL
        )
        OR
        (
            provider_state = 'PROVISIONED'
            AND history_status_snapshot IS NOT NULL
            AND history_status_snapshot IN ('ACTIVE', 'SUSPENDED')
            AND initialized_at_ms_snapshot IS NOT NULL
            AND typeof(initialized_at_ms_snapshot) = 'integer'
            AND initialized_at_ms_snapshot >= 0
            AND initialized_at_ms_snapshot <= 9007199254740991
        )
    )
);
```

既存PK / FK、provider_stateのNOT NULL・状態CHECK、cutoffの分岐CHECK（PROVISIONED時IS NOT NULLを含む）を維持する。追加カラムはhistory_status_snapshot / initialized_at_ms_snapshot / history_fingerprintの3つのみで、新Table・Version列・last_sequence重複列は追加しない。

UNPROVISIONEDはcutoff=NULL・Snapshot2項目=NULLだが、Metadata不在を符号化したFingerprintは必須。PROVISIONEDはcutoff=0でもSnapshot2項目を必須とし、ACTIVE / SUSPENDED、非負の安全整数Timestampを保存する。Backendでも型・整数範囲・Timestamp妥当性・Provider状態・Metadata / Consumption対応と履歴完全性を独立検証し、SQL制約成立だけで完全性を証明しない。

統合DDLは明示的v2→v3 Migrationが作成するTable定義へ組み込み、既存v2の6 Table・Index・Quota履歴を維持する。Gen 1ではBoundaryを作らず、通常Startup Gen 2から実SnapshotをAtomic保存する。旧基準v3を適用済みのDBが存在する場合は自動的な同Version修復・ALTER・Backfillをせず、別途明示対応を確認する。今回、Migration・DB操作は行わない。

**符号化例：PROVISIONED・履歴0件（提示仕様、実行検証未実施）**

```text
Version           = quota-history-v1
provider_key      = p
history_status    = ACTIVE
initialized_at_ms = 0
cutoff_sequence   = 0
Consumption件数   = 0
```

Hash入力のバイト列：

```text
01 00 00 00 10
71 75 6f 74 61 2d 68 69
73 74 6f 72 79 2d 76 31

01 00 00 00 01 70
01 00 00 00 06 41 43 54 49 56 45
02 00 00 00 01 30
02 00 00 00 01 30
05 00 00 00 01 30
```

表示上の空白・改行はHash入力に含めない。この例を独立実装で照合するテストベクトル、UNPROVISIONED、Consumption 1件の独立ベクトルを後続検証対象とする。期待Digestの独立検証・テストコード・実行結果は今回追加せず、上例を検証PASSの証拠としない。

FingerprintはDB内の履歴整合性確認に用いる。外部Senderの不存在、実際のHTTP送信回数、Provider側計上完了を証明しない。既存の管理外Restore検出限界・キー排他利用確認・レベルB残余リスクを変更しない。

**U-02：History Trust Interface（採用済み7項目）**

| ID | 契約 |
|---|---|
| U02-01 | History判定をTRUSTED / CONSERVATIVE / BLOCKEDの3状態で表す。既存Clock Trust型・DBのhistory_status・Recovery状態とは区別する |
| U02-02 | H_old / H_new_valid / H_new_uncertainを排他的に分類する。Quotaの計数は[Q-01](#quota-simplification-issue-117)に従う（Rangeごと・Windowごとの保守的計上は#117で廃止） |
| U02-03 | ~~単調時計の待機証拠はProcessメモリのみ。永続Rangeがあっても再起動前の待機完了を復元しない~~（#117で待機証拠を廃止） |
| U02-04 | Quota予約Transaction内でもTrustを再評価する。事前評価のみを送信根拠にしない |
| U02-05 | Clock / Recovery / Historyは独立判定。一つの回復で他の条件・停止理由を解除しない |
| U02-06 | 履歴不整合・必要証拠不足・分類不能ではFail Closed。固定historyComplete=trueでGuardを通過させない |
| U02-07 | 管理者隔離解除はU-03へ委譲し、History判定だけで解除しない |

| 状態 | 意味と禁止事項 |
|---|---|
| TRUSTED | 必要な履歴・Timestampの根拠を確認し、信頼できるWindow評価が可能。これだけでHTTP送信を許可しない |
| CONSERVATIVE | 履歴完全性、確定Range境界、排他的分類、Window別保守的計上が成立する場合だけ使用。不明履歴を便宜的に許可する状態ではない |
| BLOCKED | 上記の評価に必要な構造・完全性・境界・証拠を確認できない。新規Tx-Q・HTTPを許可しない |

CONSERVATIVEでのQuota計数は[Q-01](#quota-simplification-issue-117)に従い、全Consumptionを時刻で評価する（D04-R02は#117で改訂）。二重計上・過少計上を防ぐ。Clock回復だけで過去不確実Rangeを正常履歴へ再分類しない。Clock・Recovery・管理停止等が送信を禁止していれば、Historyが評価可能でも送信不可。TRUSTED / CONSERVATIVEの判定を従来のBooleanへ固定値で置換せず、既存Quota Guardとの結合を実装・検証対象とする。

**U-03：管理者操作・認可（採用済み8項目）**

| ID | 契約 |
|---|---|
| U03-01 | status / inspect / approve / cancelとBackend内RecoveryAdminServiceを維持。CLIはSQLiteを直接変更しない |
| U03-02 | ISOLATED / APPROVED_WAITING / REVALIDATING / RECOVEREDの復旧状態を用いる |
| U03-03 | inspectで暗号学的乱数32バイトの一回限りTokenを発行。初期有効期間5分を単調時計で判定し、再発行時は旧Token失効。approveの検証試行時に消費し、失敗後も再利用禁止 |
| U03-04 | TokenをProcess Instance ID、OS Boot ID、Startup Generation、Provider Key、cutoffSequence、History Fingerprint、diagnosisRevisionに拘束し、期限・境界を再確認する |
| U03-05 | ローカルUDSで管理者を認可。CLIのToken入力はコマンドライン引数に含めずstdinを優先。Token・APIキー等のSecretを監査ログへ記録しない |
| U03-06 | 管理者承認後の独立25時間隔離と再検証を要求する（Plan Dの窓別待機は#117で廃止） |
| U03-07 | cancelのRecovery承認に関する責務と、Provider永続管理停止SUSPENDEDを分離する。取消しをResume・SUSPENDED解除として扱わない |
| U03-08 | Token・承認はProcessメモリのみ。再起動・異常で失効し、確認不能ならFail Closed |

| 復旧状態 | 段階と安全条件 |
|---|---|
| ISOLATED | 管理者復帰が必要な隔離状態。承認なしで送信・CLEANを許可しない |
| APPROVED_WAITING | 認可・Token再検証後の承認が成立し、独立25時間隔離を待つ。Plan Dと開始点を混同しない |
| REVALIDATING | 必要な隔離・待機条件後にDB / Clock / History / Quota / Boundary / Providerキー排他利用を再検証する |
| RECOVERED | 必要な再検証が成立した復旧状態。Quota / Send Gate・他の停止理由・CLEAN適格性を迂回する許可ではない |

**diagnosisRevisionの最小定義**

diagnosisRevisionはBackend Process内の診断情報Revisionであり、inspect時の診断内容に対応する値をTokenへ拘束する。承認判断へ影響する診断情報が変化したら更新し、approve時に一致しなければTokenを拒否する。Process再起動ではTokenとRevisionを引き継がず、新規DBカラム・不要な永続化を追加しない。具体的な数値型・更新APIを今回追加固定せず、既存の他のToken拘束項目も削除しない。

**R55-03：cancelと復旧確定の競合**

| cancel時の現在状態 | 結果 |
|---|---|
| ISOLATED | ISOLATEDを維持し、Tokenを失効 |
| APPROVED_WAITING | ISOLATEDへ戻す |
| REVALIDATING | ISOLATEDへ戻す |
| RECOVERED | cancelを拒否 |

cancelとRECOVERED確定処理を直列化し、競合しても誤って送信可能と判定しない。ISOLATEDへ戻った後に古い再検証結果・承認を使ってRECOVERED確定を継続しない。RECOVERED後のProvider停止は既存SUSPENDEDを使用し、Recovery cancelで代用しない。cancelはQuota履歴の削除・初期化を行わず、進行中HTTPの取消し完了も保証しない。CLIは認可された要求をRecoveryAdminServiceへ渡し、DB直接変更・独自の承認確定を行わない。

**R55-04：Plan Dの待機開始証拠**

**#117で改訂**：Plan Dの待機は[Q-01](#quota-simplification-issue-117)で廃止した。以下のうち、管理者隔離25時間の規定だけを維持する。

Plan DはStartup境界Commit成功だけでは開始しない。対象履歴の固定境界確定、単調時計の連続性確認、対象Windowの待機開始時点確定の証拠を要求する。証拠が失効したWindowの待機は未完了として扱い、経過時間を推測・復活させない。管理者隔離25時間は正当なapprove成立後に開始し、Plan Dと起点・証拠を独立保持する（D04-R03）。承認だけで送信しない。cancel・失効・再承認時にも独立SUSPENDEDを維持し、他責務の停止理由を解除しない。再起動で承認・Tokenを引き継がず、StartupとRecoveryを再評価する。

UDSの接続成功・ローカル接続という事実だけで管理者と認めない。Peer Credentials取得とOS権限設定の実装可能性・失敗時動作を確認し、未確認・取得不能・認可不成立なら管理操作を許可しない（D04-R06）。Peer Credentialsの具体API、Socket配置・所有権、権限値は今回推測で固定せず、実装・実機検証事項とする。

**D04-R07：CLEAN適格性と隔離迂回禁止**

既存R-01〜R-03のHistory UNVERIFIED / SUSPENDEDは、未確認・停止した従来Monitorを表す記述である。新Interfaceの状態名だけへの機械的置換でCLEANを許可せず、Historyの必要証拠とRecoveryCleanEligibleを確認する。CONSERVATIVEの送信再開候補とCLEAN適格性は別であり、Range未完了・隔離・未解決の既存CLEAN禁止条件を解除しない。

RecoveryCleanEligibleのHistory側は、新History TrustがTRUSTED、未完了のHistory uncertain rangeなし、必要な履歴・Boundary検証成立、未完了の隔離状態ではない、その他の既存CLEAN禁止条件なしをすべて要求する。CONSERVATIVEで送信候補になってもCLEAN適格とはしない。旧Monitor状態名やMetadataのACTIVEだけでこの条件を代用しない。

CanMarkClean = OperationallyDrained AND RecoveryCleanEligibleを維持する。Drainが完了してもISOLATED / APPROVED_WAITING / REVALIDATING等のRecovery未完了をCLEANで回避しない。RECOVEREDだけで自動的にCLEAN可能とせず、History・Clock・Quota・DB・LifecycleとR-03 Deadline / B_cleanを再検証する。隔離中はRUNNINGを維持し、同一Bootの次回Startupでも隔離を迂回できない。CLEAN Commit unknownの今回終了判定と次回DB検証の分離はR-01を維持する。

**状態名の責務とMVP実装範囲**

| 区分 | 状態・責務 |
|---|---|
| 旧History Monitor | UNVERIFIED / TRUSTED / SUSPENDED。現行実装の確認境界で、新Interfaceと同一型とみなさない |
| 新History Trust Interface | TRUSTED / CONSERVATIVE / BLOCKED。履歴完全性・分類・計数可否を評価 |
| DB Metadata.history_status | ACTIVE / SUSPENDEDの永続値。Clock / Historyの証拠やRecovery状態ではない |
| Provider管理停止 | SUSPENDEDという管理停止の意味。DBのhistory_statusへ保存する既存契約を維持し、History失効・cancel・通常復旧で解除しない |
| Recovery | ISOLATED / APPROVED_WAITING / REVALIDATING / RECOVERED。重大不整合の例外的手動復旧を管理 |

| 実装区分 | 対象 |
|---|---|
| MVP必須 | 明示Migration、v3保存・Startup Atomicity、履歴・Boundary整合、Fingerprint、[Q-01](#quota-simplification-issue-117)の計数（Plan D保守計上は#117で廃止）、Clock / History / Quota判定、通常クラッシュの条件付き自動復旧、Gate・CLEAN・Deadline保護 |
| 重大不整合時の例外経路 | RecoveryAdminService / UDS / Token、復旧4状態、独立管理者25時間隔離と再検証、SUSPENDED管理停止。通常クラッシュの毎回の必須経路にしない |
| 後続実機・運用確認 | Sleep抑止・単調時計、B_clean、SQLite耐久、UDS認可、独立Fingerprintベクトル・既存Guard結合、長期運用の妥当性 |

v3新規Tableの非PK整数・複合PK整数にはtypeof(...)=integerを必要箇所へ追加し、INTEGER宣言だけで整数性を保証したとしない。単一INTEGER PRIMARY KEYも既存の安全範囲検証を維持する。既存v2 TableのGeneration / Counter / Quota Sequence / Timestampは、現在のDDLを今回変更せず、bigint読出し・整数性・安全範囲・Semantic ValidationのBackend検証を維持する。これらへ遡ってSQL制約を加えるには既存Schema互換・Migrationの追加判断が必要であり保留する。STRICT全面移行・Schema再設計はしない。

**実装・技術検証との区別**

UDS Peer CredentialsとOS権限、Sleep抑止・単調時計のPi挙動、B_clean値、Pi SQLite耐久性、Fingerprint独立テストベクトル、既存Quota Guardと新History Interfaceの結合は未実施。設計方針の採用をこれらの成功としない。Table・管理コマンド・公開機能の追加、PR-D / PR-Eの責務変更、実Provider通信、未実施受入条件のPASS化は行わない。

**P1-2：ローカル管理承認**

ローカルCLI + Unix Domain Socketを採用し、status / inspect / approve / cancelを稼働中BackendのRecoveryAdminServiceへ委譲する。CLIがSQLiteを直接更新してHistory Trustを変更してはならない。独立した常駐Serviceは追加しない。

inspectで短時間有効・一度限りの確認Tokenを発行し、今回Process、boot_id、generation、cutoffSequence、起動境界履歴Fingerprint、有効期限、管理者確認対象の診断情報に拘束する。approveで再検証し、古いToken・再利用・二重承認を拒否する。管理者はProviderキー排他利用とレベルB残余リスクを明示確認する。申告を外部キー利用の技術的証明とみなさない。承認・TokenはProcessメモリ内のみとし、再起動で失効する。journaldへ監査イベントを記録するが、APIキー・Tokenを出力しない。D-04のU-03で復旧4状態・UDS管理者認可・cancelとSUSPENDEDの分離を採用した。Tokenの暗号学的乱数32バイト・初期5分単調時計期限・使い捨て・再発行失効・拘束項目はR55-02として採用済み。UDS配置・権限・Peer Credentials取得方法、具体APIは実装・技術検証事項とし、未確認の経路で承認やGate開放を行わない。

**P1-4：F-01とRestart Recoveryの分離**

| StartupのQuota分類 | 扱い |
|---|---|
| UNPROVISIONED：Metadataなし・Consumptionなし | Provider送信禁止のままF-01へ |
| PROVISIONED：Metadataと履歴整合 | Restart RecoveryとTrust評価へ。整合だけで自動送信しない |
| 異常：Metadataなし・Consumptionあり等 | Fail Closed。空履歴に修復しない |

F-01では管理者がキー排他利用・過去利用状況・Clock Trust・安全余裕を確認し、専用TransactionでQuota MetadataをlastSequence=0として明示初期化する。完了後にHistory・Quotaを再検証する。初回Provisioningは異常終了後の管理者隔離と別手続きであり、F-01成功だけでは異常復帰条件を解除しない。DB Recoveryだけで管理停止を解除せず、案D・隔離待機も新規送信の直接許可にしない。継続DB Recovery / Restore / BackupはPR-E、正常系の公開はC-Impl-5C、Pending・Tx-C連携・Commit結果不明時の本格的な照合・復旧はPR-D、systemd実配置と実機受入はIssue #12 / #13の境界を維持する。

**反映状態と実装前確認**

今回採用した待機・承認・CLEAN・v3 / FULL方針は詳細設計であり、既存GuardのTimestamp全件検証、Schema v2、NORMAL設定、Trustの本番配線未完了を実装済みへ読み替えない。D-01〜D-03の4 Table DDL、Startup Transactionの構造検証・Generation契約、Range永続化とRuntime証拠の分離・再開案Aは確定済みである。D-04のU-01 / U-02 / U-03とD04-R01〜R07、Fingerprintの承認仕様も採用済みである。Fingerprintのタグ・バイト表現とSnapshotの統合DDLも追加承認済みである。独立テストベクトル、証拠管理の具体型・API、R-03のB_clean値、Token・UDS実装方式、Suspend検出方式、Pi耐久検証は[専用文書の要確認事項](verification/c-impl-5b4-history-trust-restart-recovery.md#実装前の要確認事項と保証境界)に残す。未確認項目は安全側停止とし、今回C-Impl-5B-5の実装やPR-E全体を先取りしない。


<a id="pr-c-2b-4b3-mvp"></a>

##### PR-C-2B-4B-3：Clock異常・Drain・Wait・Restart Recovery（MVP実装仕様）

本節は[D-03](#pr-c-c-impl-5b4-d03)・[D-04](#pr-c-c-impl-5b4-d04)の実装詳細化であり、安全契約・Schema・Quota上限を変更しない。基準mainは77fcdd9b4836092a16fc37685a858ee6df2586b6（PR #68）。4B-3は**設計確定・実装未完了・受入試験未実施**。既存工程の結果と今回の検証計画は[工程別の照合・受入対応](verification/c-impl-5b4-history-trust-restart-recovery.md#pr-c-2b-4b3-plan)で区別する。

**再利用する責務と現在の不足**

| 対象 | 4B-3での役割・現在との差 |
|---|---|
| RuntimeHistory / Runtime Valid | 4B-2の同一Connection・Startup Scope・予約証拠・Clock Epoch検証を再利用。同一インスタンス内の影響証拠失効、局所登録世代、Recovery限定再開を追加する設計。現行freezeは不可逆で再開機能なし |
| history-boundaries.ts | Drain Boundary / Window Wait（#117で廃止）/ Runtime Provisioningの内部発行・認証・失効を実装する設計。現在のinspect関数はnullを返す閉じた発行境界で、本番証拠は未発行 |
| HistoryRangeRepository | 共有Connection・BEGIN IMMEDIATE・全履歴再読込・Range非重複検証・Commit確認を再利用。Drain発行元と接続し、不確実Timestampの扱いを構造検証から分離する |
| History評価・Quota Guard / Repository | 既存の分類・保守計数・予約・Read-only Reconcileを再利用。認証済み評価を既存History評価経路へ集約し、既存Guard / Tx-Q内へ接続する。別Repository・別Guardは追加しない |
| Recovery内部制御 | Clock失効・同期停止・Freeze・Drain・Range・Wait・再判定を調整する。History再開、Gate開放、CLEAN適格性は別操作・別判定 |

4B-1 / 4B-2の現行分類・保守計数は全履歴のTimestamp非減少や未来Timestamp拒否を含み、旧Quota Guardも全Timestampの信頼を要求する。これは不確実履歴の保守計上に必要な経路が未接続の状態である。4B-3では以下の構造 / Timestamp責務分離を実装する必要があり、現行コードで既に可能・検証済みとは扱わない。信頼フラグを固定trueにする迂回では解決しない。

**Clock異常時の順序・Freezeと再開**

1. Clock Trust失効を検出する。
2. Provider Send Gateを同期的に閉じる。
3. 新規Tx-Q・HTTP開始を禁止し、旧Attempt・Permitを失効させる。予約開始・送信開始との同期競合制御を維持する。
4. Runtime Valid証拠の新規登録をFreezeする。
5. 進行中Quota TransactionとHTTP Adapter所有LifecycleをDrainする。
6. Drain後の最終Sequenceと、信頼できる影響開始境界を検証する。検出時lastSequenceを最終値にしない。
7. 影響した可能性のあるSequenceのRuntime Valid証拠を失効させる。開始境界を証明できなければ保守的に拡大し、安全な分類不能なら停止する。
8. 全ConsumptionのH_old / H_new_valid / H_new_uncertainへの排他的所属、既存Range・残存Validとの非重複、分類漏れなしを検証する。
9. 不確実Rangeを既存Repository Transactionで確定し、Commit成功を確認する。空Rangeは作らず、既存Rangeの変更・統合で重複を解消しない。
10. ~~Commit成功後、固定境界・単調時計連続性・対象Windowの開始時点を確認してWaitを開始する。~~（#117で廃止。この手順は行わない）
11. Clock・History・Quota・Recovery・Send Gateの独立条件を再評価する。

RuntimeHistoryは原則同一インスタンスを維持する。内部に局所的な登録世代を設けFreeze時に更新し、Freeze前Trialを再開後に再利用させない。TrialのClock Epochと登録世代を双方検証する。再開権限はRecovery内部に限り、再開しても影響Validを復活させず、Gate開放と同義にしない。汎用Epoch機構・新永続Tableは追加しない。Freeze中にsavedが確定したConsumptionは保持し、Valid登録できなければ保守的分類・Recoveryへ進む。未分類のまま次の送信を許可しない。

**Drain完了・Commit unknown**

Drainは新規Tx-Q / HTTP禁止、Adapter所有Lifecycle終了、進行中Quota Transaction解決、対象予約結果saved / not_saved確定、未解決unknownなし、DB Connection / Transaction整合をすべて要求する。Abort要求・Timeout通知・Promise Rejectだけで終了としない。未終了LifecycleはFlight保持を維持する。

Commit unknownは既存Quota RepositoryのRead-only Reconcileで保存前・予定・保存後と競合排除を照合する。FreezeによってRuntime Valid登録が禁止されていても、保存結果の解決責務と混同しない。saved確定は履歴保持、not_saved確定は未保存として扱い、どちらも送信権限ではない。解決不能ならDrain Boundary Evidence・Range確定証拠を発行せずFail Closed。未解決Connectionで次のTransactionを開始せず、無条件再予約・再送信しない。Range Commit unknownも確定証拠なし・停止を維持する。

**Evidenceの内部発行・認証・失効**

既存history-boundaries.ts等の不透明な内部認証境界を拡張し、新しい汎用Evidence Frameworkや自己申告Booleanの発行口を作らない。Process内の所有者・実オブジェクト認証と現行Connection / Startup確認を使い、同値のフィールドだけをコピーした偽造・別Scope流用を拒否する。

| 証拠 | 発行条件・拘束 | 失効・拒否 |
|---|---|---|
| Drain Boundary | 同期Gate閉鎖、新規予約禁止、実Drain終了と最終Sequence検証後のみ。Provider / Generation / Process / Startup Scope・cutoff・start / end / lastSequenceへ拘束 | 未終了HTTP、未解決Tx / unknown、Connection / Startup Scope変更、境界不一致では発行・採用しない |
| Window Wait（#117で廃止。発行・検証しない） | 確定Startup境界、またはRange Commit成功後の固定境界・開始時点・連続単調時計を確認。H_oldと各Rangeを独立に識別し、Scope / 対象Range・終端Sequence / Windowへ拘束 | 単調時計逆行・取得失敗・連続性不明・Process再起動で該当証拠失効。別Window / Range / Scopeへの流用不可 |
| Runtime Provisioning | F-01明示Provisioning成功確定と現行Startup Scope確認後のみ。Provider / Generation / ProcessとRuntime Cutoff 0へ拘束 | 通常Startup・空履歴だけから発行しない。F-01 unknown、Scope / Connection変更、再起動では不採用。永続NULLを0へ書換えない |

（以下の3段落は#117で廃止したWaitの記録。現行の実装仕様ではない）Range Waitは**Clock Trust回復完了前でも**Range Commit成功と単調時計の連続性を確認できれば開始可能。壁時計Trust失効と単調時計不連続は別であり、Clock Epoch変更だけで連続性を確認できる既存Waitを失効させない。一方、Clock回復だけで失効Waitや不確実TimestampをValidへ戻さない。Sleep / Suspend抑止・常時稼働はMVP運用前提で、複雑な専用監視は追加しない。Piでの単調時計連続性保証は未検証で、抑止だけを証明にしない。

単調時計健全性・連続性の判定は、Wait Evidenceの発行・失効を管理する内部責務が所有する。既存TimeSourceとClockTrustMonitorを再利用し、利用可能な観測情報を用いる。Clock Monitorの5秒周期・15秒鮮度は送信時のClock Trust条件であり変更しないが、長時間Waitの失効しきい値へ転用しない。GC停止・同期I/O等による観測間隔超過だけではWaitを失効させず、壁時計Trust失効・Clock Epoch変更だけでも失効させない。観測間隔超過と実際の単調時計連続性不明は同義ではない。単調時計逆行・取得失敗・不正値、その他実際に健全性・連続性を保証できない異常では該当証拠を失効させFail Closedとする。Trust状態・Epochだけでこの区別を推測せず、新しい汎用Clock監視Serviceや専用Suspend監視は追加しない。

失効WaitはClock Trust回復だけでは復活させない。再開始時は対象の確定Startup境界またはRange CommitとScopeを再検証し、新しい単調時計開始時刻から対象Windowの待機時間を計測する。失効前の経過時間を無条件に引き継がない。単調時計逆行・取得失敗・不正値・実際の連続性不明・Process再起動のFail Closedを維持する。既存のClock Trust回復前のWait開始許可、Sleep / Suspend抑止方針、実機連続性未検証という境界は変更しない。

**単調時計の根拠・保証境界（実機未検証）**

TimeSourceの単調時計はprocess.hrtime.bigint()を使う。[Node.js 24のAPI説明](https://nodejs.org/docs/latest-v24.x/api/process.html#processhrtimebigint)は任意起点の高精度経過時間であり、壁時計日時として使わない。[Linux CLOCK_MONOTONIC](https://docs.kernel.org/core-api/timekeeping.html)は一般にSuspend中を計上せず、NTP等の周波数補正を受ける。Suspend中の非計上は待機完了を遅らせる側だが、Sleep抑止や単調非減少だけで実時間に対する速度精度まで証明できない。補正で時計が速く進む場合には、必要な実経過時間を満たす前に完了判定するリスクを評価する必要がある。

（#117で案Dの待機を廃止したため、本段落はQuotaの計数には適用しない。[Q-01](#quota-simplification-issue-117)）既存の1分・65分・25時間を維持し、各Windowで必要な実経過時間より早い完了判定・履歴除外が生じない前提・制約を独立に検証する。特に1秒Quota窓に対する1分Waitも個別対象で、65分・25時間の余裕から全窓の安全性を推論しない。PiのNode.js / libuv / Linux clocksource対応、NTP補正・ドリフト、Sleep抑止と単調時計挙動・誤差の評価は後続PR-C統合・実機検証へ残す。MVPの本番Wait入力は[PR-C完成方針](#pr-c-completion-mvp)の方式を採用し、実機での評価結果によって見直す。NTP補正上限やPi保証値を確定しない。必要な健全性前提を確認できない場合はWait完了による履歴除外を許可しない。これは観測間隔の長さだけを異常証拠とすることではない。

**Recovery停止理由の保持とGate開放**

Clock異常のRecovery処理では、既存Send Gateの所有者別停止理由管理（stopControl等）を再利用し、Clock由来の停止理由とは独立したRecovery停止条件を保持する。Clock TrustがTRUSTEDへ回復しClock由来の理由が更新・解除されても、Recovery停止条件は自動解除しない。Drain完了、必要なRange Commit、History再評価、RuntimeHistory再開等の必要条件を確認するまで、新規Tx-Q・HTTP開始を禁止する。

Recovery完了判定とClock回復通知は別処理とし、RuntimeHistory再開だけでGateを開かない。Clock回復通知とRecovery完了処理が競合しても未完了のRecovery理由を解除しない。Recovery停止条件を解除した後もHistory Trust・Quota・管理停止・その他の独立停止理由を再評価する。既存理由の所有権を維持し、別所有者の理由を削除したり、新しい汎用状態管理Frameworkを追加したりしない。

**History・Quotaの認証済み評価とTx-Q再検証**

TRUSTED / CONSERVATIVE / BLOCKEDを維持し、各Windowの計数は[Q-01](#quota-simplification-issue-117)に従う（#117で改訂）。全Consumptionを`reserved_at_ms`と既存暫定2秒マージンで評価し、未来の時刻の行は対称の窓（`|now − t| ≤ 窓幅 + 2秒`）で数える。窓別待機による除外は行わない。上限1 / 20 / 400は変更しない。

不確実Timestampの逆行だけで保守的分類全体を拒否しない。整数型・安全範囲・Timestamp表現等の構造検証と、Timestampによる信頼性 / 窓評価を分離する。Sequence欠落、二重分類、境界・証拠不一致、DB構造不整合は引き続きBLOCKED。履歴を書換え・削除・自動修復して整合させない。

既存Quota RepositoryのBEGIN IMMEDIATE内で最新Metadata・全Consumption・Rangeと認証済み証拠を再検証し、分類・窓計数を再評価する。事前評価だけで予約しない。historyComplete=true等の固定値を渡さず、全件整合性と内部証拠を検証した評価を既存History評価経路へ集約する。不確実Timestampから解除時刻recheckAtMsを推測しない。予約抑止後の再評価は以下のA〜Cで扱い、具体的な型・通知配線は既存Scheduler / Repository契約と照合して実装する。偽造 / 失効証拠は除外根拠に使わず、全件保守計上またはBLOCKEDとする。

Commit済みConsumptionはHTTP未開始・中止でも取り消さない。保存成功とRuntime Valid登録は独立結果で、登録失敗なら未分類送信を止める。CONSERVATIVE評価・窓内余裕だけでClock / Recovery / SUSPENDED / Send Gate等を解除しない。

**Quota抑止後の再評価契機（設計要件・未実装）**

| 契機 | 安全な扱い |
|---|---|
| A：信頼できるTimestampの解除見込み | 既存Quota Repositoryが安全に算出できるrecheckAtMsを利用し、到達時に全条件を再評価する |
| B：認証済みWaitの単調時計期限（#117で廃止） | Q-01で全Consumptionに解除時刻（A）を算出できるため不要。以下は記録：H_oldまたは各Range・Windowの有効な待機期限で再評価を通知する。信頼できない壁時計で無条件にrecheckAtMsへ変換しない。Wait完了だけで送信しない |
| C：解除時刻不明 | 実行可能なStateの既存再評価経路を利用する。A/Bで次の機会を確保できない場合はMVPの最小限の周期的再評価を実装要件とし、通知欠落後も再評価機会を残す。周期は[PR-C完成方針](#pr-c-completion-mvp)で5分（暫定）とする |

現行StateSchedulerはStateごとのsetTimeoutとCoordinatorが返すscheduled.recheckAtで再予約し、requestRecheck()は実行可能Stateの前倒し・inFlight中の要求集約を行う。固定の通常ポーリング周期はなく、held / globalHeld / stoppingではrequestRecheck()も実行しない。AcquisitionCoordinatorはInterfaceだけで、本番のQuota / Wait期限通知・周期再評価・Recovery接続は未実装。既存機構が全て揃っているとは扱わない。

4B-3では内部Recovery・Wait期限（#117で廃止）とCの周期再評価をテスト可能にし、本番Scheduler / Coordinatorへの通知配線は後続PR-C統合に残す。held Schedulerの解除をrequestRecheck()で代用したり、既存の安全な再開境界を変更したりしない。Scheduler停止中は送信停止を維持し、内部評価の実行を新規予約・HTTP開始へ直結させない。通知欠落・停止があっても安全性を下げず、稼働・安全再開後に再評価する。

A〜Cのすべてで認証済みHistory評価とTx-Q内最新再検証・Send Gate最終判定を維持し、Clock / Recovery / 管理停止を迂回しない。不確実Timestampから解除時刻を捏造しない。正常回復時は必要な条件が成立すれば新規Attemptで再開候補となり、Wait全窓完了を一律の必須条件にしない。

**Restart Recovery・本番統合境界**

Process再起動で旧Runtime Evidenceはすべて失効し、成功確定した新Startup Cutoff以前をH_oldとし、Quotaは[Q-01](#quota-simplification-issue-117)で計数する（窓別待機なし）。旧Rangeの永続記録は保持する。通常クラッシュにはH54-31の条件付き自動復旧を使い、毎回管理者25時間隔離を課さない。重大不整合は例外的管理者復旧とし、その独立25時間隔離は維持する。

Startup成功はHistory Trust・Gate許可ではない。CONSERVATIVEの再開候補とCLEANを分け、OperationallyDrained AND RecoveryCleanEligible、History TRUSTED・未完了Rangeなし等のD-04 / R-01〜R-03を維持する。

4B-3は内部停止・Drain・Range・Evidence・Wait・認証済みHistory評価・Tx-Q再検証・Recovery判定をテスト可能にする範囲。本番OS同期情報、本番HTTP Adapter、本番Startup / Shutdown Lifecycleへの接続、実Provider通信、PiのSleep抑止 / 単調時計 / SQLite耐久 / 時刻閾値の実測は後続PR-C統合・実機検証へ残す。内部実装完了を本番送信可能としない。正常系の公開処理はC-Impl-5C、Pending Publication・Tx-C連携・Commit結果不明時の本格的な照合・復旧はPR-D、継続DB Recovery / Restore / BackupはPR-Eが担当する。

<a id="pr-c-completion-mvp"></a>

#### PR-C完成方針（MVP）

PR-Cは既存のScheduler・Acquisition Control・Quota Repository / Guard・Send Gate・HTTP Adapter・HistoryRecoveryを再利用して完成させる。同じ責務の新しいService・Repository、Schema・Migrationは追加しない。

| 項目 | 採用 |
|---|---|
| Quota・Trustの対象 | Send Gate・Quota・Clock / History TrustはTomorrow.ioだけに適用する（既存Allowlist）。Open-Meteo・Google CalendarはGateを経由せず、既存のBackoff・429方針で取得する |
| Wait用の単調時計（MVP。#117で廃止。Quotaの計数には使わない） | 本番の`verifiedWaitReading()`は`process.hrtime.bigint()`と、Processごとの継続性IDを返す。Suspend中は計上されず、待機完了を遅らせる側である。NTPの周波数補正による誤差は残余リスクとして受け入れ、実機検証の対象とする。Process再起動ではWaitを引き継がない。逆行・取得失敗では既存の失効規則に従う |
| 再評価C（解除時刻不明）の周期 | 5分（暫定）。通知は評価の契機であり、送信許可ではない |
| C-Impl-5C | 既存`AcquisitionCoordinator.runOnce()`を実装する。Control State読取 → 周期・Backoff判定 → Tomorrow.ioだけGate・Tx-Q → HTTP Adapter → 結果分類（429はBackoff）→ Tx-A → 正常系のTx-PによるPublished State保存・公開。Schedulerを`main.ts`に配線する。既存Repositoryの整合性確認・Commit照合は削除・迂回しない。Mock Providerで検証する |
| C-Impl-6 | PR-C統合受入。正常起動・再起動・取得成功 / 失敗・Quota不足・Backoff・Shutdown・DB異常・重複取得防止を検証し、SCHの該当ケースとの対応を記録する |
| PR-D・PR-Eへの引継ぎ | Pending Publicationの本格的な処理、Tx-Cとの連携、Commit結果不明時の照合・復旧処理の本格化はPR-D。継続DB Recovery・Backup・RECOVERINGはPR-E |
| Future | 重大な履歴不整合等に対する例外的な管理者Recovery操作と、管理者承認後に開始する独立した25時間隔離の実装（延期は重大不整合時の自動送信再開を許可しない。C-Impl-5B-4の安全条件を維持）、CLEAN Lifecycle、F-03の永続化、NTP品質の詳細監視、D-Bus、Process再起動をまたぐWait、RTC-only送信（禁止のまま） |

MVPは、通常の停電・クラッシュ後に既存条件を満たした場合の自動復旧、[Q-01](#quota-simplification-issue-117)による全Consumptionの時刻評価（窓別Waitなし。#117）、履歴の構造不整合・Clock Trust不足時のFail Closedを維持する。

Domain Providerの本番登録に先立つProvider Interfaceの拡張（Quotaなしの複数HTTP型・POST・失敗時のHTTPステータス伝搬）と、Shutdown時のHTTP Abort・停止期限の検証は、Issue #10で行った（[18.7](#schedule-issue-10-design)、PR #88で実装済み）。上表のTomorrow.io向けGate・Tx-Qの契約は変更しない。

<a id="pr-c-c3-f02-delay-margin"></a>

#### F-02：固定安全余裕・送信直前の経過時間チェック

固定Quota安全余裕とfetch()開始直前の経過時間チェックを組み合わせる方式を設計として採用する。Tx-Qの永続消費後、Send Gateで停止条件・Permit・Trust・経過時間を最終確認し、許容遅延超過ならfetch()を開始しない。**設計方針確定**。固定余裕・計測起点はC-Impl-3、Gateの遅延判定・Cooldownはその後のC-Impl-4で実装済み（単体検証。[C-Impl-4の検証記録](verification/c-impl-4-send-gate-trust.md)）。実機検証は未完了であり、暫定1秒・2秒・5秒の妥当性を確認済みとはしない。

**Timestampと計測範囲**

reserved_at_msはDate.now()で取得するUTC epoch millisecondsとする。直前にprocess.hrtime.bigint()で経過時間の起点を取得し、壁時計と単調増加時計を近接して読む。Timestamp取得処理・Tx-Qの書込み／Commit・その間の待機を計測から除外しない。単調増加時計の情報はProcess内に保持し、SQLiteへ保存しない。C-Impl-3で実装した予約証拠のmeasurementStartedNsをC-Impl-4で利用し、取得済みの起点をCommit後に取り直さない。Gateの具体的な型名・公開API細部は実装時に整合させる。Clock Trust / History Trustの既存条件を維持し、再起動後に旧Attempt・旧Permitを再利用しない。

**最終判定と境界**

Tx-Q Commit成功が確定した後、HTTP開始直前に以下すべてを確認する。

- Attempt、Quota Sequence、Connection Generation、Send Epoch、Permitが有効。
- 管理停止・Global停止・Provider停止が成立していない。
- Clock Trust・History Trustが成立し、Provider同時取得制限を満たす。
- Timestamp取得直前の起点からの経過時間が有効で、最大許容遅延以内。

暫定上限1秒について、最終判定時の経過時間が0以上1秒以下ならこの遅延条件を満たし、**1秒ちょうどを含む**。1秒超なら送信禁止とする。C-Impl-4ではprocess.hrtime.bigint()のBigInt値で直接比較し、0〜1,000,000,000nsを許容、1,000,000,001ns以上を拒否する。計測情報の欠損・不正・負の経過時間・取得失敗も送信禁止とし、正常な遅延チェックを通過したと推測しない。遅延条件を満たしても他の条件を省略しない。

最終判定からfetch()呼出しまでawaitを挟まず、同期区間を最小化する。ただし、その同期処理時間はゼロではない。境界値で判定を通過したことだけで、fetch呼出し開始までの実時間が1秒以内と保証しない。最終チェック後の同期区間を含む測定と安全余裕の評価を実機検証へ残す。制御対象はApplicationのfetch()呼出し開始までであり、物理ネットワーク送信・Provider受信・Quota計上時刻を保証しない。

**Quota窓への安全余裕**

既存MVP運用上限400回 / ローリング24時間、20回 / ローリング60分、1回 / ローリング1秒を維持し、各窓へ暫定2秒を加えて履歴を保守的に算入する。窓幅をW、安全余裕をMとすると、過去のTx-Q履歴を少なくともW＋M経過まで消費に含め、境界ちょうども保持する。元の窓境界で早期除外しない。1秒窓にも同じ余裕を適用するため保守的な判定となる。複数窓の制限時は、余裕込みの各解除見込みのうち最も遅い時刻を用い、その時点でも再判定する。

Commit済み・HTTP未送信の履歴も消費として維持する。時刻異常や履歴のTrust不明時に、壁時計の進行等を根拠として履歴を誤って除外しない。U-12のBackend運用値400 / 20 / 1と、利用アカウントのダッシュボード確認値500 / 25 / 3を混同しない。Providerの実Quota窓・計上タイミングや契約適合まで保証しない。

**遅延超過とProvider単位の再評価待機**

遅延超過のみの場合、fetch()を開始せず、Tx-QでCommit済みのQuota消費履歴を保持する。当該Attemptを終了してPermitを失効させ、同じEvidence・Attempt・Permit・Quota Sequenceを送信権限として再利用しない。HTTP未開始なので取得失敗とは扱わず、consecutiveFailures・nextAttemptAt・C-2 Backoffを変更しない。Tx-A・Tx-Pへ結果を流さず、Pending Publicationも作成しない。

超過判定後、Provider単位で新規Tx-Q予約を暫定5秒間抑止する。待機期限はProcess内の単調増加時計で管理し、SQLiteには永続化しない。同じTomorrow.ioを使う別Stateの取得予定が到来しても迂回できない。待機期限ちょうどから再評価可能とし、Quota・Trust・管理停止・Control State・通常Scheduler条件を再評価し、待機終了をHTTP送信許可としない。C-1のrecheckAtを過去時刻で予約したり、取得制約を迂回して即時再送したりしない。CoordinatorがCooldownを参照してTx-Q前に抑止する接続は後続統合の責務とする。

管理停止・Shutdown・DB Recovery・Trust異常は待機より優先する。停止・Recoveryを理由に待機期限を無条件に延長せず、期限が過ぎても上位の停止条件を解除しない。この5秒は再予約ループ抑制の運用制御であり、通常のProvider通信失敗やQuota不足へ無条件に適用しない。Quota安全性そのものの保証条件でもない。

Process再起動後は5秒待機期限を復元しない。Process内の一時抑止が消失することはMVPで許容し、単調増加時計の値をProcess間で再利用しない。一方、Quota履歴は永続保存されているため、StartupでDB・Quota・Trust・管理停止・Control Stateを検証する。再起動を理由に履歴初期化・Trust確認省略・旧送信権限の復活を行わない。

| 状態 | 扱い |
|---|---|
| 遅延超過のみ | HTTP中止・履歴保持・Attempt終了・Permit失効、Provider単位5秒待機 |
| Tx-Q not_saved / unknown | HTTP禁止。既存の照合・Fail Closed。遅延超過だけの経路へ置換しない |
| Quota不足 | Quota Guardで抑止し、Control Stateを更新しない |
| Clock Trust喪失 | Provider送信禁止、時計安全性を再確認 |
| History Trust喪失 | Fail Closed。待機経過だけで解除しない |
| DB異常 | 既存DB保護・Recovery |
| 管理停止 | Gate閉鎖、既存Resume条件を維持 |
| HTTP Timeout・429・通信失敗 | 既存C-2失敗・Backoff処理。遅延超過とは別分類 |

**検証計画と合否の区別**

将来のRaspberry Pi実機検証では、通常動作、SQLite書込み負荷、CPU負荷・Event Loop遅延、時計の前方／後方変更・同期状態変化について、Timestamp取得直前からfetch開始直前までと、最終判定からfetch呼出しまでの同期区間を測る。遅延超過時のFail Closed、Provider全体の5秒待機、再起動・管理停止との競合も確認する。最大値・p95・p99・超過回数等を記録する計画とし、統計的に遅延が小さいだけで安全性を証明したとはしない。実機試験は未実施である。

| 評価 | 意味 |
|---|---|
| 制御ロジックPASS | 遅延超過・Trust異常・Quota境界・停止競合で送信禁止条件が成立 |
| 制御ロジックFAIL | 許容超過でも送信、履歴の早期除外、失効Permit再利用等がある |
| 安全余裕の妥当性未確認 | 時計誤差・Provider計上時刻等の情報不足により、2秒の十分性を証明できない |

制御ロジックの評価と数値の妥当性確認を分ける。Clock Trustの差分異常閾値1秒は絶対時刻誤差の上限1秒ではなく、2秒が時刻誤差・計測誤差・送信開始遅延の合計に十分かは未実証である。上記PASS / FAILは判定基準であり、今回の実施結果ではない。

<a id="pr-c-c3-http-tx-a"></a>

#### HTTP・Abort・Tx-A連携

**U-08の終端競合規則（R-03）**：Request LifecycleはHTTP成功・通常失敗・Timeout・制御Abortを区別し、成立が確認された最初の終端結果で一度だけ確定する。後続イベントでは確定結果を変更せず、二重Tx-A・二重Backoff更新を禁止する。abort()呼出しはAbort要求であり、Request終了確定ではない。Timeout通知・Abort要求・HTTP完了の発生と、Lifecycleの終端結果確定を区別する。

| 先に成立・確定した終端結果 | 後続イベントと処理 |
|---|---|
| HTTP成功 | 後続Abortで制御Abortへ変更しない |
| 通常失敗 | 後続イベントで終端結果を変更せず、既存の失敗処理と保存条件を確認 |
| 制御Abortによる終了 | 通常Provider失敗としてBackoffを更新しない |
| Timeoutによる終了 | 既存C-2のTimeout失敗処理を適用する。保存確定はTx-A Commit条件に従う |

競合順序はJavaScript Applicationが観測・確定した順序であり、物理ネットワーク上の発生順序の保証ではない。Node.jsのAbortSignal / fetchの実装詳細から、分類が必ず特定順序になるとは断定しない。終端結果が確定してもTx-Aは自動許可されず、保存直前に停止理由・DB安全性・Evidence・Authorizationを再確認する。管理停止との競合および保存・公開の可否は[F-03](#pr-c-c3-f03-management-stop)に従う。

- 管理停止・Shutdown・DB保護による制御Abortは通常のProvider失敗とは区別する。制御AbortではconsecutiveFailures・nextAttemptAtを変更しない。
- Timeout・HTTP 429・通信失敗は既存C-2のBackoff / Retry-Afterに従う。計算したBackoffはTx-A Commit成功後にのみ保存済みの制御として確定する。
- HTTP取得全体（必要なResponse Body読込みを含む）に10秒Timeoutを適用する。Task全体Timeoutは追加せず、AbortはProvider処理やQuota消費の取消しを保証しない。
- HTTP結果確定後もTx-Aの保存許可を確認する。これはC-2のEvidence・初回Authorization・停止理由別保存条件の確認であり、通常UPDATEに新しいAuthorization型を追加する決定ではない。Shutdown中の初回Authorization発行・再発行・INSERT禁止、開始済み試行の正常既存Row UPDATEの全条件を変更しない。
- 管理停止後に確定したHTTP終端結果は新規Tx-Aへ流さない。停止前に確定した結果も、F-03のTx-A開始境界・保存条件を満たす場合に限る。制御AbortによるControl非更新方針とは区別する。
- DB障害中にTx-A未実施となったHTTP結果は原則破棄し、Pending Publicationとして保持しない。Tx-A成功後・Tx-P失敗確定時だけ、23.5〜23.6の既存Pending契約を使う。Tx-P Commit unknownを通常失敗として無条件にPendingへ移行しない。

C-2のRead Evidence・Authorization使い捨て・BEGIN IMMEDIATE内のRow再照合・Tx-A unknownのFail Closedは維持する。C-3でTx-P / Tx-Cや公開用Metadataを変更しない。

<a id="pr-c-c3-f03-management-stop"></a>

#### F-03：管理停止とHTTP結果・Tx-A・Tx-P・Pending・停止完了

本設計は確定事項であり、実装・受入試験・実機検証は未完了である。管理停止は新規外部API取得を停止する操作であり、停止前に適法に開始された取得結果の保存・公開を一律に取り消さない。ただし、管理停止後に新規Tx-A保存試行を開始しない。管理停止・Shutdown・DB安全性によるGlobal停止を区別し、上位の停止・安全制約を優先する。

**HTTP終端とTx-A開始の境界**

- U-08に従い、Applicationが最初に成立を確認・確定したHTTP成功・通常失敗・Timeout・制御Abortの終端結果を一度だけ採用する。abort()は要求であり終了確定ではなく、後続イベントで確定結果を変更しない。
- 管理停止前にHTTP終端結果が確定した場合のみTx-A候補となり得る。停止後に確定した結果は新規Tx-Aへ進めない。HTTP結果確定だけで保存を自動許可しない。
- Tx-A開始は23.10の保存試行開始境界とする。保存条件・Evidence・必要なAuthorizationを検証し、保存試行を登録してトークンを消費し、BEGIN IMMEDIATEを試みる直前の境界である。BEGIN成功時点へ変更しない。
- 管理停止チェックと保存試行開始登録を、非同期処理が割り込まない同期的な競合制御とする。停止が先なら開始禁止、保存試行開始が先なら管理停止後も結果確定まで進められる。具体的な実装構造は本節では固定しない。
- 管理停止によるAuthorization失効は、未消費のAuthorizationおよび新規Tx-A開始を対象とする。管理停止前に適法に保存試行を開始し、Evidence・Authorizationを消費済みのTx-Aは、管理停止だけを理由に取り消さず、既存のTransaction・Commit照合規則に従って結果を確定する。ただしShutdown・DB安全性の制約は優先する。
- Evidence・Authorizationの使い捨て・失効条件、Transaction内Row再照合、Commit照合はC-2を維持する。管理停止前に適法に開始した初回INSERT・通常UPDATEの双方を対象とする。Shutdown後の初回Authorization発行・再発行・初回INSERT禁止は維持し、管理停止の許可をShutdownへ拡張しない。
- 制御Abortは通常Provider失敗とせず、consecutiveFailures・nextAttemptAtを変更しない。Timeout・429・通常通信失敗の分類とBackoffはC-2に従い、二重Tx-A・二重更新をしない。

| 開始済みTx-Aの結果 | 管理停止後の扱い |
|---|---|
| saved | 取得実績として確定してよい。後続公開には下記の全条件が必要 |
| unchanged | 既存C-2の条件どおり分類し、この結果だけで新しい取得成功・公開許可を導入しない |
| not_saved | 未保存確定。保存成功とせずTx-P禁止 |
| unknown | Fail Closed。無条件再保存・後続Tx-P禁止。対象Stateの後続Tx-A・通常Read・Evidence発行も既存C-2に従って保留 |

**管理停止後のTx-PとPending再公開**

次のすべてを満たす取得試行だけ、管理停止後もTx-Pを条件付きで許可する。

1. 管理停止前にHTTP終端結果が確定している。
2. 管理停止前にTx-A保存試行を開始している。
3. Tx-Aが既存契約上、後続Tx-Pへ進める成功結果として確定している。
4. DB・Connection・Transactionの安全性が成立している。
5. 既存Published State Validation・取得順序・公開条件を満たす。
6. Shutdownその他の上位停止・安全制約に違反しない。

Tx-Aがnot_savedまたはunknownならTx-Pは禁止する。Tx-PのCommit成功・失敗・unknownはPR-B / PR-Dの既存契約に従い、管理停止専用の公開成功判定を追加しない。Tx-P失敗が確定した場合は23.5〜23.6のPending契約へ引き継ぎ、Tx-Aの取得成功記録・Quota消費を取り消さず、Provider失敗としてBackoffを加算しない。Tx-P Commit unknownは通常失敗と区別し、後続公開を保留する。無条件にPendingへ移行しない。

管理停止中も、23.5のP-01〜P-06をすべて満たすPending再公開を条件付きで許可する。新規HTTPを伴わず、SUSPENDEDを解除せず、Provider送信Permitを再利用・復活させない。Backoff・nextAttemptAt・Quota消費を変更しない。PendingのTTL・Validation・取得順序・State固有条件を維持し、DB安全性不明・取得順序の安全な確認不能なら自動再公開しない。Stateごと最大1件のメモリ保持、永続Queueを追加しない方針、Recovery・破棄条件、Process再起動でメモリPendingが消失するMVP制約は変更しない。

**管理停止完了応答：厳格な停止完了**

成功応答には、次のすべてを要求する。

1. 停止要求が同期的に反映されSend Gateが閉鎖済み。
2. 旧Permitが失効し、新規Provider送信・新規取得・新規Tx-A開始が禁止済み。
3. SUSPENDEDのCommit成功が確定済み。
4. 停止対象の実行中HTTPの終端結果が確定済み。
5. 停止前に開始した対象Tx-Aの結果が確定済み。
6. 停止前の適格な取得試行から派生する対象Tx-Pの結果が確定済み。
7. 停止要求時点で実行中だったPending再公開Tx-Pの結果が確定済み。
8. 停止完了判定と対象Tx-P開始の競合が防止され、待機対象を漏れなく追跡している。

取得試行単位で終了を追跡し、HTTP終端・Tx-A開始／結果・後続Tx-Pの開始可否と結果を関連付ける。停止前の適格な試行は、対象Tx-Pの結果が確定するか、以後その試行から対象Tx-Pを開始しないことが確定するまで待機対象から外さない。対象Tx-Pの開始登録と停止完了判定を同期的に調整し、後から開始可能な対象Tx-Pを見落とさない。単純な「現在実行中のTransactionが0件」では停止完了としない。停止要求時点で実行中のPending再公開Tx-Pも別途追跡するが、未着手Pending・将来のRecovery後の再公開は待機対象に含めない。具体的な追跡データ構造や新規永続Tableを本設計では追加しない。

Tx-Pの公開成功自体は停止成功の必須条件ではない。not_saved等の失敗が確定し、既存Pending契約へ引き継げる場合は停止完了を認める。一方、対象Tx-A・Tx-PのCommit unknown、HTTP未終了、SUSPENDED Commit unknownでは停止成功を報告しない。Tx-CのCache更新成功は必須としないが、既存のTx-P Commit後公開・Tx-C更新順序を変えない。管理停止APIの新しい固定Timeout・HTTPステータスコードは導入しない。

**異常・Crash・Resumeとの境界**

SUSPENDED Commit unknownではGate閉鎖を維持し既存照合規則に従う。Tx-A unknownでは対象Stateの後続Tx-A・Tx-Pを、Tx-P unknownでは後続公開を保留する。共有ConnectionのTransaction未解決ではDB全体の安全性を優先し、State固有異常は無条件に全Stateへ波及させない。Shutdown・DB Recoveryは既存LifecycleとPR-Eの責務に従う。Process Crash後に未Commitの停止意図が永続化されたと仮定しない。Resumeは明示的管理操作で、ACTIVE Commit確認・Trust・他停止理由の確認を維持し、成功を即時HTTP取得許可としない。

#### Tomorrow.io外部仕様の確認範囲

U-12はMVPで採用するQuota運用方針の設計判断として完了とする。16.3の500 / day・25 / hour・3 / secondは利用アカウントのダッシュボードでユーザーが確認した値である。400 / ローリング24時間、20 / ローリング60分、1 / ローリング1秒をMVPの正式なBackend運用設計値とし、Provider固定窓へ厳密に追従する追加機構は導入しない。これはTomorrow.ioの一般的な契約保証や窓境界の正式仕様と同一ではない。

[Tomorrow.io公式 Rate Limiting & Tokens](https://docs.tomorrow.io/reference/rate-limiting)を2026-10-28に確認した。公開ページにはプランに応じた時間・日単位の制限、超過時のHTTP 429、Rate Limit残数HeaderのEnterprise向け提供という一般説明がある。これは当該プロジェクトのプラン・キーでHeaderを取得できるという検証結果ではない。利用アカウントのダッシュボード確認値と公開仕様の一般説明を区別する。Providerの秒単位の厳密な窓定義、個別アカウントへの追加制限の有無、無料枠超過時の課金条件、継続的な無料利用条件・将来の契約変更、当該アカウントでのRate Limit Header提供可否は未確認の保証境界として残す。未記録の外部Senderによる消費も把握・保証しない。今回、実APIへのアクセスやQuota実測は行っていない。

<a id="pr-c-c3-open-items"></a>

#### 未確定事項・保証境界

| ID | 項目 | 状態・確認先 |
|---|---|---|
| F-01 | 初期ProvisioningのQuota安全性確認 | 設計判断確定。C-3/01の管理者確認方式を採用。個々のProvisioningでは成立条件の確認が必要で、未確認ならFail Closed。空履歴・ACTIVEだけでは成立しない |
| F-02 | Tx-Qからfetch開始までの遅延・Quota安全余裕 | C-Impl-4の遅延境界・Cooldownまで詳細設計確定。固定余裕・計測起点はC-Impl-3、Gate遅延判定・Cooldownはその後のC-Impl-4で実装済み（単体検証）。最大許容1秒・各窓2秒・Provider待機5秒は暫定値で、実機妥当性は未確認 |
| F-03 | 管理停止とHTTP結果・保存・公開・停止完了 | 設計確定・実装／受入試験／実機検証未完了。上記F-03の開始境界・条件付き公開・厳格な停止完了に従う |
| U-12 | MVPのQuota運用方針 | 設計判断確定。アカウント確認値500 / 25 / 3とBackendローリング上限400 / 20 / 1を区別して採用。外部仕様の未確認事項は上記保証境界として維持 |

R-01〜R-03により、C-1 / C-3の時計監視の適用範囲、表示用RTCとProvider送信用Trustの境界、U-08の一度だけの終端競合規則を明文化した。これらの補足後、F-01・U-12の設計判断を確定し、C-Impl-3を実装した経緯を維持する。F-02は既存方式に加えC-Impl-4でBigInt境界・Cooldown詳細を設計確定したが、Gate・遅延判定・待機の実装と実機検証は未完了、F-03も上記の方針を設計確定し実装・受入試験・実機検証は未完了とし、外部仕様の保証境界も残す。RTCだけで送信許可できる具体条件・OS同期確認の実装方法は新たに確定しない。Provider固有停止はSend Gate内部の区分として記録し、C-1のRunOnceResultへ新しいscopeを追加しない。Schedulerとの具体接続は既存Interfaceの意味論に沿って実装前に確認する。

以下はMVP保証対象外とする。

- 管理外DB Restore・巻戻しの完全検出。
- 未記録の外部SenderによるQuota消費の自動把握。
- 複数Backend Process間の分散送信制御。
- 複数APIキーの自動切替。
- Quota履歴の自動GC・圧縮。
- 自動Restore機能。

現行schema.ts・migrations.ts・store.tsはPR #45で6 Table・user_version=2に対応済み。旧Release非互換のため自動Migrationは無効のまま、12.4の明示管理Upgrade・Deploy / Rollback境界を維持する。C-Impl-4は設計確定・未実装であり、実Provider送信・Lifecycle・Recovery等の完了とは区別する。今回はコード変更・Migration実行・検証条件の緩和を行わない。F-01の方式確定を、管理者確認なしで空履歴を安全と扱う許可にしない。継続DB Recovery・Backup / Restoreの実装責務はPR-E、公開・Pending連携はPR-D、OS運用・実機確認は既存Issue #12・#13へ維持する。

<a id="pr-c-c3-acceptance"></a>

#### C-3追加受入条件

以下はC-3全体の設計受入条件である。C-Impl-3の単体検証済み・部分検証範囲は[検証対応表](verification/c-impl-3-quota-persistence.md#受入条件対応)に従い、C-Impl-4以降の送信制御・本番統合は未実施とする。SCH-01〜SCH-33、C1-01〜C1-29、C2-01〜C2-26を維持し、対応する既存観点の具体化・結合検証として再利用できる。独立テスト関数の重複実装義務や、C-3実装・実機試験成功を意味しない。未確定事項は未確定のまま送信しないことを確認し、未定義の成功経路を推測でテスト仕様化しない。

| ID | 条件・期待結果 | 既存観点・追跡先 |
|---|---|---|
| QH-01 | Metadata欠損・不正、Provider対応不明で送信禁止 | SCH-16 |
| QH-02 | Provider別Sequenceの欠落・重複・last_sequence不整合を検出しFail Closed | SCH-16 |
| QH-03 | Timestamp信頼性・履歴完全性不明は、内部整合性が正常でも送信禁止 | SCH-16、CLK |
| QH-04 | MVPで履歴を自動削除・圧縮しない。未送信・失敗分の消費も維持 | SCH-18 |
| QH-05 | 各ローリング1秒・60分・24時間に余裕を適用し、余裕込み境界ちょうども保持、前後で早期除外なし。複数窓の最遅解除・未送信消費保持・時刻異常時の誤除外禁止 | F-02、SCH-14〜19 |
| TQ-01 | BEGIN IMMEDIATE・共有Connectionで採番・履歴追加・Metadata更新がAtomic。途中失敗で部分保存しない | SCH-17、C2-16 |
| TQ-02 | not_saved / unknownではHTTP送信なし、quota_blockedでBackoff更新なし | SCH-17・19 |
| TQ-03 | Commit例外後はTransaction解決・保存前／予定／保存後の一意な帰属を照合。照合不能はunknownを維持 | SCH-17、C2-18〜21 |
| TQ-04 | Commit成功後も最終Gateを通し、送信中止・Timeout・Abortで履歴取消しなし | SCH-18、C2-23 |
| SG-01 | Provider同時取得最大1件。Abort要求だけでRequest終了とみなさない | SCH-05、Request Lifecycle |
| SG-02 | 最終判定・Permit即時消費からfetch呼出しまでawaitなし | C1-29、C2-26 |
| SG-03 | attemptId・quotaSequence・connectionGeneration・sendEpoch・使用状態の不一致／再利用を拒否 | C1-29 |
| SG-04 | Tx-Q Commit成功後、fetch前に管理停止すると新規fetchなし、履歴は保持 | C1-29、TQ-04 |
| SG-05 | fetch開始が停止より先なら既開始Requestとして扱う。保証は呼出し順序で物理送信時刻ではない | C1-29 |
| SG-06 | Global / Provider停止を独立管理し、一方の解除で他方や旧送信権限を復活させない | C1-22・29 |
| SG-07 | 計測起点はTimestamp取得直前、Commit中の待機も含む。最終判定で1秒以下（ちょうど含む）は他条件成立時のみ許容、1秒超・計測欠損／不正は送信禁止。判定後同期区間をゼロとしない | F-02、SG-02〜04 |
| SG-08 | 遅延超過でHTTP中止・消費保持・Attempt終了・Permit失効。Provider全体で5秒新規Tx-Q禁止、別Stateで迂回不可。Control / Backoff変更・Tx-A / Tx-P移行・Pending生成なし | F-02、C2-23・24 |
| SG-09 | 待機終了後もQuota・Trust・管理停止・Control・Schedulerを再評価。停止・Shutdown・Recoveryを優先し、待機期限を無条件延長せず、通常通信失敗やQuota不足へ待機を無条件適用しない | F-02、C1-29・SG-06 |
| CLK-01 | Quota Guardが壁時計・単調増加時計の経過差、観測欠落、OS時刻情報の信頼性を評価。異常時はProviderの新規Tx-Q・HTTP送信を抑止し、C-2 Control Stateは更新しない | C1-23・24、R-01・R-02 |
| CLK-02 | OS / RTCが表示に利用可能ならネットワーク未同期だけで表示を無効化しない。表示可能なRTCだけで送信を許可せず、時計回復後もHistory Trust未回復ならFail Closed、履歴自動修復・削除なし | SCH-16 |
| CLK-03 | Clock TrustとHistory Trustを独立評価し、履歴の内部整合性・Timestamp信頼性・完全性のいずれか不明ならFail Closed | QH-03 |
| CLK-04 | 暫定閾値・安定観測・各窓2秒だけで安全確定しない。OS同期確認はC-Impl-5B-1の方式に限り、RTC単独では送信を許可しない。本番配線・実機検証の完了とはしない | F-01・F-02 |
| REC-01 | Startupは閉じたGateからDB・Schema・Transaction・Provider・管理停止・Trust・Controlを復元し、強制HTTPなし | SCH-23〜26・29 |
| REC-02 | DB Recoveryは既存5秒・Single-flight。復旧後にProvider安全性再検証 | SCH-09・10・30 |
| REC-03 | DB Recovery後の旧Permit・旧Connection世代の予約／検証結果を拒否 | SG-03・06 |
| REC-04 | Process再起動後に旧Attemptを再送せず、Quota履歴と保存済みControlを尊重 | SCH-18・29・31 |
| REC-05 | 管理Restoreで巻戻りがある／否定不能なら自動Resumeなし。DB・WALの整合を確認 | F-01、PR-E・Issue #12 / #13 |
| REC-06 | Global DB異常とProvider履歴異常を分け、DB復旧だけで管理停止を解除しない | SCH-09・13・16 |
| REC-07 | 再起動でProvider待機期限を復元しないが、Quota履歴・Startup安全確認は維持。旧Attempt・Permit・Sequenceを送信権限として再利用しない | F-02、REC-01・04 |
| ADM-01 | 停止要求で同期的にGateを閉じ、既開始HTTPへAbort要求。SUSPENDEDのCommit確認まで完了扱いしない | SG-04 |
| ADM-02 | 管理停止Commit unknown後のResume要求でGateを開かず、照合を優先 | TQ-03の照合原則、F-03 |
| ADM-03 | ACTIVEのCommit成功でも、他停止理由・Trust未確認なら送信なし。Resume成功で即時HTTPなし | SCH-23、SG-06 |
| ADM-04 | 未Commit停止意図のProcess Crash後の永続保持を保証済みとしない | 保証境界 |
| HTTP-01 | 必要なBody読込みを含むHTTP全体10秒Timeout。Task全体Timeoutとは区別 | SCH-01・05、C1-16 |
| HTTP-02 | JavaScript Applicationで成立を確認した最初の終端結果を一度だけ確定。成功後Abortで変更せず、Timeout通知・Abort要求だけを終了確定とみなさず、二重Tx-A・Backoff更新なし | SCH-01・22、F-03 |
| HTTP-03 | 制御Abort終了が先に確定した場合は失敗回数・nextAttemptAtを変更しない。Timeout終了が先ならC-2 Timeout失敗処理。要求と実際の終了を区別 | C2-22〜25 |
| HTTP-04 | Timeout・429・通信失敗はC-2 Backoff、更新確定はTx-A Commit成功後 | SCH-01〜03・06 |
| HTTP-05 | DB障害中にHTTP成功してTx-A不能なら原則破棄。Tx-A未実施結果をPending保持しない | SCH-06・28、C2-24 |
| HTTP-06 | Tx-A成功後のTx-P失敗だけ既存Pendingを使い、取得成功記録とQuotaを取消さない | SCH-27、C2-24 |
| HTTP-07 | 終端結果確定後も保存直前の停止理由・DB安全性・Evidence・Authorizationを再確認。自動Tx-A許可なし。管理停止時はF-03のHTTP終端・Tx-A開始境界と保存条件に従い、Shutdown初回INSERT禁止 | C2-09・25、F-03 |
| KEY-01 | 新規DB空履歴をキー未使用証明とせず、Provisioning安全性未確認ならFail Closed | F-01 |
| KEY-02 | APIキー変更後に旧履歴を無条件初期化せず、管理Provisioningを要求 | F-01・U-12 |
| KEY-03 | 外部Senderの未記録消費・別キー自動切替・分散制御を保証済みとしない | MVP保証境界 |


#### F-03追加受入条件

以下は未実施の設計検証項目であり、既存ADM-01〜04・HTTP-01〜07・C2-01〜26等を維持して対応観点と結合検証する。ID数だけ独立テスト関数を要求せず、実装・試験完了を意味しない。

| ID | 条件・期待結果 | 既存観点・追跡先 |
|---|---|---|
| F03-01 | 管理停止前後のHTTP終端確定を区別。停止後確定は新規Tx-A禁止、停止前確定だけでは自動許可しない | HTTP-02・07 |
| F03-02 | 停止チェックとTx-A開始登録・トークン消費を同期的に調整。停止が先なら禁止、開始が先なら結果確定まで許可。BEGIN成功を境界にしない | C2-05〜09、HTTP-07 |
| F03-03 | 管理停止で未消費Authorizationは失効し新規Tx-Aは禁止。停止前に適法に開始・トークン消費済みの初回INSERT・通常UPDATEは管理停止だけでは取り消さず、既存Transaction・Commit照合で結果確定。使い捨て・Row再照合とShutdown・DB安全性の優先を維持 | C2-05〜10・15〜17 |
| F03-04 | saved・unchanged・not_saved・unknownを既存C-2どおり区別。Rollback等でnot_saved確定なら成功扱いせず、unknownは再保存・Tx-P禁止 | C2-18〜21 |
| F03-05 | HTTP成功・通常失敗・Timeout・制御Abortの最初の終端確定を維持。Abort要求と終了を区別し、制御AbortはControl非更新、Timeout等は既存Backoff | HTTP-02〜04 |
| F03-06 | 管理停止後のTx-PはHTTP終端とTx-A開始が停止前で、Tx-A成功確定・DB安全性・Validation・取得順序・公開条件・上位停止制約をすべて満たす場合のみ許可 | C2-24、SCH-27 |
| F03-07 | Tx-A not_saved・unknownではTx-P禁止。Tx-Pの確定失敗だけ既存Pendingへ引継ぎ、取得成功・Quota維持、Backoff加算なし | HTTP-06、C2-24 |
| F03-08 | Tx-P Commit unknownは確定失敗と区別し、無条件Pending移行・再公開をせず後続公開を保留 | 23.6、12.10 |
| F03-09 | 管理停止中のPending再公開はP-01〜P-06すべてを要求。新規HTTPなし、SUSPENDED維持、Permit復活なし、Control・Quota非更新 | P-01〜P-06 |
| F03-10 | PendingはTTL・Validation・順序・State条件を維持。DB安全性不明・取得順序確認不能なら再公開禁止。保持数・破棄・再起動時消失を維持 | 23.5〜23.6 |
| F03-11 | 停止成功応答はF-03の8条件をすべて要求。SUSPENDED Commit成功だけでは完了せず、HTTP未終了・対象Tx-A／Tx-P unknownなら成功禁止 | ADM-01〜02 |
| F03-12 | 停止要求後に派生Tx-Pが開始する競合でも試行単位で追跡し、開始可否確定前に待機対象を外さない。実行中Txが一時0件でも早期完了しない | ADM-01、SCH-27 |
| F03-13 | 停止要求時点で実行中のPending再公開Tx-Pを待つ。未着手Pending・将来のRecovery再公開は待機対象外 | ADM-01、23.5 |
| F03-14 | Tx-P公開成功は停止成功の必須条件でない。失敗確定後のPending引継ぎで完了可能。Tx-C成功は不要だがCommit後公開・Cache更新順序を維持 | 23.2・23.5 |
| F03-15 | 管理停止の許可をShutdownへ拡張しない。Shutdown後の初回Authorization発行・再発行・INSERT禁止と既存終了待機を維持 | C2-09・25、C1-13〜18 |
| F03-16 | DB／Connection未解決は共有基盤を保護し、State固有異常は局所保留。Crash後の未Commit停止永続化を仮定せず、ResumeでもTrust・他停止理由を再確認し即時HTTP禁止 | ADM-02〜04、REC、C2-21・24 |

Quota窓の複数制限・最遅解除見込みとControl State非更新はSCH-14〜19を引き続き正本とする。利用アカウントの確認値とMVP正式Backend上限を、未確認の窓境界や追加制限を含むProvider契約適合の実証結果としない。

---

## 24. Issue #4最終反映：採用結果・検証状態・後続引継ぎ

### 24.1 現在の採用状態

本章は2026-10-24の合意を反映した採用状態の総括である。技術選定の正式採用は実装完了・Pi実機検証完了を意味しない。既存の検討理由・過去の検証結果、Domain Data、取得周期・TTL・Backoff・Quota合意値は維持する。

| 状態 | 技術・方式 |
|---|---|
| 正式採用 | Node.js 24 LTS、TypeScript、Fastify、SQLite、better-sqlite3、TypeBox、systemd、標準setTimeout / fetch、npm、ESM、tsc（原則Bundlingなし）、Vitest、Pino + persistent journald |
| 正式採用：Weather | CurrentWeather / HourlyWeather / WeeklyWeatherはOpen-Meteo |
| 条件付き正式採用 | RainForecastのTomorrow.io。プランのTimelines API 1m rainIntensity可用性、無料枠・課金・Rate Limit・継続条件、規約・商用条件、実降雨品質・安定性の確認が必要。不成立なら代替Provider再検討 |
| MVP採用 | systemd-timesyncd（[C-Impl-5B-1](#pr-c-c-impl-5b1-os-sync)）。Pi OS実機での確認は実機検証で行う |
| 初期方針・設定案 | Backup原則1日1回・3世代。journald100MiB・7日、Production INFO以上、72時間試験計測60秒 |
| 未検証 | Pi 5 2GBの性能・ARM64互換性・Native Build負荷、実装・障害復旧・長期運用・CI動作 |

Open-Meteoの正式採用後も、将来の商用利用時は利用条件を再確認する。Tomorrow.ioの既存疎通成功は、将来の利用条件・降雨品質を保証しない。
Snapshot2世代保持・世代別Row、State単位Scheduler、Tx-Q / Tx-A / Tx-P / Tx-C、Pending、Recovery、WAL / NORMAL・Backup APIは既存詳細設計に従い、初期DDL・Index・Generation・Migration方式は第12章で具体化済みであり、Quota等の具体SQL・個別Migration・Module構成は未決定である。

### 24.2 Config / Secrets

一般Configはsystemd EnvironmentFile、SecretはGitとRelease Directory外のアクセス制限付き専用ローカルファイルとし、起動時にTypeBoxで検証する。設定変更はBackend再起動で反映する方式を正式採用する。
秘密情報をGitHub・ログへ出さない。具体Path・Permission・更新手順・Rotation・Recoveryは実装設計に残す。
これはMVPの供給・適用方式の選定であり、Desired / Persisted / Actual Configuration、Config Recovery・Ownership・将来Runtime変更を許容する既存境界は維持する。

### 24.3 Time / RTC

systemd-timesyncdをMVPで採用する（[C-Impl-5B-1](#pr-c-c-impl-5b1-os-sync)）。Pi OS実機での確認は実機検証で行う。Pi 5内蔵RTCとRTC Backup Batteryを利用する。
保存・通信はUTC / ISO 8601を基本とし、既存Published StateのUTC RFC3339、Schedule / WeeklyWeatherのJST暦日表現は維持する。画面はAsia/Tokyo、経過時間・Timeout等はMonotonic Clockを利用する。
RTCが適切に動作しているなら、NTP未同期だけを理由にSystem Timeを利用不可としない。利用可能性の判定原則はArchitecture第10章を維持する。
表示用時刻の利用可否の具体的な判定方式と表示用APIは、[Issue #65](https://github.com/rinYamano211/home-digital-signage/issues/65)で[第25章](#display-time-availability)に定めた。Pi OSの同期状態・RTCの挙動の事前確認は25.1、MVPの受入確認は#13で行う。RTCのバックアップ電池は未購入で、電池を付けた後の確認は購入後に行う。

### 24.4 開発品質・CI

ESLint / Prettier / tsc / Vitestと、PR作成・更新時のGitHub Actionsを正式採用する。標準Ubuntu RunnerでLint、Format Check、Type Check、Testを実行し、無料枠内運用を基本とする。
Production Buildは開発PC、PiへのDeployは手動。PR検証CIはProduction Build / Deployの自動化とは別である。
Dependency・設定ファイル・npm scripts・Workflow、PASS / FAIL確認、失敗時調査、使用量・予算、SecretをCIへ渡さない構成は後続Issueで整備する。今回ファイルやWorkflowを実装しない。

### 24.5 Logging / Monitoringと初期設定案

Pino、persistent journald、OS標準Monitoringを正式採用する。外部監視基盤はMVPに導入しない。
72時間試験はsystemd timer + 軽量スクリプトで定期計測する方式を正式採用する。容量100MiB・保持7日・Production INFO以上・計測60秒は実機前の初期設定案であり、性能保証・受入閾値ではない。
CPU・メモリ・温度・Disk・Service状態・再起動／障害履歴を計測する。ログ項目・Rate Limit・機密情報対策・CSV Schema・Script・合否判定・回収方法は#12・#13で具体化する。R-06 / R-09の既存受入条件は変更しない。
#13での具体化（計測項目・CSV・間隔・判定・回収）は[第27章](#long-run-observation)に定めた。

### 24.6 Backend Deploy / Rollback

開発PCでtsc Compile、原則Bundlingなし、SSH / scp転送、Piでnpm ci --omit=dev、Release Directory / symbolic link切替、systemd再起動を正式採用する。
新Release準備に失敗したら稼働中旧Releaseを維持する。DB・Config・SecretはRelease外へ置く。
RollbackはDB Schema互換性を確認して旧Releaseへ戻し、DB変更を伴う場合はSQLite Backup / Restore方針との整合を確認する。MVP自動Deployは採用しない。
better-sqlite3 ARM64互換性・Native Build負荷・Deploy Script・Health確認・Rollback手順・Release保持数は未実装・実機確認待ち。具体的な構成・手順は[第26章](#startup-recovery-operations)（Issue #12）で定めた。

### 24.7 後続Issueへの引継ぎ

技術選定フェーズは[Issue #4](https://github.com/rinYamano211/home-digital-signage/issues/4)で完了し、[PR #14](https://github.com/rinYamano211/home-digital-signage/pull/14)はmainへMerge済みである。#15・#16も作成済みであり、後続作業は以下で管理する。技術選定完了は実装・実機検証完了を意味しない。

| 引継ぎ先 | 主な担当範囲 |
|---|---|
| [#5](https://github.com/rinYamano211/home-digital-signage/issues/5) | UI設計・Domain表示・視認性・RainForecast鮮度 |
| [#6](https://github.com/rinYamano211/home-digital-signage/issues/6) | Raspberry Pi環境・OS・ARM64・Native Dependency・RTC・時刻同期 |
| [#7](https://github.com/rinYamano211/home-digital-signage/issues/7) | 基本画面・時計・System Time・JST表示 |
| [#8](https://github.com/rinYamano211/home-digital-signage/issues/8) | コンテンツ切替・異常時の独立性 |
| [#9](https://github.com/rinYamano211/home-digital-signage/issues/9) | Open-Meteo・条件付きTomorrow.io・Weather固有処理 |
| [#10](https://github.com/rinYamano211/home-digital-signage/issues/10) | Google Calendar・Service Account・Schedule固有処理 |
| [#11](https://github.com/rinYamano211/home-digital-signage/issues/11) | 写真スライドショー。not plannedでClose（除外。2026-11-29） |
| [#12](https://github.com/rinYamano211/home-digital-signage/issues/12) | systemd・起動復旧・手動Deploy・Rollback・Logging |
| [#13](https://github.com/rinYamano211/home-digital-signage/issues/13) | MVP結合・実機性能・障害復旧・72時間試験 |
| [#15](https://github.com/rinYamano211/home-digital-signage/issues/15) | ESLint・Prettier・Type Check・Vitest・GitHub Actions |
| [#16](https://github.com/rinYamano211/home-digital-signage/issues/16) | Backend共通基盤・SQLite・Cache・Scheduler・Quota・Transaction・Pending・Recovery・Backup |

#### 責務・依存関係

- #15を開発品質・CI基盤として先行する。Backend未作成でも検証対象を段階的に追加する。
- #6のPi環境確認は、独立する範囲で#15と並行可能。
- #16はBackend共通基盤を1 Issueで管理し、実装PRを段階的に分割する。#15・#6と連携し、#9・#10は#16の共通機構を利用する。
- #5のUI設計を踏まえて#7〜#10を進める。Productionのsystemd・Deploy・Rollback・Loggingは#12、アプリケーション内部Recoveryは#16が担当する。
- 実機結合・障害復旧・性能・72時間試験は#13が担当する。Deploy運用手順の独立Issueは作成せず、#12に統合済みである。

#### 条件付き採用・未検証事項

- Tomorrow.ioのAPIプラン、1分粒度rainIntensity、無料枠・課金・Rate Limit・継続条件・規約／商用条件は、[Issue #93](https://github.com/rinYamano211/home-digital-signage/issues/93)で利用開始前に確認する（#9から切り出した。[21.9](#rainforecast-issue-93-design)）。不成立なら代替Providerを再検討する。実降雨品質・安定性は#93・#13で検証する。
- Open-Meteoの将来商用利用条件は#9で再確認する。
- better-sqlite3のARM64 Native Build・動作確認は#6で行う。
- systemd-timesyncdの最終判断、RTC・時刻同期の環境確認は#6で行う。
- Raspberry Pi 5 2GBの性能・長期安定性・72時間試験は#13で検証する。
- DDL・Migration・世代管理・取得結果の順序識別・Pending Publication・Quota Guard・分離Transaction・Recovery等の詳細実装と共通テストは#16で具体化する。SCH-01〜33の共通基盤該当ケースは#16、結合・実機ケースは#13へ引き継ぐ。
- Config / Secretsの安全な供給は#16で具体化する。
- Backupの初期設定案は#16、Logging・Monitoringの初期設定案は#12・#13で検証する。初期設定案を性能保証値や検証済みの値として扱わない。
- 開発品質・CIの設定、Workflow、PASS / FAIL・Secret非供給・使用量確認は#15で具体化・検証する。
- DeployのRelease準備失敗・Health確認・DB互換性を確認したRollback・Backup / Restoreの運用手順は#12で整備し、#13の実機受入前に確認する。
- UIの時間別予報の表現は#5で照合し、表示範囲を将来12時間へ変更した（[UI設計](ui-design.md)）。
- RainForecast固有の表示鮮度10分・TTL30分の例外は#13で既存受入条件と照合する。

---

<a id="display-time-availability"></a>

## 25. 表示用時刻の利用可否（Issue #65）

状態：設計確定（2026-11-14）。実装済み（Backend：PR #110、Frontend：PR #111）・Pi実機で確認済み（2026-11-15、[検証記録](verification/issue-65-time-availability.md)）。RTCのバックアップ電池を付けた後の確認は未実施。[Issue #65](https://github.com/rinYamano211/home-digital-signage/issues/65)で検討し、方針を[Issueのコメント](https://github.com/rinYamano211/home-digital-signage/issues/65#issuecomment-6877050839)と[T2の確定](https://github.com/rinYamano211/home-digital-signage/issues/65#issuecomment-6877480085)に記録した。原則は[Architecture 10.2](architecture.md#102-時刻同期rtcと利用可否)、表示は[UI設計 6.3](ui-design.md#63-時刻未同期)、Frontendの扱いは[Frontend開発手順 第13章](frontend-development.md#13-表示用時刻の利用可否issue-65)に従う。本章は判定方式と表示用APIの契約を定める。Backendの時刻依存処理との関係（Issue #108）は25.5に定める。

### 25.1 Piでの事前確認（2026-11-14）

ユーザーがRaspberry Pi 5（Raspberry Pi OS、systemd-timesyncd、RTCのバックアップ電池なし）で確認した。アプリは使わず、OSのコマンドの出力だけを見た。

| 状態 | System Time | RTC（`/sys/class/rtc/rtc0/since_epoch`） | `NTPSynchronized` |
|---|---|---|---|
| 通常（Wi-Fiあり） | 正しい | System Timeと一致 | yes |
| 電源を入れたまま再起動（オフライン） | 正しい | System Timeと一致 | no |
| 電池なしで電源を完全に切った後（オフライン） | 約7分41秒遅れ | 73（1970年から数え直し。読み取りは成功） | no |
| Wi-Fiの復旧後 | 補正済み | 正しい値へ書き戻し済み（今回は起動から約3分後の確認時点） | yes |

- 起動時、カーネルがRTCからSystem Timeを設定する（dmesg：`rpi-rtc ... setting system clock to ...`）。
- 電池なしで電源を完全に切ると、RTCは0から数え直す。System Timeは、systemd-timesyncdが保存した`/var/lib/systemd/timesync/clock`の時刻付近から始まる。もっともらしいが誤った時刻である。
- オフラインで再起動すると、直後から`NTPSynchronized=no`になる。NTPの同期状態だけで判定すると、オフラインで再起動するたびに未同期表示になり、Architecture 10.2に反する。
- 今回の実機確認では、Wi-Fiの復旧後に最初に確認した時点（起動から約3分後）で、RTCは正しい値に書き戻されていた。これは今回の観測結果であり、Linux・systemdが一定時間内の書き戻しを保証するものではない。
- `since_epoch`は一般ユーザー（sudoなし）で読める。
- 今回`timedatectl show`（引数なし。`timedatectl`の通常表示ではなく、プロパティの一覧）を実行した出力では、RTCの行は`RTCTimeUSec=Sat 2026-11-14 21:12:09 JST`だった（`TimeUSec`も同じ形式）。RTCの取得には、この出力を解析せず`since_epoch`を使う。
- 電池を接続した後の挙動（電源を完全に切ってもRTCが時刻を保つか）は未確認。電池の購入後に確認する（#6の未対応事項）。

### 25.2 判定条件

表示用時刻の利用可否（以下Time Availability）は、次の2つの根拠で判断する。

| 根拠 | 取得方法 | 根拠ありとする条件 |
|---|---|---|
| NTP同期 | `timedatectl show -p NTPSynchronized --value`を`execFile`で非同期実行（Shellなし、固定引数） | 出力が`yes`だけの1行 |
| RTCによる時刻保持 | `/sys/class/rtc/rtc0/since_epoch`を読む（子Processなし） | 10進数の整数として読め、値が下限日時`2026-01-01T00:00:00Z`（1767225600）以上 |

- どちらか一方の根拠があれば`available`、どちらもなければ`unavailable`とする。
- 2つは別々に評価する。一方の取得に失敗しても、他方で根拠を確認できれば`available`とする。両方の取得に失敗した場合も`unavailable`とする（Fail Closed）。
- RTCとSystem Timeの差は見ない。長期のオフラインで両者が別々にずれても、Network切断だけを理由に未同期にしないため（Architecture 10.2）。
- 下限日時はコードの固定値とし、Configにしない。未来の日時の上限は設けない（25.1で確認した失敗の形は「0から数え直す」で、未来の値を返す根拠がないため）。
- 理由（NTP・RTCのどちらで判断したか）は、Backendのログにだけ残す。APIには出さない。

**既知の限界**：この判定は、時刻が正しいことを保証しない。MVPでは次の限界を受け入れる。

- RTCが下限日時以上の値を返していれば、その値が数日ずれていても`available`になる。Architecture 10.2がRTCを信頼する前提であるため。
- RTCとSystem Timeの差を見ないため、RTCが有効なまま、Browserが参照するSystem Timeだけが大きくずれた場合（手動での時刻変更など）も`available`になり、ずれた時刻を表示しうる。差の判定を加えると、長期のオフラインで両者が別々にずれたときに未同期になるおそれがあるため、追加しない。
- 同期の直後、RTCへ書き戻す前に再起動した場合は、RTCが1970年付近のままなので`unavailable`になる（安全側）。

### 25.3 周期・ログ・責務

- Backend Processが10秒ごとに2つの根拠を読み、最新の判定を保持する。`timedatectl`のTimeoutは3秒。同時に実行する読み取りは1件まで。Backendの起動直後、最初の読み取りが終わるまでは`unavailable`とする。
- ログは、判定が変わったとき（理由を含む）と、各根拠の取得失敗が始まったとき・回復したときに出す。取得失敗が続いている間に毎回は出さない。Secret・個人情報は含めない。
- 判定は`src/backend/time/`のModule（Common Time Moduleの一部。Architecture 10.1）で行う。OSの読み取りと判定（純粋関数）を分け、テストではOSの読み取りを差し替える。新しい独立Process・常駐Serviceは追加しない。
- 送信用Clock Trust（23.11、[C-Impl-5B-1](#pr-c-c-impl-5b1-os-sync)）とは互いに参照しない。同じ`NTPSynchronized`を読むが、送信用の`OsSyncReader`は変更せず、別に読む。Time Availabilityが`available`でも、Providerへの送信は許可しない。
- BackendのScheduler・取得・保存・期限判定・日付判定（Architecture 11.5）には、Time Availabilityを反映しない。Backendの取得をTime Availabilityで止めない（[25.5](#backend-time-dependency)、Issue #108）。

### 25.4 表示用API：`GET /api/time-availability`

Published State API（第10章）とは別のEndpointとする。Published Stateは保存したSnapshotで、Time Availabilityは現在のOSの状態であり、性質が異なるため。SQLiteを使わないので、DBが使えない（Published State APIが503を返す）ときも応答する。

```json
{ "availability": "available" }
```

```json
{ "availability": "unavailable" }
```

- 正常時は常に`200 OK`。`availability`は`"available"`または`"unavailable"`だけで、他の項目は持たない。
- `Cache-Control: no-store`を付ける。
- 同一Origin・nginxのReverse Proxyの扱いは7.2と同じ（`/api/`以下をBackendへ転送）。
- `schemaVersion`は持たない。互換性のない変更が必要になったら、Endpointを分ける。

FrontendのPolling（10秒、Timeout 3秒）、最初の応答の前・取得失敗時の扱いは[Frontend開発手順 第13章](frontend-development.md#13-表示用時刻の利用可否issue-65)に従う。

<a id="backend-time-dependency"></a>

### 25.5 Backendの時刻依存処理とTime Availability（Issue #108）

状態：設計確定（2026-11-21、#125）。Schedulerの変更（下記の対策）は実装済み（#126。Unit Test・CI成功）。Pi実機では未確認（#13）。[Issue #108](https://github.com/rinYamano211/home-digital-signage/issues/108)で検討した。[Architecture 11.5](architecture.md#115-system-time-recovery)の「誤った現在時刻を使用しない」の適用範囲（利用者に何を表示するかの判断。Backendの取得・保存の内部は対象外）を受けて、Backendの時刻依存処理の扱いを定める。

#### 方針

- Time Availabilityは表示用の判定であり、時刻の正確性そのものを保証しない（25.2の既知の限界）。
- BackendのScheduler・取得・保存・Cache採用・表示用APIの期限判定は、Time Availabilityを参照しない。Backendの取得をTime Availabilityで止めない（Gateしない）。送信用Clock Trust（23.11）も変更しない。
- 誤った時刻の間に取得・保存したデータは、次の仕組みで表示しないようにする。
  1. `unavailable`の間、Frontendは時計・予定・天気を表示しない（#65）。
  2. 表示用API（10.8）とFrontend（[Frontend開発手順 13.4](frontend-development.md#13-表示用時刻の利用可否issue-65)）は、表示の時点の時刻で`expiresAt`と予定の`data.date`を判定し直す。Frontendは`available`へ変わった時点でも判定し直す。
  3. 天気のデータは絶対時刻・日付つきで、Frontendは現在時刻から表示する枠・日を選び直す（20.5・22.5）。
  4. 取得時の検証（現在の天気の鮮度、時間別・週間の2段階Validation、予定の日付の破棄・失敗。18.7・19.3・20.2・22.4）。
  5. Tomorrow.ioはClock Trust（NTP同期が必須）が成立するまで送信しない（23.11）。
- 時刻の復旧後、Backendは特別な処理をせず、Schedulerの再評価（23.9：通常待機中のStateは最長約60秒で取得条件を再評価）と通常の取得周期で正常状態へ戻る。

#### 評価の範囲

想定する故障は、RTCのバックアップ電池がない状態で電源を完全に切った後、時計が前回終了時付近（遅れた時刻）で起動し、NTPの同期で進んで復旧する場合とする（25.1）。

| ケース | 内容 | 扱い |
|---|---|---|
| S1 | 約8分遅れて起動し、NTPで復旧 | 評価対象 |
| S2 | 約1日遅れて起動し、NTPで復旧 | 評価対象 |
| S3 | Backoffの待機中にNTPの同期で時刻が大きく進む | 評価対象 |
| S4 | 稼働中にSystem Timeが後退する | 対象外（既知の限界） |
| S5 | RTCは有効と判定されるが、実際の時刻がずれている | 対象外（25.2の既知の限界） |

S1〜S3について、上記の仕組みのもとで、誤った内容の予定・天気を表示する経路はコードの追跡では見つからなかった（Piでは未確認）。これは誤表示が起きないことの保証ではない。時計が遅れた状態から進む場合、`expiresAt`は実際より早めになり（安全側）、前日の予定は日付の照合で隠れ、天気は検証で失敗するか、絶対時刻で選び直される。

#### Schedulerの対策（F1・F2）

コードの追跡で、表示とは別に、取得が遅れる・止まる経路が2つ見つかったため、Schedulerを変更する（契約は23.9）。

| | 原因 | 影響（変更前） | 対策 |
|---|---|---|---|
| F1 | 起動時、Schedulerは「保存済みの`nextAttemptAt` − 遅れた現在時刻」を`setTimeout`（経過時間で数える）で予約する。NTPで時計が進んでも予約は短くならない。1回の待機の上限は約24.8日だった | 時刻の復旧後も、最大で1取得周期、取得を判断し直さない（予定10分、現在の天気15分、時間別30分、週間6時間） | 1回の待機を最長60秒に分割し、発火時に現在時刻で再評価する |
| F2 | Coordinatorが返したrecheckAt（現在＋1秒以上）を、Schedulerが受け取るまでの間に時計が1秒以上進むと、過去・現在のrecheckAtとして該当Stateを保留していた | そのStateは再起動まで取得しない（保留は`requestRecheck()`でも再開できない） | 過去・現在の有効なrecheckAtは保留せず、警告ログを残して60秒後に再評価する。形式が不正なrecheckAtは従来どおり保留する |

- 保証するのは「Schedulerが動作中で、通常Timerにより待機中のStateについて、最長約60秒で取得条件を再評価すること」である（23.9の通常待機中のState）。60秒はTimer待機の分割上限であり、取得成功・データ更新完了の期限ではない。
- 時刻の復旧後、一定時間内に取得が完了することは保証しない（Backoff・Quota・送信Gate・外部APIの状態による）。suspended・blockedのStateは対象外で、再開は既存のRecovery契約（PR-E）に従う。inFlight中のTaskの完了時刻も保証しない。
- `nextAttemptAt`・Backoff・Quota・Clock Trust・Time Availabilityの契約は変えない。再評価は、取得条件を満たさなければProvider送信・DB書込み・失敗回数の変更を行わない。

#### 既知の限界

- 失敗中にCacheを表示する場合の「更新待ち・HH:MM時点」は、誤った時刻で記録した`dataUpdatedAt`を使うため、最大でずれの分だけ古く見えうる（TTL内に限る）。
- 前日の日付で保存した予定は、時刻の復旧後に隠れ、次の取得まで「予定を取得できません」になる。
- 時刻が誤っている間も、Google Calendar・Open-Meteoへ送信する（取得の失敗や、後で隠れるデータを含む）。
- 時刻の復旧後の取得は、再評価の後もBackoff・Quota・送信Gate・外部APIの障害で遅れうる。
- 再評価時のSQLite読取りエラーによるStateの保留と、その再開（PR-E）は本節の範囲外とする。
- Clock Trust・History Trustの内部契約は変更しない。Tomorrow.ioの送信の再開条件は23.11に従う。

#### 対象外（S4・S5）

- **S4（時計の後退）**：判定は`now < expiresAt`なので、期限切れのデータが再び有効と判定され、表示されうる。また`nextAttemptAt`に達するまで取得しない（C1-24）。
- **S5（RTCは有効だが時刻がずれている）**：Time Availabilityは`available`になる。Backend・Frontendとも誤った時刻で動き、ずれた日の予定を、その日の日付とともに表示しうる。

#### 確認

- Schedulerの変更は、#126のUnit Test（Fake Timerと壁時計の変更）で確認した。`tests/backend/state-scheduler.test.ts`（F1・F2、F2の競合を含む）と、実際のCoordinator・SQLiteと組み合わせた`tests/backend/coordinator.test.ts`（待機中の再評価で書込みがないこと、Backoff・Quota抑止の維持、DB読取りエラー時の保留）である。F2の競合はPiでの再現が難しいため、Unit Testでの確認とする。検証の対応は[C-Impl-1 検証記録](verification/c-impl-1-state-scheduler.md#issue-108による変更)に記録した。
- Piでは、電池なしで電源を完全に切った後のNTPの復旧（各Stateが戻るまでの時間）と、72時間の連続稼働（定期的な再評価による負荷・ログ量）を確認する（[#13](https://github.com/rinYamano211/home-digital-signage/issues/13)へ引き継ぐ）。Unit Test・CIの成功は、Pi実機での確認の代わりにしない。

<a id="startup-recovery-operations"></a>

## 26. 起動・復旧・Deployの運用構成（Issue #12）

状態：設計確定（2026-11-15）。未実装・Pi実機で未確認。[Issue #12](https://github.com/rinYamano211/home-digital-signage/issues/12)の論点A〜Lと、実装前の設計レビューで見つかった問題（M1〜M5）への修正を、ユーザーが承認した。Piでしか確かめられない事項は「**検証待ち**」と書き、確定扱いしない（26.12）。

受入条件は[R-06](requirements.md#r-06電源投入再起動異常終了からの自動復旧)（電源投入から2分以内、異常終了から1分以内に基本画面）を優先する。[Architecture 11.3](architecture.md#113-recovery-escalationと初期目標)の初期目標と、本書第9・11・14・24章で採用済みの方式（systemd、nginx、Chromium Kiosk、Pino + persistent journald、scp + Release Directory + symbolic link）は変更しない。本章は、それらの具体的なPath・ユーザー・設定・手順を定める。

### 26.1 範囲

| 区分 | 内容 |
|---|---|
| #12で扱う | Backend・Kioskの自動起動とCrash復旧、Kiosk・画面の設定、nginx、journald、手動Deploy・Rollbackの最小構成、既存DB・Secretの移行、Secretの更新手順 |
| #13へ引き継ぐ | 72時間試験と計測Script（24.5）、OS Hang Watchdog・Backend Watchdog（`sd_notify`）の要否、Chromiumのタブ単独のCrash、Chromiumのログ量、Crash Loopの値の実測 |
| #113で扱う | Network復旧から再取得までの時間（Architecture 11.3の1分以内）と、Backoffの変更 |
| 対象外 | systemdのHardening（`ProtectSystem`等）、自動Deploy、DB Migrationの自動実行、時間帯による画面のON/OFF（Future） |

### 26.2 全体構成

| 要素 | 実行ユーザー | 起動の仕組み | 配置 |
|---|---|---|---|
| Backend | `hds`（専用のシステムユーザー） | systemdのシステムUnit `home-digital-signage-backend.service` | `/opt/home-digital-signage/current/` |
| nginx | OS標準（Debianの`www-data`） | OS標準のUnit | 設定：`/etc/nginx/sites-available/home-digital-signage` |
| Kiosk（Chromium） | `signage`（既存のDesktopユーザー） | labwcのautostart → systemdのユーザーUnit `home-digital-signage-kiosk.service` | 起動Scriptは稼働中のRelease内 |
| 永続データ | `hds` | — | `/var/lib/home-digital-signage/`（12.3の候補Pathを確定する） |
| 一般Config | root（読むのはsystemd） | `EnvironmentFile` | `/etc/home-digital-signage/backend.env` |
| Secret | `hds` | Backendが起動時に読む | `/etc/home-digital-signage/secrets/` |

- どのUnitも`network-online.target`・`time-sync.target`を待たない（R-06：Network・時刻同期を起動条件にしない）。BackendのUnitは`After=network.target`だけとする。
- KioskはnginxのHTTP応答だけを待ち、Backendを待たない。Backendの応答前・停止中の表示は[UI設計 6.5](ui-design.md#65-起動直後初回取得中ローディング表示)と第25章に従い、Frontendが自力で正常表示へ戻る。
- Unit名・Script名は本章の名前を使う。中身の細部は実装PRで決める。

### 26.3 実行ユーザーと所有権

Backendを専用の非ログインユーザー`hds`（ホームなし、Shellは`nologin`）で動かし、Chromiumを動かす`signage`から分ける。Chromiumが乗っ取られても、Secret・DBを直接読めないようにするため。代わりに、移行（26.4）と管理コマンドの手順が増える。既存のSecret Loader・データディレクトリの検証（実行UIDとの一致）は変更しない。

| Path | 所有者 | Mode | 備考 |
|---|---|---|---|
| `/var/lib/home-digital-signage/` | `hds` | 0700 | 管理者が明示的に作る（systemdの`StateDirectory=`は使わない）。DBは自動作成しない（12.3） |
| `signage.db`・`-wal`・`-shm`・`backend.lock` | `hds` | 0600 | リンク数1（`src/backend/storage/paths.ts`の検証） |
| `/etc/home-digital-signage/` | root | 0755 | |
| `/etc/home-digital-signage/backend.env` | root | 0600 | systemd（PID 1）が読む。Secretを書かない |
| `/etc/home-digital-signage/secrets/` | `hds` | 0700 | |
| `secrets/weather.json`・`schedule.json` | `hds` | 0600 | |
| `/opt/home-digital-signage/`以下（Release） | root | 755 / 644 | `signage`が書き換えられないようにする（M3）。26.9 |

- Node.jsは、`hds`が実行できるシステム全体のPath（`/usr/bin`か`/usr/local/bin`）に置く。`signage`のホームの下（nvm等）にある場合は、入れ直す（M5。**検証待ち**）。Lock Scriptは`node`をPATHから探す。
- `hds`での`timedatectl show`と`/sys/class/rtc/rtc0/since_epoch`の読み取り（第25章・C-Impl-5B-1）は、一般ユーザーの権限で足りる想定である（**検証待ち**）。読めない場合は、権限を変える前に報告して判断する。
- 管理コマンド（`provision`・`provision-quota`・`migrate-*`）は、Backendを止めてから`hds`として、`backend.env`の値を与えて実行する。方法の例：`sudo systemd-run --uid=hds --pty -p EnvironmentFile=/etc/home-digital-signage/backend.env /bin/sh /opt/home-digital-signage/current/scripts/with-backend-lock.sh <command>`。`provision-quota`は対話端末が必須なので`--pty`を付ける（21.9）。この方法は**検証待ち**とし、実装PRの手順書で確定する。

### 26.4 既存DB・Secretの移行

既存のDB（Issue #9・#10・#65・#93の確認で使った手動起動のもの）を移し、Tomorrow.ioのQuota履歴を維持する（M2）。新しくProvisioningすると履歴が消える。その場合、`provision:quota`の確認項目（過去のAPI使用がQuota判定期間の外にあること。21.9）を満たすまで最後の使用から24時間以上待つことになり、その間は降雨予報が出ない。

1. 手動で起動していたBackendを正常に終了し、Lockを持つProcessがないことを確かめる。
2. 旧DBの複製を保存する：`signage.db`と、正常終了の後に`-wal`が残っていればそれも、専用の保存先へ`cp`でコピーする（hardlinkは不可。`-shm`はコピーしない）。
3. 本番のDBを置く：DBが既に本番のPath（`/var/lib/home-digital-signage/`）にあれば、その場に残す（Issue #12の実機はこの場合。2026-11-17）。別の場所にあれば、26.3のディレクトリを作り、`cp`でコピーする。
4. 所有者を変える前に、保存した複製と本番のDBを比べる。
   - SQLiteの整合性：両方の`PRAGMA integrity_check`が`ok`を返す。
   - Quota履歴：`provider_quota_metadata`・`provider_quota_consumptions`の件数と最新の記録が一致する。
   - 本番のDBと保存した複製は直接開かず、使い捨ての作業用の複製で確かめる。確認には`sqlite3`コマンドを使う（[運用手順書](operations.md) 2.5）。
   - どちらかが確認できなければ、所有者の変更にもBackendの起動にも進まず、旧DBを残したまま原因を調べる。
5. 本番のDB（`-wal`・`-shm`・`backend.lock`を含む）を`chown hds:hds`・`chmod 0600`にする。Secretも`hds`の所有に変える。
6. 所有者を変えた後に、4.と同じ方法でもう一度比べる。一致しなければBackendを起動しない。
7. systemdでBackendを起動し、`database_status`のログとAPIの応答を確かめる。
8. 移行後は、旧DBでBackendを起動しない。旧DBの送信履歴は新DBと別になるため、両方を使うとQuotaの判定が正しくなくなる。
9. 旧DBの複製は、移行の検証（26.12のP17）が完了するまで、削除・変更せずに保持する。完了の後に削除する。

DBが失われて作り直す場合だけ、12.3と21.9の手順でProvisioningをやり直す。

### 26.5 Backendのsystemd Unit

| 設定 | 値 | 理由 |
|---|---|---|
| `ExecStart` | `/bin/sh /opt/home-digital-signage/current/scripts/with-backend-lock.sh backend` | `npm run`を経由しない。npmが親Processになると、Signal・終了コードの扱いが変わる。Lock Scriptは`exec`するので、Nodeが主Processになる（12.3） |
| `User` / `Group` | `hds` | 26.3 |
| `EnvironmentFile` | `/etc/home-digital-signage/backend.env` | 24.2。`SIGNAGE_LOG_LEVEL=info` |
| `After` | `network.target`のみ | Networkを待たない |
| `TimeoutStopSec` | `15s` | BackendのGraceful Shutdown 10秒（PR-A）＋余裕 |
| `Restart` / `RestartSec` | `always` / `5s` | 異常終了から1分以内の復旧（R-06） |
| `StartLimitIntervalSec`（`[Unit]`） | `0` | systemdの既定の回数制限で`failed`になり、再起動が止まるのを防ぐ（Architecture 11.3：Crash Loopで永久停止しない） |
| `WantedBy` | `multi-user.target` | |

**段階的Backoff（`RestartSteps`・`RestartMaxDelaySec`、最大10分）は条件付きとする（M1）**。Crash Loopの間、再起動の間隔を伸ばしてCPU・ログの消費を抑える案である。ただし、再起動の回数（`NRestarts`）がいつ0に戻るかがsystemdの文書に書かれていない。戻らない場合、過去にCrash Loopがあると、後の1回だけのCrashでも最大10分待ち、R-06の1分以内に反する。Piで次の両方を確認できた場合だけ採用する。確認できなければ、`RestartSec=5s`固定・回数制限なしとする。

- systemdが254以上である。
- 正常に動いた後の1回だけのCrashが、1分以内に復旧する。

Architecture 11.3のCrash Loopの値（5分以内に3回、5〜15分後に再試行）は検討値なので、固定間隔を採っても正本には反しない。採否と理由は、実機の検証記録と本節に残す。

**採否の結果（2026-11-21、ユーザーが判断）：不採用**。`RestartSec=5s`の固定を正式とする。

- 採用の条件を確かめるには、本番のUnitを書き換え、わざとCrash Loopを起こしてから、正常に動いた後にもう一度Crashさせる必要がある。本番の設定の変更と障害の注入に見合う利点が小さい。
- 5秒の固定で、R-06（異常終了から1分以内）はPiで満たしている（P9。Backendは約6秒で処理できる状態に戻った）。`StartLimitIntervalSec=0`なので、Crash Loopでも再起動は止まらない。
- トレードオフ：Crash Loopの間は、5秒ごとに起動を繰り返し、CPUとログを使う（journaldは100MiBが上限。26.8）。Crash Loopの実際の影響は、#13の72時間試験で観察する。

- Config不正（終了コード1）・Lock Scriptの失敗（73〜75）も、再起動の対象から外さない。Configを直した後は、管理者が`systemctl restart`する手順を標準とする。Architecture 11.3の「Config / Secret Correction：1分以内」は、この再起動を起点とする（24.2：変更は再起動で反映）。
- `systemctl stop`での停止では、`Restart=always`でも再起動しない。
- Backendの異常だけを理由に、OSを再起動しない（Architecture 11.3）。
- Hardeningは入れない。`/proc/self/fd`の利用やPathの検証と干渉しないことを確かめる手間が大きいため（Future）。
- Crash・Deployでの再起動のたびに、Tomorrow.ioの降雨は約65〜70分取得されない（[Issue #93の検証記録](verification/issue-93-rainforecast.md)、受け入れ済みの方針A）。手順書に注意として書く。

### 26.6 nginx

- `127.0.0.1:80`だけで待ち受け、LANへは公開しない。Debianの既定のサイト（全Interfaceの80番で待ち受ける）は無効化する（M4）。MVPでは別の端末から見る必要がなく、攻撃を受ける範囲を増やさないため。
- `root`は`/opt/home-digital-signage/current/dist/frontend`とする。`dist/`の構成はRelease内でも変えない。
- `location /`は`try_files $uri /index.html`。`index.html`には`Cache-Control: no-cache`を付け、Deploy後に古い画面が残らないようにする。ハッシュ付きのファイル名の静的ファイルは、既定のままにする。
- `location /api/`は`proxy_pass http://127.0.0.1:3000`（URIを付けず、Pathをそのまま転送する）。既存の`/api/published-states`・`/api/time-availability`と、Frontendの相対Path・Vite Previewの転送（開発用）に整合する（7.2）。
- Backendが止まっている間は502になる。Frontendが503以外の失敗も取得失敗として扱うことを、実装時に確かめる。

### 26.7 Kiosk・画面

- `signage`のDesktop Autologin（Raspberry Pi OSの設定）を有効にする。画面の前で誰でも操作できるが、家庭内・タッチ操作なし（Out of Scope）の前提で受け入れる。
  - （2026-11-29追記）v1.0ではタップによるコンテンツの手動切替を行うため、タッチ操作をOut of Scopeからv1.0へ変更した。これに伴い、Desktop Autologinの受け入れ時の前提が変わる。現時点ではAutologinの採用方針を変更せず、タッチ操作によってKiosk画面からOS操作・設定変更・機密情報へのアクセスが可能にならないかを、タッチ操作の実装・検証の[Issue #180](https://github.com/rinYamano211/home-digital-signage/issues/180)で確認する。確認結果に基づき、必要に応じて受け入れ判断を見直す。
- labwcのautostart（`~/.config/labwc/autostart`）で、`WAYLAND_DISPLAY`等の環境変数をsystemdのユーザーManagerへ渡してから、`systemctl --user start home-digital-signage-kiosk.service`を実行する。`graphical-session.target`への依存にしないのは、Pi OSのlabwcで使えるかが未確認でも、同じ形で動くようにするため。XDG autostart等と二重に起動しない。
  - ユーザーのautostartファイルを置くと、システムのautostart（パネル等）が実行されなくなる可能性がある（**検証待ち**。Kioskでは問題ない）。
- Kiosk Unitは`Restart=always`とする。起動Scriptは、nginxの`/`が応答するまでChromiumを起動しない。60秒以内に応答がなければ終了し、systemdの再起動で待ち直す。応答の前に起動すると、Chromiumがエラーページのまま止まるため。起動後にnginxが止まっても、読み込み済みの画面がPollingの失敗を表示するだけである。
- Chromiumは、Kiosk用の専用プロファイル（`--user-data-dir`）と`--kiosk`・`--password-store=basic`等で起動する。`--password-store=basic`は、OSのKeyringを使わないことで、起動時のKeyringのパスワード要求（#6）を避ける。保存したパスワードは暗号化されないが、Kioskではパスワードを保存しないため受け入れる。要求が実際に出なくなるかは**検証待ち**。
- Deploy後のChromiumの再読み込みは、Kiosk Unitの再起動で行う（15.2の未決定事項）。管理者は、SSHで`signage`としてログインして`systemctl --user restart`する。
- Screen Blankingを無効にする。マウスカーソルは、labwcで使える方法で隠す（方法は**検証待ち**。隠せない場合は、受け入れるかをユーザーが判断する）。画面を時間帯で消す機能はFutureのまま扱う。

### 26.8 ログ

- journaldの設定を`/etc/systemd/journald.conf.d/home-digital-signage.conf`に置く：`Storage=persistent`、`SystemMaxUse=100M`、`MaxRetentionSec=7day`。値は24.5の初期設定案のままで、#13で見直す。
- この設定はOS全体のログに効く（7日より古いログはOS全体で消える）。Piはサイネージ専用機のため受け入れる。設定後に`systemd-journald`の再起動が必要。
- Chromiumのログは、ユーザーUnitの出力としてjournaldに入る。量は#13で観察する（journalの大きさの計測は[第27章](#long-run-observation)）。

### 26.9 Deploy・Rollback

- Release：`/opt/home-digital-signage/releases/<YYYYMMDD-HHMMSS>-<git短縮SHA>/`。中身は`dist/backend/`・`dist/frontend/`・`scripts/`・`package.json`・`package-lock.json`・`node_modules/`。`/opt/home-digital-signage/current`が稼働中のReleaseを指す。
- 保持は3世代とする。現在と直前のReleaseは削除しない。実行中のProcessは、再起動するまで旧Releaseのファイルを使うため。LockはReleaseの外（`/var/lib`）にあり、切替の影響を受けない。

手順（M3）：

1. 開発PC（Windows）で`npm run check`の後、`npm run build:backend`・`npm run build:frontend`。
2. `scp`で`signage`のホームの下の受け取り用ディレクトリへ転送する。
3. Piで`signage`として、受け取り用ディレクトリで`npm ci --omit=dev`を実行する（`npm ci`をrootで実行しない）。
4. `sudo`で`activate-release.sh`を実行する。Scriptは次の順に処理する。
   1. Releaseを`/opt/home-digital-signage/releases/`へコピーし、所有者をroot・755/644にする。
   2. 直前のReleaseを記録し、`ln -s <新> current.tmp`と`mv -T current.tmp current`で切り替える（Atomicな切替。`ln -sfn`は使わない）。
   3. Backendを`systemctl restart`し、`/ping`と`/api/published-states`の200を待つ（例：30秒）。`/ping`だけでは、DBが使えなくても応答するため不十分である（10.9）。
   4. nginx経由のFrontendの疎通を確かめる：`http://127.0.0.1/`が200で新しいReleaseの`index.html`を返し、`http://127.0.0.1/api/published-states`が200を返す。nginxの`root`・`/api/`の転送が新しいReleaseで働くことを、Kioskと同じ経路で確かめるため。
   5. 3・4のどちらかが失敗したら、直前のReleaseへ切り戻し、Backendを再起動する。
5. `signage`としてKiosk Unitを再起動する。
6. 管理者が画面を目視で確かめる：エラーページではなく、時計を含む基本画面が表示される。描画の成功までは自動では判定しない。表示されない場合は、`activate-release.sh`で直前のReleaseへ手動で切り戻す。

- Scriptは`set -eu`とし、切替の前に失敗したら`current`を変えない。
- 切替・切戻しは、DBを変えないDeployだけが対象である。Migrationは自動で実行しない（12.4）。Schemaを変えるReleaseは、手順書で別に扱う：Backup（第13章）→ Backend停止 → 明示的なMigration → 切替。
- Rollbackは、旧ReleaseがDBの現在のSchemaに対応していると確認できる場合だけ行う。対応が不明なら実行せず、Backupからの復元を含めて手動で判断する（24.6）。

### 26.10 Secretの更新

1. 同じディレクトリ（`/etc/home-digital-signage/secrets/`）の中に、rootが一時ファイルを作る。
2. `chown hds:hds`・`chmod 600`にする。
3. `mv`で正式な名前へ置き換える（Atomic Rename）。
4. `systemctl restart home-digital-signage-backend`で反映する（24.2）。

Secretの値・Pathの内容をログ・Issue・チャットへ出さない。Piで、正常な読み込みと、権限が不正なときに読み込みを拒否することを確かめる（#16 PR-Aからの引継ぎ）。

### 26.11 Network未接続・時刻未同期・Network復旧

- 26.2のとおり、Network・時刻同期を待たずに基本画面を出す。時計の表示は第25章に従う。
- Network復旧後は、既存の取得制御（Backoff）で、操作なしに取得が回復することを#12で確かめる。回復までの時間（現状は最大約30分。[Issue #65の検証記録](verification/issue-65-time-availability.md)）とBackoffの変更は、[Issue #113](https://github.com/rinYamano211/home-digital-signage/issues/113)で扱う。#12では取得制御を変更しない。

### 26.12 検証待ちの事項

Piで確認するまで、確定扱いしない。結果は`docs/verification/`の記録と本章に反映する。状態は2026-11-21時点で、詳細は[Issue #12の検証記録](verification/issue-12-autostart.md)に従う。

| # | 事項 | 確認できなかった場合 | 状態 |
|---|---|---|---|
| P1 | systemdのバージョン（254以上か） | `RestartSec=5s`固定 | 確認済み（257） |
| P2 | 段階的Backoffの下で、正常に動いた後の1回だけのCrashが1分以内に復旧するか | `RestartSec=5s`固定 | 確認せずに不採用とした（`RestartSec=5s`の固定を正式とする。26.5） |
| P3 | Node.jsが`hds`から実行できるPathにあるか | システム全体へ入れ直す（ユーザーが行う） | 確認済み（nvmだけだったため、`/usr/local`へ導入した） |
| P4 | `hds`で`timedatectl`・`since_epoch`を読めるか | 権限を変える前に報告する | 確認済み |
| P5 | labwcのautostartから、ユーザーUnitでKioskを起動できるか | labwcのautostartから直接起動し、再起動のループをScriptで持つ | 確認済み |
| P6 | `--password-store=basic`でKeyringのパスワード要求が出ないか | 専用プロファイルを作り直して再確認。だめならユーザーと相談 | 確認済み |
| P7 | nginxが`127.0.0.1:80`だけで待ち受けているか（`ss -ltnp`） | 既定のサイトを無効化する | 確認済み（設定の反映に`restart`が必要だった） |
| P8 | 電源投入から2分以内に時計を含む基本画面が出るか | Bootの時間とKioskの待ち時間を分けて調べる | 確認済み（電源ボタンから基本画面まで実測20秒） |
| P9 | Backend・Chromiumを止めたとき（`kill -9`）に自動で復旧するか | Unitの設定を見直す | 確認済み（Chromium：約5秒後に起動し直した。Backend：約6秒で処理可能に） |
| P10 | nginxより先にKioskが動いても、エラーページで止まらないか | 起動Scriptを見直す | 確認済み |
| P11 | OSの再起動後に前回のBootのログが残るか | journaldの設定を見直す | 確認済み |
| P12 | Releaseの切替と、失敗時の切戻し | Scriptを直す | 確認済み（正常な切替、疎通確認の失敗による自動の切戻し、手動の`rollback --schema-checked`とその拒否） |
| P13 | Secretの正常な読み込みと、権限が不正なときの拒否 | — | 確認済み（読み込みは本番のSecret、拒否は隔離した偽のSecretでSecret Loaderを実行して確認） |
| P14 | 画面が消えないか、カーソルが見えないか | カーソルは、受け入れるかをユーザーが判断する | 確認済み（現在の運用の条件で、約3日の連続表示で消灯なし、カーソルの表示なし。マウスの接続時は未検証） |
| P15 | Network未接続で電源を入れても基本画面が出るか | — | 確認済み（Wi-Fiを切ったまま再起動し、基本画面が自動で表示された。Network復旧の後、予定・現在・時間ごと・週間の天気は操作なしで回復した。降雨は、再起動の後の保守的な待機（21.9。旧履歴が400件以上で約25時間）のため、Issue #12の確認から除き、#117で見直した後に確かめる） |
| P16 | 26.3の管理コマンドの実行方法 | 手順書で別の方法を決める | 確認済み（実行の経路、Backendの稼働中のLockの競合による拒否、本番のDBでの`provision`・`migrate-v3`の安全な拒否。本番のDBでの成功は行っていない） |
| P17 | 既存DBの移行（26.4）：整合性、Quota履歴の一致、移行後の起動と取得 | 旧DBを残したまま原因を調べる | 確認済み（移行の前後の一致・起動・予定の取得・降雨の取得の再開） |

### 26.13 後続への引き継ぎ

- [#13](https://github.com/rinYamano211/home-digital-signage/issues/13)：R-06の受入確認（2分・1分の実測）、72時間試験と計測Script、OS Hang Watchdog・Backend Watchdogの要否、Chromiumのタブ単独のCrash、Chromiumのログ量、Crash Loopの値と再起動による降雨の欠測の評価。
- [#113](https://github.com/rinYamano211/home-digital-signage/issues/113)：Network復旧後の再取得までの時間とBackoff。
- Future：systemdのHardening、Deployの自動化、時間帯による画面のON/OFF。
- 72時間試験の計測は[第27章](#long-run-observation)に定めた。

<a id="long-run-observation"></a>

## 27. 72時間試験の観測（Issue #13）

状態：設計確定（2026-11-23）。未実装・Pi実機で未確認。24.5で採用した「systemd timer＋軽量Script、計測60秒」を具体化する。方針は[Issue #13の方針コメント](https://github.com/rinYamano211/home-digital-signage/issues/13#issuecomment-7090369824)に従う。

### 27.1 範囲

- 対象：#13の試験（特に72時間試験）で、資源・Service・API・描画の状態を定期的に記録する仕組み。
- 試験用の仕組みであり、MVPの常時監視ではない。#13の試験の後は停止・無効化する（27.9）。外部監視基盤・警告・自動の対処は追加しない（24.5）。
- R-06・R-09の受入条件、journaldの設定（26.8）、Backend・KioskのUnit（26.5・26.7）は変更しない。
- 受入の閾値は設けない（R-09。27.7）。

### 27.2 構成

| 要素 | 内容 |
|---|---|
| `scripts/collect-metrics.sh` | 資源・Service・Networkの計測（POSIX sh＋awk）。60秒ごと |
| `scripts/collect-metrics-api.mjs` | APIの応答とStateのメタデータの抽出（Node.js。外部Packageなし）。`collect-metrics.sh`から呼ぶ |
| `scripts/check-render.sh` | 描画の確認（27.5）。5分ごと |
| `deploy/systemd/home-digital-signage-metrics.service`・`.timer` | System Unit。`Type=oneshot`、root。`OnBootSec=60s`・`OnUnitActiveSec=60s`・`AccuracySec=1s` |
| `deploy/systemd/user/home-digital-signage-render-check.service`・`.timer` | `signage`のユーザーUnit（Waylandの画面に触れるため）。5分ごと |

- Scriptは、ほかのScriptと同じく稼働中のRelease（`/opt/home-digital-signage/current/scripts/`）から実行する。試験の間はReleaseを固定する。Unitは`deploy/`から設置する（`deploy/`はReleaseに含めない。operations.md 4.1）。
- APIの抽出にNode.jsを使う理由：`/api/published-states`の応答では、`data`（予定のタイトル等の任意の文字列）が`meta`より前にあり、sh＋awkでは`meta`だけを安全に切り出せないため。Node.jsは既にPiにあり（26.3）、Packageを追加しない。当初の方針（POSIX sh＋awkだけ）からの変更である。Node.jsの起動の負荷は、計測の値に含まれる（`script_ms`で確認する）。
- 実行の優先度を下げる（`Nice=10`、`IOSchedulingClass=idle`）。`TimeoutStartSec=30s`で打ち切る。
- 重複実行：`Type=oneshot`のUnitは、実行中に次の起動の要求を受けても二重には動かない。手動の実行に備え、Scriptも`flock -n`で排他し、取れなければ何もせずに終了する。
- APIへのアクセスは1回3秒でTimeoutする（FrontendのTimeoutと同じ。25.4）。
- CSVの書き込みに失敗しても、次回の計測は通常どおり行う。失敗はjournalに1行出し（値は出さない）、終了コードを0以外にする。

### 27.3 出力

- 保存先：`/var/lib/home-digital-signage-metrics/`（root、0700）。描画の確認は`/home/signage/.local/state/home-digital-signage/`（`signage`、0700）。Repo・Releaseの外に置く。
- ファイル：UTCの日付ごとに1つ（`metrics-YYYYMMDD.csv`、`render-YYYYMMDD.csv`）。新しいファイルの先頭に見出し行を書く。72時間で約4,300行・約2MBを見込む。
- 生のCSVはCommitしない。検証記録には集計だけを載せる。

全行に入れる列：

| 列 | 内容 |
|---|---|
| `ts_utc` | 計測の開始時刻（UTC、ISO 8601）。開始・終了の照合に使う |
| `seq` | 連番（状態ファイルに保存し、OSの再起動をまたいで続ける） |
| `boot_id` | `/proc/sys/kernel/random/boot_id`。OSの再起動の検出に使う |
| `uptime_s` | `/proc/uptime` |
| `script_ms` | Script自身の実行時間（単調時計の差） |
| `release` | 稼働中のRelease名（`current`のリンク先の名前） |

値の書き方：取らない回の項目（10分ごとの項目の、ほかの回）は空欄とする。取ろうとして取れなかった項目は`ERR`とし、空欄と区別する。

### 27.4 計測項目

| 区分 | 項目 | 取り方 | 間隔 |
|---|---|---|---|
| CPU | 全体の各時間の元値（user・nice・system・idle・iowait・irq・softirq・steal）、load average 1・5・15 | `/proc/stat`、`/proc/loadavg` | 60秒 |
| CPU | Backend・Chromium全体のCPU時間（utime＋stime） | `/proc/<pid>/stat` | 60秒 |
| メモリ | MemTotal・MemAvailable・SwapTotal・SwapFree | `/proc/meminfo` | 60秒 |
| メモリ | BackendのRSS、Chromium全体のRSSとProcess数 | `/proc/<pid>/status` | 60秒 |
| メモリ | BackendのPSS、Chromium全体のPSS | `/proc/<pid>/smaps_rollup` | 10分 |
| 温度 | CPU温度、ファンの`cur_state`、`throttled` | `/sys/class/thermal/`、`vcgencmd get_throttled` | 60秒 |
| ストレージ | `/`の空き、DB・`-wal`・`-shm`の大きさ | `df -Pk /`、`stat -c %s` | 60秒 |
| ストレージ | journalの大きさ | `journalctl --disk-usage` | 10分 |
| Service | Backend・nginxの`ActiveState`・`NRestarts`・MainPID、BackendのFD数 | `systemctl show`、`/proc/<pid>/fd` | 60秒 |
| Service | Kioskの`ActiveState`・`NRestarts` | `systemctl --user -M signage@ show` | 60秒 |
| Network | `wlan0`の`operstate`、既定経路の有無、`NTPSynchronized` | `/sys/class/net/wlan0/operstate`、`ip route`、`timedatectl show` | 60秒 |
| API | `/api/time-availability`の結果・応答時間・`availability` | `collect-metrics-api.mjs` | 60秒 |
| API | `/api/published-states`の結果・応答時間、5つのStateの`lastAttemptAt`・`lastAttemptResult`・`dataUpdatedAt`・`expiresAt`・`dataSource` | 同上。**`data`は出力しない** | 60秒 |

- Chromium全体：Kiosk Unitの`ControlGroup`に属するProcessと、同じ階層（user managerの`app.slice`）にあるChromiumのscope（`app-org.chromium.Chromium-<PID>.scope`）に属するProcessの合計。Chromiumの主Processは、起動後に自分を専用のscopeへ移すため、Kiosk Unitのcgroupには子のProcessだけが残る（#13の段階2で実機確認。主ProcessのRSSは約315MB）。Kiosk以外のChromiumのscopeがあれば、それも数える（72時間試験の間は、Kiosk以外のChromiumを起動しない）。
- APIの結果は、`OK`・`HTTP_<code>`（200以外）・`TIMEOUT`・`CONN_ERR`（接続の失敗）・`INVALID_JSON`（JSONとして読めない、または期待した形でない）に分ける。`OK`以外のときは、メタデータの列を`ERR`にする。
- CPU使用率と増加の傾向は、元値の差から集計の時に計算する（Scriptでは計算しない）。

### 27.5 描画の確認

- 5分ごとに`grim`（Waylandの画面撮影）で画面を撮り、SHA-256だけを記録する。画像は`$XDG_RUNTIME_DIR`（tmpfs）に一時的に置き、すぐに消す。画像は保存しない（予定のタイトルが写るため）。
- 結果は3つに分ける。

| 結果 | 意味 |
|---|---|
| `CHANGED` | 前回とハッシュが違う |
| `SAME` | 前回と同じ。時計は毎分変わるため、描画の停止を疑う |
| `CAPTURE_FAIL` | 撮影の失敗（終了コードが0以外、ファイルが空、`WAYLAND_DISPLAY`がない）。描画の停止とは扱わない |

- `CHANGED`だけで正常な描画とは判定しない（エラー画面や崩れた表示でもハッシュは変わる）。正常かどうかは目視（1日2〜3回）で判定する。
- 検出の限界：5分より短い停止や、目視と目視の間に止まって戻った描画は検出できない。
- 撮影の時間と負荷は、60秒の計測とは別に確かめる。`grim`がない場合は、Wayland環境・撮影の権限・負荷を確かめてから導入する。動かない場合は目視だけとし、限界を検証記録に書く。

### 27.6 判定の層

Process（`ActiveState`・`NRestarts`）、API（27.4の結果・応答時間・メタデータ）、描画（27.5と目視）は、別々に判定する。Processが動いていても、APIが応答しない、描画が止まっている場合がある。

### 27.7 集計

- 72時間を6時間ごとの12区間に分け、各項目の中央値・最大値と、区間ごとの推移を示す。
- ウォームアップ：開始から2時間をウォームアップとする。第1区間（0〜6時間）は、全体の値と、ウォームアップを除いた値（2〜6時間）の両方を示す。増加の傾向は、ウォームアップを除いた第1区間と第12区間の中央値で比べる。
- 傾向を見る項目：BackendのRSS・PSS・FD数、DB・WALの大きさ、ChromiumのPSS。
- ウォームアップの間も、再起動・Crash・APIの失敗等の事象は数え、判定（27.8）の対象とする。
- 固定の閾値は設けない。結果を示し、判断はユーザーが行う（R-09）。

### 27.8 72時間試験の開始・終了・判定

開始の条件（満たしたことを記録してから開始する）：固定したReleaseが稼働している。`/etc/hosts`とカレンダーの共有を元に戻した。Wi-Fiが接続されている。5つのStateの`lastAttemptResult`が`success`。`time-availability`が`available`。計測が数行正しく記録されている。基準値（DB・WAL・journalの大きさ、`NRestarts`）を記録した。

終了：開始から72時間の経過。最終の確認（目視、API、Secretの照合、CSVとjournalの回収）を行う。

| 事象 | 判断の材料 | 扱い |
|---|---|---|
| 自動の再起動が1回 | `NRestarts`が1増えた | 続ける。原因と停止時間を記録し、最終の合否は保留する（自動で復旧しただけで合格にしない） |
| 同じUnitのCrashが2回以上 | `NRestarts` | 不合格 |
| 人による再起動・Deploy | 操作の記録、`release`の列 | やり直し |
| OSの再起動（停電を含む） | `boot_id`が変わった | 原則やり直し |
| 60秒の計測の欠測 | `metrics`の行の間が180秒を超え、journalにBackend・Kioskの停止がない | 1回30分以下・合計1時間以下なら続ける。超えたらユーザーが判断する |
| 描画の確認の欠測・`CAPTURE_FAIL` | `render`の行の間が10分を超える、または`CAPTURE_FAIL` | 60秒の計測の欠測とは**別に数える**。描画の確認の失敗だけで、60秒の計測が欠測したことにはしない。合計が多い場合は、目視だけの判定に切り替えるかをユーザーが判断する |

- 欠測の許容値は、試験運用上の暫定の基準であり、要件の値ではない。
- 計測の欠測（記録がない）と、アプリの停止（記録があり、異常を示している）は混同しない。

### 27.9 秘密情報・後始末

- CSVに、Stateの`data`・Secret・地点・カレンダーIDを書かない。journalにも値を出さない。
- ログの中のSecretの照合は、値を画面・ログ・CSV・コマンドの引数に出さない方法で行う。照合の文字列は`/run`の下の0700の一時ファイルだけに置き、`grep -F -f`で照合し、件数だけを出す。PEMのヘッダー・フッター、8文字未満の断片、秘密ではない項目は照合しない。照合のScriptはRepoに入れず、#13の手順書で扱う。
- #13の試験の後、timerを停止・無効化し、実行中のServiceがないことを確かめる（operations.md 5.4）。Unit・Scriptのファイルは、次の試験で使えるように残す。計測用のディレクトリを消すかは、ユーザーが判断する。

### 27.10 検証待ちの事項

| 事項 | 確認できなかった場合 |
|---|---|
| `grim`が使えるか、ユーザーUnitから撮影できるか、撮影の時間と負荷 | 目視だけにし、限界を記録する |
| `systemctl --user -M signage@`でKioskの状態を読めるか | Chromiumの主Processの有無で代用する |
| `vcgencmd`をrootで実行できるか | `throttled`は`ERR`とし、温度だけを使う |
| 計測の負荷（`script_ms`、Node.jsの起動の分を含む） | 間隔・項目を見直す（設計変更として扱う） |
