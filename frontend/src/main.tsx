import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./ui/tokens.css";
import "./ui/base.css";
import { App } from "./App";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Element #root is missing in index.html");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
