import * as ContentHeaders from "./content-headers.mjs";
import path__default from 'path';

const CONTENT_SECURITY_POLICY = "default-src 'none'; img-src 'self'; media-src 'self'; sandbox";
const TEXT_TYPE = "text/plain; charset=utf-8";
function download(input) {
  return {
    // Clients read documents, scripts and XML (including SVG) as bytes and pick their own type from the path.
    "content-type": /^(text\/html|text\/javascript|application\/(x-)?javascript)\b|[/+]xml\b/i.test(input.mime) ? TEXT_TYPE : input.mime,
    "content-disposition": disposition(input.path === void 0 ? "" : path__default.basename(input.path)),
    "content-security-policy": CONTENT_SECURITY_POLICY,
    "x-content-type-options": "nosniff"
  };
}
function disposition(name) {
  if (name === "") return "attachment";
  const fallback = name.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export { CONTENT_SECURITY_POLICY, disposition, download };
