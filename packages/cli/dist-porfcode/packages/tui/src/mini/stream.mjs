function patch(next) {
  if (typeof next.status === "string" && next.phase === void 0) {
    return {
      phase: "running",
      ...next
    };
  }
  return next;
}
function summarize(value) {
  if (typeof value === "string") {
    if (value.length <= 160) {
      return value;
    }
    return {
      type: "string",
      length: value.length,
      preview: `${value.slice(0, 160)}…`
    };
  }
  if (Array.isArray(value)) {
    return {
      type: "array",
      length: value.length
    };
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  return {
    type: "object",
    keys: Object.keys(value)
  };
}
function traceCommit(commit) {
  return {
    ...commit,
    text: summarize(commit.text),
    textLength: commit.text.length,
    part: commit.part ? {
      id: commit.part.id,
      tool: commit.part.name,
      state: {
        status: commit.part.state.status,
        input: summarize(commit.part.state.input),
        metadata: "metadata" in commit.part.state ? summarize(commit.part.state.metadata) : void 0,
        content: "content" in commit.part.state ? summarize(commit.part.state.content) : void 0,
        error: "error" in commit.part.state ? summarize(commit.part.state.error) : void 0
      },
      time: commit.part.time
    } : void 0
  };
}
function traceSubagentState(state) {
  return {
    tabs: state.tabs,
    details: Object.fromEntries(
      Object.entries(state.details).map(([sessionID, detail]) => [
        sessionID,
        {
          sessionID,
          commits: detail.commits.map(traceCommit)
        }
      ])
    ),
    permissions: state.permissions.map((item) => ({
      id: item.id,
      sessionID: item.sessionID,
      action: item.action,
      resources: item.resources,
      source: item.source,
      tool: item.tool ? {
        id: item.tool.id,
        name: item.tool.name,
        status: item.tool.state.status,
        input: summarize(item.tool.state.input)
      } : void 0,
      metadata: item.metadata ? {
        keys: Object.keys(item.metadata)
      } : void 0
    })),
    forms: state.forms.map((item) => ({
      id: item.id,
      sessionID: item.sessionID,
      title: item.title,
      fields: item.fields.map((field) => ({ key: field.key, type: field.type })),
      location: item.location
    }))
  };
}
function writeSessionOutput(input, out) {
  for (const commit of out.commits) {
    input.trace?.write("ui.commit", commit);
    input.footer.append(commit);
  }
  for (const update of out.updates ?? []) {
    if (update.type === "stream.patch") {
      const next = { ...update, patch: patch(update.patch) };
      input.trace?.write("ui.patch", next.patch);
      input.footer.event(next);
      continue;
    }
    if (update.type === "stream.subagent") {
      input.trace?.write("ui.subagent", traceSubagentState(update.state));
      input.footer.event(update);
      continue;
    }
    input.trace?.write("ui.patch", { view: update.view });
    input.footer.event(update);
  }
}

export { writeSessionOutput };
