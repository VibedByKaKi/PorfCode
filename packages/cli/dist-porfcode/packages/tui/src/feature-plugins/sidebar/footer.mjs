import { createComponent as createComponent2, createElement, setProp, insert, memo as memo2, effect, useTerminalDimensions, insertNode, createTextNode } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createMemo, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { FilePath } from '../../ui/file-path.mjs';
import { useWorkingDirectoryActions } from '../../ui/working-directory-actions.mjs';
import { usePromptMove } from '../../component/prompt/move.mjs';
import { hasConnectedProvider } from '../../util/connected-provider.mjs';

function SidebarOnboarding(props) {
  const dimensions = useTerminalDimensions();
  const [onboarding, updateOnboarding] = props.context.storage.store("getting-started", {
    initial: {
      dismissed: false
    }
  });
  const session = createMemo(() => props.context.data.session.get(props.sessionID));
  const showOnboarding = createMemo(() => {
    if (dimensions().height < 22) return false;
    const location = session()?.location ?? props.context.location;
    const integrations = props.context.data.location.integration.list(location);
    const providers = props.context.data.location.provider.list(location);
    const models = props.context.data.location.model.list(location);
    if (!integrations || !providers || !models) return false;
    return !onboarding.dismissed && !hasConnectedProvider({
      integrations,
      providers,
      models
    });
  });
  return createComponent2(Show, {
    get when() {
      return showOnboarding();
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("text"), _el$4 = createElement("box"), _el$5 = createElement("box"), _el$6 = createElement("text"), _el$7 = createElement("b"), _el$9 = createElement("text"), _el$1 = createElement("text"), _el$11 = createElement("text"), _el$13 = createElement("box"), _el$14 = createElement("text"), _el$16 = createElement("text");
      insertNode(_el$, _el$2);
      insertNode(_el$, _el$4);
      setProp(_el$, "id", "sidebar.footer.getting-started");
      setProp(_el$, "paddingTop", 1);
      setProp(_el$, "paddingBottom", 1);
      setProp(_el$, "paddingLeft", 2);
      setProp(_el$, "paddingRight", 2);
      setProp(_el$, "flexDirection", "row");
      setProp(_el$, "gap", 1);
      insertNode(_el$2, createTextNode(`⬖`));
      setProp(_el$2, "flexShrink", 0);
      insertNode(_el$4, _el$5);
      insertNode(_el$4, _el$1);
      insertNode(_el$4, _el$11);
      insertNode(_el$4, _el$13);
      setProp(_el$4, "flexGrow", 1);
      setProp(_el$4, "gap", 1);
      insertNode(_el$5, _el$6);
      insertNode(_el$5, _el$9);
      setProp(_el$5, "flexDirection", "row");
      setProp(_el$5, "justifyContent", "space-between");
      insertNode(_el$6, _el$7);
      insertNode(_el$7, createTextNode(`Getting started`));
      insertNode(_el$9, createTextNode(`✕`));
      setProp(_el$9, "id", "sidebar.footer.getting-started.dismiss");
      setProp(_el$9, "onMouseUp", () => {
        void updateOnboarding((draft) => {
          draft.dismissed = true;
        }).catch((error) => console.error("Failed to dismiss sidebar onboarding", error));
      });
      insertNode(_el$1, createTextNode(`OpenCode includes free models so you can start immediately.`));
      insertNode(_el$11, createTextNode(`Connect from 75+ providers to use other models, including Claude, GPT, Gemini etc`));
      insertNode(_el$13, _el$14);
      insertNode(_el$13, _el$16);
      setProp(_el$13, "id", "sidebar.footer.getting-started.connect");
      setProp(_el$13, "flexDirection", "row");
      setProp(_el$13, "gap", 1);
      setProp(_el$13, "justifyContent", "space-between");
      setProp(_el$13, "onMouseUp", () => props.context.keymap.dispatch("provider.connect"));
      insertNode(_el$14, createTextNode(`Connect provider`));
      insertNode(_el$16, createTextNode(`/connect`));
      effect((_p$) => {
        var _v$ = props.context.theme.background.raised.high, _v$2 = props.context.theme.text.base, _v$3 = props.context.theme.text.base, _v$4 = props.context.theme.text.muted, _v$5 = props.context.theme.text.muted, _v$6 = props.context.theme.text.muted, _v$7 = props.context.theme.text.base, _v$8 = props.context.theme.text.muted;
        _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "fg", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$6, "fg", _v$3, _p$.a));
        _v$4 !== _p$.o && (_p$.o = setProp(_el$9, "fg", _v$4, _p$.o));
        _v$5 !== _p$.i && (_p$.i = setProp(_el$1, "fg", _v$5, _p$.i));
        _v$6 !== _p$.n && (_p$.n = setProp(_el$11, "fg", _v$6, _p$.n));
        _v$7 !== _p$.s && (_p$.s = setProp(_el$14, "fg", _v$7, _p$.s));
        _v$8 !== _p$.h && (_p$.h = setProp(_el$16, "fg", _v$8, _p$.h));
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
function SidebarFooter(props) {
  const session = createMemo(() => props.context.data.session.get(props.sessionID));
  const move = usePromptMove({
    projectID: () => session()?.projectID,
    sessionID: () => props.sessionID
  });
  const actions = useWorkingDirectoryActions({
    directory: () => props.context.location?.directory,
    onMove: () => void move.open()
  });
  const directory = createMemo(() => {
    if (!props.context.location) return void 0;
    const value = props.context.ui.format.path(props.context.location.directory);
    const branch = props.context.data.location.vcs.info(props.context.location)?.branch.current;
    return branch ? `${value}:${branch}` : value;
  });
  return (() => {
    var _el$18 = createElement("box");
    setProp(_el$18, "gap", 1);
    insert(_el$18, createComponent2(SidebarOnboarding, {
      get context() {
        return props.context;
      },
      get sessionID() {
        return props.sessionID;
      }
    }), null);
    insert(_el$18, createComponent2(Show, {
      get when() {
        return directory();
      },
      children: (value) => (() => {
        var _el$19 = createElement("box");
        setProp(_el$19, "id", "sidebar.footer.location");
        insert(_el$19, createComponent2(FilePath, {
          get value() {
            return value();
          },
          maxWidth: 38,
          get fg() {
            return memo2(() => !!actions.hovered())() ? props.context.theme.text.base : props.context.theme.text.muted;
          }
        }));
        effect((_p$) => {
          var _v$9 = actions.onMouseOver, _v$0 = actions.onMouseOut, _v$1 = actions.onMouseUp;
          _v$9 !== _p$.e && (_p$.e = setProp(_el$19, "onMouseOver", _v$9, _p$.e));
          _v$0 !== _p$.t && (_p$.t = setProp(_el$19, "onMouseOut", _v$0, _p$.t));
          _v$1 !== _p$.a && (_p$.a = setProp(_el$19, "onMouseUp", _v$1, _p$.a));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0
        });
        return _el$19;
      })()
    }), null);
    return _el$18;
  })();
}
const SidebarFooter$1 = define({
  id: "opencode.sidebar.footer",
  setup(context) {
    context.ui.slot({
      append: "sidebar.footer",
      render: (props) => createComponent2(SidebarFooter, {
        context,
        get sessionID() {
          return props.sessionID;
        }
      })
    });
  }
});

export { SidebarOnboarding, SidebarFooter$1 as default };
