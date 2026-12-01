function attachmentKind(uri) {
  if (uri.startsWith("data:image/")) return "Image";
  if (uri.startsWith("data:application/pdf;")) return "PDF";
  return void 0;
}
function attachmentMetadata(file) {
  return JSON.stringify([file.name ?? null, file.description ?? null]);
}
function deduplicateByIdentity(items, identity) {
  const seen = /* @__PURE__ */ new Map();
  return items.filter((item) => {
    const key = identity(item);
    if (!key) return true;
    const payloads = seen.get(key.metadata) ?? /* @__PURE__ */ new Set();
    if (payloads.has(key.payload)) return false;
    payloads.add(key.payload);
    seen.set(key.metadata, payloads);
    return true;
  });
}
function deduplicatePromptImages(files) {
  if (!files || files.length < 2) return files;
  return deduplicateByIdentity(
    files,
    (file) => file.uri.startsWith("data:image/") && file.mention?.text ? {
      metadata: JSON.stringify([file.name ?? null, file.description ?? null, file.mention.text]),
      payload: file.uri
    } : void 0
  );
}
function preserveMentionlessPromptAttachments(files, mentioned) {
  if (!files) return mentioned;
  const tracked = mentioned.values();
  return files.flatMap((file) => {
    if (!file.mention?.text) return [file];
    const next = tracked.next();
    return next.done ? [] : [next.value];
  });
}
function deduplicateVisibleImages(files) {
  return deduplicateByIdentity(
    files,
    (file) => file.mime.startsWith("image/") && file.source.type === "inline" && file.mention?.text ? {
      metadata: JSON.stringify([file.mime, file.name ?? null, file.description ?? null, file.mention.text]),
      payload: "uri" in file ? file.uri : file.data
    } : void 0
  );
}
function promptAttachmentLabel(files, file) {
  const kind = attachmentKind(file.uri);
  if (!kind) throw new Error(`Unsupported inline attachment: ${file.uri}`);
  const metadata = attachmentMetadata(file);
  const existing = kind === "Image" ? files?.find(
    (candidate) => candidate.uri === file.uri && attachmentMetadata(candidate) === metadata && candidate.mention?.text
  )?.mention?.text : void 0;
  if (existing) return existing;
  const pattern = new RegExp(`^\\[${kind} (\\d+)\\]$`);
  const count = files?.reduce((highest, candidate) => {
    const match = candidate.mention?.text.match(pattern);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0) ?? 0;
  return `[${kind} ${count + 1}]`;
}

export { deduplicatePromptImages, deduplicateVisibleImages, preserveMentionlessPromptAttachments, promptAttachmentLabel };
