import path__default from 'path';
import { onMount } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore, produce, unwrap } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { createSimpleContext } from '../context/helper.mjs';
import { useTuiPaths } from '../context/runtime.mjs';
import { writeText, appendText, readText } from '../util/persistence.mjs';
import { parsePromptInfo } from './history.mjs';

const MAX_STASH_ENTRIES = 50;
function parsePromptStash(text) {
  return text.split("\n").filter(Boolean).map((line) => {
    try {
      const value = JSON.parse(line);
      if (!value || typeof value !== "object") return;
      const entry = value;
      const prompt = parsePromptInfo(entry.prompt);
      if (!prompt || typeof entry.timestamp !== "number") return;
      return {
        prompt,
        timestamp: entry.timestamp
      };
    } catch {
      return void 0;
    }
  }).filter((line) => line !== void 0).slice(-MAX_STASH_ENTRIES);
}
const {
  use: usePromptStash,
  provider: PromptStashProvider
} = createSimpleContext({
  name: "PromptStash",
  init: () => {
    const paths = useTuiPaths();
    const stashPath = path__default.join(paths.state, "prompt-stash.jsonl");
    onMount(async () => {
      const lines = parsePromptStash(await readText(stashPath).catch(() => ""));
      setStore("entries", lines);
      if (lines.length > 0) writeText(stashPath, lines.map((line) => JSON.stringify(line)).join("\n") + "\n").catch(() => {
      });
    });
    const [store, setStore] = createStore({
      entries: []
    });
    return {
      list() {
        return store.entries;
      },
      push(entry) {
        const stash = structuredClone(unwrap({
          ...entry,
          timestamp: Date.now()
        }));
        let trimmed = false;
        setStore(produce((draft) => {
          draft.entries.push(stash);
          if (draft.entries.length > MAX_STASH_ENTRIES) {
            draft.entries = draft.entries.slice(-MAX_STASH_ENTRIES);
            trimmed = true;
          }
        }));
        if (trimmed) {
          writeText(stashPath, store.entries.map((line) => JSON.stringify(line)).join("\n") + "\n").catch(() => {
          });
          return;
        }
        appendText(stashPath, JSON.stringify(stash) + "\n").catch(() => {
        });
      },
      pop() {
        if (store.entries.length === 0) return void 0;
        const entry = store.entries[store.entries.length - 1];
        setStore(produce((draft) => void draft.entries.pop()));
        writeText(stashPath, store.entries.length > 0 ? store.entries.map((line) => JSON.stringify(line)).join("\n") + "\n" : "").catch(() => {
        });
        return entry;
      },
      remove(index) {
        if (index < 0 || index >= store.entries.length) return;
        setStore(produce((draft) => void draft.entries.splice(index, 1)));
        writeText(stashPath, store.entries.length > 0 ? store.entries.map((line) => JSON.stringify(line)).join("\n") + "\n" : "").catch(() => {
        });
      }
    };
  }
});

export { MAX_STASH_ENTRIES, PromptStashProvider, parsePromptStash, usePromptStash };
