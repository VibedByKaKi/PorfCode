import { LocationNotFoundError, InvalidRequestError, SessionNotFoundError } from './errors.mjs';
import { makeDefaultApi } from './api.mjs';
import { Service } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiMiddleware.mjs';

class LocationMiddleware extends Service()(
  "@opencode/client/LocationMiddleware",
  { error: [LocationNotFoundError] }
) {
}
class SessionLocationMiddleware extends Service()(
  "@opencode/client/SessionLocationMiddleware",
  { error: [InvalidRequestError, SessionNotFoundError, LocationNotFoundError] }
) {
}
const ClientApi = makeDefaultApi({
  locationMiddleware: LocationMiddleware,
  // The real server uses a form-specific middleware with an undocumented `global` sentinel branch.
  // The generated client only needs a middleware identity for API typing.
  formLocationMiddleware: SessionLocationMiddleware,
  sessionLocationMiddleware: SessionLocationMiddleware
});
const groupNames = {
  "server.server": "server",
  "server.debug": "debug",
  "server.migration": "migration",
  "server.location": "location",
  "server.agent": "agent",
  "server.plugin": "plugin",
  "server.session": "session",
  "server.message": "message",
  "server.model": "model",
  "server.generate": "generate",
  "server.voice": "voice",
  "server.provider": "provider",
  "server.integration": "integration",
  "server.websearch": "websearch",
  "server.usage": "usage",
  "server.flag": "flag",
  "server.credential": "credential",
  "server.form": "form",
  "server.permission": "permission",
  "server.fs": "file",
  "server.command": "command",
  "server.skill": "skill",
  "server.rpc": "rpc",
  "server.event": "event",
  "server.pty": "pty",
  "server.experimental": "experimental",
  "server.shell": "shell",
  "server.mcp": "mcp",
  "server.reference": "reference",
  "server.project": "project",
  "server.worktree": "worktree",
  "server.vcs": "vcs",
  "server.config": "config"
};
const clientNamespace = (endpoint) => endpoint.path === "/api/experimental" || endpoint.path.startsWith("/api/experimental/") ? "experimental" : void 0;
const deprecatedClientPaths = /* @__PURE__ */ new Set([
  "config.update",
  "file.unwatch",
  "file.watch",
  "file.write",
  "generate.decisions",
  "generate.image",
  "generate.text",
  "integration.wellknown.add",
  "mcp.add",
  "mcp.client.token",
  "mcp.connect",
  "mcp.disconnect",
  "mcp.remove",
  "migration.v1.status",
  "session.export",
  "session.import",
  "session.instructions.entry.list",
  "session.instructions.entry.put",
  "session.instructions.entry.remove",
  "session.log",
  "session.skill",
  "session.stats",
  "session.wait",
  "usage.limits",
  "voice.models",
  "voice.session"
]);
const promiseOmitEndpoints = /* @__PURE__ */ new Set([
  "pty.connect",
  "persistentPty.connect",
  "mcp.client",
  "machine.link",
  "generate.textLegacy"
]);
const effectOmitEndpoints = /* @__PURE__ */ new Set([
  "fs.read",
  "fs.write",
  "media.get",
  "artifacts.view",
  "skill.file",
  "pty.connect",
  "persistentPty.connect",
  "mcp.client",
  "machine.link",
  "generate.textLegacy"
]);

export { ClientApi, clientNamespace, deprecatedClientPaths, effectOmitEndpoints, groupNames, promiseOmitEndpoints };
