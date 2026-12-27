import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Frontend専用のVite設定。Vitestが自動で読み込まないよう`vite.config.ts`とは別名にし、
// npm scriptsから`--config`で指定する。
//
// 通常（既定のmode）：root `src/frontend`、出力先 `dist/frontend/`。入力は`index.html`だけで、
//   検証専用エントリーポイント（`src/frontend/verify/`）は含まれない。
// デモ画面（`--mode demo`）：入力は`demo.html`だけ。通常Buildの出力先へ、通常画面のファイルを消さずに
//   書き足す（docs/demo-screen.md）。Buildを分け、通常画面の成果物をデモ画面の有無で変えない。
// 検証用（`--mode verify`）：root `src/frontend/verify`、出力先 `dist/frontend-verify/`（D13）。
const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ mode }) => {
  const verify = mode === "verify";
  const demo = mode === "demo";
  return {
    root: resolve(verify ? "./src/frontend/verify" : "./src/frontend"),
    plugins: [react()],
    build: {
      outDir: resolve(verify ? "./dist/frontend-verify" : "./dist/frontend"),
      emptyOutDir: !demo,
      ...(demo && {
        rolldownOptions: { input: resolve("./src/frontend/demo.html") },
      }),
    },
    // 開発サーバーだけの設定（Build成果物には含まれない）。表示用APIを同一Originで
    // 使うため、`/api`をBackend（127.0.0.1:3000）へ転送する。Raspberry PiのBackendには
    // SSHのポート転送でつなぐ（docs/frontend-development.md 11.7）。
    server: {
      proxy: { "/api": "http://127.0.0.1:3000" },
    },
  };
});
