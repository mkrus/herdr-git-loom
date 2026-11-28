// Kept settings, shared by every copy of this mod and saved across restarts.
// { diff: "bottom" | "float", split, float: { w, h }, hidden }

import { shared, setShared } from "herdr";

export const SETTINGS = "loom-panel.settings";
export const DEFAULTS = { diff: "bottom", split: 0.5, float: { w: 0.6, h: 0.7 }, hidden: false };

export const settings = () => ({ ...DEFAULTS, ...(shared(SETTINGS) ?? {}) });
export const saveSettings = (change) => setShared(SETTINGS, { ...settings(), ...change });
