import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { writeFile, readFile, rm } from 'node:fs/promises';
import os__default from 'node:os';
import path__default from 'node:path';
import { spawn } from 'node:child_process';
import { resolveZedSelection, resolveZedDbPath } from './editor-zed.mjs';
export { normalizePromptContent } from './prompt/content.mjs';

async function openEditor(input) {
  const editor = process.env.VISUAL || process.env.EDITOR;
  if (!editor) throw new Error("Set $VISUAL or $EDITOR to open an external editor");
  const file = path__default.join(os__default.tmpdir(), `${Date.now()}.md`);
  await writeFile(file, input.value);
  await input.renderer.suspend();
  try {
    await new Promise((resolve, reject) => {
      const parts = editor.split(" ");
      const child = spawn(parts[0], [...parts.slice(1), file], {
        cwd: input.cwd && existsSync(input.cwd) ? input.cwd : process.cwd(),
        stdio: [input.stdin ?? "inherit", "inherit", "inherit"],
        shell: process.platform === "win32"
      });
      child.on("error", reject);
      child.on("exit", (code, signal) => {
        if (code === 0) return resolve();
        reject(new Error(`Editor exited with ${signal ? `signal ${signal}` : `code ${code}`}`));
      });
    });
    return await readFile(file, "utf8") || void 0;
  } finally {
    await rm(file, { force: true }).catch(() => {
    });
    await input.renderer.resume();
  }
}
function discoverEditorConnection(directory) {
  const root = path__default.join(os__default.homedir(), ".claude", "ide");
  const contains = (parent) => {
    const resolved = path__default.resolve(parent);
    const relative = path__default.relative(resolved, path__default.resolve(directory));
    return relative === "" || !relative.startsWith("..") && !path__default.isAbsolute(relative) ? resolved.length : 0;
  };
  try {
    return readdirSync(root).filter((entry) => entry.endsWith(".lock")).flatMap((entry) => {
      const file = path__default.join(root, entry);
      const port = Number.parseInt(path__default.basename(file, ".lock"), 10);
      if (!Number.isInteger(port) || port <= 0 || port > 65535) return [];
      try {
        const value = JSON.parse(readFileSync(file, "utf8"));
        if (value.transport !== void 0 && value.transport !== "ws") return [];
        const folders = Array.isArray(value.workspaceFolders) ? value.workspaceFolders.filter((item) => typeof item === "string") : [];
        const score = Math.max(0, ...folders.map(contains));
        if (!score) return [];
        return [
          {
            url: `ws://127.0.0.1:${port}`,
            authToken: typeof value.authToken === "string" ? value.authToken : void 0,
            source: `lock:${port}`,
            score,
            mtime: statSync(file).mtimeMs
          }
        ];
      } catch {
        return [];
      }
    }).sort((left, right) => right.score - left.score || right.mtime - left.mtime).map(({ url, authToken, source }) => ({ url, authToken, source }))[0];
  } catch {
    return void 0;
  }
}
const editorIntegration = {
  connection: discoverEditorConnection,
  selection: (directory) => resolveZedSelection(resolveZedDbPath() ?? "", directory)
};

export { discoverEditorConnection, editorIntegration, openEditor };
