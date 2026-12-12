import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import { App } from "./App";

if (navigator.userAgent.includes("Windows")) {
  document.documentElement.dataset.os = "windows";
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
