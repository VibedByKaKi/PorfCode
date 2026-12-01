import path__default from 'path';

function abbreviateHome(input, home) {
  if (!home) return input;
  const paths = windowsPath(home) ? path__default.win32 : path__default.posix;
  const relative = paths.relative(home, input);
  if (!relative) return "~";
  if (relative === ".." || relative.startsWith(".." + paths.sep) || paths.isAbsolute(relative)) return input;
  return "~/" + relative.split(paths.sep).join("/");
}
function formatPath(input, options) {
  if (!input) return "";
  const windows = windowsPath(options.base);
  if (!windows && windowsPath(input)) {
    return options.forwardSlashes ? input.replaceAll("\\", "/") : input;
  }
  const paths = windows ? path__default.win32 : path__default.posix;
  const absolute = paths.isAbsolute(input) ? input : paths.resolve(options.base, input);
  const relative = paths.relative(options.base, absolute);
  const formatted = !relative ? "." : relative !== ".." && !relative.startsWith(".." + paths.sep) && !paths.isAbsolute(relative) ? relative : options.home ? abbreviateHome(absolute, options.home) : absolute;
  return options.forwardSlashes ? formatted.replaceAll("\\", "/") : formatted;
}
function windowsPath(input) {
  return /^[A-Za-z]:[\\/]/.test(input) || input.startsWith("\\\\");
}

export { abbreviateHome, formatPath };
