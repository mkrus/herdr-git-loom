// Kept settings, shared by every copy of this mod and saved across restarts.
// { diff: "bottom" | "float" | "split", split, float: { w, h, key }, paneW, hidden, auto }

import { shared, setShared } from "herdr";
import { normalize } from "./rules.js";

export const SETTINGS = "loom-panel.settings";
export { DEFAULTS } from "./rules.js";

export const settings = () => normalize(shared(SETTINGS));
export const saveSettings = (change) => setShared(SETTINGS, { ...settings(), ...change });
