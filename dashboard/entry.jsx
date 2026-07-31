// Mount point for the built site (docs/). See README, Rebuilding the site.
import React from "react";
import { createRoot } from "react-dom/client";
import FlightsOnePager from "./FlightsOnePager.jsx";
createRoot(document.getElementById("root")).render(React.createElement(FlightsOnePager));
