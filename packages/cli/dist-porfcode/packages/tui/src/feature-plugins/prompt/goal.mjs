import { createComponent as createComponent2, createElement, createTextNode, insertNode, setProp, insert, effect, useTerminalDimensions, use, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Definition } from '../../../../schema/src/goal.mjs';
import { createSignal, onCleanup, createEffect, on, Show, createMemo } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig } from '../../config/index.mjs';
import { Keymap } from '../../context/keymap.mjs';
import { useTheme } from '../../context/theme.mjs';
import { DialogLayout, DialogFooter, DialogHeader } from '../../ui/dialog.mjs';
import { getScrollAcceleration } from '../../util/scroll.mjs';

function createGoal(context, sessionID) {
  const [goal, setGoal] = createSignal();
  const rpc = context.client.rpc(Definition);
  const turn = {
    value: 0
  };
  const load = (id) => {
    const current = ++turn.value;
    const directory = context.data.session.get(id)?.location.directory;
    void rpc.get({
      sessionID: id
    }, directory ? {
      location: {
        directory
      }
    } : void 0).then((next) => {
      if (current === turn.value && sessionID() === id) setGoal(next ?? void 0);
    }, () => void 0);
  };
  onCleanup(rpc.events.on("changed", (event) => {
    if (event.data.sessionID !== sessionID()) return;
    turn.value++;
    setGoal(event.data.goal ?? void 0);
  }));
  onCleanup(context.data.on("server.connected", () => {
    const id = sessionID();
    if (id) load(id);
  }));
  createEffect(on(sessionID, (id) => {
    setGoal(void 0);
    if (id) load(id);
  }));
  return goal;
}
function goalColor(theme, goal) {
  if (goal.status === "paused") return theme.text.feedback.warning.base;
  if (goal.status === "complete") return theme.text.feedback.success.base;
  return theme.text.muted;
}
function goalLabel(goal) {
  if (goal.status === "paused") return "goal paused";
  if (goal.status === "complete") return "goal met";
  return "goal";
}
function GoalStatus(props) {
  const [hovered, setHovered] = createSignal(false);
  const color = (current) => hovered() ? props.context.theme.text.base : goalColor(props.context.theme, current);
  return createComponent2(Show, {
    get when() {
      return props.goal();
    },
    children: (current) => (() => {
      var _el$ = createElement("box"), _el$2 = createElement("text"), _el$3 = createTextNode(`◎ `);
      insertNode(_el$, _el$2);
      setProp(_el$, "flexShrink", 0);
      setProp(_el$, "onMouseOver", () => setHovered(true));
      setProp(_el$, "onMouseOut", () => setHovered(false));
      setProp(_el$, "onMouseUp", () => showGoal(props.context, props.sessionID, props.goal));
      insertNode(_el$2, _el$3);
      setProp(_el$2, "wrapMode", "none");
      insert(_el$2, () => goalLabel(current()), null);
      effect((_$p) => setProp(_el$2, "fg", color(current()), _$p));
      return _el$;
    })()
  });
}
function showGoal(context, sessionID, goal) {
  if (!goal()) {
    context.ui.toast.show({
      message: "No goal is set. Start one with /goal <objective>.",
      variant: "info"
    });
    return;
  }
  context.ui.dialog.show(() => createComponent2(GoalDialog, {
    context,
    sessionID,
    goal
  }));
}
function GoalDialog(props) {
  const theme = useTheme().surface("dialog");
  const config = useConfig().data;
  const dimensions = useTerminalDimensions();
  const maxHeight = createMemo(() => Math.max(3, Math.min(Math.floor(dimensions().height * 0.6), dimensions().height - Math.ceil(dimensions().height / 4) - 8)));
  const [scroll, setScroll] = createSignal();
  const goal = props.goal;
  const run = (text) => {
    if (text === "clear") props.context.ui.dialog.clear();
    void props.context.client.session.command({
      sessionID: props.sessionID,
      name: "goal",
      text
    }).catch((error) => props.context.ui.toast.show({
      title: "Failed to update the goal",
      message: error instanceof Error ? error.message : String(error),
      variant: "error"
    }));
  };
  const actions = createMemo(() => {
    const current = goal();
    if (!current) return [];
    return [...current.status === "active" ? [{
      title: "pause",
      key: "p",
      onTrigger: () => run("pause")
    }] : [], ...current.status === "paused" ? [{
      title: "resume",
      key: "r",
      onTrigger: () => run("resume")
    }] : [], {
      title: "clear",
      key: "x",
      onTrigger: () => run("clear")
    }];
  });
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "p",
      title: "Pause goal",
      group: "Dialog",
      enabled: goal()?.status === "active",
      run: () => run("pause")
    }, {
      bind: "r",
      title: "Resume goal",
      group: "Dialog",
      enabled: goal()?.status === "paused",
      run: () => run("resume")
    }, {
      bind: "x",
      title: "Clear goal",
      group: "Dialog",
      enabled: goal() !== void 0,
      run: () => run("clear")
    }, ...["up", "k"].map((bind) => ({
      bind,
      title: "Scroll up",
      group: "Dialog",
      run: () => scroll()?.scrollBy(-1)
    })), ...["down", "j"].map((bind) => ({
      bind,
      title: "Scroll down",
      group: "Dialog",
      run: () => scroll()?.scrollBy(1)
    })), {
      bind: "pageup",
      title: "Previous page",
      group: "Dialog",
      run: () => scroll()?.scrollBy(-maxHeight())
    }, {
      bind: "pagedown",
      title: "Next page",
      group: "Dialog",
      run: () => scroll()?.scrollBy(maxHeight())
    }, {
      bind: "home",
      title: "Scroll to top",
      group: "Dialog",
      run: () => scroll()?.scrollTo(0)
    }, {
      bind: "end",
      title: "Scroll to bottom",
      group: "Dialog",
      run: () => scroll()?.scrollTo(Infinity)
    }]
  }));
  return createComponent2(Show, {
    get when() {
      return goal();
    },
    children: (current) => createComponent2(DialogLayout, {
      get header() {
        return createComponent2(DialogHeader, {
          title: "Goal"
        });
      },
      get footer() {
        return {
          actions: {
            primary: actions()
          }
        };
      },
      get legacyFooter() {
        return createComponent2(DialogFooter, {
          get actions() {
            return {
              primary: actions()
            };
          }
        });
      },
      get children() {
        var _el$4 = createElement("scrollbox"), _el$5 = createElement("box"), _el$6 = createElement("text"), _el$7 = createElement("box"), _el$8 = createElement("text"), _el$9 = createTextNode(`◎ `);
        insertNode(_el$4, _el$5);
        use(setScroll, _el$4);
        setProp(_el$4, "contentOptions", {
          minHeight: 0
        });
        setProp(_el$4, "scrollbarOptions", {
          visible: false
        });
        insertNode(_el$5, _el$6);
        insertNode(_el$5, _el$7);
        setProp(_el$5, "gap", 1);
        insert(_el$6, () => current().objective);
        insertNode(_el$7, _el$8);
        insertNode(_el$8, _el$9);
        setProp(_el$8, "wrapMode", "none");
        insert(_el$8, (() => {
          var _c$ = memo2(() => current().status === "active");
          return () => _c$() ? "Active" : current().status === "paused" ? "Paused" : "Met";
        })(), null);
        insert(_el$7, createComponent2(Show, {
          get when() {
            return current().reason;
          },
          children: (reason) => (() => {
            var _el$0 = createElement("text");
            insert(_el$0, reason);
            effect((_$p) => setProp(_el$0, "fg", theme.text.muted, _$p));
            return _el$0;
          })()
        }), null);
        effect((_p$) => {
          var _v$ = maxHeight(), _v$2 = getScrollAcceleration(config), _v$3 = theme.text.base, _v$4 = goalColor(theme, current());
          _v$ !== _p$.e && (_p$.e = setProp(_el$4, "maxHeight", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$4, "scrollAcceleration", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = setProp(_el$6, "fg", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = setProp(_el$8, "fg", _v$4, _p$.o));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0
        });
        return _el$4;
      }
    })
  });
}

export { GoalDialog, GoalStatus, createGoal };
