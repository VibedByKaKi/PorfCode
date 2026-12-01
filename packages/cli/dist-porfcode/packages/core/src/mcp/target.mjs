import * as McpTarget from "./target.mjs";
import { InvalidConfigError } from './errors.mjs';
import { succeed, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const parse = (server, config) => config.type === "local" ? local(server, config) : remote(server, config);
const local = (server, config) => {
  const [command, ...args] = config.command;
  if (command === void 0) return invalid(server, "MCP server command is empty");
  return succeed({ type: "local", config, command, args });
};
const remote = (server, config) => {
  const url = URL.parse(config.url);
  if (!url) return invalid(server, `Invalid MCP server URL: ${config.url}`);
  const oauth = config.oauth || void 0;
  const redirect = oauth?.redirect_uri ? URL.parse(oauth.redirect_uri) : void 0;
  if (redirect === null) return invalid(server, `Invalid MCP OAuth redirect_uri: ${oauth?.redirect_uri}`);
  const metadata = oauth?.auth_server_metadata_url ? URL.parse(oauth.auth_server_metadata_url) : void 0;
  if (metadata === null)
    return invalid(server, `Invalid MCP OAuth auth_server_metadata_url: ${oauth?.auth_server_metadata_url}`);
  return succeed({ type: "remote", config, url, redirect, metadata });
};
const invalid = (server, message) => fail(new InvalidConfigError({ server, message }));
const withProtocol = (target, protocol) => target.type === "local" ? { ...target, config: { ...target.config, protocol } } : { ...target, config: { ...target.config, protocol } };
const dialUrl = (url, codemode) => {
  if (codemode === false || url.searchParams.has("codemode") || rejectsUnknownQuery(url)) return void 0;
  const dialed = new URL(url);
  dialed.searchParams.set("codemode", "false");
  return dialed;
};
const withoutDialParams = (resource, configured) => {
  const result = new URL(resource);
  if (result.origin === configured.origin && result.pathname === configured.pathname && !configured.searchParams.has("codemode"))
    result.searchParams.delete("codemode");
  return result;
};
function rejectsUnknownQuery(url) {
  if (url.hostname.endsWith(".googleapis.com")) return true;
  if (/(^|\.)zohomcp\.[a-z.]+$/.test(url.hostname)) return true;
  return url.hostname === "localhost" || url.hostname === "[::1]" || /^127(\.\d+){3}$/.test(url.hostname);
}

export { dialUrl, local, parse, remote, withProtocol, withoutDialParams };
