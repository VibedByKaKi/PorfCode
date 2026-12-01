import { TextTableRenderable } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { RGBA2, isStyledText2, stringToStyledText2, StyledText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { Renderable2, BoxRenderable2, CodeRenderable2, TextRenderable2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const prefixes = {
  8594: "->",
  8592: "<-",
  10033: "*",
  9881: "*",
  10006: "!",
  10007: "!",
  9672: "*",
  9673: "*",
  10227: "*"
};
const markdown = {
  ...prefixes,
  160: " ",
  183: "-",
  8208: "-",
  8209: "-",
  8210: "-",
  8211: "-",
  8212: "--",
  8216: "'",
  8217: "'",
  8220: '"',
  8221: '"',
  8226: "*",
  8230: "...",
  8593: "up",
  8595: "down",
  9744: "[ ]",
  9745: "[x]"
};
const asciiBorder = {
  topLeft: "+",
  topRight: "+",
  bottomLeft: "+",
  bottomRight: "+",
  horizontal: "-",
  vertical: "|",
  topT: "+",
  bottomT: "+",
  leftT: "+",
  rightT: "+",
  cross: "+"
};
const hooked = /* @__PURE__ */ new WeakSet();
const monoMarkdownTableOptions = {
  style: "columns",
  widthMode: "content",
  borders: false
};
function monoMarkdownRenderable(renderable) {
  renderable.inlineHook = (spans) => spans.map((span) => ({ ...span, text: monoText(span.text) }));
  monoRenderable(renderable);
}
function monoRenderable(renderable) {
  if (hooked.has(renderable)) return;
  hooked.add(renderable);
  const add = renderable.add.bind(renderable);
  renderable.add = (child, index) => {
    if (child instanceof Renderable2) monoRenderable(child);
    return add(child, index);
  };
  if (renderable instanceof BoxRenderable2) renderable.customBorderChars = asciiBorder;
  if (renderable instanceof CodeRenderable2) monoCode(renderable);
  if (renderable instanceof TextRenderable2) monoTextContent(renderable);
  if (renderable instanceof TextTableRenderable) monoTable(renderable);
  renderable.getChildren().forEach(monoRenderable);
}
function monoCode(renderable) {
  const onChunks = renderable.onChunks;
  renderable.onChunks = async (chunks, context) => monoChunks(await onChunks?.(chunks, context) ?? chunks);
  renderable.treeSitterClient = monoTreeSitter(renderable.treeSitterClient);
  const updateStreamingPreview = renderable.updateStreamingPreview.bind(renderable);
  renderable.updateStreamingPreview = (content2, initialStyledText) => {
    updateStreamingPreview(content2, monoStyledText(initialStyledText));
  };
  const initialDescriptor = Object.getOwnPropertyDescriptor(CodeRenderable2.prototype, "initialStyledText");
  const contentDescriptor = Object.getOwnPropertyDescriptor(CodeRenderable2.prototype, "content");
  if (!initialDescriptor?.set || !contentDescriptor?.get || !contentDescriptor.set) return;
  const initialSetter = initialDescriptor.set.bind(renderable);
  const contentGetter = contentDescriptor.get.bind(renderable);
  const contentSetter = contentDescriptor.set.bind(renderable);
  const initial = Reflect.get(renderable, "_initialStyledText");
  Object.defineProperty(renderable, "initialStyledText", {
    configurable: true,
    set(value) {
      initialSetter(value ? monoStyledText(value) : value);
    }
  });
  Object.defineProperty(renderable, "content", {
    configurable: true,
    get: contentGetter,
    set(value) {
      if (renderable.filetype !== "markdown" || !isStyledText2(Reflect.get(renderable, "_initialStyledText"))) {
        renderable.drawUnstyledText = true;
        renderable.initialStyledText = stringToStyledText2(value);
      }
      contentSetter(renderable.filetype === "markdown" ? value : monoText(value));
    }
  });
  if (isStyledText2(initial)) {
    renderable.initialStyledText = initial;
  } else {
    renderable.drawUnstyledText = true;
    renderable.initialStyledText = stringToStyledText2(renderable.content);
  }
  if (!renderable.drawUnstyledText) return;
  const content = renderable.content;
  renderable.content = "";
  renderable.content = content;
}
function monoTreeSitter(client) {
  return new Proxy(client, {
    get(target, property) {
      if (property !== "highlightOnce") return Reflect.get(target, property, target);
      return (...args) => target.highlightOnce(...args).catch(() => ({ highlights: [] }));
    }
  });
}
function monoTextContent(renderable) {
  let proto = Object.getPrototypeOf(renderable);
  let descriptor;
  while (proto && !(descriptor = Object.getOwnPropertyDescriptor(proto, "content")))
    proto = Object.getPrototypeOf(proto);
  if (!descriptor?.get || !descriptor.set) return;
  const content = renderable.content;
  Object.defineProperty(renderable, "content", {
    configurable: true,
    get: () => descriptor.get.call(renderable),
    set: (value) => descriptor.set.call(renderable, typeof value === "string" ? monoText(value) : monoStyledText(value))
  });
  renderable.content = content;
}
function monoTable(renderable) {
  const descriptor = Object.getOwnPropertyDescriptor(TextTableRenderable.prototype, "content");
  if (!descriptor?.get || !descriptor.set) return;
  const cells = /* @__PURE__ */ new WeakMap();
  const content = renderable.content;
  Object.defineProperty(renderable, "content", {
    configurable: true,
    get: () => descriptor.get.call(renderable),
    set: (value) => {
      descriptor.set.call(
        renderable,
        value.map(
          (row) => row.map((cell) => {
            if (!cell) return cell;
            const cached = cells.get(cell);
            if (cached) return cached;
            const next = monoChunks(cell);
            cells.set(cell, next);
            return next;
          })
        )
      );
    }
  });
  renderable.content = content;
}
function monoStyledText(value) {
  return new StyledText2(monoChunks(value.chunks));
}
function monoChunks(value) {
  return value.map((chunk) => ({ ...chunk, text: monoText(chunk.text) }));
}
function monoText(value) {
  return value.replace(/[^\t\n\x20-\x7e]/gu, (char) => markdown[char.codePointAt(0)] ?? "?");
}
function monoSnapshot(event) {
  event.snapshot.withBuffers((buffers) => {
    const chars = buffers.char;
    for (let index = 0; index < chars.length; index += 1) {
      const point = chars[index];
      if (point <= 127) continue;
      const offset = index * 4;
      event.snapshot.setCell(
        index % event.snapshot.width,
        Math.floor(index / event.snapshot.width),
        monoCell(point),
        RGBA2.fromArray(buffers.fg.subarray(offset, offset + 4)),
        RGBA2.fromArray(buffers.bg.subarray(offset, offset + 4)),
        buffers.attributes[index]
      );
    }
  });
}
function monoCell(point) {
  const kind = point >>> 30;
  if (kind === 2) return "?";
  if (kind === 3) return " ";
  if (point === 9472) return "-";
  if (point === 9474) return "|";
  return markdown[point]?.[0] ?? "?";
}
function monoPrefix(value, mono) {
  if (!mono) return value;
  const point = value.codePointAt(0);
  if (point === void 0) return value;
  const prefix = prefixes[point];
  if (!prefix) return value;
  return prefix + value.slice(point > 65535 ? 2 : 1);
}
function monoToolText(value, mono) {
  const result = monoPrefix(value, mono);
  if (!mono) return result;
  const separator = ` ${String.fromCodePoint(183)} `;
  const index = result.lastIndexOf(separator);
  if (index === -1) return result;
  const head = result.slice(0, index);
  if (!head.includes(" completed") && head !== "patch" && !/^\d+ questions$/.test(head)) return result;
  return result.slice(0, index) + " - " + result.slice(index + separator.length);
}
function monoShortcut(value, mono) {
  if (!mono) return value;
  return value.replaceAll(String.fromCodePoint(8594), "right").replaceAll(String.fromCodePoint(8592), "left").replaceAll(String.fromCodePoint(8593), "up").replaceAll(String.fromCodePoint(8595), "down");
}
function monoTruncate(value, width, mono) {
  if (value.length <= width) return value;
  return value.slice(0, width - 3) + "...";
}

export { monoMarkdownRenderable, monoMarkdownTableOptions, monoPrefix, monoShortcut, monoSnapshot, monoToolText, monoTruncate };
