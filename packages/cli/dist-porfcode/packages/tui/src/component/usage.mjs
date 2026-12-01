import { createElement, insertNode, setProp, insert, createComponent as createComponent2, effect, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createMemo, onCleanup, createEffect, Show, onMount, createSignal, Switch, Match, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useData } from '../context/data.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useLocal } from '../context/local.mjs';
import { useLocation } from '../context/location.mjs';
import { useTheme } from '../context/theme.mjs';
import { SplitBorder } from '../ui/border.mjs';
import { Link } from '../ui/link.mjs';
import { useDialog, DIALOG_LIST_INSET, DialogLayout, DialogHeader } from '../ui/dialog.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useToast } from '../ui/toast.mjs';
import { servedByConsole, modelUsage, usageLevel, formatReset, formatDollars, refusalReset, retryReset, goLimitLink, goLimitName, limitScope } from '../util/usage-limits.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function useUsageLimits() {
  const data = useData();
  const location = useLocation();
  const ref = () => location.ref ?? data.location.default();
  const providers = createMemo(() => new Map((data.location.provider.list(ref()) ?? []).map((item) => [item.id, item])));
  const info = () => data.location.usage.limits(ref());
  const usage = (model) => {
    const value = info();
    return value ? modelUsage(value, model, providers().get(model.providerID)) : void 0;
  };
  return {
    /** Undefined until loaded, and null when the location isn't signed in to OpenCode Console. */
    info,
    load: (refresh = false) => {
      if (refresh) data.location.usage.invalidate(ref());
      void data.location.usage.sync(ref()).catch(() => void 0);
    },
    models: () => data.location.model.list(ref()) ?? [],
    usage,
    served: (providerID) => servedByConsole(providers().get(providerID)),
    /** A paid model OpenCode Console serves without any limit on it. */
    unlimited: (model) => Boolean(info()) && servedByConsole(providers().get(model.providerID)) && !model.cost.every((cost) => cost.input === 0) && usage(model) === void 0
  };
}
function limitLabel(usage, model) {
  if (!usage) return void 0;
  const level = usageLevel(usage, model);
  if (level === "plenty") return void 0;
  if (level === "reached") return {
    text: "Limit reached",
    danger: true
  };
  return {
    text: `${formatDollars(usage.left)} left`,
    danger: level === "out"
  };
}
function DialogUsage() {
  const limits = useUsageLimits();
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  onMount(() => limits.load(true));
  const key = (model) => `${model.providerID}/${model.id}`;
  const rows = createMemo(() => limits.models().flatMap((model) => {
    const usage = limits.usage(model);
    return usage ? [{
      model,
      usage,
      level: usageLevel(usage, model)
    }] : [];
  }).toSorted((a, b) => a.model.name.localeCompare(b.model.name)));
  const [active, setActive] = createSignal();
  const selected = () => active() ?? (rows()[0] ? key(rows()[0].model) : void 0);
  const resets = () => Math.min(...rows().map((row) => row.usage.resetsAt));
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return limits.info();
        },
        children: (info) => createComponent2(DialogSelect, {
          title: "Usage",
          get description() {
            return [info().workspace.name ? `Workspace: ${info().workspace.name}` : void 0, rows().length > 0 ? `Resets ${formatReset(resets())}` : void 0].filter(Boolean).join(" · ");
          },
          placeholder: "Search models",
          get options() {
            return rows().map((row) => ({
              title: row.model.name,
              value: key(row.model),
              footer: selected() === key(row.model) ? `${formatDollars(row.usage.left)} left` : void 0,
              footerColor: row.level === "out" || row.level === "reached" ? theme.text.feedback.error.base : void 0,
              onSelect: () => dialog.replace(() => createComponent2(DialogUsageModel, {
                get model() {
                  return row.model;
                }
              }))
            }));
          },
          onMove: (option) => setActive(option.value),
          get emptyView() {
            return (() => {
              var _el$5 = createElement("box"), _el$6 = createElement("text");
              insertNode(_el$5, _el$6);
              setProp(_el$5, "paddingLeft", DIALOG_LIST_INSET);
              setProp(_el$5, "paddingRight", DIALOG_LIST_INSET);
              insertNode(_el$6, createTextNode(`No limits apply to your models. Paid models stop only if the workspace runs out of credits.`));
              setProp(_el$6, "wrapMode", "word");
              effect((_$p) => setProp(_el$6, "fg", theme.text.muted, _$p));
              return _el$5;
            })();
          }
        })
      }), createComponent2(Match, {
        get when() {
          return limits.info() === null;
        },
        get children() {
          return createComponent2(DialogLayout, {
            get header() {
              return createComponent2(DialogHeader, {
                title: "Usage"
              });
            },
            get children() {
              var _el$ = createElement("text");
              insertNode(_el$, createTextNode(`Sign in to OpenCode Console with /connect to see your workspace's usage limits.`));
              setProp(_el$, "wrapMode", "word");
              effect((_$p) => setProp(_el$, "fg", theme.text.muted, _$p));
              return _el$;
            }
          });
        }
      }), createComponent2(Match, {
        when: true,
        get children() {
          return createComponent2(DialogLayout, {
            get header() {
              return createComponent2(DialogHeader, {
                title: "Usage"
              });
            },
            get children() {
              var _el$3 = createElement("text");
              insertNode(_el$3, createTextNode(`Loading…`));
              effect((_$p) => setProp(_el$3, "fg", theme.text.muted, _$p));
              return _el$3;
            }
          });
        }
      })];
    }
  });
}
function DialogUsageModel(props) {
  const limits = useUsageLimits();
  const theme = useTheme().surface("dialog");
  const usage = () => limits.usage(props.model);
  const short = () => {
    const value = usage();
    if (!value) return false;
    const level = usageLevel(value, props.model);
    return level === "out" || level === "reached";
  };
  const workspace = () => limits.info()?.workspace.name;
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get titleView() {
          return (() => {
            var _el$8 = createElement("text"), _el$9 = createElement("span");
            insertNode(_el$8, _el$9);
            insertNode(_el$9, createTextNode(`Usage › `));
            insert(_el$8, () => props.model.name, null);
            effect((_p$) => {
              var _v$ = theme.text.base, _v$2 = {
                fg: theme.text.muted
              };
              _v$ !== _p$.e && (_p$.e = setProp(_el$8, "fg", _v$, _p$.e));
              _v$2 !== _p$.t && (_p$.t = setProp(_el$9, "style", _v$2, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$8;
          })();
        }
      });
    },
    get children() {
      return createComponent2(Show, {
        get when() {
          return usage();
        },
        get fallback() {
          return (() => {
            var _el$1 = createElement("text"), _el$10 = createTextNode(`No limits apply to `), _el$11 = createTextNode(`.`);
            insertNode(_el$1, _el$10);
            insertNode(_el$1, _el$11);
            insert(_el$1, () => props.model.name, _el$11);
            effect((_$p) => setProp(_el$1, "fg", theme.text.muted, _$p));
            return _el$1;
          })();
        },
        children: (value) => (() => {
          var _el$12 = createElement("box"), _el$13 = createElement("box"), _el$14 = createElement("text"), _el$15 = createTextNode(` remaining`), _el$16 = createElement("text"), _el$17 = createTextNode(`Resets `), _el$18 = createElement("box"), _el$19 = createElement("text");
          insertNode(_el$12, _el$13);
          insertNode(_el$12, _el$18);
          setProp(_el$12, "gap", 1);
          insertNode(_el$13, _el$14);
          insertNode(_el$13, _el$16);
          insertNode(_el$14, _el$15);
          insert(_el$14, () => formatDollars(value().left), _el$15);
          insertNode(_el$16, _el$17);
          insert(_el$16, () => formatReset(value().resetsAt), null);
          insertNode(_el$18, _el$19);
          insertNode(_el$19, createTextNode(`Limits`));
          insert(_el$18, createComponent2(For, {
            get each() {
              return value().limits;
            },
            children: (item, index) => (() => {
              var _el$21 = createElement("box"), _el$22 = createElement("text"), _el$23 = createElement("span"), _el$24 = createTextNode(` `), _el$25 = createTextNode(` used of `), _el$26 = createElement("box"), _el$27 = createElement("text");
              insertNode(_el$21, _el$22);
              insertNode(_el$21, _el$26);
              insertNode(_el$22, _el$23);
              insertNode(_el$22, _el$25);
              insertNode(_el$23, _el$24);
              insert(_el$23, () => index() === 0 ? "•" : "-", _el$24);
              insert(_el$22, () => formatDollars(item.spent), _el$25);
              insert(_el$22, () => formatDollars(item.budget.limit), null);
              insertNode(_el$26, _el$27);
              setProp(_el$26, "paddingLeft", 2);
              setProp(_el$27, "wrapMode", "word");
              insert(_el$27, () => limitScope(item.budget, workspace()));
              effect((_p$) => {
                var _v$7 = theme.text.base, _v$8 = {
                  fg: index() > 0 ? theme.text.muted : value().reached ? theme.text.feedback.error.base : theme.text.feedback.warning.base
                }, _v$9 = theme.text.muted;
                _v$7 !== _p$.e && (_p$.e = setProp(_el$22, "fg", _v$7, _p$.e));
                _v$8 !== _p$.t && (_p$.t = setProp(_el$23, "style", _v$8, _p$.t));
                _v$9 !== _p$.a && (_p$.a = setProp(_el$27, "fg", _v$9, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$21;
            })()
          }), null);
          effect((_p$) => {
            var _v$3 = short() ? theme.text.feedback.error.base : theme.text.base, _v$4 = TextAttributes2.BOLD, _v$5 = theme.text.muted, _v$6 = theme.text.muted;
            _v$3 !== _p$.e && (_p$.e = setProp(_el$14, "fg", _v$3, _p$.e));
            _v$4 !== _p$.t && (_p$.t = setProp(_el$14, "attributes", _v$4, _p$.t));
            _v$5 !== _p$.a && (_p$.a = setProp(_el$16, "fg", _v$5, _p$.a));
            _v$6 !== _p$.o && (_p$.o = setProp(_el$19, "fg", _v$6, _p$.o));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0
          });
          return _el$12;
        })()
      });
    }
  });
}
const warned = /* @__PURE__ */ new Set();
function useUsageAlerts(sessionID) {
  const data = useData();
  const local = useLocal();
  const toast = useToast();
  const keymap = Keymap.use();
  const limits = useUsageLimits();
  onCleanup(data.on("session.execution.succeeded", (event) => {
    if (event.data.sessionID === sessionID() && limits.info()) limits.load(true);
  }));
  createEffect(() => {
    const selected = local.model.current();
    const model = limits.models().find((item) => item.providerID === selected?.providerID && item.id === selected?.modelID);
    const usage = model && limits.usage(model);
    if (!model || !usage) return;
    const level = usageLevel(usage, model);
    if (level === "plenty") return;
    const key = `${model.providerID}/${model.id}:${level === "reached" ? "reached" : "low"}`;
    if (warned.has(key)) return;
    warned.add(key);
    if (level === "reached") {
      toast.show({
        title: `${model.name} limit reached`,
        message: `Resets ${formatReset(usage.resetsAt)}`,
        variant: "error",
        action: {
          label: "Switch model",
          run: () => keymap.dispatch("model.list")
        }
      });
      return;
    }
    toast.show({
      title: `Running low on ${model.name}`,
      message: `${formatDollars(usage.left)} left · resets ${formatReset(usage.resetsAt)}`,
      variant: "warning",
      action: {
        label: "View usage",
        run: () => keymap.dispatch("usage.show")
      }
    });
  });
}
function useLimitNotice(message) {
  const limits = useUsageLimits();
  const shortcut = Keymap.useShortcut("model.list");
  return createMemo(() => {
    const value = message();
    const error = value.error;
    if (!error) return;
    const reset = refusalReset(error) ?? retryReset(error, value.time.completed ?? value.time.created);
    const resets = reset === void 0 ? "" : `Resets ${formatReset(reset)}. `;
    const name = limits.models().find((item) => item.providerID === value.model.providerID && item.id === value.model.id)?.name ?? value.model.id;
    if (error.type === "provider.go-limit") return {
      title: `OpenCode Go ${[goLimitName(error), "usage limit reached"].filter(Boolean).join(" ")}`,
      body: `${resets}Switch to a free model with`,
      key: shortcut() ?? "/models",
      link: {
        label: "Or turn on Extra Usage on your Go page to keep going now:",
        href: goLimitLink(error)
      }
    };
    if (error.type === "provider.model-budget-limit") return {
      title: `${name} usage limit reached`,
      body: `${resets}Switch model with`,
      key: shortcut() ?? "/models"
    };
    if (error.type === "provider.budget-limit") return {
      title: "Usage limit reached",
      body: `${resets}Paid models are paused. Switch to a free model with`,
      key: shortcut() ?? "/models"
    };
    if (error.status === 402 && limits.served(value.model.providerID)) return {
      title: `${limits.info()?.workspace.name ?? "Your workspace"} is out of credits`,
      body: "Paid models are paused until an admin adds credits in OpenCode Console."
    };
    return void 0;
  });
}
function UsageLimitNotice(props) {
  const theme = useTheme();
  return (() => {
    var _el$28 = createElement("box"), _el$29 = createElement("text"), _el$30 = createElement("text");
    insertNode(_el$28, _el$29);
    insertNode(_el$28, _el$30);
    setProp(_el$28, "marginLeft", 2);
    setProp(_el$28, "border", ["left"]);
    setProp(_el$28, "paddingLeft", 1);
    setProp(_el$28, "paddingTop", 1);
    setProp(_el$28, "paddingBottom", 1);
    insert(_el$29, () => props.notice.title);
    setProp(_el$30, "wrapMode", "word");
    insert(_el$30, () => props.notice.body, null);
    insert(_el$30, createComponent2(Show, {
      get when() {
        return props.notice.key;
      },
      children: (key) => [" ", (() => {
        var _el$31 = createElement("span");
        insert(_el$31, key);
        effect((_$p) => setProp(_el$31, "style", {
          fg: theme.text.base
        }, _$p));
        return _el$31;
      })(), " to continue."]
    }), null);
    insert(_el$28, createComponent2(Show, {
      get when() {
        return props.notice.link;
      },
      children: (link) => (() => {
        var _el$32 = createElement("box"), _el$33 = createElement("text");
        insertNode(_el$32, _el$33);
        setProp(_el$32, "paddingTop", 1);
        setProp(_el$33, "wrapMode", "word");
        insert(_el$33, () => link().label);
        insert(_el$32, createComponent2(Link, {
          get href() {
            return link().href;
          },
          get fg() {
            return theme.text.base;
          }
        }), null);
        effect((_$p) => setProp(_el$33, "fg", theme.text.muted, _$p));
        return _el$32;
      })()
    }), null);
    effect((_p$) => {
      var _v$0 = SplitBorder.customBorderChars, _v$1 = theme.border.base, _v$10 = theme.text.base, _v$11 = theme.text.muted;
      _v$0 !== _p$.e && (_p$.e = setProp(_el$28, "customBorderChars", _v$0, _p$.e));
      _v$1 !== _p$.t && (_p$.t = setProp(_el$28, "borderColor", _v$1, _p$.t));
      _v$10 !== _p$.a && (_p$.a = setProp(_el$29, "fg", _v$10, _p$.a));
      _v$11 !== _p$.o && (_p$.o = setProp(_el$30, "fg", _v$11, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$28;
  })();
}

export { DialogUsage, DialogUsageModel, UsageLimitNotice, limitLabel, useLimitNotice, useUsageAlerts, useUsageLimits };
