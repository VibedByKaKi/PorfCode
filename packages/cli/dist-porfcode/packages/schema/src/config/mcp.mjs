import * as ConfigMCP from "./mcp.mjs";
import { ServerConfig, TimeoutConfig } from '../mcp.mjs';
import { optional } from '../schema.mjs';
import { Class, Record, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Timeout = TimeoutConfig;
const Server = ServerConfig;
let Info$1 = class Info extends Class("Config.MCP")({
  timeout: Timeout.pipe(optional),
  servers: Record(String, Server).pipe(optional)
}) {
};

export { Info$1 as Info, Server, Timeout };
