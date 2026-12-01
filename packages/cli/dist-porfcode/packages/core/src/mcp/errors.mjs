import * as McpError from "./errors.mjs";
import { TaggedError, String, optional, Boolean, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class NeedsAuthError extends TaggedError()("MCP.NeedsAuthError", {
  server: String,
  message: String
}) {
}
class InvalidConfigError extends TaggedError()("MCP.InvalidConfigError", {
  server: String,
  message: String
}) {
}
class ConnectError extends TaggedError()("MCP.ConnectError", {
  server: String,
  message: String,
  /** The server was reached but refused or broke the handshake, so different connect options might succeed. */
  answered: optional(Boolean)
}) {
}
class SessionExpiredError extends TaggedError()("MCP.SessionExpiredError", {
  server: String
}) {
  get message() {
    return `MCP server session expired: ${this.server}`;
  }
}
class SkillMismatchError extends TaggedError()("McpClient.SkillMismatchError", {
  uri: String,
  check: Literals(["unlisted", "size", "digest", "frontmatter"]),
  message: String
}) {
}

export { ConnectError, InvalidConfigError, NeedsAuthError, SessionExpiredError, SkillMismatchError };
