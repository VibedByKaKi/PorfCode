import * as Env from "./env.mjs";
import { Redacted, orElse, withDefault } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Config.mjs';

const password = Redacted("OPENCODE_PASSWORD").pipe(
  orElse(() => Redacted("OPENCODE_SERVER_PASSWORD")),
  withDefault(void 0)
);
function session() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry) => entry[1] !== void 0 && entry[0] !== "OPENCODE_PASSWORD" && entry[0] !== "OPENCODE_SERVER_PASSWORD"
    )
  );
}

export { password, session };
