import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { readHash, useStore, writeHash } from "./store";

readHash();
useStore.subscribe(writeHash);
window.addEventListener("hashchange", readHash);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
