import { TaggedError, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class UnavailableError extends TaggedError()("FileSystem.UnavailableError", {
  message: String
}) {
}

export { UnavailableError };
