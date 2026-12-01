import { glob as Ze } from '../../../node_modules/.bun/glob@13.0.5/node_modules/glob/dist/esm/index.min.mjs';
import { minimatch, Minimatch } from '../../../node_modules/.bun/minimatch@10.2.5/node_modules/minimatch/dist/esm/index.mjs';

var Glob;
((Glob2) => {
  function toGlobOptions(options) {
    return {
      cwd: options.cwd,
      absolute: options.absolute,
      dot: options.dot,
      follow: options.symlink ?? false,
      nodir: options.include !== "all",
      ignore: options.ignore
    };
  }
  async function scan(pattern, options = {}) {
    return Ze(pattern, toGlobOptions(options));
  }
  Glob2.scan = scan;
  function match(pattern, filepath, options = {}) {
    return minimatch(filepath, pattern, { dot: options.dot ?? true });
  }
  Glob2.match = match;
  function matcher(pattern, options = {}) {
    let compiled;
    return (filepath) => (compiled ??= new Minimatch(pattern, { dot: options.dot ?? true })).match(filepath);
  }
  Glob2.matcher = matcher;
})(Glob || (Glob = {}));

export { Glob };
