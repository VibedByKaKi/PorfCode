import { useTerminalDimensions, createElement, insertNode, insert, createComponent as createComponent2, setProp, effect, createTextNode, memo as memo2, use } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { openUrl } from '../../../util/src/open.mjs';
import { createSignal, createEffect, Show, For, createMemo, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig, useNewDesigns } from '../config/index.mjs';
import { useClient } from '../context/client.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { useData } from '../context/data.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useLocal } from '../context/local.mjs';
import { useLocation } from '../context/location.mjs';
import { useTheme } from '../context/theme.mjs';
import { tint } from '../theme/color.mjs';
import { useDialog, DialogLayout, DialogFooter, DialogHeader } from '../ui/dialog.mjs';
import { Link } from '../ui/link.mjs';
import { useToast } from '../ui/toast.mjs';
import { errorMessage } from '../util/error.mjs';
import { credentialConnections } from './dialog-integration.mjs';
import { DialogModel } from './dialog-model.mjs';
import './go-upsell-art.mjs';
import { TextAttributes2, RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const GO_URL = "https://opencode.ai/go";
const ACTIONS = ["don't show again", "dismiss", "subscribe"];
const OAUTH_CODE = /[A-Z0-9]{4}-[A-Z0-9]{4,5}/;
let inflightConnect = Promise.resolve();
function trackConnect(task) {
  const next = task.catch(() => void 0);
  inflightConnect = inflightConnect.then(() => next);
}
function DialogGoUpsell(props) {
  const dialog = useDialog();
  const dimensions = useTerminalDimensions();
  const theme = useTheme().surface("dialog");
  const config = useConfig().data;
  const narrow = () => dimensions().width < 52;
  const short = () => dimensions().height < 22;
  const compact = () => short() || dimensions().height < (narrow() ? 26 : 22);
  const animate = () => (config.animations ?? true) && !compact();
  const [selected, setSelected] = createSignal("subscribe");
  const [anchor, setAnchor] = createSignal();
  const textBg = () => {
    const [r, g, b] = theme.background.base.toInts();
    return RGBA2.fromInts(r, g, b, 186);
  };
  const primary = () => theme.background.action.primary.focused;
  createEffect(() => {
    if (!short()) return;
    dialog.setCentered(true);
    onCleanup(() => {
      if (dialog.stack.length > 0) dialog.setCentered(false);
    });
  });
  const run = (action) => {
    if (action === "subscribe") {
      openUrl(GO_URL).catch(() => {
      });
      dialog.replace(() => createComponent2(DialogGoUpsellConnect, {
        get canContinue() {
          return props.canContinue;
        },
        get onSubscribed() {
          return props.onSubscribe;
        }
      }));
      return;
    }
    if (action === "don't show again") props.onDontShowAgain();
    dialog.clear();
  };
  const step = (by) => setSelected((value) => ACTIONS[(ACTIONS.indexOf(value) + by + ACTIONS.length) % ACTIONS.length]);
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "return",
      title: "Confirm Go option",
      group: "Dialog",
      run: () => run(selected())
    }, {
      bind: "left",
      title: "Previous Go option",
      group: "Dialog",
      run: () => step(-1)
    }, {
      bind: "up",
      title: "Previous Go option",
      group: "Dialog",
      run: () => step(-1)
    }, {
      bind: "shift+tab",
      title: "Previous Go option",
      group: "Dialog",
      run: () => step(-1)
    }, {
      bind: "right",
      title: "Next Go option",
      group: "Dialog",
      run: () => step(1)
    }, {
      bind: "down",
      title: "Next Go option",
      group: "Dialog",
      run: () => step(1)
    }, {
      bind: "tab",
      title: "Next Go option",
      group: "Dialog",
      run: () => step(1)
    }]
  }));
  const button = (action) => (() => {
    var _el$ = createElement("box"), _el$2 = createElement("text");
    insertNode(_el$, _el$2);
    setProp(_el$, "paddingLeft", 2);
    setProp(_el$, "paddingRight", 2);
    setProp(_el$, "onMouseOver", () => setSelected(action));
    setProp(_el$, "onMouseUp", () => run(action));
    insert(_el$2, action);
    effect((_p$) => {
      var _v$ = selected() === action ? primary() : RGBA2.fromInts(0, 0, 0, 0), _v$2 = selected() === action ? theme.text.action.primary.focused : action === "subscribe" ? theme.text.base : theme.text.muted, _v$3 = selected() === action ? void 0 : textBg(), _v$4 = selected() === action ? TextAttributes2.BOLD : void 0;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "fg", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "bg", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$2, "attributes", _v$4, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$;
  })();
  const inset = () => narrow() ? 2 : 3;
  const bodyMaxHeight = () => {
    const topInset = short() ? 1 : Math.floor(dimensions().height / 4) + 1;
    const footerRows = narrow() ? ACTIONS.length : 1;
    const gaps = short() ? 1 : 4;
    return Math.max(2, dimensions().height - topInset - footerRows - gaps);
  };
  return (() => {
    var _el$3 = createElement("box"), _el$6 = createElement("box"), _el$7 = createElement("box"), _el$8 = createElement("text"), _el$0 = createElement("text");
    insertNode(_el$3, _el$6);
    insert(_el$3, createComponent2(Show, {
      get when() {
        return !compact();
      },
      get children() {
        var _el$4 = createElement("box"), _el$5 = createElement("go_upsell_art");
        insertNode(_el$4, _el$5);
        setProp(_el$4, "position", "absolute");
        setProp(_el$4, "top", -1);
        setProp(_el$4, "left", 0);
        setProp(_el$4, "right", 0);
        setProp(_el$4, "bottom", 0);
        setProp(_el$4, "zIndex", 0);
        setProp(_el$5, "width", "100%");
        setProp(_el$5, "height", "100%");
        effect((_p$) => {
          var _v$5 = animate(), _v$6 = theme.background.base, _v$7 = primary(), _v$8 = tint(theme.background.base, theme.text.base, 0.62), _v$9 = anchor();
          _v$5 !== _p$.e && (_p$.e = setProp(_el$5, "animate", _v$5, _p$.e));
          _v$6 !== _p$.t && (_p$.t = setProp(_el$5, "background", _v$6, _p$.t));
          _v$7 !== _p$.a && (_p$.a = setProp(_el$5, "primary", _v$7, _p$.a));
          _v$8 !== _p$.o && (_p$.o = setProp(_el$5, "logoBase", _v$8, _p$.o));
          _v$9 !== _p$.i && (_p$.i = setProp(_el$5, "logoAnchor", _v$9, _p$.i));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0,
          i: void 0
        });
        return _el$4;
      }
    }), _el$6);
    insertNode(_el$6, _el$7);
    setProp(_el$6, "zIndex", 1);
    insertNode(_el$7, _el$8);
    insertNode(_el$7, _el$0);
    setProp(_el$7, "flexDirection", "row");
    setProp(_el$7, "justifyContent", "space-between");
    setProp(_el$7, "flexShrink", 0);
    insertNode(_el$8, createTextNode(`Free limit reached`));
    insertNode(_el$0, createTextNode(`esc`));
    setProp(_el$0, "onMouseUp", () => dialog.clear());
    insert(_el$6, createComponent2(Show, {
      get when() {
        return !compact();
      },
      get fallback() {
        return (() => {
          var _el$18 = createElement("scrollbox"), _el$19 = createElement("text"), _el$20 = createTextNode(`You've used today's free messages.`), _el$21 = createElement("text");
          insertNode(_el$18, _el$19);
          insertNode(_el$18, _el$21);
          setProp(_el$18, "flexShrink", 1);
          insertNode(_el$19, _el$20);
          setProp(_el$19, "wrapMode", "word");
          insert(_el$19, (() => {
            var _c$2 = memo2(() => !!props.reset);
            return () => _c$2() ? ` Resets at ${props.reset}.` : "";
          })(), null);
          insertNode(_el$21, createTextNode(`OpenCode Go gives you reliable access to the best open-source models for $10/month.`));
          setProp(_el$21, "wrapMode", "word");
          insert(_el$18, createComponent2(Link, {
            href: GO_URL,
            get fg() {
              return primary();
            },
            get bg() {
              return textBg();
            },
            wrapMode: "none"
          }), null);
          effect((_p$) => {
            var _v$21 = bodyMaxHeight(), _v$22 = theme.text.muted, _v$23 = textBg(), _v$24 = theme.text.muted, _v$25 = textBg();
            _v$21 !== _p$.e && (_p$.e = setProp(_el$18, "maxHeight", _v$21, _p$.e));
            _v$22 !== _p$.t && (_p$.t = setProp(_el$19, "fg", _v$22, _p$.t));
            _v$23 !== _p$.a && (_p$.a = setProp(_el$19, "bg", _v$23, _p$.a));
            _v$24 !== _p$.o && (_p$.o = setProp(_el$21, "fg", _v$24, _p$.o));
            _v$25 !== _p$.i && (_p$.i = setProp(_el$21, "bg", _v$25, _p$.i));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0
          });
          return _el$18;
        })();
      },
      get children() {
        return [(() => {
          var _el$10 = createElement("box"), _el$11 = createElement("text"), _el$12 = createTextNode(`You've used today's free messages.`), _el$13 = createElement("text");
          insertNode(_el$10, _el$11);
          insertNode(_el$10, _el$13);
          insertNode(_el$11, _el$12);
          setProp(_el$11, "wrapMode", "word");
          insert(_el$11, (() => {
            var _c$ = memo2(() => !!props.reset);
            return () => _c$() ? ` Resets at ${props.reset}.` : "";
          })(), null);
          insertNode(_el$13, createTextNode(`OpenCode Go gives you reliable access to the best open-source models for $10/month.`));
          setProp(_el$13, "wrapMode", "word");
          effect((_p$) => {
            var _v$0 = theme.text.muted, _v$1 = textBg(), _v$10 = theme.text.muted, _v$11 = textBg();
            _v$0 !== _p$.e && (_p$.e = setProp(_el$11, "fg", _v$0, _p$.e));
            _v$1 !== _p$.t && (_p$.t = setProp(_el$11, "bg", _v$1, _p$.t));
            _v$10 !== _p$.a && (_p$.a = setProp(_el$13, "fg", _v$10, _p$.a));
            _v$11 !== _p$.o && (_p$.o = setProp(_el$13, "bg", _v$11, _p$.o));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0
          });
          return _el$10;
        })(), (() => {
          var _el$15 = createElement("box");
          use(setAnchor, _el$15);
          setProp(_el$15, "height", 7);
          setProp(_el$15, "paddingBottom", 1);
          setProp(_el$15, "alignItems", "center");
          setProp(_el$15, "justifyContent", "flex-end");
          insert(_el$15, createComponent2(Link, {
            href: GO_URL,
            get fg() {
              return primary();
            },
            get bg() {
              return textBg();
            },
            wrapMode: "none"
          }));
          return _el$15;
        })()];
      }
    }), null);
    insert(_el$6, createComponent2(Show, {
      get when() {
        return !narrow();
      },
      get fallback() {
        return (() => {
          var _el$23 = createElement("box");
          setProp(_el$23, "flexDirection", "column");
          setProp(_el$23, "alignItems", "flex-start");
          setProp(_el$23, "flexShrink", 0);
          insert(_el$23, createComponent2(For, {
            each: ACTIONS,
            children: (action) => button(action)
          }));
          return _el$23;
        })();
      },
      get children() {
        var _el$16 = createElement("box"), _el$17 = createElement("box");
        insertNode(_el$16, _el$17);
        setProp(_el$16, "flexDirection", "row");
        setProp(_el$16, "justifyContent", "space-between");
        setProp(_el$16, "flexShrink", 0);
        insert(_el$16, () => button("don't show again"), _el$17);
        setProp(_el$17, "flexDirection", "row");
        setProp(_el$17, "gap", 1);
        insert(_el$17, createComponent2(For, {
          each: ["dismiss", "subscribe"],
          children: (action) => button(action)
        }));
        return _el$16;
      }
    }), null);
    effect((_p$) => {
      var _v$12 = inset(), _v$13 = inset(), _v$14 = short() ? 0 : 1, _v$15 = short() ? 0 : 1, _v$16 = TextAttributes2.BOLD, _v$17 = theme.text.base, _v$18 = textBg(), _v$19 = theme.text.muted, _v$20 = textBg();
      _v$12 !== _p$.e && (_p$.e = setProp(_el$6, "paddingLeft", _v$12, _p$.e));
      _v$13 !== _p$.t && (_p$.t = setProp(_el$6, "paddingRight", _v$13, _p$.t));
      _v$14 !== _p$.a && (_p$.a = setProp(_el$6, "paddingBottom", _v$14, _p$.a));
      _v$15 !== _p$.o && (_p$.o = setProp(_el$6, "gap", _v$15, _p$.o));
      _v$16 !== _p$.i && (_p$.i = setProp(_el$8, "attributes", _v$16, _p$.i));
      _v$17 !== _p$.n && (_p$.n = setProp(_el$8, "fg", _v$17, _p$.n));
      _v$18 !== _p$.s && (_p$.s = setProp(_el$8, "bg", _v$18, _p$.s));
      _v$19 !== _p$.h && (_p$.h = setProp(_el$0, "fg", _v$19, _p$.h));
      _v$20 !== _p$.r && (_p$.r = setProp(_el$0, "bg", _v$20, _p$.r));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0,
      s: void 0,
      h: void 0,
      r: void 0
    });
    return _el$3;
  })();
}
function DialogGoUpsellConnect(props) {
  const data = useData();
  const currentLocation = useLocation();
  const location = currentLocation.ref ?? data.location.default();
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  const clipboard = useClipboard();
  const local = useLocal();
  const newDesigns = useNewDesigns();
  const theme = useTheme().surface("dialog");
  const [attempt, setAttempt] = createSignal();
  const integration = createMemo(() => data.location.integration.list(location)?.find((item) => item.id === "opencode"));
  const method = createMemo(() => integration()?.methods.find((item) => item.type === "oauth" && item.id === "device"));
  let started = false;
  let settled = false;
  let closed = false;
  let timer;
  let pendingAttemptID;
  const valid = () => {
    const current = data.location.integration.list(location)?.find((item) => item.id === "opencode");
    const active = current ? credentialConnections(current)[0] : void 0;
    return Boolean(active && !active.status);
  };
  const finish = () => {
    if (props.canContinue && !props.canContinue()) {
      dialog.clear();
      return;
    }
    const goModel = (data.location.model.list(location) ?? []).find((item) => item.providerID === "opencode-go" && item.status !== "deprecated");
    if (goModel) {
      local.model.set({
        providerID: goModel.providerID,
        modelID: goModel.id
      }, {
        recent: true
      });
      dialog.clear();
      props.onSubscribed();
      return;
    }
    dialog.replace(() => createComponent2(DialogModel, {}));
  };
  const sync = async (announce) => {
    data.location.integration.invalidate(location);
    data.location.model.invalidate(location);
    data.location.provider.invalidate(location);
    try {
      await Promise.all([data.location.integration.sync(location), data.location.model.sync(location), data.location.provider.sync(location)]);
    } catch (cause) {
      if (closed || dialog.stack.length === 0) return false;
      toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
      dialog.clear();
      return false;
    }
    if (closed || dialog.stack.length === 0) return false;
    if (!valid()) return null;
    if (announce) {
      toast.show({
        variant: "success",
        message: `Connected ${integration()?.name ?? "OpenCode Console"}`
      });
    }
    finish();
    return true;
  };
  const poll = (current) => {
    trackConnect((async () => {
      try {
        const result = await client.api.integration.oauth.status({
          integrationID: "opencode",
          attemptID: current.attemptID,
          location: {
            directory: location.directory
          }
        });
        if (closed) return;
        const status = result.data;
        if (status.status === "pending") {
          timer = setTimeout(() => poll(current), 500);
          return;
        }
        settled = true;
        if (status.status === "complete") {
          const ok = await sync(true);
          if (ok === null && !closed) dialog.clear();
          return;
        }
        toast.show({
          variant: "error",
          message: status.status === "failed" ? status.message : "Authorization expired"
        });
        dialog.clear();
      } catch (cause) {
        if (closed) return;
        settled = true;
        toast.show({
          variant: "error",
          message: errorMessage(cause)
        });
        dialog.clear();
      }
    })());
  };
  const startOAuth = (oauthMethod) => {
    const answer = {};
    for (const field of oauthMethod.form ?? []) {
      if (field.type !== "external" && field.default !== void 0) {
        answer[field.key] = field.default;
      }
    }
    trackConnect((async () => {
      try {
        const base = {
          integrationID: "opencode",
          location: {
            directory: location.directory
          },
          methodID: oauthMethod.id
        };
        const result = await client.api.integration.oauth.connect(Object.keys(answer).length > 0 ? {
          ...base,
          answer
        } : base);
        if (closed) {
          void client.api.integration.oauth.cancel({
            integrationID: "opencode",
            attemptID: result.data.attemptID,
            location: {
              directory: location.directory
            }
          });
          return;
        }
        pendingAttemptID = result.data.attemptID;
        setAttempt(result.data);
        poll(result.data);
      } catch (cause) {
        if (closed) return;
        toast.show({
          variant: "error",
          message: errorMessage(cause)
        });
        dialog.clear();
      }
    })());
  };
  createEffect(() => {
    if (started || closed) return;
    const current = integration();
    const oauthMethod = method();
    if (!current || !oauthMethod) return;
    started = true;
    if (valid()) {
      trackConnect((async () => {
        const ok = await sync(false);
        if (ok === null && !closed) startOAuth(oauthMethod);
      })());
      return;
    }
    startOAuth(oauthMethod);
  });
  onCleanup(() => {
    closed = true;
    if (timer) clearTimeout(timer);
    if (settled || !pendingAttemptID) return;
    void client.api.integration.oauth.cancel({
      integrationID: "opencode",
      attemptID: pendingAttemptID,
      location: {
        directory: location.directory
      }
    });
  });
  const open = () => {
    const current = attempt();
    if (!current) return;
    openUrl(current.url).catch(() => toast.show({
      message: "Could not open the browser. Copy the URL and continue manually.",
      variant: "error"
    }));
  };
  const copy = () => {
    const current = attempt();
    if (!current) return;
    const value = current.instructions.match(OAUTH_CODE)?.[0] ?? current.url;
    clipboard.write(value).then(() => toast.show({
      message: "Copied to clipboard",
      variant: "info"
    })).catch(toast.error);
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    enabled: () => Boolean(attempt()),
    commands: [{
      bind: newDesigns() ? "return" : "o",
      title: "Open authorization URL",
      group: "Dialog",
      run: open
    }, {
      bind: "c",
      title: "Copy authorization details",
      group: "Dialog",
      run: copy
    }]
  }));
  const title = () => method()?.label ?? "Connect an integration";
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return title();
        }
      });
    },
    get footer() {
      return {
        actions: {
          primary: attempt() ? [{
            title: attempt()?.instructions.match(OAUTH_CODE) ? "copy code" : "copy link",
            key: "c",
            onTrigger: copy
          }, {
            title: "open link",
            key: "enter",
            onTrigger: open
          }] : []
        }
      };
    },
    get legacyFooter() {
      return createComponent2(DialogFooter, {
        get actions() {
          return {
            secondary: attempt() ? [{
              title: "open",
              key: "o"
            }, {
              title: "copy",
              key: "c"
            }] : []
          };
        }
      });
    },
    get children() {
      var _el$24 = createElement("box"), _el$25 = createElement("text");
      insertNode(_el$24, _el$25);
      setProp(_el$24, "gap", 1);
      insert(_el$24, createComponent2(Show, {
        get when() {
          return attempt();
        },
        children: (current) => (() => {
          var _el$26 = createElement("box");
          setProp(_el$26, "gap", 1);
          insert(_el$26, createComponent2(Link, {
            get href() {
              return current().url;
            },
            get fg() {
              return theme.markdown.link;
            }
          }), null);
          insert(_el$26, createComponent2(Show, {
            get when() {
              return current().instructions;
            },
            children: (instructions) => (() => {
              var _el$27 = createElement("text");
              insert(_el$27, instructions);
              effect((_$p) => setProp(_el$27, "fg", theme.text.muted, _$p));
              return _el$27;
            })()
          }), null);
          return _el$26;
        })()
      }), _el$25);
      insert(_el$25, () => attempt() ? "Waiting for authorization…" : "Starting authorization…");
      effect((_$p) => setProp(_el$25, "fg", theme.text.muted, _$p));
      return _el$24;
    }
  });
}

export { DialogGoUpsell, GO_URL };
