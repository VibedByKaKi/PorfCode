import path__default from 'node:path';
import { OPENCODE_CHANNEL as channel } from './version.mjs';

function databasePath(data) {
  const filename = process.env.OPENCODE_DB ?? (["latest", "dev", "beta", "next", "prod"].includes(channel) || process.env.OPENCODE_DISABLE_CHANNEL_DB === "1" || process.env.OPENCODE_DISABLE_CHANNEL_DB === "true" ? "opencode.db" : `opencode-${channel.replace(/[^a-zA-Z0-9._-]/g, "-")}.db`);
  return filename === ":memory:" ? filename : path__default.resolve(data, filename);
}

export { databasePath };
