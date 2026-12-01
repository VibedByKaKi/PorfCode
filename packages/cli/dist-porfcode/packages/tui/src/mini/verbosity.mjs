const levels = ["quiet", "default", "everything"];
const knobs = ["thinking", "tools", "shell_output", "turn_summary", "footer"];
const presets = {
  quiet: {
    thinking: "hide",
    tools: "hide",
    shell_output: "hide",
    turn_summary: "hide",
    footer: "hide"
  },
  default: {
    thinking: "show",
    tools: "hide",
    shell_output: "hide",
    turn_summary: "show",
    footer: "show"
  },
  everything: {
    thinking: "show",
    tools: "show",
    shell_output: "show",
    turn_summary: "show",
    footer: "show"
  }
};
const labels = {
  quiet: "Quiet",
  default: "Default",
  everything: "Everything",
  custom: "Custom"
};
function verbosityPreset(level) {
  return { ...presets[level] };
}
function verbosityLabel(level) {
  return labels[level];
}
function matchMiniVerbosity(settings) {
  for (const level of levels) {
    if (knobs.every((key) => settings[key] === presets[level][key])) return level;
  }
  return "custom";
}
function cycleMiniVerbosity(settings, direction) {
  const current = matchMiniVerbosity(settings);
  const index = current === "custom" ? nearestMiniVerbosity(settings) : levels.indexOf(current);
  const next = index + direction;
  if (next < 0) return levels[0];
  if (next >= levels.length) return levels[levels.length - 1];
  return levels[next];
}
function verbosityChange(settings, direction) {
  const value = cycleMiniVerbosity(settings, direction);
  if (matchMiniVerbosity(settings) === value) return;
  return { key: "verbosity", value };
}
function nearestMiniVerbosity(settings) {
  return levels.reduce((best, level, index) => {
    if (verbosityDistance(settings, level) < verbosityDistance(settings, levels[best])) return index;
    return best;
  }, 0);
}
function verbosityDistance(settings, level) {
  return knobs.filter((key) => settings[key] !== presets[level][key]).length;
}

export { cycleMiniVerbosity, matchMiniVerbosity, verbosityChange, verbosityLabel, verbosityPreset };
