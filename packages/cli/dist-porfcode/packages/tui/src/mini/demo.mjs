import path__default from 'path';
import { parseSlashHead } from '../prompt/parse.mjs';
import { writeSessionOutput } from './stream.mjs';
import { toolCommit, toolFinalPhase } from './stream-v2.subagent.mjs';

const KINDS = [
  "motion",
  "markdown",
  "table",
  "text",
  "reasoning",
  "shell",
  "write",
  "edit",
  "patch",
  "subagent",
  "todo",
  "question",
  "error",
  "mix"
];
const PERMISSIONS = ["edit", "shell", "read", "subagent", "external", "doom"];
const FORMS = ["question", "external"];
function permissionKind(value) {
  const next = (value || "edit").toLowerCase();
  return PERMISSIONS.find((item) => item === next);
}
function formKind(value) {
  const next = (value || "question").toLowerCase();
  return FORMS.find((item) => item === next);
}
const SAMPLE_MARKDOWN = [
  "# Direct Mode Demo",
  "",
  "This is a realistic assistant response for direct-mode formatting checks.",
  "It mixes **bold**, _italic_, `inline code`, links, code fences, and tables in one streamed reply.",
  "",
  "## Summary",
  "",
  "- Restored the final markdown flush so the last block is committed on idle.",
  "- Switched markdown scrollback commits back to top-level block boundaries.",
  "- Added footer-level regression coverage for split-footer rendering.",
  "",
  "## Status",
  "",
  "| Area | Before | After | Notes |",
  "| --- | --- | --- | --- |",
  "| Direct mode | Missing final rows | Stable | Final markdown block now flushes on idle |",
  "| Tables | Dropped in streaming mode | Visible | Block-based commits match the working OpenTUI demo |",
  "| Tests | Partial coverage | Broader coverage | Includes a footer-level split render capture |",
  "",
  "> This sample intentionally includes a wide table so you can spot wrapping and commit bugs quickly.",
  "",
  "```ts",
  "const result = { markdown: true, tables: 2, stable: true }",
  "```",
  "",
  "## Files",
  "",
  "| File | Change |",
  "| --- | --- |",
  "| `scrollback.surface.ts` | Align markdown commit logic with the split-footer demo |",
  "| `footer.ts` | Keep active surfaces across footer-height-only resizes |",
  "| `footer.test.ts` | Capture real split-footer markdown payloads during idle completion |",
  "",
  "Next step: run `/fmt table` if you want a tighter table-only sample."
].join("\n");
const SAMPLE_TABLE = [
  "# Table Sample",
  "",
  "| Kind | Example | Notes |",
  "| --- | --- | --- |",
  "| Pipe | `A\\|B` | Escaped pipes should stay in one cell |",
  "| Unicode | `漢字` | Wide characters should remain aligned |",
  "| Wrap | `LongTokenWithoutNaturalBreaks_1234567890` | Useful for width stress |",
  "| Status | done | Final row should still appear after idle |"
].join("\n");
function note(footer, text) {
  footer.append({
    kind: "system",
    text,
    phase: "start",
    source: "system"
  });
}
function clearSubagent(footer) {
  footer.event({
    type: "stream.subagent",
    state: {
      tabs: [],
      details: {},
      permissions: [],
      forms: []
    }
  });
}
function showSubagent(state, input) {
  state.footer.event({
    type: "stream.subagent",
    state: {
      tabs: [
        {
          sessionID: input.sessionID,
          label: input.label,
          description: input.description,
          status: input.status,
          title: input.title
        }
      ],
      details: {
        [input.sessionID]: {
          commits: input.commits
        }
      },
      permissions: [],
      forms: []
    }
  });
}
function wait(ms, signal) {
  return new Promise((resolve) => {
    if (!signal) {
      setTimeout(resolve, ms);
      return;
    }
    if (signal.aborted) {
      resolve();
      return;
    }
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", done);
      resolve();
    }, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}
function split(text) {
  if (text.length <= 48) {
    return [text];
  }
  const size = Math.ceil(text.length / 3);
  return [text.slice(0, size), text.slice(size, size * 2), text.slice(size * 2)];
}
function take(state, key, prefix) {
  state[key] += 1;
  return `demo_${prefix}_${state[key]}`;
}
function present(state, commits, view) {
  writeSessionOutput(
    { footer: state.footer },
    {
      commits,
      updates: view ? [
        {
          type: "stream.patch",
          patch: { status: view.type === "permission" ? "awaiting permission" : "awaiting form" }
        },
        { type: "stream.view", view }
      ] : void 0
    }
  );
}
function clearBlocker(state) {
  writeSessionOutput(
    { footer: state.footer },
    {
      commits: [],
      updates: [
        { type: "stream.patch", patch: { status: "" } },
        { type: "stream.view", view: { type: "prompt" } }
      ]
    }
  );
}
function open(state) {
  return take(state, "msg", "msg");
}
async function emitText(state, body, signal) {
  const msg = open(state);
  const part = take(state, "part", "part");
  for (const item of split(body)) {
    if (signal?.aborted) {
      return;
    }
    present(state, [
      { kind: "assistant", source: "assistant", text: item, phase: "progress", messageID: msg, partID: part }
    ]);
    await wait(45, signal);
  }
}
async function emitReasoning(state, body, signal) {
  const msg = open(state);
  const part = take(state, "part", "part");
  let first = true;
  for (const item of split(body)) {
    if (signal?.aborted) {
      return;
    }
    if (state.thinking) {
      present(state, [
        {
          kind: "reasoning",
          source: "reasoning",
          text: first ? `Thinking: ${item.replace(/\[REDACTED\]/g, "")}` : item.replace(/\[REDACTED\]/g, ""),
          phase: "progress",
          messageID: msg,
          partID: part
        }
      ]);
      first = false;
    }
    await wait(45, signal);
  }
}
function make(state, tool, input) {
  return {
    msg: open(state),
    call: take(state, "call", "call"),
    tool,
    input,
    start: Date.now()
  };
}
function startTool(state, ref, metadata = {}) {
  state.started.add(ref.call);
  const part = {
    type: "tool",
    id: ref.call,
    name: ref.tool,
    state: { status: "running", input: ref.input, metadata },
    time: { created: ref.start, ran: ref.start }
  };
  present(state, [toolCommit(part, ref.msg, "start")]);
  return part;
}
function askPermission(state, item) {
  const tool = startTool(state, item.ref);
  const id = take(state, "perm", "perm");
  state.perms.set(id, {
    ref: item.ref,
    done: item.done
  });
  present(state, [], {
    type: "permission",
    request: {
      id,
      sessionID: state.id,
      action: item.permission,
      resources: item.patterns,
      metadata: item.metadata ?? {},
      save: item.always,
      source: { type: "tool", messageID: item.ref.msg, id: item.ref.call },
      tool
    }
  });
}
function doneTool(state, ref, output) {
  if (!state.started.has(ref.call)) startTool(state, ref);
  const part = {
    type: "tool",
    id: ref.call,
    name: ref.tool,
    state: {
      status: "completed",
      input: ref.input,
      content: [{ type: "text", text: output.output }],
      metadata: output.metadata
    },
    time: { created: ref.start, ran: ref.start, completed: Date.now() }
  };
  present(state, [toolCommit(part, ref.msg, toolFinalPhase(part))]);
}
function failTool(state, ref, error) {
  if (!state.started.has(ref.call)) startTool(state, ref);
  present(state, [
    toolCommit(
      {
        type: "tool",
        id: ref.call,
        name: ref.tool,
        state: {
          status: "error",
          input: ref.input,
          error: { type: "unknown", message: error }
        },
        time: { created: ref.start, ran: ref.start, completed: Date.now() }
      },
      ref.msg,
      "final"
    )
  ]);
}
function emitError(state, text) {
  present(state, [{ kind: "error", source: "system", text, phase: "start" }]);
}
async function emitBash(state, signal) {
  const ref = make(state, "shell", {
    command: "git status",
    workdir: process.cwd(),
    description: "Show git status"
  });
  startTool(state, ref);
  await wait(70, signal);
  doneTool(state, ref, {
    output: `${process.cwd()}
git status
On branch demo
nothing to commit, working tree clean
`,
    metadata: {
      exit: 0
    }
  });
}
function emitWrite(state) {
  const file = path__default.join(process.cwd(), "src", "demo-format.ts");
  const ref = make(state, "write", {
    path: file,
    content: "export const demo = 42\n"
  });
  doneTool(state, ref, {
    output: "",
    metadata: {}
  });
}
function emitEdit(state) {
  const file = path__default.join(process.cwd(), "src", "demo-format.ts");
  const ref = make(state, "edit", {
    path: file
  });
  doneTool(state, ref, {
    output: "",
    metadata: {
      files: [
        {
          file,
          status: "modified",
          patch: "@@ -1 +1 @@\n-export const demo = 1\n+export const demo = 42\n"
        }
      ]
    }
  });
}
function emitPatch(state) {
  const file = path__default.join(process.cwd(), "src", "demo-format.ts");
  const ref = make(state, "patch", {
    patchText: "*** Begin Patch\n*** End Patch"
  });
  doneTool(state, ref, {
    output: "",
    metadata: {
      files: [
        {
          status: "modified",
          file,
          patch: "@@ -1 +1 @@\n-export const demo = 1\n+export const demo = 42\n",
          deletions: 1
        },
        {
          status: "added",
          file: path__default.join(process.cwd(), "README-demo.md"),
          patch: "@@ -0,0 +1,4 @@\n+# Demo\n+This is a generated preview file.\n",
          deletions: 0
        }
      ]
    }
  });
}
function subagentLaunch(sessionID) {
  return {
    output: [
      `The subagent is working in the background (sessionID: ${sessionID}). You will receive a <background-result kind="subagent"> message when it goes idle, and again after each later round of work.`,
      "DO NOT sleep, poll, proactively check on its progress, or duplicate this subagent's work.",
      "Work on non-overlapping tasks, or briefly tell the user what you launched and end your response.",
      "To send it follow-ups or change its instructions while it runs, call subagent again with this sessionID."
    ].join("\n"),
    metadata: { sessionID, status: "running" }
  };
}
function emitTask(state) {
  const ref = make(state, "subagent", {
    description: "Scan run/* for reducer touchpoints",
    agent: "explore"
  });
  doneTool(state, ref, subagentLaunch("ses_demo_child"));
  const part = {
    type: "tool",
    id: "sub_demo_call_1",
    name: "read",
    state: {
      status: "running",
      input: {
        path: "packages/tui/src/mini/stream.ts",
        offset: 1,
        limit: 200
      },
      metadata: {}
    },
    time: { created: Date.now(), ran: Date.now() }
  };
  showSubagent(state, {
    sessionID: "ses_demo_child",
    label: "Explore",
    description: "Scan run/* for reducer touchpoints",
    status: "completed",
    title: "Reducer touchpoints found",
    commits: [
      {
        kind: "user",
        text: "Scan run/* for reducer touchpoints",
        phase: "start",
        source: "system"
      },
      {
        kind: "reasoning",
        text: "Thinking: tracing reducer and footer boundaries",
        phase: "progress",
        source: "reasoning",
        messageID: "sub_demo_msg_reasoning",
        partID: "sub_demo_reasoning_1"
      },
      toolCommit(part, "sub_demo_msg_tool", "start"),
      {
        kind: "assistant",
        text: "Footer updates flow through stream.ts into RunFooter",
        phase: "progress",
        source: "assistant",
        messageID: "sub_demo_msg_text",
        partID: "sub_demo_text_1"
      }
    ]
  });
}
function emitTodo(state) {
  const todos = [
    { content: "Trigger permission UI", status: "completed" },
    { content: "Trigger question UI", status: "in_progress" },
    { content: "Tune tool formatting", status: "pending" },
    { content: "Rewrite the renderer", status: "cancelled" }
  ];
  const ref = make(state, "todowrite", { todos });
  doneTool(state, ref, { output: "1 completed, 1 in progress, 1 pending, 1 cancelled", metadata: { todos } });
}
function emitQuestionTool(state) {
  const ref = make(state, "question", {
    questions: [
      {
        header: "Style",
        question: "Which output style do you want to inspect?",
        options: [
          { label: "Diff", description: "Show diff block" },
          { label: "Code", description: "Show code block" }
        ],
        multiple: false,
        custom: false
      },
      {
        header: "Extras",
        question: "Pick extra rows",
        options: [
          { label: "Usage", description: "Add usage row" },
          { label: "Duration", description: "Add duration row" }
        ],
        multiple: true,
        custom: true
      }
    ]
  });
  doneTool(state, ref, {
    output: "",
    metadata: {
      answers: [["Diff"], ["Usage", "custom-note"]]
    }
  });
}
function emitPermission(state, kind = "edit") {
  const root = process.cwd();
  const file = path__default.join(root, "src", "demo-format.ts");
  if (kind === "shell") {
    const command = "git status --short";
    const ref2 = make(state, "shell", {
      command,
      workdir: root,
      description: "Inspect worktree changes"
    });
    askPermission(state, {
      ref: ref2,
      permission: "shell",
      patterns: [command],
      always: ["*"],
      done: {
        output: `${root}
git status --short
 M src/demo-format.ts
?? src/demo-permission.ts
`,
        metadata: {
          exit: 0
        }
      }
    });
    return;
  }
  if (kind === "read") {
    const target = path__default.join(root, "package.json");
    const ref2 = make(state, "read", {
      path: target,
      offset: 1,
      limit: 80
    });
    askPermission(state, {
      ref: ref2,
      permission: "read",
      patterns: [target],
      always: [target],
      done: {
        output: ["1: {", '2:   "name": "opencode",', '3:   "private": true', "4: }"].join("\n"),
        metadata: {}
      }
    });
    return;
  }
  if (kind === "subagent") {
    const ref2 = make(state, "subagent", {
      description: "Inspect footer spacing across direct-mode prompts",
      agent: "explore"
    });
    askPermission(state, {
      ref: ref2,
      permission: "subagent",
      patterns: ["explore"],
      always: ["*"],
      done: subagentLaunch("sub_demo_perm_1")
    });
    return;
  }
  if (kind === "external") {
    const dir = path__default.join(path__default.dirname(root), "demo-shared");
    const target = path__default.join(dir, "README.md");
    const ref2 = make(state, "read", {
      path: target,
      offset: 1,
      limit: 40
    });
    askPermission(state, {
      ref: ref2,
      permission: "external_directory",
      patterns: [`${dir}/**`],
      metadata: {
        parentDir: dir,
        filepath: target
      },
      always: [`${dir}/**`],
      done: {
        output: `1: # External demo
2: Shared preview file
Path: ${target}`,
        metadata: {}
      }
    });
    return;
  }
  if (kind === "doom") {
    const ref2 = make(state, "subagent", {
      description: "Retry the formatter after repeated failures",
      agent: "general"
    });
    askPermission(state, {
      ref: ref2,
      permission: "doom_loop",
      patterns: ["*"],
      always: ["*"],
      done: subagentLaunch("sub_demo_doom_1")
    });
    return;
  }
  const diff = "@@ -1 +1 @@\n-export const demo = 1\n+export const demo = 42\n";
  const ref = make(state, "edit", {
    path: file
  });
  askPermission(state, {
    ref,
    permission: "edit",
    patterns: [file],
    always: [file],
    done: {
      output: "",
      metadata: {
        files: [{ file, status: "modified", patch: diff }]
      }
    }
  });
}
function demoForm(kind) {
  if (kind === "question") {
    const questions = [
      {
        header: "Layout",
        question: "Which footer view should be the reference for spacing checks?",
        options: [
          { label: "Form", description: "Inspect the canonical Form footer" },
          { label: "Prompt", description: "Return to the normal composer" }
        ],
        multiple: false,
        custom: true
      },
      {
        header: "Checks",
        question: "Pick formatting previews",
        options: [
          { label: "Diff", description: "Emit an edit diff" },
          { label: "Subagent", description: "Emit a subagent card" }
        ],
        multiple: true,
        custom: true
      }
    ];
    return {
      title: "Questions",
      questions,
      fields: [
        {
          key: "q0",
          title: "Layout",
          description: "Which footer view should be the reference for spacing checks?",
          type: "string",
          options: [
            { value: "Form", label: "Form", description: "Inspect the canonical Form footer" },
            { value: "Prompt", label: "Prompt", description: "Return to the normal composer" }
          ],
          custom: true
        },
        {
          key: "q1",
          title: "Checks",
          description: "Pick formatting previews",
          type: "multiselect",
          options: [
            { value: "Diff", label: "Diff", description: "Emit an edit diff" },
            { value: "Subagent", label: "Subagent", description: "Emit a subagent card" }
          ],
          custom: true
        }
      ]
    };
  }
  return {
    title: "MCP authorization",
    fields: [
      {
        key: "authorization",
        type: "external",
        url: "https://example.com/opencode-demo",
        title: "Authorize demo MCP server",
        description: "Complete authorization in your browser"
      }
    ]
  };
}
function emitForm(state, kind = "question") {
  const form = demoForm(kind);
  const ref = make(state, kind === "question" ? "question" : "mcp_demo", {
    ...form.questions ? { questions: form.questions } : { form: kind }
  });
  startTool(state, ref);
  state.form++;
  const request = {
    id: `frm_demo_${state.form}`,
    sessionID: state.id,
    title: form.title,
    metadata: kind === "question" ? { kind: "question", tool: { messageID: ref.msg, id: ref.call } } : { kind: "mcp", message: `Synthetic ${kind} MCP elicitation` },
    fields: form.fields
  };
  state.forms.set(request.id, { ref, kind, request });
  present(state, [], { type: "form", request });
}
async function emitFmt(state, kind, body, signal) {
  if (kind === "motion") {
    note(state.footer, "Working indicator demo: 70 seconds, no model calls. Interrupt to stop early.");
    const controller = new AbortController();
    state.motion = controller;
    try {
      await wait(7e4, signal ? AbortSignal.any([controller.signal, signal]) : controller.signal);
    } finally {
      state.motion = void 0;
    }
    return true;
  }
  if (kind === "text") {
    await emitText(state, body || SAMPLE_MARKDOWN, signal);
    return true;
  }
  if (kind === "markdown" || kind === "md") {
    await emitText(state, body || SAMPLE_MARKDOWN, signal);
    return true;
  }
  if (kind === "table") {
    await emitText(state, body || SAMPLE_TABLE, signal);
    return true;
  }
  if (kind === "reasoning") {
    await emitReasoning(state, body || "Planning next steps [REDACTED] while preserving reducer ordering.", signal);
    return true;
  }
  if (kind === "shell") {
    await emitBash(state, signal);
    return true;
  }
  if (kind === "write") {
    emitWrite(state);
    return true;
  }
  if (kind === "edit") {
    emitEdit(state);
    return true;
  }
  if (kind === "patch") {
    emitPatch(state);
    return true;
  }
  if (kind === "subagent") {
    emitTask(state);
    return true;
  }
  if (kind === "todo") {
    emitTodo(state);
    return true;
  }
  if (kind === "question") {
    emitQuestionTool(state);
    return true;
  }
  if (kind === "error") {
    emitError(state, body || "demo error event");
    return true;
  }
  if (kind === "mix") {
    await emitText(state, SAMPLE_MARKDOWN, signal);
    await wait(50, signal);
    await emitReasoning(state, "Thinking through formatter edge cases [REDACTED].", signal);
    await wait(50, signal);
    await emitBash(state, signal);
    emitWrite(state);
    emitEdit(state);
    emitPatch(state);
    emitTask(state);
    emitTodo(state);
    emitQuestionTool(state);
    emitError(state, "demo mixed scenario error");
    return true;
  }
  return false;
}
function intro(state) {
  note(
    state.footer,
    [
      "Demo slash commands enabled for interactive mode.",
      `- /permission [kind] (${PERMISSIONS.join(", ")})`,
      `- /form [kind] (${FORMS.join(", ")})`,
      `- /fmt <kind> (${KINDS.join(", ")})`,
      "Examples:",
      "- /permission shell",
      "- /form question",
      "- /form external",
      "- /fmt markdown",
      "- /fmt motion",
      "- /fmt table",
      "- /fmt text your custom text"
    ].join("\n")
  );
}
function createRunDemo(input) {
  const state = {
    id: input.sessionID,
    thinking: input.thinking,
    footer: input.footer,
    msg: 0,
    part: 0,
    call: 0,
    perm: 0,
    form: 0,
    perms: /* @__PURE__ */ new Map(),
    forms: /* @__PURE__ */ new Map(),
    started: /* @__PURE__ */ new Set()
  };
  const start = async () => {
    intro(state);
  };
  const prompt = async (line, signal) => {
    const text = line.text.trim();
    const head = parseSlashHead(text);
    const list = head?.arguments.split(/\s+/).filter(Boolean) ?? [];
    const cmd = head ? `/${head.name}` : "";
    clearSubagent(state.footer);
    if (line.mode !== "shell" && ["/help", "/permission", "/form", "/fmt"].includes(cmd)) {
      state.footer.append({
        kind: "user",
        text: line.text,
        phase: "start",
        source: "system",
        messageID: line.messageID
      });
    }
    if (cmd === "/help") {
      intro(state);
      return true;
    }
    if (cmd === "/permission") {
      const kind = permissionKind(list[0]);
      if (!kind) {
        note(state.footer, `Pick a permission kind: ${PERMISSIONS.join(", ")}`);
        return true;
      }
      emitPermission(state, kind);
      return true;
    }
    if (cmd === "/form") {
      const kind = formKind(list[0]);
      if (!kind) {
        note(state.footer, `Pick a form kind: ${FORMS.join(", ")}`);
        return true;
      }
      emitForm(state, kind);
      return true;
    }
    if (cmd === "/fmt") {
      const kind = (list[0] || "").toLowerCase();
      const body = list.slice(1).join(" ");
      if (!kind) {
        note(state.footer, `Pick a kind: ${KINDS.join(", ")}`);
        return true;
      }
      const ok = await emitFmt(state, kind, body, signal);
      if (ok) {
        return true;
      }
      note(state.footer, `Unknown kind "${kind}". Use: ${KINDS.join(", ")}`);
      return true;
    }
    return false;
  };
  const permission = (input2) => {
    const item = state.perms.get(input2.requestID);
    if (!item || !input2.decision) {
      return false;
    }
    state.perms.delete(input2.requestID);
    clearBlocker(state);
    if (input2.decision === "reject") {
      failTool(state, item.ref, input2.message || "permission rejected");
      return true;
    }
    doneTool(state, item.ref, item.done);
    return true;
  };
  const formReply = (input2) => {
    const form = state.forms.get(input2.formID);
    if (!form || input2.sessionID !== form.request.sessionID) return false;
    state.forms.delete(input2.formID);
    clearBlocker(state);
    if (form.kind === "question") {
      doneTool(state, form.ref, {
        output: "",
        metadata: {
          answers: form.request.fields.map((field) => {
            const value = input2.answer[field.key];
            if (value === void 0) return [];
            return Array.isArray(value) ? [...value] : [String(value)];
          })
        }
      });
      return true;
    }
    doneTool(state, form.ref, {
      output: `Form submitted: ${Object.entries(input2.answer).map(([key, value]) => `${key}=${Array.isArray(value) ? value.join(", ") : String(value)}`).join("; ")}
`,
      metadata: { answer: input2.answer }
    });
    return true;
  };
  const formCancel = (input2) => {
    const form = state.forms.get(input2.formID);
    if (!form || input2.sessionID !== form.request.sessionID) return false;
    state.forms.delete(input2.formID);
    clearBlocker(state);
    failTool(state, form.ref, "form cancelled");
    return true;
  };
  return {
    start,
    prompt,
    interrupt() {
      if (!state.motion) return false;
      state.motion.abort();
      return true;
    },
    permission,
    formReply,
    formCancel
  };
}

export { createRunDemo };
