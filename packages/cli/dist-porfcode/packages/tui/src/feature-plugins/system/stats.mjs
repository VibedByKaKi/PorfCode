import { createComponent as createComponent2, createElement, insertNode, setProp, insert, createTextNode, effect, useTerminalDimensions, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createSignal, createResource, Show, createMemo, For } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { activityCalendar } from '../../../../util/src/activity-calendar.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { Logo } from '../../component/logo.mjs';
import { useTheme } from '../../context/theme.mjs';
import { tint } from '../../theme/color.mjs';
import { statsMetrics, statsNumber } from './stats-data.mjs';
import { TextAttributes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const digits = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  ".": ["0", "0", "0", "0", "1"],
  K: ["101", "110", "100", "110", "101"],
  M: ["10001", "11011", "10101", "10001", "10001"],
  B: ["110", "101", "110", "101", "110"],
  T: ["111", "010", "010", "010", "010"]
};
function StatsPoster(props) {
  const dimensions = useTerminalDimensions();
  const theme = useTheme();
  const width = () => Math.max(12, Math.min(110, dimensions().width - 8));
  const compact = () => dimensions().height < 38;
  const metrics = createMemo(() => statsMetrics(props.stats));
  const number = () => statsNumber(metrics()[0].value);
  const dates = createMemo(() => new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric"
  }).formatRange(new Date(props.stats.range.from), new Date(Math.max(props.stats.range.from, props.stats.range.to - 1))));
  const letters = createMemo(() => Array.from(number()).map((char) => digits[char]));
  const large = () => letters().every(Boolean) && letters().reduce((sum, char) => sum + char[0].length * 2 + 2, -2) <= width();
  const calendar = createMemo(() => activityCalendar({
    activity: props.stats.activity,
    from: props.stats.range.from,
    to: props.stats.range.to,
    maxWeeks: Math.floor((width() - 4) / 2)
  }));
  const shades = createMemo(() => [theme.text.muted, ...[0.3, 0.5, 0.75, 1].map((alpha) => tint(theme.background.base, theme.categorical[0][200], alpha))]);
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text"), _el$5 = createElement("text"), _el$6 = createElement("box"), _el$8 = createElement("text"), _el$0 = createElement("box"), _el$1 = createElement("text"), _el$13 = createElement("box"), _el$14 = createElement("box"), _el$15 = createElement("text");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$6);
    insertNode(_el$, _el$0);
    insertNode(_el$, _el$13);
    insertNode(_el$, _el$14);
    setProp(_el$, "flexDirection", "column");
    setProp(_el$, "alignItems", "center");
    setProp(_el$, "flexShrink", 0);
    insertNode(_el$2, _el$3);
    insertNode(_el$2, _el$5);
    setProp(_el$2, "width", "100%");
    setProp(_el$2, "justifyContent", "space-between");
    insertNode(_el$3, createTextNode(`opencode / stats`));
    insert(_el$5, dates);
    insert(_el$, createComponent2(Show, {
      get when() {
        return !compact();
      },
      get children() {
        return createComponent2(Logo, {});
      }
    }), _el$6);
    insertNode(_el$6, _el$8);
    setProp(_el$6, "alignItems", "center");
    setProp(_el$6, "gap", 1);
    insert(_el$6, createComponent2(Show, {
      get when() {
        return large();
      },
      get fallback() {
        return (() => {
          var _el$17 = createElement("text");
          insert(_el$17, number);
          effect((_p$) => {
            var _v$0 = theme.text.base, _v$1 = TextAttributes2.BOLD;
            _v$0 !== _p$.e && (_p$.e = setProp(_el$17, "fg", _v$0, _p$.e));
            _v$1 !== _p$.t && (_p$.t = setProp(_el$17, "attributes", _v$1, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$17;
        })();
      },
      get children() {
        var _el$7 = createElement("box");
        insert(_el$7, createComponent2(For, {
          each: [0, 1, 2, 3, 4],
          children: (row) => (() => {
            var _el$18 = createElement("text");
            setProp(_el$18, "selectable", false);
            insert(_el$18, () => letters().map((char) => char[row].replaceAll("1", "██").replaceAll("0", "  ")).join("  "));
            effect((_$p) => setProp(_el$18, "fg", theme.text.base, _$p));
            return _el$18;
          })()
        }));
        return _el$7;
      }
    }), _el$8);
    insertNode(_el$8, createTextNode(`TOKENS`));
    insertNode(_el$0, _el$1);
    setProp(_el$0, "alignItems", "center");
    insert(_el$1, () => "    " + calendar().months.map((month) => (month.label.length <= month.span * 2 ? month.label : "").padEnd(month.span * 2)).join(""));
    insert(_el$0, createComponent2(For, {
      each: ["M", "T", "W", "T", "F", "S", "S"],
      children: (day, index) => (() => {
        var _el$19 = createElement("box"), _el$20 = createElement("text");
        insertNode(_el$19, _el$20);
        setProp(_el$19, "flexDirection", "row");
        setProp(_el$19, "height", 1);
        insert(_el$20, day + "   ");
        insert(_el$19, createComponent2(For, {
          get each() {
            return calendar().weeks;
          },
          children: (week) => (() => {
            var _el$21 = createElement("text");
            setProp(_el$21, "selectable", false);
            insert(_el$21, (() => {
              var _c$ = memo2(() => week[index()].level < 0);
              return () => _c$() ? "  " : week[index()].level === 0 ? "· " : "■ ";
            })());
            effect((_$p) => setProp(_el$21, "fg", shades()[Math.max(0, week[index()].level)], _$p));
            return _el$21;
          })()
        }), null);
        effect((_$p) => setProp(_el$20, "fg", theme.text.muted, _$p));
        return _el$19;
      })()
    }), null);
    insert(_el$0, createComponent2(Show, {
      get when() {
        return calendar().clipped;
      },
      get children() {
        var _el$10 = createElement("text"), _el$11 = createTextNode(`Your last `), _el$12 = createTextNode(` weeks`);
        insertNode(_el$10, _el$11);
        insertNode(_el$10, _el$12);
        insert(_el$10, () => calendar().weeks.length, _el$12);
        effect((_$p) => setProp(_el$10, "fg", theme.text.muted, _$p));
        return _el$10;
      }
    }), null);
    setProp(_el$13, "width", "100%");
    setProp(_el$13, "flexDirection", "row");
    setProp(_el$13, "justifyContent", "space-around");
    insert(_el$13, createComponent2(For, {
      get each() {
        return metrics().slice(1);
      },
      children: (metric) => (() => {
        var _el$22 = createElement("box"), _el$23 = createElement("text"), _el$24 = createElement("text");
        insertNode(_el$22, _el$23);
        insertNode(_el$22, _el$24);
        setProp(_el$22, "alignItems", "center");
        insert(_el$23, () => statsNumber(metric.value), null);
        insert(_el$23, () => metric.label === "best streak" ? " days" : "", null);
        insert(_el$24, () => metric.label);
        effect((_p$) => {
          var _v$10 = theme.text.base, _v$11 = TextAttributes2.BOLD, _v$12 = theme.text.muted;
          _v$10 !== _p$.e && (_p$.e = setProp(_el$23, "fg", _v$10, _p$.e));
          _v$11 !== _p$.t && (_p$.t = setProp(_el$23, "attributes", _v$11, _p$.t));
          _v$12 !== _p$.a && (_p$.a = setProp(_el$24, "fg", _v$12, _p$.a));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0
        });
        return _el$22;
      })()
    }));
    insertNode(_el$14, _el$15);
    setProp(_el$14, "width", "100%");
    setProp(_el$14, "flexDirection", "row");
    setProp(_el$14, "justifyContent", "flex-end");
    insertNode(_el$15, createTextNode(`opencode.ai`));
    effect((_p$) => {
      var _v$ = width(), _v$2 = compact() ? 1 : 2, _v$3 = width() < 44 ? "column" : "row", _v$4 = theme.text.base, _v$5 = TextAttributes2.BOLD, _v$6 = theme.text.muted, _v$7 = theme.text.muted, _v$8 = theme.text.muted, _v$9 = theme.text.base;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "gap", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "flexDirection", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$3, "fg", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$3, "attributes", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = setProp(_el$5, "fg", _v$6, _p$.n));
      _v$7 !== _p$.s && (_p$.s = setProp(_el$8, "fg", _v$7, _p$.s));
      _v$8 !== _p$.h && (_p$.h = setProp(_el$1, "fg", _v$8, _p$.h));
      _v$9 !== _p$.r && (_p$.r = setProp(_el$15, "fg", _v$9, _p$.r));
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
    return _el$;
  })();
}
function StatsPage(props) {
  const [result] = createResource(() => {
    const now = /* @__PURE__ */ new Date();
    return props.context.client.experimental.session.stats({
      from: new Date(now.getFullYear(), 0, 1).getTime(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      tools: "none"
    });
  });
  const theme = useTheme();
  props.context.keymap.layer(() => ({
    commands: [{
      bind: "escape",
      title: "back",
      run: props.onClose
    }]
  }));
  return (() => {
    var _el$25 = createElement("box"), _el$26 = createElement("scrollbox");
    insertNode(_el$25, _el$26);
    setProp(_el$25, "width", "100%");
    setProp(_el$25, "height", "100%");
    setProp(_el$26, "flexGrow", 1);
    setProp(_el$26, "contentOptions", {
      alignItems: "center",
      justifyContent: "center",
      minHeight: "100%",
      paddingTop: 1,
      paddingBottom: 1
    });
    insert(_el$26, createComponent2(Show, {
      get when() {
        return !result.error;
      },
      get fallback() {
        return (() => {
          var _el$27 = createElement("text");
          insertNode(_el$27, createTextNode(`Could not load stats. Reopen /stats to try again.`));
          effect((_$p) => setProp(_el$27, "fg", theme.text.feedback.error.base, _$p));
          return _el$27;
        })();
      },
      get children() {
        return createComponent2(Show, {
          get when() {
            return result();
          },
          get fallback() {
            return (() => {
              var _el$29 = createElement("text");
              insertNode(_el$29, createTextNode(`Gathering your stats…`));
              effect((_$p) => setProp(_el$29, "fg", theme.text.muted, _$p));
              return _el$29;
            })();
          },
          children: (value) => createComponent2(StatsPoster, {
            get stats() {
              return value();
            }
          })
        });
      }
    }));
    effect((_$p) => setProp(_el$25, "backgroundColor", theme.background.base, _$p));
    return _el$25;
  })();
}
const Stats = define({
  id: "opencode.stats",
  setup(context) {
    const [previous, setPrevious] = createSignal({
      ...context.ui.router.current()
    });
    context.ui.router.register({
      name: "stats",
      render: () => createComponent2(StatsPage, {
        context,
        onClose: () => context.ui.router.navigate(previous())
      })
    });
    context.ui.slot({
      append: "app",
      render() {
        context.keymap.layer(() => ({
          mode: "global",
          commands: [{
            id: "stats.open",
            title: "Usage statistics",
            group: "System",
            slash: {
              name: "stats"
            },
            palette: true,
            run() {
              const current = context.ui.router.current();
              if (current.type === "plugin" && current.name === "stats") return;
              setPrevious({
                ...current
              });
              context.ui.dialog.clear();
              context.ui.router.navigate({
                type: "plugin",
                name: "stats"
              });
            }
          }]
        }));
        return null;
      }
    });
  }
});

export { StatsPoster, Stats as default };
