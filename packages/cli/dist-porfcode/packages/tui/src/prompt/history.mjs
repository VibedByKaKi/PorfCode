import path__default from 'path';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { onMount } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { unwrap, createStore, produce } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { createSimpleContext } from '../context/helper.mjs';
import { useTuiPaths } from '../context/runtime.mjs';
import { writeText, appendText, readText } from '../util/persistence.mjs';
import { measureEditText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const emptyPrompt = () => ({
  text: "",
  files: [],
  agents: [],
  skills: [],
  pasted: []
});
function appendPrompt(prompt, following, widthMethod) {
  const text = prompt.text ? `${prompt.text}

` : "";
  const offset = measureEditText2(text, {
    widthMethod
  });
  const shift = (range, by) => ({
    ...range,
    start: range.start + by,
    end: range.end + by
  });
  const mentions = (items, next) => [...(items ?? []).map((item) => ({
    ...item,
    mention: item.mention && shift(item.mention, 0)
  })), ...(next ?? []).map((item) => ({
    ...item,
    mention: item.mention && shift(item.mention, offset)
  }))];
  return {
    text: text + following.text,
    files: mentions(prompt.files, following.files),
    agents: mentions(prompt.agents, following.agents),
    skills: mentions(prompt.skills, following.skills),
    pasted: [...prompt.pasted.map((part) => ({
      ...part,
      source: shift(part.source, 0)
    })), ...following.pasted.map((part) => ({
      ...part,
      source: shift(part.source, offset)
    }))]
  };
}
const MAX_HISTORY_ENTRIES = 50;
function parsePromptHistory(text) {
  return text.split("\n").filter(Boolean).map((line) => {
    try {
      return parsePromptInfo(JSON.parse(line));
    } catch {
      return void 0;
    }
  }).filter((line) => line !== void 0).slice(-MAX_HISTORY_ENTRIES);
}
function isDuplicateEntry(previous, next) {
  if (!previous) return false;
  return JSON.stringify(previous) === JSON.stringify(next);
}
function parsePromptInfo(value) {
  if (!value || typeof value !== "object") return;
  const input = value;
  if (typeof input.text !== "string" || !Array.isArray(input.pasted)) return;
  return input;
}
const {
  use: useHistoryEntries,
  provider: PromptHistoryProvider
} = createSimpleContext({
  name: "PromptHistory",
  init: () => {
    const paths = useTuiPaths();
    const historyPath = path__default.join(paths.state, "prompt-history.jsonl");
    onMount(async () => {
      const lines = parsePromptHistory(await readText(historyPath).catch(() => ""));
      setStore("history", lines);
      if (lines.length > 0) writeText(historyPath, lines.map((line) => JSON.stringify(line)).join("\n") + "\n").catch(() => {
      });
    });
    const [store, setStore] = createStore({
      history: []
    });
    return {
      get entries() {
        return store.history;
      },
      append(item) {
        const entry = structuredClone(unwrap(item));
        if (isDuplicateEntry(store.history.at(-1), entry)) return;
        let trimmed = false;
        setStore(produce((draft) => {
          draft.history.push(entry);
          if (draft.history.length > MAX_HISTORY_ENTRIES) {
            draft.history = draft.history.slice(-MAX_HISTORY_ENTRIES);
            trimmed = true;
          }
        }));
        if (trimmed) {
          writeText(historyPath, store.history.map((line) => JSON.stringify(line)).join("\n") + "\n").catch(() => {
          });
          return;
        }
        appendText(historyPath, JSON.stringify(entry) + "\n").catch(() => {
        });
      }
    };
  }
});
function usePromptHistory(currentDraft = emptyPrompt) {
  const history = useHistoryEntries();
  let index = 0;
  let draft;
  function reset() {
    index = 0;
    draft = void 0;
  }
  return {
    move(direction, input) {
      const next = index + direction;
      if (next < -history.entries.length || next > 0) return;
      if (index < 0 && input && history.entries.at(index)?.text !== input) return;
      if (index === 0) draft = structuredClone({
        ...currentDraft(),
        text: input
      });
      index = next;
      if (next !== 0) {
        const entry = history.entries.at(next);
        return entry ? {
          ...emptyPrompt(),
          ...structuredClone(unwrap(entry))
        } : void 0;
      }
      const restored = draft;
      draft = void 0;
      return restored;
    },
    reset,
    append(item) {
      reset();
      history.append(item);
    }
  };
}

export { MAX_HISTORY_ENTRIES, PromptHistoryProvider, appendPrompt, emptyPrompt, isDuplicateEntry, parsePromptHistory, parsePromptInfo, usePromptHistory };
