import { mergeTheme } from './expand.mjs';

function selectThemeMode(document, mode = "light") {
  const modes = themeModes(document);
  const selectedMode = modes.includes(mode) ? mode : modes[0];
  const selected = document[selectedMode];
  if (!selected) throw new Error("Theme must provide at least one mode");
  return { theme: mergeTheme(document.base, selected), mode: selectedMode };
}
function themeModes(document) {
  return ["light", "dark"].filter((mode) => document[mode] !== void 0);
}

export { selectThemeMode, themeModes };
