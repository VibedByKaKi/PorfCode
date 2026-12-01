import { toolEntryBody } from './tool.mjs';
import { monoToolText, monoPrefix } from './mono.mjs';

const RUN_ENTRY_NONE = {
  type: "none"
};
function cleanRunText(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}
function textBody(content) {
  if (!content) {
    return RUN_ENTRY_NONE;
  }
  return {
    type: "text",
    content
  };
}
function codeBody(content, filetype) {
  if (!content) {
    return RUN_ENTRY_NONE;
  }
  return {
    type: "code",
    content,
    filetype
  };
}
function markdownBody(content) {
  if (!content) {
    return RUN_ENTRY_NONE;
  }
  return {
    type: "markdown",
    content
  };
}
function userBody(raw, mono) {
  if (!raw.trim()) {
    return RUN_ENTRY_NONE;
  }
  const lead = raw.match(/^\n+/)?.[0] ?? "";
  const body = lead ? raw.slice(lead.length) : raw;
  return textBody(`${lead}${mono ? ">" : "›"} ${body}`);
}
function reasoningBody(raw, mono, rendered) {
  const clean = raw.replace(/\[REDACTED\]/g, "");
  if (!clean) {
    return RUN_ENTRY_NONE;
  }
  const lead = clean.match(/^\n+/)?.[0] ?? "";
  const body = lead ? clean.slice(lead.length) : clean;
  const mark = "Thinking:";
  const styled = (content) => rendered ? markdownBody(content) : codeBody(content, "markdown");
  if (body.startsWith(mark)) {
    if (mono) return textBody(`${lead}${mark} ${body.slice(mark.length).trimStart()}`);
    return styled(`${lead}_Thinking:_ ${body.slice(mark.length).trimStart()}`);
  }
  return mono ? textBody(clean) : styled(clean);
}
function systemBody(raw, phase) {
  return textBody(phase === "progress" ? raw : raw.trim());
}
function monoBody(body) {
  if (body.type === "none" || body.type === "text" || body.type === "markdown") return body;
  if (body.type === "code") return textBody(body.content);
  const snapshot = body.snapshot;
  if (snapshot.kind === "todo") return body;
  if (snapshot.kind === "code") return textBody(`${snapshot.title}
${snapshot.content}`);
  if (snapshot.kind === "diff") {
    return textBody(
      snapshot.items.map((item) => `${item.title}
${item.diff.trim() || `-${item.deletions ?? 0} lines`}`).join("\n\n")
    );
  }
  if (snapshot.kind === "task") {
    return textBody([snapshot.title, ...snapshot.rows, snapshot.tail].filter(Boolean).join("\n"));
  }
  return textBody(
    ["# Questions", ...snapshot.items.flatMap((item) => [item.question, item.answer]), snapshot.tail].filter(Boolean).join("\n")
  );
}
function entryFlags(commit) {
  if (commit.summary) {
    return {
      startOnNewLine: true,
      trailingNewline: false
    };
  }
  if (commit.kind === "user") {
    return {
      startOnNewLine: true,
      trailingNewline: false
    };
  }
  if (commit.kind === "tool") {
    if (commit.phase === "progress") {
      return {
        startOnNewLine: false,
        trailingNewline: false
      };
    }
    return {
      startOnNewLine: true,
      trailingNewline: true
    };
  }
  if (commit.kind === "assistant" || commit.kind === "reasoning") {
    if (commit.phase === "progress") {
      return {
        startOnNewLine: false,
        trailingNewline: false
      };
    }
    return {
      startOnNewLine: true,
      trailingNewline: true
    };
  }
  if (commit.kind === "error") {
    return {
      startOnNewLine: true,
      trailingNewline: false
    };
  }
  return {
    startOnNewLine: true,
    trailingNewline: true
  };
}
function entryDone(commit) {
  if (commit.kind === "assistant" || commit.kind === "reasoning") {
    return commit.phase === "final";
  }
  if (commit.kind === "tool") {
    return commit.phase === "final" || commit.phase === "progress" && commit.toolState === "completed";
  }
  return true;
}
function entryCanStream(commit, body) {
  if (commit.phase !== "progress") {
    return false;
  }
  if (body.type === "none") {
    return false;
  }
  if (commit.kind === "tool") {
    return commit.toolState !== "completed";
  }
  return commit.kind === "assistant" || commit.kind === "reasoning";
}
function entryBody(commit, options) {
  if (commit.summary) {
    return RUN_ENTRY_NONE;
  }
  const raw = cleanRunText(commit.text);
  const mono = options?.mono === true;
  if (commit.image) {
    const caption = raw.trim() || "Image";
    return commit.kind === "user" ? userBody(caption, mono) : textBody(monoToolText(caption, mono));
  }
  if (commit.kind === "user") {
    return userBody(raw, mono);
  }
  if (commit.kind === "tool") {
    const body2 = toolEntryBody(commit, raw, options) ?? RUN_ENTRY_NONE;
    const result = mono ? monoBody(body2) : body2;
    if (!mono || body2.type !== "text" || result.type !== "text" || commit.phase === "progress") return result;
    return textBody(monoToolText(result.content, true));
  }
  if (commit.kind === "assistant") {
    if (commit.phase === "start") {
      return RUN_ENTRY_NONE;
    }
    if (commit.phase === "final") {
      return commit.interrupted ? textBody("assistant interrupted") : RUN_ENTRY_NONE;
    }
    return markdownBody(raw);
  }
  if (commit.kind === "reasoning") {
    if (commit.phase === "start") {
      return RUN_ENTRY_NONE;
    }
    if (commit.phase === "final") {
      return commit.interrupted ? textBody("reasoning interrupted") : RUN_ENTRY_NONE;
    }
    return reasoningBody(raw, mono, options?.markdown !== "source");
  }
  const body = systemBody(raw, commit.phase);
  if (!mono || body.type !== "text") return body;
  return textBody(monoPrefix(body.content, true));
}

export { entryBody, entryCanStream, entryDone, entryFlags };
