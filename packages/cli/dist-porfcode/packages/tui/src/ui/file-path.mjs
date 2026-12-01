import { createElement, insertNode, setProp, insert, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { stringWidth } from '../util/string-width.node.mjs';

const graphemeSegmenter = new Intl.Segmenter(void 0, {
  granularity: "grapheme"
});
function FilePath(props) {
  const display = createMemo(() => {
    const value = truncateFilePath(props.value, props.maxWidth);
    const index = Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\"));
    return {
      parent: value.slice(0, index + 1),
      basename: value.slice(index + 1)
    };
  });
  return (() => {
    var _el$ = createElement("text"), _el$2 = createElement("span"), _el$3 = createElement("span");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$3);
    setProp(_el$, "wrapMode", "none");
    setProp(_el$, "truncate", true);
    insert(_el$2, () => display().parent);
    insert(_el$3, () => display().basename);
    effect((_p$) => {
      var _v$ = props.fg, _v$2 = {
        fg: props.fg
      }, _v$3 = {
        fg: props.basenameFg ?? props.fg
      };
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "style", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$3, "style", _v$3, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$;
  })();
}
function truncateFilePath(value, maxWidth) {
  if (maxWidth <= 0) return "";
  if (stringWidth(value) <= maxWidth) return value;
  const drive = value.match(/^([A-Za-z]:)([\\/])/);
  const unc = value.match(/^(\\\\|\/\/)([^\\/]+)[\\/]([^\\/]+)(?:[\\/]|$)/);
  const windows = drive !== null || unc !== null || !value.includes("/") && value.includes("\\");
  const separator = drive?.[2] ?? (unc?.[1] === "//" ? "/" : windows ? "\\" : "/");
  const root = drive ? drive[1] + separator : unc ? unc[1] + unc[2] + separator + unc[3] + separator : value.startsWith("/") ? "/" : "";
  const source = value.slice(drive?.[0].length ?? unc?.[0].length ?? root.length);
  const segments = source.split(windows ? /[\\/]/ : separator).filter(Boolean);
  const basename = segments.at(-1) ?? value;
  if (segments.length < 2) {
    const rootWidth = stringWidth(root);
    if (rootWidth >= maxWidth) return takeStart(root, maxWidth);
    return root + truncateBasename(basename, maxWidth - rootWidth);
  }
  const prefix = `${root}…${separator}`;
  const basenameWidth = maxWidth - stringWidth(prefix);
  if (basenameWidth <= 0) return takeStart(prefix, maxWidth);
  const compact = truncateBasename(basename, basenameWidth);
  if (compact !== basename) return prefix + compact;
  const selected = [basename];
  const separatorWidth = stringWidth(separator);
  let width = stringWidth(prefix + basename);
  for (let index = segments.length - 2; index >= 0; index--) {
    const segment = segments[index];
    const next = stringWidth(segment) + separatorWidth;
    if (width + next > maxWidth) {
      const available = maxWidth - width - separatorWidth;
      if (available > 1) selected.unshift(takeStart(segment, available - 1) + "…");
      break;
    }
    selected.unshift(segment);
    width += next;
  }
  return prefix + selected.join(separator);
}
function truncateBasename(value, maxWidth) {
  if (stringWidth(value) <= maxWidth) return value;
  if (maxWidth <= 1) return takeStart("…", maxWidth);
  const dot = value.lastIndexOf(".");
  const extension = dot > 0 ? value.slice(dot) : "";
  const extensionWidth = stringWidth(extension);
  if (extensionWidth >= maxWidth) return "…" + takeEnd(extension, maxWidth - 1);
  const stem = extension ? value.slice(0, dot) : value;
  return takeStart(stem, maxWidth - extensionWidth - 1) + "…" + extension;
}
function takeStart(value, maxWidth) {
  return take(value, maxWidth, false);
}
function takeEnd(value, maxWidth) {
  return take(value, maxWidth, true);
}
function take(value, maxWidth, reverse) {
  const segments = Array.from(graphemeSegmenter.segment(value), (item) => item.segment);
  if (reverse) segments.reverse();
  const selected = [];
  let width = 0;
  for (const segment of segments) {
    const next = stringWidth(segment);
    if (width + next > maxWidth) break;
    selected.push(segment);
    width += next;
  }
  if (reverse) selected.reverse();
  return selected.join("");
}

export { FilePath, truncateFilePath };
