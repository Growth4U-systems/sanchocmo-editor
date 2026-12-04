import { loadLocalFonts } from "../brand/localFonts";
import React from "react";
import { createRoot } from "react-dom/client";
import { EditorApp } from "./EditorApp";
import "./editor.css";
import { migrateLegacyStorage } from "./utils/storageMigrate";

migrateLegacyStorage();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <EditorApp />
  </React.StrictMode>
);

loadLocalFonts();
