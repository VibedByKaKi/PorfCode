function matchesVersion(version, options) {
  if (options.version === void 0) return true;
  if (version === void 0) return false;
  if (typeof options.version === "function") return options.version(version);
  return version === options.version;
}

export { matchesVersion };
