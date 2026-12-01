function newSessionLocation(mode, launchDirectory, current, unavailable) {
  if (mode === "inherit" && current && (current.directory !== unavailable?.directory || current.workspaceID !== unavailable.workspaceID))
    return current;
  return { directory: launchDirectory };
}

export { newSessionLocation };
