import * as Protected from "./protected.mjs";
import os__default from 'os';
import path__default from 'path';

const home = os__default.homedir();
function isHome(directory) {
  return path__default.resolve(directory) === path__default.resolve(home);
}
const DARWIN_HOME = [
  "Music",
  "Pictures",
  "Movies",
  "Downloads",
  "Desktop",
  "Documents",
  "Public",
  "Applications",
  "Library"
];
const WIN32_HOME = ["AppData", "Downloads", "Desktop", "Documents", "Pictures", "Music", "Videos", "OneDrive"];
function names() {
  if (process.platform === "darwin") return new Set(DARWIN_HOME);
  if (process.platform === "win32") return new Set(WIN32_HOME);
  return /* @__PURE__ */ new Set();
}

export { isHome, names };
