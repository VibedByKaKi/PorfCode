import { createComponent as createComponent2, createElement, insertNode, createTextNode, effect, setProp, memo as memo2, insert } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createResource, createMemo, createEffect, Show, Switch, Match, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogButtons, DialogHeader } from '../ui/dialog.mjs';
import { errorMessage } from '../util/error.mjs';
import { Spinner } from './spinner.mjs';

function DialogUpdate(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const [error, setError] = createSignal();
  const [active, setActive] = createSignal(0);
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  dialog.setCentered(true);
  const [check] = createResource(() => props.check, (check2) => check2(controller.signal).catch((error2) => {
    if (!controller.signal.aborted) setError(errorMessage(error2));
    return void 0;
  }));
  const state = createMemo(() => {
    const message = error();
    if (message) return {
      type: "check-failed",
      message
    };
    const current = props.state();
    if (current?.type === "installing") return current;
    if (check.loading) return {
      type: "checking"
    };
    const unavailable = check();
    if (unavailable) return {
      type: "unavailable",
      message: unavailable
    };
    return current ?? {
      type: "current"
    };
  });
  const buttons = createMemo(() => {
    const type = state().type;
    if (type === "installing") return [];
    const confirm = type === "available" ? {
      label: "Update",
      run: props.install
    } : type === "installed" ? {
      label: "Restart",
      run: props.restart
    } : void 0;
    return [{
      label: "Skip",
      run: () => {
        props.skip();
        dialog.clear();
      }
    }, ...confirm ? [confirm] : []];
  });
  createEffect(() => setActive(Math.max(0, buttons().length - 1)));
  const move = (step) => {
    const count = buttons().length;
    if (count) setActive((value) => (value + step + count) % count);
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "return",
      title: "Confirm update action",
      group: "Dialog",
      run: () => void buttons()[active()]?.run()
    }, {
      bind: "left",
      title: "Previous update action",
      group: "Dialog",
      run: () => move(-1)
    }, {
      bind: "shift+tab",
      title: "Previous update action",
      group: "Dialog",
      run: () => move(-1)
    }, {
      bind: "right",
      title: "Next update action",
      group: "Dialog",
      run: () => move(1)
    }, {
      bind: "tab",
      title: "Next update action",
      group: "Dialog",
      run: () => move(1)
    }]
  }));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return memo2(() => state().type === "installing")() ? "Updating OpenCode" : state().type === "available" || state().type === "failed" ? "Update available" : "Update";
        }
      });
    },
    get buttons() {
      return createComponent2(Show, {
        get when() {
          return buttons().length > 0;
        },
        get children() {
          return createComponent2(DialogButtons, {
            get buttons() {
              return buttons().map((button) => ({
                label: button.label,
                run: () => void button.run()
              }));
            },
            get active() {
              return active();
            },
            onActive: setActive
          });
        }
      });
    },
    get children() {
      return createComponent2(Show, {
        get when() {
          return state();
        },
        keyed: true,
        children: (current) => createComponent2(Switch, {
          get children() {
            return [createComponent2(Match, {
              get when() {
                return current.type === "checking";
              },
              get children() {
                return createComponent2(Spinner, {
                  get shimmer() {
                    return theme.text.base;
                  },
                  children: "Checking for updates…"
                });
              }
            }), createComponent2(Match, {
              get when() {
                return current.type === "available";
              },
              get children() {
                var _el$ = createElement("text");
                insertNode(_el$, createTextNode(`An update is available. After installing, you'll be prompted to restart OpenCode.`));
                effect((_$p) => setProp(_el$, "fg", theme.text.muted, _$p));
                return _el$;
              }
            }), createComponent2(Match, {
              get when() {
                return current.type === "installing";
              },
              get children() {
                return createComponent2(Spinner, {
                  get shimmer() {
                    return theme.text.base;
                  },
                  get children() {
                    return memo2(() => current.type === "installing")() ? `Installing OpenCode ${current.version}…` : "";
                  }
                });
              }
            }), createComponent2(Match, {
              get when() {
                return current.type === "installed";
              },
              get children() {
                var _el$3 = createElement("text");
                insertNode(_el$3, createTextNode(`Update successful! Restart closes OpenCode, then run opencode to use the new version.`));
                setProp(_el$3, "wrapMode", "word");
                effect((_$p) => setProp(_el$3, "fg", theme.text.muted, _$p));
                return _el$3;
              }
            }), createComponent2(Match, {
              get when() {
                return current.type === "current";
              },
              get children() {
                var _el$5 = createElement("text");
                insertNode(_el$5, createTextNode(`OpenCode is already up to date.`));
                effect((_$p) => setProp(_el$5, "fg", theme.text.muted, _$p));
                return _el$5;
              }
            }), createComponent2(Match, {
              get when() {
                return current.type === "unavailable";
              },
              get children() {
                var _el$7 = createElement("text");
                setProp(_el$7, "wrapMode", "word");
                insert(_el$7, (() => {
                  var _c$ = memo2(() => current.type === "unavailable");
                  return () => _c$() ? current.message : "";
                })());
                effect((_$p) => setProp(_el$7, "fg", theme.text.muted, _$p));
                return _el$7;
              }
            }), createComponent2(Match, {
              get when() {
                return current.type === "failed" || current.type === "check-failed";
              },
              get children() {
                var _el$8 = createElement("text");
                insert(_el$8, (() => {
                  var _c$2 = memo2(() => !!(current.type === "failed" || current.type === "check-failed"));
                  return () => _c$2() ? current.message : "";
                })());
                effect((_$p) => setProp(_el$8, "fg", theme.text.feedback.error.base, _$p));
                return _el$8;
              }
            })];
          }
        })
      });
    }
  });
}

export { DialogUpdate };
