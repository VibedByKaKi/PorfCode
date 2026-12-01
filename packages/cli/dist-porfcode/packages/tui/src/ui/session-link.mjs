import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useRenderer } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createEffect, untrack } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { parseSessionMention, sessionMentions } from '../../../util/src/session-mention.mjs';
import { displayLabel } from '../../../util/src/session-title-fallback.mjs';
import { useData } from '../context/data.mjs';
import { useRoute } from '../context/route.mjs';
import { useDialog } from './dialog.mjs';
import { plainClick } from './link.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function useSessionLinks() {
  const data = useData();
  const route = useRoute();
  const dialog = useDialog();
  const renderer = useRenderer();
  const labelOf = (sessionID) => {
    if (route.data.type === "session" && route.data.sessionID === sessionID) return;
    const session = data.session.get(sessionID);
    if (!session && !data.session.missing(sessionID))
      untrack(() => void data.session.sync(sessionID).catch(() => void 0));
    return session && session.time.archived === void 0 ? displayLabel(session) : void 0;
  };
  const used = /* @__PURE__ */ new Map();
  const [version, setVersion] = createSignal(0);
  let markdown;
  const linkSpans = (spans, context) => {
    if (context.tableCell) return spans;
    const style = context.syntaxStyle.mergeStyles("markup.link.url");
    return spans.flatMap((span) => {
      if (span.link || span.code && !parseSessionMention(span.text.replace(/^`+\s?|\s?`+$/g, ""))) return [span];
      const mentions = sessionMentions(span.text);
      if (mentions.length === 0) return [span];
      const cuts = [0, ...mentions.flatMap((mention) => [mention.start, mention.end]), span.text.length];
      return cuts.slice(1).flatMap((end, index) => {
        const text = span.text.slice(cuts[index], end);
        const mention = index % 2 ? mentions[(index - 1) / 2] : void 0;
        const label = mention && labelOf(mention.id);
        if (mention && (!used.has(mention.id) || used.get(mention.id) !== label)) {
          used.set(mention.id, label);
          setVersion((value) => value + 1);
        }
        if (!mention || label === void 0) return text ? [{ ...span, text }] : [];
        return [
          {
            ...span,
            // Raw markdown mode shows the source.
            text: context.conceal ? `@${label}` : text,
            fg: style.fg ?? span.fg,
            attributes: style.attributes | TextAttributes2.UNDERLINE,
            target: mention.id
          }
        ];
      });
    });
  };
  createEffect(() => {
    version();
    const changed = [...used].flatMap(([sessionID, label]) => labelOf(sessionID) === label ? [] : [sessionID]);
    if (!markdown || changed.length === 0) return;
    changed.forEach((sessionID) => used.set(sessionID, labelOf(sessionID)));
    untrack(() => markdown.rerunInlineHook((source) => changed.some((sessionID) => source.includes(sessionID))));
  });
  return (renderable) => {
    markdown = renderable;
    renderable.inlineHook = linkSpans;
    renderable.inlineHookFilter = ["ses_"];
    renderable.onMouseUp = (event) => {
      if (!plainClick(renderer, event)) return;
      const sessionID = renderable.targetAt(event.x, event.y);
      if (!sessionID) return;
      event.stopPropagation();
      if (dialog.stack.length > 0) dialog.clear();
      route.navigate({ type: "session", sessionID });
    };
  };
}

export { useSessionLinks };
