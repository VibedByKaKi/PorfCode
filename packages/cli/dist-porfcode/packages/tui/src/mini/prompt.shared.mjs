import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { measureEditText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function promptCopy(prompt) {
  return {
    text: prompt.text,
    parts: structuredClone(prompt.parts),
    ...prompt.mode ? { mode: prompt.mode } : {},
    ...prompt.command ? { command: prompt.command } : {}
  };
}
function promptAppend(prompt, following, widthMethod) {
  const text = prompt.text ? `${prompt.text}

` : "";
  const offset = measureEditText2(text, { widthMethod });
  const shift = (range) => ({
    ...range,
    start: range.start + offset,
    end: range.end + offset
  });
  const command = prompt.text ? prompt.command : following.command;
  return {
    text: text + following.text,
    parts: [
      ...structuredClone(prompt.parts),
      ...structuredClone(following.parts).map((part) => {
        if (!part.source) return part;
        if (part.type === "file") return { ...part, source: { ...part.source, text: shift(part.source.text) } };
        return { ...part, source: shift(part.source) };
      })
    ],
    ...command ? { command } : {}
  };
}
function promptSame(a, b) {
  return a.mode === b.mode && a.text === b.text && JSON.stringify(a.parts) === JSON.stringify(b.parts) && JSON.stringify(a.command) === JSON.stringify(b.command);
}
const EXIT_COMMANDS = ["exit", "quit", "q"];
function isExitCommand(input) {
  const text = input.trim().toLowerCase();
  return text === ":q" || EXIT_COMMANDS.some((name) => text === `/${name}`);
}
function isNewCommand(input) {
  return input.trim().toLowerCase() === "/new";
}
function isCompactCommand(input) {
  return input.trim().toLowerCase() === "/compact";
}
function createPromptHistory(items) {
  const list = (items ?? []).filter((item) => item.text.trim().length > 0 || item.parts.some((part) => part.type === "file")).map(promptCopy);
  const next = [];
  for (const item of list) {
    if (next.length > 0 && promptSame(next[next.length - 1], item)) {
      continue;
    }
    next.push(item);
  }
  return {
    items: next.slice(-200),
    index: null,
    draft: ""
  };
}
function pushPromptHistory(state, prompt) {
  if (!prompt.text.trim() && !prompt.parts.some((part) => part.type === "file")) {
    return state;
  }
  const next = promptCopy(prompt);
  if (state.items[state.items.length - 1] && promptSame(state.items[state.items.length - 1], next)) {
    return {
      ...state,
      index: null,
      draft: ""
    };
  }
  const items = [...state.items, next].slice(-200);
  return {
    ...state,
    items,
    index: null,
    draft: ""
  };
}
function movePromptHistory(state, dir, text, cursor, widthMethod) {
  if (state.items.length === 0) {
    return { state, apply: false };
  }
  if (dir === -1 && cursor !== 0) {
    return { state, apply: false };
  }
  if (dir === 1 && cursor !== measureEditText2(text, { widthMethod })) {
    return { state, apply: false };
  }
  if (state.index === null) {
    if (dir === 1) {
      return { state, apply: false };
    }
    const idx2 = state.items.length - 1;
    return {
      state: {
        ...state,
        index: idx2,
        draft: text
      },
      text: state.items[idx2].text,
      cursor: 0,
      apply: true
    };
  }
  const idx = state.index + dir;
  if (idx < 0) {
    return { state, apply: false };
  }
  if (idx >= state.items.length) {
    return {
      state: {
        ...state,
        index: null
      },
      text: state.draft,
      cursor: measureEditText2(state.draft, { widthMethod }),
      apply: true
    };
  }
  return {
    state: {
      ...state,
      index: idx
    },
    text: state.items[idx].text,
    cursor: dir === -1 ? 0 : measureEditText2(state.items[idx].text, { widthMethod }),
    apply: true
  };
}

export { EXIT_COMMANDS, createPromptHistory, isCompactCommand, isExitCommand, isNewCommand, movePromptHistory, promptAppend, promptCopy, promptSame, pushPromptHistory };
