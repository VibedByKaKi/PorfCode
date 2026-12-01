import path__default from 'path';
import { onMount } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { createSimpleContext } from '../context/helper.mjs';
import { useTuiPaths } from '../context/runtime.mjs';
import { appendText, writeText, readText } from '../util/persistence.mjs';

const MAX_FRECENCY_ENTRIES = 1e3;
function parseFrecency(text) {
  const latest = text.split("\n").filter(Boolean).map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return void 0;
    }
  }).filter((line) => line !== void 0).reduce((result, entry) => {
    result[entry.path] = entry;
    return result;
  }, {});
  return Object.values(latest).sort((a, b) => b.lastOpen - a.lastOpen).slice(0, MAX_FRECENCY_ENTRIES);
}
function calculateFrecency(entry) {
  if (!entry) return 0;
  return entry.frequency / (1 + (Date.now() - entry.lastOpen) / 864e5);
}
const {
  use: useFrecency,
  provider: FrecencyProvider
} = createSimpleContext({
  name: "Frecency",
  init: () => {
    const paths = useTuiPaths();
    const frecencyPath = path__default.join(paths.state, "frecency.jsonl");
    onMount(async () => {
      const lines = parseFrecency(await readText(frecencyPath).catch(() => ""));
      setStore("data", Object.fromEntries(lines.map((entry) => [entry.path, {
        frequency: entry.frequency,
        lastOpen: entry.lastOpen
      }])));
      if (lines.length > 0) writeText(frecencyPath, lines.map((entry) => JSON.stringify(entry)).join("\n") + "\n").catch(() => {
      });
    });
    const [store, setStore] = createStore({
      data: {}
    });
    function updateFrecency(filePath) {
      const absolutePath = path__default.resolve(paths.cwd, filePath);
      const newEntry = {
        frequency: (store.data[absolutePath]?.frequency || 0) + 1,
        lastOpen: Date.now()
      };
      setStore("data", absolutePath, newEntry);
      appendText(frecencyPath, JSON.stringify({
        path: absolutePath,
        ...newEntry
      }) + "\n").catch(() => {
      });
      if (Object.keys(store.data).length <= MAX_FRECENCY_ENTRIES) return;
      const sorted = Object.entries(store.data).sort(([, a], [, b]) => b.lastOpen - a.lastOpen).slice(0, MAX_FRECENCY_ENTRIES);
      setStore("data", Object.fromEntries(sorted));
      writeText(frecencyPath, sorted.map(([entryPath, entry]) => JSON.stringify({
        path: entryPath,
        ...entry
      })).join("\n") + "\n").catch(() => {
      });
    }
    return {
      getFrecency: (filePath) => calculateFrecency(store.data[path__default.resolve(paths.cwd, filePath)]),
      updateFrecency,
      data: () => store.data
    };
  }
});

export { FrecencyProvider, MAX_FRECENCY_ENTRIES, parseFrecency, useFrecency };
