import * as CliFlag from "./flag.mjs";
import { String, withOptionalValue, withMetavar, map, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/cli/Flag.mjs';

function optionalValue(name, metavar) {
  return String(name).pipe(
    withOptionalValue(""),
    withMetavar(metavar),
    map((value) => value || true),
    optional
  );
}

export { optionalValue };
