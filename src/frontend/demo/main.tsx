// デモ画面のエントリーポイント（docs/demo-screen.md）。通常画面（index.html）とは別にBuildし、
// 通常画面のコードからはimportしない。
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/fonts";
import "./demo.css";
import { DemoRoot } from "./DemoRoot";

const container = document.getElementById("root");
if (container === null) {
  throw new Error("Root element #root was not found.");
}

createRoot(container).render(
  <StrictMode>
    <DemoRoot />
  </StrictMode>,
);
