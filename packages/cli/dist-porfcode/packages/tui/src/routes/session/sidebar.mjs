import { createComponent as createComponent2, createElement, insertNode, setProp, insert, effect } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { useData } from '../../context/data.mjs';
import { createMemo, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTheme } from '../../context/theme.mjs';
import { useConfig } from '../../config/index.mjs';
import { Slot } from '../../plugin/render.mjs';
import { withTimestampedFallback } from '../../../../util/src/session-title-fallback.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import '../../component/title-shimmer.mjs';
import { getScrollAcceleration } from '../../util/scroll.mjs';
import { SESSION_SIDEBAR_WIDTH } from '../../ui/layout.mjs';
import { TextAttributes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function Sidebar(props) {
  const data = useData();
  const theme = useTheme();
  const config = useConfig().data;
  const session = createMemo(() => data.session.get(props.sessionID));
  const scrollAcceleration = createMemo(() => getScrollAcceleration(config));
  return createComponent2(Show, {
    get when() {
      return session();
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("title_shimmer"), _el$4 = createElement("scrollbox"), _el$5 = createElement("box"), _el$6 = createElement("box");
      insertNode(_el$, _el$2);
      insertNode(_el$, _el$4);
      insertNode(_el$, _el$6);
      setProp(_el$, "width", SESSION_SIDEBAR_WIDTH);
      setProp(_el$, "height", "100%");
      setProp(_el$, "paddingTop", 1);
      setProp(_el$, "paddingBottom", 1);
      setProp(_el$, "paddingLeft", 2);
      setProp(_el$, "paddingRight", 2);
      setProp(_el$, "position", "relative");
      insertNode(_el$2, _el$3);
      setProp(_el$2, "flexShrink", 0);
      setProp(_el$2, "paddingRight", 2);
      setProp(_el$2, "paddingBottom", 1);
      insert(_el$3, () => withTimestampedFallback(session()));
      insertNode(_el$4, _el$5);
      setProp(_el$4, "flexGrow", 1);
      setProp(_el$4, "minHeight", 0);
      setProp(_el$4, "horizontalScrollbarOptions", {
        visible: false
      });
      setProp(_el$5, "flexShrink", 0);
      setProp(_el$5, "gap", 1);
      setProp(_el$5, "paddingRight", 1);
      insert(_el$5, createComponent2(Slot, {
        path: "sidebar.content",
        get input() {
          return {
            sessionID: props.sessionID
          };
        }
      }));
      setProp(_el$6, "flexShrink", 0);
      setProp(_el$6, "gap", 1);
      setProp(_el$6, "paddingTop", 1);
      insert(_el$6, createComponent2(Slot, {
        path: "sidebar.footer",
        get input() {
          return {
            sessionID: props.sessionID
          };
        }
      }));
      effect((_p$) => {
        var _v$ = theme.background.raised.base, _v$2 = theme.text.base, _v$3 = {
          pending: data.session.title.pending(props.sessionID),
          title: withTimestampedFallback(session())
        }, _v$4 = config.animations ?? true, _v$5 = theme.background.raised.base, _v$6 = data.session.title.pending(props.sessionID) && config.animations === false ? TextAttributes2.DIM : TextAttributes2.BOLD, _v$7 = scrollAcceleration(), _v$8 = {
          // Use the content's reserved right padding instead of changing its width when the bar toggles.
          position: "absolute",
          right: 0,
          top: 0,
          width: 1,
          height: "100%",
          trackOptions: {
            backgroundColor: theme.background.raised.base,
            foregroundColor: theme.scrollbar.base
          }
        };
        _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "fg", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$3, "rename", _v$3, _p$.a));
        _v$4 !== _p$.o && (_p$.o = setProp(_el$3, "enabled", _v$4, _p$.o));
        _v$5 !== _p$.i && (_p$.i = setProp(_el$3, "backdrop", _v$5, _p$.i));
        _v$6 !== _p$.n && (_p$.n = setProp(_el$3, "attributes", _v$6, _p$.n));
        _v$7 !== _p$.s && (_p$.s = setProp(_el$4, "scrollAcceleration", _v$7, _p$.s));
        _v$8 !== _p$.h && (_p$.h = setProp(_el$4, "verticalScrollbarOptions", _v$8, _p$.h));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0,
        o: void 0,
        i: void 0,
        n: void 0,
        s: void 0,
        h: void 0
      });
      return _el$;
    }
  });
}

export { Sidebar };
