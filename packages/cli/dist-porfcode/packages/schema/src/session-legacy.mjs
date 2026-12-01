import * as SessionLegacy from "./session-legacy.mjs";
const renames = {
  "session.text.ended": ["state", "native"],
  "session.reasoning.started": ["state", "native"],
  "session.reasoning.ended": ["state", "native"],
  "session.tool.called": ["state", "native"],
  "session.step.ended": ["providerState", "native"],
  "session.step.failed": ["providerState", "native"],
  "session.tool.success": ["resultState", "native"],
  "session.tool.failed": ["resultState", "native"]
};
function event(type, data) {
  if (!isRecord(data)) return data;
  if (type === "session.message.content.updated") return content(data);
  if (type === "session.compaction.started") return omit(data, "recent");
  if (type === "session.compaction.ended")
    return providerContext(omit(rename(data, "providerState", "native"), "recent"));
  const entry = renames[type];
  return entry ? rename(data, entry[0], entry[1]) : data;
}
function message(type, data) {
  if (type === "assistant") return content(rename(data, "providerState", "native"));
  if (type === "compaction") return providerContext(recent(rename(data, "providerState", "native")));
  return data;
}
function messages(values) {
  return values.map((value) => isRecord(value) ? message(value.type, value) : value);
}
function content(data) {
  if (!Array.isArray(data.content)) return data;
  return { ...data, content: data.content.map(part) };
}
function part(value) {
  if (!isRecord(value)) return value;
  if (value.type === "text" || value.type === "reasoning") return rename(value, "state", "native");
  if (value.type === "tool") return toolResult(rename(value, "providerState", "native"));
  return value;
}
function recent(data) {
  const text = data.recent;
  const rest = omit(data, "recent");
  if (typeof text !== "string" || !text) return rest;
  const metadata = isRecord(rest.metadata) ? rest.metadata : {};
  return { ...rest, metadata: { recent: text, ...metadata } };
}
function providerContext(data) {
  const context = data.providerContext;
  const rest = omit(data, "providerContext");
  if (!isRecord(context)) return rest;
  return {
    ...rest,
    native: { messages: Array.isArray(context.messages) ? context.messages.map(media) : context.messages }
  };
}
function media(message2) {
  if (!isRecord(message2) || !Array.isArray(message2.content)) return message2;
  return {
    ...message2,
    content: message2.content.map((part2) => {
      if (!isRecord(part2) || part2.type !== "media" || part2.media !== void 0 || typeof part2.data !== "string")
        return part2;
      const { mediaType, data, ...rest } = part2;
      return { ...rest, media: { source: { type: "base64", data, mediaType } } };
    })
  };
}
function omit(value, key) {
  if (!(key in value)) return value;
  const { [key]: _, ...rest } = value;
  return rest;
}
function toolResult(value) {
  if (!("providerResultState" in value)) return value;
  const { providerResultState, ...rest } = value;
  if (!isRecord(providerResultState)) return rest;
  return { ...rest, native: { ...isRecord(rest.native) ? rest.native : {}, ...providerResultState } };
}
function rename(value, from, to) {
  if (!(from in value)) return value;
  const { [from]: moved, ...rest } = value;
  return to in rest ? rest : { ...rest, [to]: moved };
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export { event, message, messages, part };
