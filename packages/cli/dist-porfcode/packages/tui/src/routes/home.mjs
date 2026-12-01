import { useTerminalDimensions, createElement, insertNode, setProp, insert, createComponent as createComponent2, effect, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Prompt } from '../component/prompt/index.mjs';
import { createSignal, createMemo, createEffect, onMount, Show, untrack } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { Logo } from '../component/logo.mjs';
import { useArgs } from '../context/args.mjs';
import { useRouteData } from '../context/route.mjs';
import { usePromptRef } from '../context/prompt.mjs';
import { useLocal } from '../context/local.mjs';
import { useEditorContext } from '../context/editor.mjs';
import { useData } from '../context/data.mjs';
import { useLocation } from '../context/location.mjs';
import { FormPrompt } from './session/form.mjs';
import { Slot } from '../plugin/render.mjs';
import { useTheme } from '../context/theme.mjs';
import { useUpdateNotification } from '../context/update-notification.mjs';
import { useExit } from '../context/exit.mjs';
import { FadeInText } from '../component/fade-in-text.mjs';

const placeholder = {
  normal: ["Fix a TODO in the codebase", "What is the tech stack of this project?", "Fix broken tests"],
  shell: ["ls -la", "git status", "pwd"]
};
function Home() {
  const route = useRouteData();
  const promptRef = usePromptRef();
  const [ref, setRef] = createSignal();
  const [startup, setStartup] = createSignal();
  const args = useArgs();
  const local = useLocal();
  const editor = useEditorContext();
  const data = useData();
  const location = useLocation();
  const dimensions = useTerminalDimensions();
  const [logoWidth, setLogoWidth] = createSignal(0);
  const currentLocation = () => route.location ?? data.location.default();
  const forms = createMemo(() => data.session.form.list("global", currentLocation()) ?? []);
  let sent = false;
  createEffect(() => {
    const target = {
      ...currentLocation()
    };
    untrack(() => location.set(target));
  });
  onMount(() => {
    editor.clearSelection();
  });
  const bind = (r) => {
    setRef(r);
    promptRef.set(r);
    if (!r || route.prompt) return;
    const text = args.takePrompt();
    if (!text) return;
    r.set({
      text,
      files: [],
      agents: [],
      pasted: []
    });
    setStartup(text);
  };
  createEffect(() => {
    const composer = ref();
    const prompt = route.prompt;
    if (!composer || prompt?.text === void 0) return;
    untrack(() => composer.set(prompt));
  });
  createEffect(() => {
    const r = ref();
    const text = startup();
    if (sent) return;
    if (!r || !text) return;
    if (!local.model.ready || !local.model.catalogReady) return;
    if (!local.agent.current() || !local.model.current()) return;
    if (r.current.text !== text) return;
    sent = true;
    r.submit();
  });
  return [(() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("box"), _el$5 = createElement("box"), _el$6 = createElement("box"), _el$7 = createElement("box");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$3);
    insertNode(_el$, _el$4);
    insertNode(_el$, _el$5);
    insertNode(_el$, _el$6);
    insertNode(_el$, _el$7);
    setProp(_el$, "flexGrow", 1);
    setProp(_el$, "alignItems", "center");
    setProp(_el$2, "flexGrow", 1);
    setProp(_el$2, "minHeight", 0);
    setProp(_el$3, "height", 3);
    setProp(_el$3, "minHeight", 0);
    setProp(_el$3, "flexShrink", 1);
    setProp(_el$4, "flexShrink", 0);
    setProp(_el$4, "onSizeChange", function() {
      setLogoWidth(this.width);
    });
    insert(_el$4, createComponent2(Logo, {}));
    setProp(_el$5, "height", 1);
    setProp(_el$5, "flexShrink", 0);
    insert(_el$, createComponent2(UpdateNotification, {
      get width() {
        return logoWidth();
      }
    }), _el$6);
    setProp(_el$6, "width", "100%");
    setProp(_el$6, "maxWidth", 75);
    setProp(_el$6, "zIndex", 1e3);
    setProp(_el$6, "paddingTop", 1);
    setProp(_el$6, "flexShrink", 0);
    setProp(_el$6, "position", "relative");
    insert(_el$6, createComponent2(Prompt, {
      ref: bind,
      placeholders: placeholder,
      get disabled() {
        return forms().length > 0;
      }
    }));
    setProp(_el$7, "flexGrow", 1);
    setProp(_el$7, "minHeight", 0);
    effect((_p$) => {
      var _v$ = dimensions().width < 44 ? 1 : 2, _v$2 = dimensions().width < 44 ? 1 : 2;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "paddingLeft", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "paddingRight", _v$2, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$;
  })(), (() => {
    var _el$8 = createElement("box");
    setProp(_el$8, "width", "100%");
    setProp(_el$8, "flexShrink", 0);
    insert(_el$8, createComponent2(Slot, {
      path: "home.footer"
    }));
    return _el$8;
  })(), createComponent2(Show, {
    get when() {
      return forms()[0]?.id;
    },
    keyed: true,
    children: (_) => {
      const form = forms()[0];
      return form ? (() => {
        var _el$9 = createElement("box"), _el$0 = createElement("box");
        insertNode(_el$9, _el$0);
        setProp(_el$9, "position", "absolute");
        setProp(_el$9, "zIndex", 2e3);
        setProp(_el$9, "left", 0);
        setProp(_el$9, "right", 0);
        setProp(_el$9, "bottom", 1);
        setProp(_el$9, "paddingLeft", 2);
        setProp(_el$9, "paddingRight", 2);
        setProp(_el$0, "width", "100%");
        insert(_el$0, createComponent2(FormPrompt, {
          form
        }));
        return _el$9;
      })() : null;
    }
  })];
}
function UpdateNotification(props) {
  const update = useUpdateNotification();
  const exit = useExit();
  const theme = useTheme();
  const [hovered, setHovered] = createSignal(false);
  const backdrop = () => hovered() ? theme.background.action.primary.hovered : theme.background.base;
  createEffect(() => {
    update.notification();
    setHovered(false);
  });
  return createComponent2(Show, {
    get when() {
      return update.notification();
    },
    keyed: true,
    children: (state) => {
      const remote = state.source === "server" && state.remote;
      return createComponent2(Show, {
        get when() {
          return !remote || state.type === "available";
        },
        get children() {
          var _el$1 = createElement("box");
          setProp(_el$1, "flexShrink", 0);
          setProp(_el$1, "flexDirection", "row");
          setProp(_el$1, "justifyContent", "center");
          setProp(_el$1, "maxWidth", "100%");
          setProp(_el$1, "gap", 1);
          setProp(_el$1, "onMouseOver", () => setHovered(true));
          setProp(_el$1, "onMouseOut", () => setHovered(false));
          setProp(_el$1, "onMouseUp", () => {
            if (remote) return update.dismiss();
            if (state.type === "installed") return exit();
            update.open?.("notification");
          });
          insert(_el$1, createComponent2(FadeInText, {
            get fg() {
              return theme.text.muted;
            },
            get backdrop() {
              return backdrop();
            },
            get children() {
              return [createComponent2(Show, {
                when: !remote,
                get children() {
                  var _el$10 = createElement("span");
                  insert(_el$10, () => state.type === "installed" ? "/exit" : "/update");
                  effect((_$p) => setProp(_el$10, "style", {
                    fg: theme.text.action.primary.selected
                  }, _$p));
                  return _el$10;
                }
              }), memo2(() => remote ? "remote server update available" : state.type === "installed" ? ` restart to use v${state.version}` : ` to install v${state.version}`)];
            }
          }));
          effect((_p$) => {
            var _v$3 = props.width, _v$4 = hovered() ? theme.background.action.primary.hovered : void 0;
            _v$3 !== _p$.e && (_p$.e = setProp(_el$1, "width", _v$3, _p$.e));
            _v$4 !== _p$.t && (_p$.t = setProp(_el$1, "backgroundColor", _v$4, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$1;
        }
      });
    }
  });
}

export { Home };
