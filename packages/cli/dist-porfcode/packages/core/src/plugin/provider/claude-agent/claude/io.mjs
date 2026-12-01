import * as ClaudeIO from "./io.mjs";
import { readdir, stat } from 'node:fs/promises';
import path__default from 'node:path';
import { which } from '../../../../util/which.mjs';
import { create } from './fork.mjs';
import { load } from './sdk.mjs';

const real = {
  which: () => process.env.OPENCODE_CLAUDE_PATH || which("claude") || void 0,
  env: () => process.env,
  sessionExists: async (sessionID, configDir) => {
    if (configDir) {
      const projects = path__default.join(configDir, "projects");
      const folders = await readdir(projects).catch(() => []);
      for (const folder of folders) {
        const file = await stat(path__default.join(projects, folder, `${sessionID}.jsonl`)).catch(() => void 0);
        if (file && file.size > 0) return true;
      }
      return false;
    }
    const { getSessionInfo } = await load();
    return await getSessionInfo(sessionID) !== void 0;
  },
  fork: async (sessionID, messageID, configDir) => {
    if (!configDir) return helpers.fork(sessionID, messageID);
    try {
      return await inFolder(configDir, "fork", [sessionID, messageID]);
    } catch (error) {
      if (error instanceof WorkerUnavailableError) return void 0;
      throw error;
    }
  },
  remove: (sessionID, configDir) => configDir ? inFolder(configDir, "remove", [sessionID]) : helpers.remove(sessionID)
};
class WorkerUnavailableError extends Error {
}
const helpers = {
  fork: create,
  remove: async (sessionID) => {
    const { deleteSession } = await load();
    await deleteSession(sessionID);
  }
};
async function inFolder(configDir, name, args) {
  const { Worker } = await import('node:worker_threads');
  const worker = new Worker(new URL("./claude-folder-worker.js", import.meta.url), {
    env: { ...process.env, CLAUDE_CONFIG_DIR: configDir },
    workerData: { name, args }
  });
  return new Promise((resolve, reject) => {
    worker.once("message", (reply) => {
      if ("error" in reply) return reject(reply.error);
      resolve(reply.value);
    });
    worker.once(
      "error",
      (cause) => reject(new WorkerUnavailableError("Claude folder worker failed to start", { cause }))
    );
    worker.once("exit", () => reject(new Error(`Claude session helper ${name} exited without a result`)));
  }).finally(() => worker.terminate());
}

export { helpers, real };
