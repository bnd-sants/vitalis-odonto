import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { assertGoLiveAllowed } from "@/shared/api/client";
import { App } from "@/app/App";
import "@/styles.css";

assertGoLiveAllowed({
  productionFlag: import.meta.env.VITE_VITALIS_PRODUCTION_GO_LIVE === "true",
});

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Elemento #root não encontrado.");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
