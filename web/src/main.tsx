import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";

import { setupIndyCharts } from "@facioquo/indy-charts";
import "@primer/primitives/dist/css/functional/themes/light.css";
import "@primer/primitives/dist/css/functional/themes/dark.css";
import "@primer/primitives/dist/css/primitives.css";

import { PrimerRoot } from "./components/PrimerRoot";
import { router } from "./router";
import { loadSettings } from "./services/userPrefs";
import "./styles/styles.scss";

setupIndyCharts();

// Before the first render, because the ChartController reads the theme when it is built.
loadSettings();

const container = document.getElementById("root");
if (!container) throw new Error("Root container #root not found");

createRoot(container).render(
  <StrictMode>
    <PrimerRoot>
      <RouterProvider router={router} />
    </PrimerRoot>
  </StrictMode>
);
