import path__default from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { try as try_, orElse, getOrUndefined, getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

function promptContentToParts(content) {
  return content.flatMap(contentBlockToParts);
}
function contentBlockToParts(block) {
  switch (block.type) {
    case "text": {
      const audience = block.annotations?.audience;
      if (audience?.length === 1 && audience[0] === "assistant") {
        return [{ type: "text", text: block.text, synthetic: true }];
      }
      if (audience?.length === 1 && audience[0] === "user") {
        return [{ type: "text", text: block.text, ignored: true }];
      }
      return [{ type: "text", text: block.text }];
    }
    case "image": {
      const url = block.data ? `data:${block.mimeType};base64,${block.data}` : block.uri;
      if (!url) return [];
      const filename = filenameFromUri(block.uri ?? void 0) ?? "image";
      if (url.startsWith("data:")) return [{ type: "file", url, filename, mime: block.mimeType }];
      return [resourceLinkToPart({ uri: url, name: filename, mimeType: block.mimeType })];
    }
    case "resource_link":
      return [resourceLinkToPart(block)];
    case "resource": {
      if ("text" in block.resource) {
        const parsed = URL.canParse(block.resource.uri) ? new URL(block.resource.uri) : void 0;
        const decoded = parsed?.protocol === "file:" ? try_(() => fileURLToPath(parsed)).pipe(
          orElse(() => try_(() => decodeURIComponent(parsed.pathname))),
          getOrUndefined
        ) : void 0;
        if (!parsed || decoded === void 0)
          return [{ type: "text", text: `[${block.resource.uri}]
${block.resource.text}` }];
        const line = parsed.hash.match(/^#L(\d+)/)?.[1];
        const filepath = path__default.sep === "\\" ? decoded.replace(/\\/g, "/") : decoded;
        return [{ type: "text", text: `[${filepath}${line ? `:${line}` : ""}]
${block.resource.text}` }];
      }
      const filename = filenameFromUri(block.resource.uri) ?? "file";
      const mime = block.resource.mimeType || Bun.file(filename).type.split(";")[0] || "application/octet-stream";
      return [
        {
          type: "file",
          url: block.resource.uri.startsWith("data:") ? block.resource.uri : `data:${mime};base64,${block.resource.blob}`,
          filename,
          mime
        }
      ];
    }
    default:
      return [];
  }
}
function partsToContentChunks(parts) {
  return parts.flatMap((part) => {
    if (part.type === "text") {
      if (!part.text) return [];
      return [
        {
          content: {
            type: "text",
            text: part.text,
            ...part.synthetic ? { annotations: { audience: ["assistant"] } } : {},
            ...!part.synthetic && part.ignored ? { annotations: { audience: ["user"] } } : {}
          }
        }
      ];
    }
    if (part.type === "reasoning") {
      return part.text ? [{ content: { type: "text", text: part.text } }] : [];
    }
    if (part.url.startsWith("file://")) {
      return [
        {
          content: {
            type: "resource_link",
            uri: part.url,
            name: part.filename ?? "file",
            mimeType: part.mime
          }
        }
      ];
    }
    if (!part.url.startsWith("data:")) return [];
    const match = /^data:([^;]+);base64,(.*)$/.exec(part.url);
    if (!match?.[1] || match[2] === void 0) return [];
    const mime = match[1];
    const data = match[2];
    if (mime.startsWith("image/")) {
      return [
        {
          content: {
            type: "image",
            mimeType: mime,
            data,
            uri: pathToFileURL(part.filename ?? "image").href
          }
        }
      ];
    }
    return [
      {
        content: {
          type: "resource",
          resource: mime.startsWith("text/") || mime === "application/json" ? {
            uri: pathToFileURL(part.filename ?? "file").href,
            mimeType: mime,
            text: Buffer.from(data, "base64").toString("utf8")
          } : {
            uri: pathToFileURL(part.filename ?? "file").href,
            mimeType: mime,
            blob: data
          }
        }
      }
    ];
  });
}
function resourceLinkToPart(link) {
  const parsed = URL.canParse(link.uri) ? new URL(link.uri) : void 0;
  if (parsed?.protocol === "file:") {
    return {
      type: "file",
      url: parsed.href,
      filename: link.name || filenameFromUri(link.uri) || "file",
      mime: link.mimeType ?? "text/plain"
    };
  }
  if (parsed?.protocol === "zed:") {
    const pathname = parsed.searchParams.get("path");
    if (pathname)
      return {
        type: "file",
        url: pathToFileURL(pathname).href,
        filename: link.name || path__default.basename(pathname) || "file",
        mime: link.mimeType ?? "text/plain"
      };
  }
  return linkReference(link.name, link.uri);
}
function linkReference(name, uri) {
  return { type: "text", text: name ? `[${name}](${uri})` : uri };
}
function filenameFromUri(uri) {
  if (!uri || uri.startsWith("data:")) return void 0;
  if (URL.canParse(uri)) {
    const url = new URL(uri);
    const zedPath = url.protocol === "zed:" ? url.searchParams.get("path") : null;
    if (zedPath) return path__default.basename(zedPath) || void 0;
    return decodeComponent(path__default.basename(url.pathname)) || void 0;
  }
  return path__default.basename(uri) || void 0;
}
function decodeComponent(value) {
  return try_(() => decodeURIComponent(value)).pipe(getOrElse(() => value));
}

export { linkReference, partsToContentChunks, promptContentToParts };
