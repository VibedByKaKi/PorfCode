function previewPath(path, windows = false) {
  return !/^[a-z]:\//i.test(path) && path.split("/").every((part) => !!part && part !== "." && part !== ".." && !/[\\\u0000-\u001f]/.test(part) && (!windows || windowsPreviewSegment(part)));
}
function windowsPreviewSegment(part) {
  return !/[:\\]|[. ]$|^(?:con(?:in\$|out\$)?|nul|prn|aux|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part);
}
function workspacePrefix(session) {
  return `workspace://${session.toLowerCase()}/`;
}
function remotePath(address, prefix, windows = false) {
  if (address.slice(0, prefix.length).toLowerCase() !== prefix) return;
  const encoded = address.slice(prefix.length).split(/[?#]/, 1)[0];
  if (!encoded || /%(?:2f|5c)/i.test(encoded)) return;
  try {
    const path = decodeURIComponent(encoded);
    return previewPath(path, windows) ? path : void 0;
  } catch {
    return void 0;
  }
}

export { previewPath, remotePath, windowsPreviewSegment, workspacePrefix };
