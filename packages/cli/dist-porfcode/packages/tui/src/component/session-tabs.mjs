import { createComponent as createComponent2, useTerminalDimensions, useRenderer, createElement, insertNode, use, setProp, insert, memo as memo2, effect, createTextNode, Portal, onAnimationTick } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { Switch, Match, createMemo, createSignal, createEffect, Show, For, Index, createComputed, onCleanup, untrack } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig } from '../config/index.mjs';
import { useSessionTabs } from '../context/session-tabs.mjs';
import { useData } from '../context/data.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { useTheme } from '../context/theme.mjs';
import { sessionTabNumberLabel, NEW_SESSION_TAB_TITLE, sessionTabOverflowWidth, sessionTabDetail, moveSessionTab, sessionTabComplete, adaptiveSessionTabLayout, seedSessionTabMotion } from '../context/session-tabs-model.mjs';
import { createAnimatable, tween, spring } from '../ui/animation.mjs';
import { graphemes, truncateWidth, takeWidth } from '../util/locale.mjs';
import { TabPulse, unreadGlowIntensity } from './tab-pulse.mjs';
import { tint } from '../theme/color.mjs';
import { SESSION_SIDEBAR_WIDTH, SESSION_TABS_COMPACT_BREAKPOINT } from '../ui/layout.mjs';
import { projectName } from '../util/project.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { marqueeOverflows, marqueeCycleWidth, marqueeTextParts } from '../util/marquee.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { useToast } from '../ui/toast.mjs';
import { DialogSessionRename } from './dialog-session-rename.mjs';
import { Keymap } from '../context/keymap.mjs';
import './spinner-renderable.mjs';
import { SPINNER_FRAMES } from './spinner-frames.mjs';
import { SessionTabsRailControls, SessionTabHalfRow } from './session-tabs-rail.mjs';
import './title-shimmer.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { BoxRenderable2, CliRenderEvents2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const TAB_SPINNERS = {
  dots: {
    frames: SPINNER_FRAMES,
    interval: 80
  },
  arcs: {
    frames: ["◜", "◝", "◞", "◟"],
    interval: 120
  },
  quadrants: {
    frames: ["◴", "◷", "◶", "◵"],
    interval: 120
  },
  line: {
    frames: ["|", "/", "-", "\\"],
    interval: 120
  }
};
const TAB_UNREAD_MARKERS = {
  "small-dot": "•",
  dot: "●",
  square: "▪",
  "large-square": "■"
};
const FADE_WIDTH = 4;
const ADD_TAB_WIDTH = 3;
const MARQUEE_DELAY = 600;
const MARQUEE_INTERVAL = 80;
const CONTEXT_MENU_WIDTH = 20;
const MIDDLE_MOUSE_BUTTON = 1;
const RIGHT_MOUSE_BUTTON = 2;
const MOUSE_CLOSE_HOLD_MS = 5e3;
const EMPTY_SESSION_TAB_STATUS = {
  unread: void 0,
  promptPulse: 0,
  attention: false,
  busy: false,
  renaming: false
};
const NEW_SESSION_TAB = {
  sessionID: "new",
  title: NEW_SESSION_TAB_TITLE
};
const glowTextColor = (base, glow, index, width, level = 1) => tint(base, glow, 0.12 * unreadGlowIntensity(index, width) * level);
function tabFeedbackColor(status, theme) {
  if (status.attention) return theme.hue.accent[200];
  if (status.unread === "error") return theme.text.feedback.error.base;
  return void 0;
}
function TabIndicator(props) {
  const runs = () => props.status.busy && !props.status.attention;
  const pending = createMemo(() => props.status.busy || Boolean(props.status.attention));
  const unread = createMemo(() => Boolean(props.status.unread) && !pending());
  const unreadColor = createMemo((previous) => unread() ? props.unreadColor : previous, props.unreadColor);
  const fade = createAnimatable({
    opacity: unread() ? 1 : 0
  }, {
    enabled: () => props.animations,
    transition: tween({
      duration: 0.18
    })
  });
  createComputed(() => {
    if (unread()) return fade.jump({
      opacity: 1
    });
    if (pending()) return fade.jump({
      opacity: 0
    });
    fade.animate({
      opacity: 0
    });
  });
  const fading = () => !props.status.unread && fade.value().opacity > 0;
  const color = () => {
    if (props.numbers || props.selected) return props.color;
    if (unread()) return props.unreadColor;
    if (!fading()) return props.color;
    const opacity = fade.value().opacity;
    const flash = Math.max(0, 1 - Math.abs(opacity - 0.8) / 0.2);
    return tint(props.backgroundColor, tint(unreadColor(), props.flashColor, flash * 0.3), Math.min(1, opacity / 0.8));
  };
  const spinner = () => TAB_SPINNERS[props.spinner ?? "dots"];
  const label = () => {
    if (props.numbers) return props.label;
    if (props.status.attention === "permission") return "!";
    if (props.status.attention === "question") return "?";
    if (runs()) return spinner().frames[0];
    if (props.label === "+") return "+";
    if (props.status.unread || fading()) return TAB_UNREAD_MARKERS[props.unreadMarker ?? "small-dot"];
    return props.idleLabel ?? "";
  };
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "flexShrink", 0);
    setProp(_el$, "flexDirection", "row");
    insert(_el$, createComponent2(Show, {
      get when() {
        return memo2(() => !!(runs() && props.animations))() && !props.numbers;
      },
      get fallback() {
        return (() => {
          var _el$3 = createElement("text");
          setProp(_el$3, "selectable", false);
          insert(_el$3, label);
          effect((_p$) => {
            var _v$8 = color(), _v$9 = props.attributes;
            _v$8 !== _p$.e && (_p$.e = setProp(_el$3, "fg", _v$8, _p$.e));
            _v$9 !== _p$.t && (_p$.t = setProp(_el$3, "attributes", _v$9, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$3;
        })();
      },
      get children() {
        var _el$2 = createElement("spinner");
        effect((_p$) => {
          var _v$ = spinner().frames, _v$2 = spinner().interval, _v$3 = props.color;
          _v$ !== _p$.e && (_p$.e = setProp(_el$2, "frames", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "interval", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "color", _v$3, _p$.a));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0
        });
        return _el$2;
      }
    }));
    effect((_p$) => {
      var _v$4 = props.width + (props.centered ? 0 : 1), _v$5 = props.centered ? 1 : void 0, _v$6 = props.centered ? "center" : "flex-end", _v$7 = props.centered ? 0 : 1;
      _v$4 !== _p$.e && (_p$.e = setProp(_el$, "width", _v$4, _p$.e));
      _v$5 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$5, _p$.t));
      _v$6 !== _p$.a && (_p$.a = setProp(_el$, "justifyContent", _v$6, _p$.a));
      _v$7 !== _p$.o && (_p$.o = setProp(_el$, "paddingRight", _v$7, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$;
  })();
}
function createGlowLevel(dimmed, animations) {
  const motion = createAnimatable({
    level: dimmed() ? 0.7 : 1
  }, {
    enabled: animations,
    transition: tween({
      duration: 0.2
    })
  });
  createEffect(() => motion.animate({
    level: dimmed() ? 0.7 : 1
  }));
  return () => motion.value().level;
}
function createNumberIgnition(runs, prompt, animations) {
  const ignition = createAnimatable({
    level: 0
  }, {
    enabled: animations,
    transition: tween({
      duration: 0.7
    })
  });
  let wasRunning = runs();
  let promptPulse = prompt();
  createEffect(() => {
    const running = runs();
    const nextPromptPulse = prompt();
    if (running !== wasRunning || nextPromptPulse !== promptPulse) {
      ignition.jump({
        level: 0.85
      });
      ignition.animate({
        level: 0
      });
    }
    wasRunning = running;
    promptPulse = nextPromptPulse;
  });
  return ignition;
}
function fadeTitleColor(color, background, index, length, leading) {
  const fade = (position) => position <= 0 ? 0 : 0.2 + 0.72 * ((position - 1) / Math.max(1, FADE_WIDTH - 1));
  const width = Math.min(FADE_WIDTH, Math.floor((length - 1) / 2));
  const start = index < width ? FADE_WIDTH - index : 0;
  const end = index >= length - width ? index - (length - FADE_WIDTH) + 1 : 0;
  const opacity = Math.max(fade(start) * leading, fade(end));
  return opacity === 0 ? color : tint(color, background, opacity);
}
function heldSessionTabLayout(hold, tabs) {
  const ids = tabs.map((tab) => tab.sessionID);
  const expected = hold.items.filter((id) => id !== hold.closed);
  const unchanged = ids.length === hold.items.length && ids.every((id, index) => id === hold.items[index]);
  const removed = ids.length === expected.length && ids.every((id, index) => id === expected[index]);
  if (!unchanged && !removed) return void 0;
  const visibleIDs = hold.ids.filter((id) => ids.includes(id));
  if (removed && !visibleIDs.includes(hold.target)) {
    visibleIDs.push(hold.target);
    visibleIDs.sort((a, b) => ids.indexOf(a) - ids.indexOf(b));
  }
  const positions = visibleIDs.map((id) => ids.indexOf(id));
  const start = positions[0];
  if (start === void 0 || positions.some((position, index) => position !== start + index)) return void 0;
  const visible = visibleIDs.flatMap((id) => tabs.find((tab) => tab.sessionID === id) ?? []);
  if (visible.length !== visibleIDs.length) return void 0;
  const widths = visibleIDs.map((id) => hold.widths[hold.ids.indexOf(id)] ?? 1);
  if (removed) {
    const index = visibleIDs.indexOf(hold.target);
    if (index === -1) return void 0;
    const leading = start > 0 ? sessionTabOverflowWidth(start) : 0;
    const preceding = widths.slice(0, index).reduce((sum, width2) => sum + width2, 0);
    const width = hold.x - leading - preceding + 2;
    if (width < 1) return void 0;
    widths[index] = width;
  }
  return {
    tabs: visible,
    widths,
    before: start,
    after: tabs.length - start - visible.length,
    start,
    total: widths.reduce((sum, width) => sum + width, 0)
  };
}
function createMarquee(animations) {
  const [offset, setOffset] = createSignal(0);
  const [active, setActive] = createSignal();
  const [scrolling, setScrolling] = createSignal(false);
  const leading = createAnimatable({
    opacity: 0
  }, {
    enabled: animations,
    transition: tween({
      duration: 0.25
    })
  });
  const clock = useRenderer().clock;
  let delay;
  let cycleWidth = 0;
  const clear = () => {
    if (delay !== void 0) clock.clearTimeout(delay);
    delay = void 0;
    setScrolling(false);
  };
  onAnimationTick(() => scrolling() ? 1e3 / MARQUEE_INTERVAL : void 0, (_deltaTime, ticks) => {
    if (offset() + ticks < cycleWidth) return setOffset(offset() + ticks);
    clear();
    leading.animate({
      opacity: 0
    });
    setOffset(0);
  });
  const enter = (sessionID, title, width) => {
    if (!marqueeOverflows(title, width)) {
      reset();
      return;
    }
    if (active() === sessionID) return;
    clear();
    cycleWidth = marqueeCycleWidth(title);
    setActive(sessionID);
    setOffset(0);
    leading.jump({
      opacity: 0
    });
    delay = clock.setTimeout(() => {
      setOffset(1);
      leading.animate({
        opacity: 1
      });
      setScrolling(true);
    }, MARQUEE_DELAY);
  };
  const leave = (sessionID) => {
    if (active() !== sessionID) return;
    reset();
  };
  const reset = () => {
    clear();
    setActive(void 0);
    setOffset(0);
    leading.jump({
      opacity: 0
    });
  };
  onCleanup(clear);
  return {
    offset,
    active,
    enter,
    leave,
    reset,
    leading: () => leading.value().opacity
  };
}
function createTabMarquee(animations) {
  const [hovered, setHovered] = createSignal();
  const marquee = createMarquee(animations);
  let hoverClear;
  const enter = (sessionID, title, width) => {
    if (hoverClear) clearTimeout(hoverClear);
    setHovered(sessionID);
    marquee.enter(sessionID, title, width);
  };
  const leave = (sessionID) => {
    if (hoverClear) clearTimeout(hoverClear);
    hoverClear = setTimeout(() => {
      if (hovered() !== sessionID) return;
      setHovered(void 0);
      marquee.leave(sessionID);
    });
  };
  const leaveHovered = () => {
    const sessionID = hovered();
    if (sessionID) leave(sessionID);
  };
  const reset = () => {
    if (hoverClear) clearTimeout(hoverClear);
    hoverClear = void 0;
    setHovered(void 0);
    marquee.reset();
  };
  onCleanup(() => {
    if (hoverClear) clearTimeout(hoverClear);
  });
  return {
    ...marquee,
    hovered,
    enter,
    leave,
    leaveHovered,
    reset
  };
}
function TabContextMenu(props) {
  const dimensions = useTerminalDimensions();
  const theme = useTheme();
  const background = () => theme.background.raised.base;
  const actionHovered = () => theme.background.raised.high;
  const dialog = useDialog();
  const clipboard = useClipboard();
  const toast = useToast();
  onCleanup(Keymap.use().mode.push("menu"));
  Keymap.createLayer(() => ({
    mode: "menu",
    commands: [{
      bind: "escape,ctrl+c",
      title: "Close tab menu",
      group: "Tabs",
      run: props.onClose
    }]
  }));
  const actions = createMemo(() => {
    const sessionID = props.state.sessionID;
    const title = props.state.title;
    const closed = (props.tabs.recentlyClosed?.() ?? []).slice(0, 10);
    return [...sessionID && props.tabs.add ? [{
      title: NEW_SESSION_TAB_TITLE,
      run: () => props.tabs.add?.()
    }] : [], ...sessionID ? [{
      title: "Rename",
      run: () => props.tabs.rename ? props.tabs.rename(sessionID) : DialogSessionRename.show(dialog, sessionID, title)
    }, {
      title: "Copy session ID",
      run: () => void clipboard.write(sessionID).then(() => toast.show({
        message: "Session ID copied to clipboard",
        variant: "info"
      })).catch(toast.error)
    }, {
      title: "Close",
      run: () => props.tabs.close(sessionID)
    }] : [], ...!sessionID && props.tabs.reopen ? [{
      title: "Recently closed tabs"
    }, ...closed.map((tab) => ({
      title: tab.title || "Untitled session",
      run: () => props.tabs.reopen?.(tab.sessionID)
    })), ...closed.length === 0 ? [{
      title: "No recently closed tabs"
    }] : []] : []];
  });
  const [selected, setSelected] = createSignal();
  const width = () => Math.min(dimensions().width, Math.max(CONTEXT_MENU_WIDTH, ...actions().map((action) => Math.min(50, stringWidth(action.title) + 2))));
  const height = () => Math.min(actions().length, dimensions().height);
  const top = () => Math.max(0, Math.min(props.state.y + 1, dimensions().height - height()));
  const left = () => Math.max(0, Math.min(props.state.x, dimensions().width - width()));
  const run = (index) => {
    const action = actions()[index];
    if (!action?.run) return;
    props.onClose();
    action.run();
  };
  return createComponent2(Portal, {
    ref: (container) => {
      if (!(container instanceof BoxRenderable2)) return;
      container.position = "absolute";
      container.left = 0;
      container.top = 0;
      container.zIndex = 2500;
    },
    get children() {
      var _el$4 = createElement("box"), _el$5 = createElement("scrollbox");
      insertNode(_el$4, _el$5);
      setProp(_el$4, "position", "absolute");
      setProp(_el$4, "left", 0);
      setProp(_el$4, "top", 0);
      setProp(_el$4, "zIndex", 2500);
      setProp(_el$4, "onMouseDown", (event) => {
        props.onClose();
        event.preventDefault();
        event.stopPropagation();
      });
      setProp(_el$5, "position", "absolute");
      setProp(_el$5, "scrollX", false);
      setProp(_el$5, "scrollbarOptions", {
        visible: false
      });
      setProp(_el$5, "onMouseDown", (event) => {
        if (event.button === RIGHT_MOUSE_BUTTON) props.onClose();
        event.preventDefault();
        event.stopPropagation();
      });
      insert(_el$5, createComponent2(For, {
        get each() {
          return actions();
        },
        children: (action, index) => (() => {
          var _el$6 = createElement("box"), _el$7 = createElement("text");
          insertNode(_el$6, _el$7);
          setProp(_el$6, "width", "100%");
          setProp(_el$6, "paddingLeft", 1);
          setProp(_el$6, "paddingRight", 1);
          setProp(_el$6, "height", 1);
          setProp(_el$6, "flexShrink", 0);
          setProp(_el$6, "onMouseOver", () => setSelected(action.run ? index() : void 0));
          setProp(_el$6, "onMouseOut", () => setSelected(void 0));
          setProp(_el$6, "onMouseUp", (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (event.button === RIGHT_MOUSE_BUTTON) return;
            run(index());
          });
          setProp(_el$7, "selectable", false);
          setProp(_el$7, "truncate", true);
          insert(_el$7, () => action.title);
          effect((_p$) => {
            var _v$15 = action.run && selected() === index() ? actionHovered() : void 0, _v$16 = action.run ? theme.text.base : theme.text.muted;
            _v$15 !== _p$.e && (_p$.e = setProp(_el$6, "backgroundColor", _v$15, _p$.e));
            _v$16 !== _p$.t && (_p$.t = setProp(_el$7, "fg", _v$16, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$6;
        })()
      }));
      effect((_p$) => {
        var _v$0 = dimensions().width, _v$1 = dimensions().height, _v$10 = left(), _v$11 = top(), _v$12 = height(), _v$13 = width(), _v$14 = background();
        _v$0 !== _p$.e && (_p$.e = setProp(_el$4, "width", _v$0, _p$.e));
        _v$1 !== _p$.t && (_p$.t = setProp(_el$4, "height", _v$1, _p$.t));
        _v$10 !== _p$.a && (_p$.a = setProp(_el$5, "left", _v$10, _p$.a));
        _v$11 !== _p$.o && (_p$.o = setProp(_el$5, "top", _v$11, _p$.o));
        _v$12 !== _p$.i && (_p$.i = setProp(_el$5, "height", _v$12, _p$.i));
        _v$13 !== _p$.n && (_p$.n = setProp(_el$5, "width", _v$13, _p$.n));
        _v$14 !== _p$.s && (_p$.s = setProp(_el$5, "backgroundColor", _v$14, _p$.s));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0,
        o: void 0,
        i: void 0,
        n: void 0,
        s: void 0
      });
      return _el$4;
    }
  });
}
function SessionTabs(props = {}) {
  const config = useConfig().data;
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return props.orientation === "vertical";
        },
        get children() {
          return createComponent2(VerticalSessionTabs, {
            get controller() {
              return props.controller;
            },
            get animations() {
              return props.animations;
            },
            get spinner() {
              return props.spinner;
            },
            get unreadMarker() {
              return props.unreadMarker;
            },
            get numbers() {
              return (props.indicators ?? config.tabs.indicators) === "numbers";
            },
            get width() {
              return props.width;
            }
          });
        }
      }), createComponent2(Match, {
        when: true,
        get children() {
          return createComponent2(HorizontalSessionTabs, {
            get controller() {
              return props.controller;
            },
            get animations() {
              return props.animations;
            },
            get spinner() {
              return props.spinner;
            },
            get unreadMarker() {
              return props.unreadMarker;
            },
            get numbers() {
              return (props.indicators ?? config.tabs.indicators) === "numbers";
            }
          });
        }
      })];
    }
  });
}
function VerticalSessionTabs(props) {
  const tabs = props.controller ?? useSessionTabs();
  const data = props.controller ? void 0 : useData();
  const dimensions = useTerminalDimensions();
  const renderer = useRenderer();
  const theme = useTheme();
  const background = () => theme.background.raised.base;
  const actionSelected = () => theme.background.action.primary.selected;
  const actionHovered = () => theme.background.raised.high;
  const base = useTheme();
  const config = useConfig().data;
  const animations = () => props.animations ?? config.animations ?? true;
  const width = () => props.width ?? SESSION_SIDEBAR_WIDTH;
  const compact = createMemo(() => width() < SESSION_TABS_COMPACT_BREAKPOINT);
  const tooltipWidth = () => Math.min(54, dimensions().width - width());
  const stride = () => compact() ? 2 : 3;
  const unreadColor = () => theme.hue.accent[200];
  const activeNumber = () => theme.hue.interactive[200];
  const idleNumber = () => tint(theme.text.formfield.base, background(), 0.55);
  const separatorUpperPulseColor = createMemo(() => tint(background(), theme.text.base, 0.04));
  const separatorLowerPulseColor = createMemo(() => tint(background(), theme.text.base, 0.05));
  const [addHovered, setAddHovered] = createSignal(false);
  const marquee = createTabMarquee(animations);
  const hovered = marquee.hovered;
  createEffect(() => {
    compact();
    untrack(marquee.reset);
  });
  const [hoverY, setHoverY] = createSignal(0);
  const [scrollTop, setScrollTop] = createSignal(0);
  const detail = (sessionID) => {
    const fixture = tabs.detail?.(sessionID);
    if (fixture !== void 0) return fixture;
    const session = data?.session.get(sessionID);
    const project = session ? data?.project.get(session.projectID) : void 0;
    const vcs = session ? data?.location.vcs.info(session.location) : void 0;
    const location = session ? data?.location.info(session.location) : void 0;
    return sessionTabDetail(projectName(project, session?.location.directory) ?? "", vcs?.branch.current, vcs?.branch.default, !!location && location.project.directory !== location.project.canonical);
  };
  const [dragging, setDragging] = createSignal();
  const [preview, setPreview] = createSignal();
  const [contextMenu, setContextMenu] = createSignal();
  const newTab = () => tabs.newTab?.() ?? false;
  const activeID = createMemo(() => newTab() ? void 0 : tabs.current());
  const ordered = createMemo(() => {
    const pending = preview();
    if (!pending) return tabs.tabs();
    return moveSessionTab(tabs.tabs(), pending.sessionID, pending.index);
  });
  const items = ordered;
  const highlightColor = createMemo(() => tint(background(), actionHovered(), actionHovered().a));
  const highlighted = (sessionID) => sessionID !== void 0 && (activeID() === sessionID || hovered() === sessionID || dragging() === sessionID);
  const addHighlighted = () => newTab() || addHovered();
  const belowHighlighted = createMemo(() => {
    const tab = items()[Math.floor(scrollTop() / stride())];
    return tab ? highlighted(tab.sessionID) : addHighlighted();
  });
  createEffect(() => {
    const active = marquee.active();
    if (active && !items().some((tab) => tab.sessionID === active)) marquee.reset();
  });
  const statuses = createMemo(() => new Map(items().map((tab) => {
    const status = tabs.status(tab.sessionID);
    return [tab.sessionID, {
      ...status,
      complete: sessionTabComplete(status.unread, status.busy),
      runs: status.busy && !status.attention,
      glows: Boolean(status.attention || tab.sessionID !== activeID() && !status.busy && status.unread !== void 0)
    }];
  })));
  const itemStatus = (tab) => statuses().get(tab.sessionID);
  let rail;
  let scroll;
  const updateScroll = () => setScrollTop(scroll?.scrollTop ?? 0);
  onCleanup(() => scroll?.verticalScrollBar.off("change", updateScroll));
  let didDrag = false;
  let addPressed = false;
  let suppressClick = false;
  createEffect(() => {
    const pending = preview();
    if (!pending || dragging()) return;
    const index = tabs.tabs().findIndex((tab) => tab.sessionID === pending.sessionID);
    if (index === -1 || index === Math.min(pending.index, tabs.tabs().length - 1)) setPreview(void 0);
  });
  createEffect(() => {
    if (!scroll) return;
    dimensions();
    const index = newTab() ? items().length : items().findIndex((tab) => tab.sessionID === activeID());
    if (index === -1) return;
    const top = index * stride();
    const height = compact() ? 3 : newTab() ? 1 : 2;
    const reveal = () => {
      if (!scroll) return;
      if (top < scroll.scrollTop) return scroll.scrollTo(top);
      if (top + height > scroll.scrollTop + scroll.viewport.height) {
        scroll.scrollTo(top + height - scroll.viewport.height);
      }
    };
    renderer.once(CliRenderEvents2.FRAME, reveal);
    renderer.requestRender();
    onCleanup(() => renderer.off(CliRenderEvents2.FRAME, reveal));
  });
  const release = () => {
    const source = dragging();
    if (!source) return;
    if (didDrag) suppressClick = true;
    setDragging(void 0);
    const pending = preview();
    if (pending?.sessionID === source) tabs.move(pending.sessionID, pending.index);
    tabs.select(source);
  };
  const drag = (event) => {
    if (!rail) return;
    const source = dragging();
    if (!source) return;
    didDrag = true;
    const target = Math.max(0, Math.min(tabs.tabs().length - 1, Math.floor((event.y - (scroll?.viewport.screenY ?? rail.screenY + 1) - (compact() ? 1 : 0) + (scroll?.scrollTop ?? 0)) / stride())));
    const sourceIndex = items().findIndex((item) => item.sessionID === source);
    if (target !== sourceIndex && preview()?.index !== target) setPreview({
      sessionID: source,
      index: target
    });
  };
  return (() => {
    var _el$8 = createElement("box"), _el$9 = createElement("scrollbox"), _el$0 = createElement("box");
    insertNode(_el$8, _el$9);
    use((element) => rail = element, _el$8);
    setProp(_el$8, "height", "100%");
    setProp(_el$8, "flexShrink", 0);
    setProp(_el$8, "flexDirection", "column");
    setProp(_el$8, "position", "relative");
    setProp(_el$8, "paddingTop", 1);
    setProp(_el$8, "onMouseUp", (event) => {
      if (event.button === RIGHT_MOUSE_BUTTON) return;
      release();
      if (!didDrag) return;
      didDrag = false;
      queueMicrotask(() => suppressClick = false);
    });
    setProp(_el$8, "onMouseDrag", drag);
    setProp(_el$8, "onMouseDragEnd", release);
    insert(_el$8, createComponent2(Show, {
      get when() {
        return compact();
      },
      get children() {
        return createComponent2(SessionTabsRailControls, {
          get width() {
            return width();
          },
          tabs,
          get belowHighlighted() {
            return belowHighlighted();
          }
        });
      }
    }), _el$9);
    insertNode(_el$9, _el$0);
    use((element) => {
      scroll = element;
      scroll.verticalScrollBar.on("change", updateScroll);
      updateScroll();
    }, _el$9);
    setProp(_el$9, "flexGrow", 1);
    setProp(_el$9, "minHeight", 0);
    setProp(_el$9, "scrollbarOptions", {
      visible: false
    });
    setProp(_el$0, "flexShrink", 0);
    setProp(_el$0, "flexDirection", "column");
    setProp(_el$0, "gap", 1);
    insert(_el$0, createComponent2(For, {
      get each() {
        return items();
      },
      children: (tab, index) => {
        const selected = () => activeID() === tab.sessionID;
        const status = createMemo(() => itemStatus(tab));
        const [sweepLevel, setSweepLevel] = createSignal(0);
        const [closeHovered, setCloseHovered] = createSignal(false);
        const session = createMemo(() => data?.session.get(tab.sessionID));
        const numberWidth = () => Math.max(2, String(items().length).length);
        const prefixWidth = () => numberWidth() + 1;
        const restingTitleWidth = () => Math.max(1, width() - prefixWidth() - 1);
        const hoveredTitleWidth = () => Math.max(1, restingTitleWidth() - 1);
        const titleWidth = () => hovered() === tab.sessionID ? hoveredTitleWidth() : restingTitleWidth();
        const title = () => (props.controller ? void 0 : session()?.title) ?? tab.title ?? "Untitled session";
        const scrolling = () => marquee.active() === tab.sessionID;
        const visibleTitleParts = createMemo(() => scrolling() ? marqueeTextParts(title(), titleWidth(), marquee.offset()) : graphemes(takeWidth(title(), titleWidth())).map((value) => ({
          value,
          separator: false
        })));
        const visibleTitle = createMemo(() => visibleTitleParts().map((part) => part.value).join(""));
        const titleFades = createMemo(() => marqueeOverflows(title(), titleWidth()) && titleWidth() > FADE_WIDTH);
        const tabDetail = createMemo(() => detail(tab.sessionID));
        const visibleDetail = createMemo(() => takeWidth(tabDetail(), titleWidth()));
        const visibleDetailParts = createMemo(() => graphemes(visibleDetail()));
        const detailFades = createMemo(() => marqueeOverflows(tabDetail(), titleWidth()) && titleWidth() > FADE_WIDTH);
        const tabBackground = createMemo(() => {
          if (selected() && !compact()) return actionSelected();
          if (compact() && selected() || hovered() === tab.sessionID || dragging() === tab.sessionID) return actionHovered();
          return background();
        });
        const pulseBackground = createMemo(() => tint(background(), tabBackground(), tabBackground().a));
        const runs = () => status().runs;
        const numberIgnition = createNumberIgnition(runs, () => status().promptPulse, animations);
        const numberColor = () => {
          const base2 = hovered() === tab.sessionID && !selected() ? foreground() : tint(idleNumber(), tint(theme.text.base, pulseBackground(), 0.25), Number(selected()));
          const color = tabFeedbackColor(status(), theme) ?? tint(base2, glowHue(), numberGlow.value().level);
          const runningColor = runs() ? activeNumber() : color;
          return sweepLevel() === 0 ? tint(runningColor, theme.text.base, numberIgnition.value().level) : tint(runningColor, theme.text.base, Math.max(numberIgnition.value().level, 0.35 * sweepLevel()));
        };
        const foreground = () => {
          if (hovered() === tab.sessionID) return theme.text.base;
          return selected() ? theme.text.base : theme.text.muted;
        };
        const complete = () => status().complete;
        let lastGlowHue;
        const glowHue = () => {
          const feedback = tabFeedbackColor(status(), theme);
          if (feedback) return lastGlowHue = feedback;
          if (status().unread !== void 0) return lastGlowHue = unreadColor();
          return lastGlowHue ?? unreadColor();
        };
        const pulseColor = createMemo(() => tint(pulseBackground(), theme.text.base, 0.25));
        const flashColor = createMemo(() => tint(pulseBackground(), theme.text.base, 0.7));
        const glowLevel = createGlowLevel(() => selected() && Boolean(status().attention), animations);
        const glowColor = createMemo(() => tint(pulseBackground(), glowHue(), 0.45 * glowLevel()));
        const detailPulseColor = createMemo(() => tint(pulseBackground(), theme.text.base, 0.13));
        const detailFlashColor = createMemo(() => tint(pulseBackground(), theme.text.base, 0.42));
        const detailGlowColor = createMemo(() => tint(pulseBackground(), glowHue(), 0.25 * glowLevel()));
        const detailColor = createMemo(() => tint(theme.text.muted, pulseBackground(), 0.35));
        const detailTextColor = (index2) => detailFades() ? fadeTitleColor(detailColor(), pulseBackground(), index2, visibleDetailParts().length, 0) : detailColor();
        const glows = () => status().glows;
        const titleGlow = createAnimatable({
          level: 0
        }, {
          enabled: animations,
          transition: tween({
            duration: 0.4
          })
        });
        createEffect(() => titleGlow.animate({
          level: glows() ? 1 : 0
        }));
        const numberGlow = createAnimatable({
          level: 0
        }, {
          enabled: animations,
          transition: tween({
            duration: 0.4
          })
        });
        createEffect(() => numberGlow.animate({
          level: status().attention || status().unread === "error" || complete() ? 1 : 0
        }));
        const previous = createMemo(() => items()[index() - 1]);
        const previousStatus = createMemo(() => {
          const tab2 = previous();
          return tab2 ? itemStatus(tab2) : {
            ...EMPTY_SESSION_TAB_STATUS,
            complete: false,
            runs: false,
            glows: false
          };
        });
        const previousGlows = () => previousStatus().glows;
        const previousRuns = () => previousStatus().runs;
        const previousGlowLevel = createGlowLevel(() => previous()?.sessionID === activeID() && Boolean(previousStatus().attention), animations);
        let lastPreviousGlowHue;
        const previousGlowHue = () => {
          const feedback = tabFeedbackColor(previousStatus(), theme);
          if (feedback) return lastPreviousGlowHue = feedback;
          if (previousStatus().unread !== void 0) return lastPreviousGlowHue = unreadColor();
          return lastPreviousGlowHue ?? unreadColor();
        };
        const separatorUpperColor = createMemo(() => tint(background(), previousGlowHue(), 0.1 * previousGlowLevel()));
        const separatorLowerColor = createMemo(() => tint(background(), glowHue(), 0.12 * glowLevel()));
        const titleColor = (index2, separator) => {
          const level = titleGlow.value().level;
          const color = level === 0 ? foreground() : glowTextColor(foreground(), glowColor(), 1 + numberWidth() + index2, width(), level);
          const faded = titleFades() ? fadeTitleColor(color, pulseBackground(), index2, visibleTitleParts().length, scrolling() ? marquee.leading() : 0) : color;
          return separator ? tint(faded, pulseBackground(), 0.55) : faded;
        };
        return (() => {
          var _el$14 = createElement("box");
          setProp(_el$14, "width", "100%");
          setProp(_el$14, "position", "relative");
          setProp(_el$14, "flexDirection", "column");
          setProp(_el$14, "onMouseOver", (event) => {
            setHoverY(event.y);
            marquee.enter(tab.sessionID, title(), compact() ? Infinity : hoveredTitleWidth());
          });
          setProp(_el$14, "onMouseOut", () => marquee.leave(tab.sessionID));
          setProp(_el$14, "onMouseDown", (event) => {
            if (event.button === MIDDLE_MOUSE_BUTTON) {
              didDrag = false;
              setDragging(void 0);
              tabs.close(tab.sessionID);
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            if (event.button === RIGHT_MOUSE_BUTTON) {
              didDrag = false;
              setDragging(void 0);
              if (!rail) return;
              setContextMenu({
                x: event.x,
                y: event.y,
                sessionID: tab.sessionID,
                title: tab.title
              });
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            didDrag = false;
            marquee.enter(tab.sessionID, title(), compact() ? Infinity : hoveredTitleWidth());
            setDragging(tab.sessionID);
          });
          insert(_el$14, createComponent2(Show, {
            get when() {
              return compact();
            },
            get children() {
              return [createComponent2(Show, {
                get when() {
                  return highlighted(tab.sessionID);
                },
                get children() {
                  return [createComponent2(SessionTabHalfRow, {
                    top: -1,
                    edge: "top",
                    get width() {
                      return width();
                    },
                    get color() {
                      return pulseBackground();
                    },
                    get background() {
                      return memo2(() => !!highlighted(items()[index() - 1]?.sessionID))() ? highlightColor() : background();
                    }
                  }), createComponent2(SessionTabHalfRow, {
                    top: 1,
                    edge: "bottom",
                    get width() {
                      return width();
                    },
                    get color() {
                      return pulseBackground();
                    },
                    get background() {
                      return memo2(() => !!(index() === items().length - 1 ? addHighlighted() : highlighted(items()[index() + 1]?.sessionID)))() ? highlightColor() : background();
                    }
                  })];
                }
              }), (() => {
                var _el$15 = createElement("box");
                setProp(_el$15, "height", 1);
                setProp(_el$15, "flexDirection", "row");
                setProp(_el$15, "justifyContent", "center");
                insert(_el$15, createComponent2(TabIndicator, {
                  centered: true,
                  get selected() {
                    return selected();
                  },
                  get width() {
                    return width();
                  },
                  get status() {
                    return status();
                  },
                  get label() {
                    return sessionTabNumberLabel(index());
                  },
                  get idleLabel() {
                    return graphemes(title().trimStart())[0] ?? "U";
                  },
                  get color() {
                    return memo2(() => !!selected())() ? theme.text.base : memo2(() => !!props.numbers)() ? numberColor() : tabFeedbackColor(status(), theme) ?? (runs() ? activeNumber() : foreground());
                  },
                  get unreadColor() {
                    return tabFeedbackColor(status(), theme) ?? unreadColor();
                  },
                  get backgroundColor() {
                    return pulseBackground();
                  },
                  get flashColor() {
                    return theme.text.base;
                  },
                  get animations() {
                    return animations();
                  },
                  get numbers() {
                    return props.numbers;
                  },
                  get spinner() {
                    return props.spinner;
                  },
                  get unreadMarker() {
                    return props.unreadMarker;
                  },
                  get attributes() {
                    return memo2(() => !!selected())() ? TextAttributes2.BOLD : void 0;
                  }
                }));
                return _el$15;
              })()];
            }
          }), null);
          insert(_el$14, createComponent2(Show, {
            get when() {
              return !compact();
            },
            get children() {
              return [createComponent2(TabPulse, {
                top: -1,
                edge: "above",
                get enabled() {
                  return animations();
                },
                get active() {
                  return runs();
                },
                get outerActive() {
                  return previousRuns();
                },
                get promptPulse() {
                  return status().promptPulse;
                },
                get outerPromptPulse() {
                  return previousStatus().promptPulse;
                },
                get complete() {
                  return memo2(() => !!complete())() && !status().attention;
                },
                get outerComplete() {
                  return memo2(() => !!previousStatus().complete)() && !previousStatus().attention;
                },
                get glow() {
                  return glows();
                },
                get outerGlow() {
                  return previousGlows();
                },
                get color() {
                  return separatorLowerPulseColor();
                },
                get outerColor() {
                  return separatorUpperPulseColor();
                },
                get flashColor() {
                  return tint(background(), theme.text.base, 0.22);
                },
                get outerFlashColor() {
                  return tint(background(), theme.text.base, 0.18);
                },
                flashTail: 8,
                get glowColor() {
                  return separatorLowerColor();
                },
                get outerGlowColor() {
                  return separatorUpperColor();
                },
                glowTail: 8,
                outerGlowTail: 5,
                get completionColor() {
                  return separatorLowerColor();
                },
                get outerCompletionColor() {
                  return separatorUpperColor();
                },
                get backgroundColor() {
                  return background();
                }
              }), createComponent2(Show, {
                get when() {
                  return index() === items().length - 1;
                },
                get children() {
                  return createComponent2(TabPulse, {
                    top: 2,
                    edge: "below",
                    get enabled() {
                      return animations();
                    },
                    get active() {
                      return runs();
                    },
                    outerActive: false,
                    get promptPulse() {
                      return status().promptPulse;
                    },
                    outerPromptPulse: 0,
                    get complete() {
                      return memo2(() => !!complete())() && !status().attention;
                    },
                    outerComplete: false,
                    get glow() {
                      return glows();
                    },
                    outerGlow: false,
                    get color() {
                      return tint(background(), theme.text.base, 0.04);
                    },
                    get outerColor() {
                      return tint(background(), theme.text.base, 6e-3);
                    },
                    get flashColor() {
                      return tint(background(), theme.text.base, 0.18);
                    },
                    flashTail: 8,
                    get glowColor() {
                      return tint(background(), glowHue(), 0.1 * glowLevel());
                    },
                    get outerGlowColor() {
                      return background();
                    },
                    glowTail: 8,
                    outerGlowTail: 5,
                    get completionColor() {
                      return tint(background(), glowHue(), 0.1 * glowLevel());
                    },
                    get outerCompletionColor() {
                      return background();
                    },
                    get backgroundColor() {
                      return background();
                    }
                  });
                }
              }), (() => {
                var _el$16 = createElement("box"), _el$17 = createElement("box"), _el$18 = createElement("title_shimmer"), _el$19 = createElement("text");
                insertNode(_el$16, _el$17);
                setProp(_el$16, "height", 1);
                setProp(_el$16, "width", "100%");
                setProp(_el$16, "flexDirection", "row");
                setProp(_el$16, "position", "relative");
                insert(_el$16, createComponent2(TabPulse, {
                  get enabled() {
                    return animations();
                  },
                  get active() {
                    return runs();
                  },
                  get promptPulse() {
                    return status().promptPulse;
                  },
                  get complete() {
                    return memo2(() => !!complete())() && !status().attention;
                  },
                  get glow() {
                    return glows();
                  },
                  get color() {
                    return pulseColor();
                  },
                  get glowColor() {
                    return glowColor();
                  },
                  get flashColor() {
                    return flashColor();
                  },
                  flashTail: 8,
                  get completionColor() {
                    return glowColor();
                  },
                  get backgroundColor() {
                    return pulseBackground();
                  },
                  onLevel: setSweepLevel
                }), _el$17);
                insertNode(_el$17, _el$18);
                insertNode(_el$17, _el$19);
                setProp(_el$17, "zIndex", 1);
                setProp(_el$17, "width", "100%");
                setProp(_el$17, "flexDirection", "row");
                setProp(_el$17, "paddingRight", 1);
                insert(_el$17, createComponent2(TabIndicator, {
                  get status() {
                    return status();
                  },
                  get label() {
                    return sessionTabNumberLabel(index());
                  },
                  get width() {
                    return numberWidth();
                  },
                  get color() {
                    return numberColor();
                  },
                  get unreadColor() {
                    return tabFeedbackColor(status(), theme) ?? unreadColor();
                  },
                  get backgroundColor() {
                    return pulseBackground();
                  },
                  get flashColor() {
                    return theme.text.base;
                  },
                  get animations() {
                    return animations();
                  },
                  get numbers() {
                    return props.numbers;
                  },
                  get spinner() {
                    return props.spinner;
                  },
                  get unreadMarker() {
                    return props.unreadMarker;
                  },
                  get attributes() {
                    return memo2(() => !!selected())() ? TextAttributes2.BOLD : void 0;
                  }
                }), _el$18);
                setProp(_el$18, "height", 1);
                setProp(_el$18, "wrapMode", "none");
                setProp(_el$18, "selectable", false);
                insert(_el$18, createComponent2(Show, {
                  get when() {
                    return scrolling() || titleGlow.value().level > 0 || titleFades();
                  },
                  get fallback() {
                    return visibleTitle();
                  },
                  get children() {
                    return createComponent2(Index, {
                      get each() {
                        return visibleTitleParts();
                      },
                      children: (part, index2) => (() => {
                        var _el$23 = createElement("span");
                        insert(_el$23, () => part().value);
                        effect((_$p) => setProp(_el$23, "style", {
                          fg: titleColor(index2, part().separator)
                        }, _$p));
                        return _el$23;
                      })()
                    });
                  }
                }));
                setProp(_el$19, "position", "absolute");
                setProp(_el$19, "right", 1);
                setProp(_el$19, "zIndex", 2);
                setProp(_el$19, "width", 1);
                setProp(_el$19, "selectable", false);
                setProp(_el$19, "onMouseOver", () => setCloseHovered(true));
                setProp(_el$19, "onMouseOut", () => setCloseHovered(false));
                setProp(_el$19, "onMouseDown", (event) => {
                  if (event.button === RIGHT_MOUSE_BUTTON || hovered() !== tab.sessionID) return;
                  didDrag = false;
                  event.stopPropagation();
                });
                setProp(_el$19, "onMouseUp", (event) => {
                  if (event.button === RIGHT_MOUSE_BUTTON) return;
                  if (suppressClick) return;
                  if (hovered() !== tab.sessionID) return;
                  event.stopPropagation();
                  tabs.close(tab.sessionID);
                });
                insert(_el$19, () => hovered() === tab.sessionID ? "✕" : "");
                effect((_p$) => {
                  var _v$30 = titleWidth(), _v$31 = foreground(), _v$32 = {
                    pending: status().renaming,
                    title: title()
                  }, _v$33 = animations(), _v$34 = pulseBackground(), _v$35 = status().renaming && !animations() ? TextAttributes2.DIM : selected() ? TextAttributes2.BOLD : void 0, _v$36 = closeHovered() ? theme.text.base : theme.text.muted;
                  _v$30 !== _p$.e && (_p$.e = setProp(_el$18, "width", _v$30, _p$.e));
                  _v$31 !== _p$.t && (_p$.t = setProp(_el$18, "fg", _v$31, _p$.t));
                  _v$32 !== _p$.a && (_p$.a = setProp(_el$18, "rename", _v$32, _p$.a));
                  _v$33 !== _p$.o && (_p$.o = setProp(_el$18, "enabled", _v$33, _p$.o));
                  _v$34 !== _p$.i && (_p$.i = setProp(_el$18, "backdrop", _v$34, _p$.i));
                  _v$35 !== _p$.n && (_p$.n = setProp(_el$18, "attributes", _v$35, _p$.n));
                  _v$36 !== _p$.s && (_p$.s = setProp(_el$19, "fg", _v$36, _p$.s));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0,
                  o: void 0,
                  i: void 0,
                  n: void 0,
                  s: void 0
                });
                return _el$16;
              })(), (() => {
                var _el$20 = createElement("box"), _el$21 = createElement("box"), _el$22 = createElement("text");
                insertNode(_el$20, _el$21);
                setProp(_el$20, "height", 1);
                setProp(_el$20, "width", "100%");
                setProp(_el$20, "position", "relative");
                setProp(_el$20, "flexDirection", "row");
                insert(_el$20, createComponent2(TabPulse, {
                  get enabled() {
                    return animations();
                  },
                  get active() {
                    return runs();
                  },
                  get promptPulse() {
                    return status().promptPulse;
                  },
                  get complete() {
                    return memo2(() => !!complete())() && !status().attention;
                  },
                  get glow() {
                    return glows();
                  },
                  get color() {
                    return detailPulseColor();
                  },
                  get glowColor() {
                    return detailGlowColor();
                  },
                  glowTail: 10,
                  get flashColor() {
                    return detailFlashColor();
                  },
                  flashTail: 8,
                  get completionColor() {
                    return detailGlowColor();
                  },
                  get backgroundColor() {
                    return pulseBackground();
                  }
                }), _el$21);
                insertNode(_el$21, _el$22);
                setProp(_el$21, "zIndex", 1);
                setProp(_el$21, "width", "100%");
                setProp(_el$21, "flexDirection", "row");
                setProp(_el$21, "paddingRight", 2);
                setProp(_el$22, "wrapMode", "none");
                setProp(_el$22, "selectable", false);
                insert(_el$22, createComponent2(Show, {
                  get when() {
                    return detailFades();
                  },
                  get fallback() {
                    return visibleDetail();
                  },
                  get children() {
                    return createComponent2(For, {
                      get each() {
                        return visibleDetailParts();
                      },
                      children: (character, index2) => (() => {
                        var _el$24 = createElement("span");
                        insert(_el$24, character);
                        effect((_$p) => setProp(_el$24, "style", {
                          fg: detailTextColor(index2())
                        }, _$p));
                        return _el$24;
                      })()
                    });
                  }
                }));
                effect((_p$) => {
                  var _v$37 = prefixWidth(), _v$38 = detailColor();
                  _v$37 !== _p$.e && (_p$.e = setProp(_el$21, "paddingLeft", _v$37, _p$.e));
                  _v$38 !== _p$.t && (_p$.t = setProp(_el$22, "fg", _v$38, _p$.t));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0
                });
                return _el$20;
              })()];
            }
          }), null);
          effect((_p$) => {
            var _v$39 = compact() ? 1 : 2, _v$40 = tabBackground();
            _v$39 !== _p$.e && (_p$.e = setProp(_el$14, "height", _v$39, _p$.e));
            _v$40 !== _p$.t && (_p$.t = setProp(_el$14, "backgroundColor", _v$40, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$14;
        })();
      }
    }), null);
    insert(_el$0, createComponent2(Show, {
      get when() {
        return tabs.add || newTab();
      },
      get children() {
        var _el$1 = createElement("box"), _el$10 = createElement("text");
        insertNode(_el$1, _el$10);
        setProp(_el$1, "height", 1);
        setProp(_el$1, "width", "100%");
        setProp(_el$1, "position", "relative");
        setProp(_el$1, "flexDirection", "row");
        setProp(_el$1, "alignItems", "center");
        setProp(_el$1, "onMouseOver", () => setAddHovered(true));
        setProp(_el$1, "onMouseOut", () => setAddHovered(false));
        setProp(_el$1, "onMouseDown", (event) => {
          didDrag = false;
          setDragging(void 0);
          addPressed = event.button !== RIGHT_MOUSE_BUTTON;
          if (addPressed) return;
          if (!rail) return;
          setContextMenu({
            x: event.x,
            y: event.y
          });
          event.preventDefault();
          event.stopPropagation();
        });
        setProp(_el$1, "onMouseUp", (event) => {
          if (event.button === RIGHT_MOUSE_BUTTON) return;
          if (suppressClick) return;
          if (!addPressed) return;
          addPressed = false;
          if (!newTab()) tabs.add?.();
        });
        setProp(_el$1, "onMouseDragEnd", () => addPressed = false);
        insert(_el$1, createComponent2(Show, {
          get when() {
            return memo2(() => !!compact())() && addHighlighted();
          },
          get children() {
            return [createComponent2(SessionTabHalfRow, {
              top: -1,
              edge: "top",
              get width() {
                return width();
              },
              get color() {
                return highlightColor();
              },
              get background() {
                return memo2(() => !!highlighted(items().at(-1)?.sessionID))() ? highlightColor() : background();
              }
            }), createComponent2(SessionTabHalfRow, {
              top: 1,
              edge: "bottom",
              get width() {
                return width();
              },
              get color() {
                return highlightColor();
              },
              get background() {
                return background();
              }
            })];
          }
        }), _el$10);
        insertNode(_el$10, createTextNode(`+`));
        setProp(_el$10, "selectable", false);
        insert(_el$1, createComponent2(Show, {
          get when() {
            return !compact();
          },
          get children() {
            var _el$12 = createElement("text");
            setProp(_el$12, "wrapMode", "none");
            setProp(_el$12, "selectable", false);
            insert(_el$12, NEW_SESSION_TAB_TITLE);
            effect((_p$) => {
              var _v$17 = newTab() || addHovered() ? theme.text.base : theme.text.muted, _v$18 = newTab() ? TextAttributes2.BOLD : void 0;
              _v$17 !== _p$.e && (_p$.e = setProp(_el$12, "fg", _v$17, _p$.e));
              _v$18 !== _p$.t && (_p$.t = setProp(_el$12, "attributes", _v$18, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$12;
          }
        }), null);
        insert(_el$1, createComponent2(Show, {
          get when() {
            return memo2(() => !!newTab())() && !compact();
          },
          get children() {
            var _el$13 = createElement("text");
            setProp(_el$13, "position", "absolute");
            setProp(_el$13, "right", 1);
            setProp(_el$13, "zIndex", 2);
            setProp(_el$13, "width", 1);
            setProp(_el$13, "selectable", false);
            setProp(_el$13, "onMouseUp", (event) => {
              if (event.button === RIGHT_MOUSE_BUTTON) return;
              if (suppressClick) return;
              if (!addHovered()) return;
              event.stopPropagation();
              tabs.close();
            });
            insert(_el$13, () => addHovered() ? "×" : "");
            effect((_$p) => setProp(_el$13, "fg", theme.text.muted, _$p));
            return _el$13;
          }
        }), null);
        effect((_p$) => {
          var _v$19 = compact() ? 0 : 1, _v$20 = compact() ? "center" : "flex-start", _v$21 = newTab() && !compact() ? actionSelected() : addHovered() || compact() && newTab() ? actionHovered() : background(), _v$22 = compact() ? 1 : 2, _v$23 = newTab() || addHovered() ? theme.text.base : idleNumber(), _v$24 = newTab() ? TextAttributes2.BOLD : void 0;
          _v$19 !== _p$.e && (_p$.e = setProp(_el$1, "paddingLeft", _v$19, _p$.e));
          _v$20 !== _p$.t && (_p$.t = setProp(_el$1, "justifyContent", _v$20, _p$.t));
          _v$21 !== _p$.a && (_p$.a = setProp(_el$1, "backgroundColor", _v$21, _p$.a));
          _v$22 !== _p$.o && (_p$.o = setProp(_el$10, "width", _v$22, _p$.o));
          _v$23 !== _p$.i && (_p$.i = setProp(_el$10, "fg", _v$23, _p$.i));
          _v$24 !== _p$.n && (_p$.n = setProp(_el$10, "attributes", _v$24, _p$.n));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0,
          i: void 0,
          n: void 0
        });
        return _el$1;
      }
    }), null);
    insert(_el$8, createComponent2(Show, {
      get when() {
        return memo2(() => !!(compact() && !dragging() && !contextMenu()))() && hovered();
      },
      children: (sessionID) => (() => {
        var _el$25 = createElement("box"), _el$26 = createElement("box"), _el$27 = createElement("text"), _el$28 = createElement("text");
        insertNode(_el$25, _el$26);
        setProp(_el$25, "position", "absolute");
        setProp(_el$25, "height", 4);
        setProp(_el$25, "paddingY", 1);
        setProp(_el$25, "zIndex", 2e3);
        insert(_el$25, createComponent2(SessionTabHalfRow, {
          top: 0,
          edge: "top",
          get width() {
            return tooltipWidth();
          },
          get color() {
            return background();
          },
          get background() {
            return base.background.base;
          }
        }), _el$26);
        insertNode(_el$26, _el$27);
        insertNode(_el$26, _el$28);
        setProp(_el$26, "height", 2);
        setProp(_el$26, "paddingX", 1);
        setProp(_el$27, "wrapMode", "none");
        setProp(_el$27, "selectable", false);
        insert(_el$27, () => truncateWidth(data?.session.get(sessionID())?.title ?? items().find((tab) => tab.sessionID === sessionID())?.title ?? "Untitled session", tooltipWidth() - 2));
        setProp(_el$28, "wrapMode", "none");
        setProp(_el$28, "selectable", false);
        insert(_el$28, () => takeWidth(detail(sessionID()), tooltipWidth() - 2));
        insert(_el$25, createComponent2(SessionTabHalfRow, {
          top: 3,
          edge: "bottom",
          get width() {
            return tooltipWidth();
          },
          get color() {
            return background();
          },
          get background() {
            return base.background.base;
          }
        }), null);
        effect((_p$) => {
          var _v$41 = width(), _v$42 = Math.max(0, Math.min(hoverY() - 1, dimensions().height - 4) - (rail?.screenY ?? 0)), _v$43 = tooltipWidth(), _v$44 = background(), _v$45 = theme.text.base, _v$46 = theme.text.muted;
          _v$41 !== _p$.e && (_p$.e = setProp(_el$25, "left", _v$41, _p$.e));
          _v$42 !== _p$.t && (_p$.t = setProp(_el$25, "top", _v$42, _p$.t));
          _v$43 !== _p$.a && (_p$.a = setProp(_el$25, "width", _v$43, _p$.a));
          _v$44 !== _p$.o && (_p$.o = setProp(_el$26, "backgroundColor", _v$44, _p$.o));
          _v$45 !== _p$.i && (_p$.i = setProp(_el$27, "fg", _v$45, _p$.i));
          _v$46 !== _p$.n && (_p$.n = setProp(_el$28, "fg", _v$46, _p$.n));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0,
          i: void 0,
          n: void 0
        });
        return _el$25;
      })()
    }), null);
    insert(_el$8, createComponent2(Show, {
      get when() {
        return contextMenu();
      },
      children: (state) => createComponent2(TabContextMenu, {
        get state() {
          return state();
        },
        tabs,
        onClose: () => setContextMenu(void 0)
      })
    }), null);
    effect((_p$) => {
      var _v$25 = width(), _v$26 = background(), _v$27 = marquee.leaveHovered, _v$28 = background(), _v$29 = compact() ? 1 : 0;
      _v$25 !== _p$.e && (_p$.e = setProp(_el$8, "width", _v$25, _p$.e));
      _v$26 !== _p$.t && (_p$.t = setProp(_el$8, "backgroundColor", _v$26, _p$.t));
      _v$27 !== _p$.a && (_p$.a = setProp(_el$8, "onMouseOut", _v$27, _p$.a));
      _v$28 !== _p$.o && (_p$.o = setProp(_el$9, "backgroundColor", _v$28, _p$.o));
      _v$29 !== _p$.i && (_p$.i = setProp(_el$0, "paddingY", _v$29, _p$.i));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0
    });
    return _el$8;
  })();
}
function HorizontalSessionTabs(props) {
  const tabs = props.controller ?? useSessionTabs();
  const data = props.controller ? void 0 : useData();
  const dimensions = useTerminalDimensions();
  const theme = useTheme();
  const config = useConfig().data;
  const animations = () => props.animations ?? config.animations ?? true;
  const [addHovered, setAddHovered] = createSignal(false);
  const marquee = createTabMarquee(animations);
  const hovered = marquee.hovered;
  const [dragging, setDragging] = createSignal();
  const [preview, setPreview] = createSignal();
  const [contextMenu, setContextMenu] = createSignal();
  const [closeHold, setCloseHold] = createSignal();
  let strip;
  let didDrag = false;
  let addPressed = false;
  let closeHoldTimer;
  let releasingCloseHold = false;
  const clearCloseHold = () => {
    setCloseHold(void 0);
    if (closeHoldTimer) clearTimeout(closeHoldTimer);
    closeHoldTimer = void 0;
  };
  const releaseCloseHold = () => {
    if (!closeHold()) return;
    releasingCloseHold = true;
    clearCloseHold();
  };
  onCleanup(clearCloseHold);
  let suppressClick = false;
  const unreadColor = () => theme.hue.accent[200];
  const activeNumber = () => theme.hue.interactive[200];
  const idleNumber = () => tint(theme.text.formfield.base, theme.background.base, 0.55);
  const newTab = () => tabs.newTab?.() ?? false;
  const activeID = createMemo(() => newTab() ? NEW_SESSION_TAB.sessionID : tabs.current());
  const ordered = createMemo(() => {
    const pending = preview();
    if (!pending) return tabs.tabs();
    return moveSessionTab(tabs.tabs(), pending.sessionID, pending.index);
  });
  const items = createMemo(() => newTab() ? [...ordered(), NEW_SESSION_TAB] : ordered());
  const showPlus = () => Boolean(tabs.add) && !newTab();
  createEffect(() => {
    const pending = preview();
    if (!pending || dragging()) return;
    const index = tabs.tabs().findIndex((tab) => tab.sessionID === pending.sessionID);
    if (index === -1 || index === Math.min(pending.index, tabs.tabs().length - 1)) setPreview(void 0);
  });
  const heldLayout = createMemo(() => {
    const hold = closeHold();
    return hold ? heldSessionTabLayout(hold, items()) : void 0;
  });
  const layout = createMemo((previous) => heldLayout() ?? adaptiveSessionTabLayout(items(), activeID(), dimensions().width - (showPlus() ? ADD_TAB_WIDTH : 0), previous?.start));
  createEffect(() => {
    if (closeHold() && !heldLayout()) clearCloseHold();
  });
  createEffect(() => {
    const active = marquee.active();
    if (active && !layout().tabs.some((tab) => tab.sessionID === active)) marquee.reset();
  });
  const statuses = createMemo(() => new Map(layout().tabs.map((tab) => {
    const status = tab === NEW_SESSION_TAB ? EMPTY_SESSION_TAB_STATUS : tabs.status(tab.sessionID);
    return [tab.sessionID, {
      ...status,
      complete: sessionTabComplete(status.unread, status.busy)
    }];
  })));
  const targets = createMemo(() => ({
    widths: layout().widths,
    selections: layout().tabs.map((tab) => Number(tab.sessionID === activeID())),
    activities: layout().tabs.map((tab) => Number(statuses().get(tab.sessionID).complete))
  }));
  const motion = createAnimatable(targets(), {
    enabled: animations,
    transition: spring({
      visualDuration: 0.1
    })
  });
  const identity = createMemo(() => layout().tabs.map((tab) => tab.sessionID).join(":"));
  let signature = "";
  let total = 0;
  let terminalWidth = dimensions().width;
  createComputed(() => {
    const next = targets();
    const nextSignature = identity();
    const changed = Boolean(signature) && signature !== nextSignature;
    const resized = Boolean(total) && total !== layout().total;
    const terminalResized = terminalWidth !== dimensions().width;
    const previous = signature;
    signature = nextSignature;
    total = layout().total;
    terminalWidth = dimensions().width;
    const releasing = releasingCloseHold;
    releasingCloseHold = false;
    if (terminalResized && closeHold()) {
      clearCloseHold();
      return;
    }
    if (closeHold() && heldLayout()) {
      const current = untrack(motion.value);
      const seeded2 = changed ? seedSessionTabMotion(previous.split(":"), layout().tabs.map((tab) => tab.sessionID), current, next) : current;
      if (!seeded2) return motion.jump(next);
      motion.jump({
        ...seeded2,
        widths: next.widths
      });
      return motion.animate(next);
    }
    if (!changed && !resized) return motion.animate(next);
    if (!changed) return releasing ? motion.animate(next) : motion.jump(next);
    const seeded = seedSessionTabMotion(previous.split(":"), layout().tabs.map((tab) => tab.sessionID), untrack(motion.value), next);
    if (!seeded) return motion.jump(next);
    motion.jump(seeded);
    motion.animate(next);
  });
  const activeIndex = createMemo(() => layout().tabs.findIndex((tab) => tab.sessionID === activeID()));
  const visuals = createMemo(() => {
    const current = signature === identity() && total === layout().total ? motion.value() : targets();
    const widths = current.widths.map((width) => Math.max(1, Math.round(width)));
    const active = activeIndex();
    const remainder = layout().total - widths.reduce((sum, width) => sum + width, 0);
    if (active !== -1 && Math.abs(remainder) <= layout().tabs.length) widths[active] += remainder;
    return new Map(layout().tabs.map((tab, index) => [tab.sessionID, {
      width: widths[index],
      selection: current.selections[index] ?? Number(tab.sessionID === activeID()),
      activity: current.activities[index] ?? Number(statuses().get(tab.sessionID).complete)
    }]));
  });
  const holdCloseCell = (sessionID, x) => {
    if (!strip) return clearCloseHold();
    const current = layout();
    const index = current.tabs.findIndex((tab) => tab.sessionID === sessionID);
    const all = items();
    const itemIndex = all.findIndex((tab) => tab.sessionID === sessionID);
    const target = all[itemIndex + 1] ?? all[itemIndex - 1];
    if (index === -1 || itemIndex === -1 || !target) return clearCloseHold();
    const ids = current.tabs.map((tab) => tab.sessionID);
    const values = ids.map((id) => visuals().get(id));
    if (values.some((value) => !value)) return clearCloseHold();
    setCloseHold({
      items: all.map((tab) => tab.sessionID),
      ids,
      widths: values.map((value) => value.width),
      closed: sessionID,
      target: target.sessionID,
      x: x - strip.screenX
    });
    if (closeHoldTimer) clearTimeout(closeHoldTimer);
    closeHoldTimer = setTimeout(releaseCloseHold, MOUSE_CLOSE_HOLD_MS);
  };
  const slotAt = (x) => {
    if (!strip) return void 0;
    const stripX = x - strip.screenX;
    let edge = layout().before > 0 ? sessionTabOverflowWidth(layout().before) : 0;
    for (const [index, width] of layout().widths.entries()) {
      edge += width;
      if (stripX < edge) return layout().before + index;
    }
    return layout().before + layout().widths.length - 1;
  };
  const release = () => {
    const source = dragging();
    if (!source) return;
    if (didDrag) suppressClick = true;
    setDragging(void 0);
    const pending = preview();
    if (pending?.sessionID === source) tabs.move(pending.sessionID, pending.index);
    if (source === NEW_SESSION_TAB.sessionID) return;
    tabs.select(source);
  };
  const drag = (event) => {
    const source = dragging();
    if (!source || source === NEW_SESSION_TAB.sessionID) return;
    didDrag = true;
    const slot = slotAt(event.x);
    const target = slot === void 0 ? void 0 : Math.min(slot, tabs.tabs().length - 1);
    const sourceIndex = items().findIndex((item) => item.sessionID === source);
    if (target !== void 0 && target !== sourceIndex && preview()?.index !== target) {
      setPreview({
        sessionID: source,
        index: target
      });
    }
  };
  return (() => {
    var _el$29 = createElement("box");
    use((element) => strip = element, _el$29);
    setProp(_el$29, "height", 1);
    setProp(_el$29, "flexShrink", 0);
    setProp(_el$29, "position", "relative");
    setProp(_el$29, "flexDirection", "row");
    setProp(_el$29, "zIndex", 1);
    setProp(_el$29, "onMouseOut", (event) => {
      marquee.leaveHovered();
      if (!strip) return;
      if (event.x < strip.screenX || event.x >= strip.screenX + strip.width || event.y < strip.screenY || event.y >= strip.screenY + strip.height) releaseCloseHold();
    });
    setProp(_el$29, "onMouseUp", (event) => {
      if (event.button === RIGHT_MOUSE_BUTTON) return;
      release();
      if (!didDrag) return;
      didDrag = false;
      queueMicrotask(() => suppressClick = false);
    });
    setProp(_el$29, "onMouseDrag", drag);
    setProp(_el$29, "onMouseDragEnd", release);
    insert(_el$29, createComponent2(Show, {
      get when() {
        return layout().before > 0;
      },
      get children() {
        var _el$30 = createElement("text"), _el$31 = createTextNode(`‹`);
        insertNode(_el$30, _el$31);
        setProp(_el$30, "selectable", false);
        insert(_el$30, () => layout().before, null);
        effect((_p$) => {
          var _v$47 = sessionTabOverflowWidth(layout().before), _v$48 = theme.text.muted;
          _v$47 !== _p$.e && (_p$.e = setProp(_el$30, "width", _v$47, _p$.e));
          _v$48 !== _p$.t && (_p$.t = setProp(_el$30, "fg", _v$48, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$30;
      }
    }), null);
    insert(_el$29, createComponent2(For, {
      get each() {
        return layout().tabs;
      },
      children: (tab) => {
        const selected = () => activeID() === tab.sessionID;
        const status = () => statuses().get(tab.sessionID);
        const width = () => visuals().get(tab.sessionID)?.width ?? 1;
        const selection = () => visuals().get(tab.sessionID)?.selection ?? Number(selected());
        const activity = () => visuals().get(tab.sessionID)?.activity ?? Number(status().complete);
        const dragged = () => dragging() === tab.sessionID;
        const background = createMemo(() => {
          const lifted = (hovered() === tab.sessionID || dragged()) && !selected();
          const base = lifted ? theme.background.action.primary.hovered : theme.background.base;
          return tint(base, theme.decrease(theme.background.raised.base), dragged() ? 1 : selection());
        });
        const pulseColor = () => tint(background(), theme.text.base, 0.45);
        const flashColor = () => tint(background(), theme.text.base, 0.65);
        const feedbackColor = () => tabFeedbackColor(status(), theme);
        const glowLevel = createGlowLevel(() => selected() && Boolean(status().attention), animations);
        const glowColor = createMemo(() => tint(background(), feedbackColor() ?? unreadColor(), glowLevel()));
        const glows = () => Boolean(status().attention || !selected() && !status().busy && status().unread !== void 0);
        const title = () => data?.session.get(tab.sessionID)?.title ?? tab.title ?? "Untitled session";
        const tabNumber = createMemo(() => items().findIndex((item) => item.sessionID === tab.sessionID) + 1);
        const numberWidth = () => Math.max(2, String(items().length).length);
        const restingTitleWidth = () => Math.max(1, width() - 1 - numberWidth());
        const hoveredTitleWidth = () => Math.max(1, restingTitleWidth() - 2);
        const availableTitleWidth = () => hovered() === tab.sessionID ? hoveredTitleWidth() : restingTitleWidth();
        const scrolling = () => marquee.active() === tab.sessionID;
        const visibleTitleParts = createMemo(() => scrolling() ? marqueeTextParts(title(), availableTitleWidth(), marquee.offset()) : graphemes(takeWidth(title(), availableTitleWidth())).map((value) => ({
          value,
          separator: false
        })));
        const visibleTitle = createMemo(() => visibleTitleParts().map((part) => part.value).join(""));
        const titleFades = createMemo(() => marqueeOverflows(title(), availableTitleWidth()) && availableTitleWidth() > FADE_WIDTH);
        const runs = () => status().busy && !status().attention;
        const numberIgnition = createNumberIgnition(runs, () => status().promptPulse, animations);
        const foreground = () => {
          if (hovered() === tab.sessionID) return theme.text.base;
          return tint(theme.text.muted, theme.text.base, selection());
        };
        const characterColor = (index, separator) => {
          const base = foreground();
          const color = glows() ? glowTextColor(base, glowColor(), 1 + numberWidth() + index, width()) : base;
          const faded = titleFades() ? fadeTitleColor(color, background(), index, visibleTitleParts().length, scrolling() ? marquee.leading() : 0) : color;
          return separator ? tint(faded, background(), 0.55) : faded;
        };
        const [sweepLevel, setSweepLevel] = createSignal(0);
        const [closeHovered, setCloseHovered] = createSignal(false);
        const numberColor = () => {
          const feedback = feedbackColor();
          const base = hovered() === tab.sessionID && !selected() ? foreground() : tint(idleNumber(), tint(theme.text.base, background(), 0.25), selection());
          const color = runs() ? activeNumber() : feedback ?? tint(base, unreadColor(), activity());
          return tint(color, theme.text.base, Math.max(numberIgnition.value().level, 0.15 * sweepLevel()));
        };
        const bold = () => selected() || dragged() ? TextAttributes2.BOLD : void 0;
        const closeColor = () => tint(theme.text.muted, theme.text.base, 0.6);
        return (() => {
          var _el$36 = createElement("box"), _el$37 = createElement("box"), _el$38 = createElement("title_shimmer"), _el$39 = createElement("text");
          insertNode(_el$36, _el$37);
          setProp(_el$36, "position", "relative");
          setProp(_el$36, "flexDirection", "row");
          setProp(_el$36, "onMouseOver", () => marquee.enter(tab.sessionID, title(), hoveredTitleWidth()));
          setProp(_el$36, "onMouseOut", () => marquee.leave(tab.sessionID));
          setProp(_el$36, "onMouseDown", (event) => {
            if (event.button === MIDDLE_MOUSE_BUTTON) {
              releaseCloseHold();
              didDrag = false;
              setDragging(void 0);
              tabs.close(tab === NEW_SESSION_TAB ? void 0 : tab.sessionID);
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            if (event.button === RIGHT_MOUSE_BUTTON) {
              releaseCloseHold();
              didDrag = false;
              setDragging(void 0);
              setContextMenu({
                x: event.x,
                y: event.y,
                sessionID: tab === NEW_SESSION_TAB ? void 0 : tab.sessionID,
                title: tab === NEW_SESSION_TAB ? void 0 : tab.title
              });
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            didDrag = false;
            releaseCloseHold();
            marquee.enter(tab.sessionID, title(), hoveredTitleWidth());
            setDragging(tab.sessionID);
          });
          insert(_el$36, createComponent2(TabPulse, {
            get enabled() {
              return animations();
            },
            get active() {
              return memo2(() => !!status().busy)() && !status().attention;
            },
            get promptPulse() {
              return status().promptPulse;
            },
            get complete() {
              return memo2(() => !!status().complete)() && !status().attention;
            },
            get glow() {
              return glows();
            },
            get color() {
              return pulseColor();
            },
            get glowColor() {
              return glowColor();
            },
            get flashColor() {
              return flashColor();
            },
            get completionColor() {
              return unreadColor();
            },
            get backgroundColor() {
              return background();
            },
            onLevel: setSweepLevel
          }), _el$37);
          insertNode(_el$37, _el$38);
          insertNode(_el$37, _el$39);
          setProp(_el$37, "zIndex", 1);
          setProp(_el$37, "width", "100%");
          setProp(_el$37, "flexDirection", "row");
          insert(_el$37, createComponent2(TabIndicator, {
            get status() {
              return status();
            },
            get label() {
              return tab === NEW_SESSION_TAB ? "+" : sessionTabNumberLabel(tabNumber() - 1);
            },
            get width() {
              return numberWidth();
            },
            get color() {
              return numberColor();
            },
            get unreadColor() {
              return feedbackColor() ?? unreadColor();
            },
            get backgroundColor() {
              return background();
            },
            get flashColor() {
              return theme.text.base;
            },
            get animations() {
              return animations();
            },
            get numbers() {
              return props.numbers;
            },
            get spinner() {
              return props.spinner;
            },
            get unreadMarker() {
              return props.unreadMarker;
            },
            get attributes() {
              return bold();
            }
          }), _el$38);
          setProp(_el$38, "height", 1);
          setProp(_el$38, "wrapMode", "none");
          setProp(_el$38, "selectable", false);
          insert(_el$38, createComponent2(Show, {
            get when() {
              return scrolling() || glows() || titleFades();
            },
            get fallback() {
              return visibleTitle();
            },
            get children() {
              return createComponent2(Index, {
                get each() {
                  return visibleTitleParts();
                },
                children: (part, index) => (() => {
                  var _el$40 = createElement("span");
                  insert(_el$40, () => part().value);
                  effect((_$p) => setProp(_el$40, "style", {
                    fg: characterColor(index, part().separator)
                  }, _$p));
                  return _el$40;
                })()
              });
            }
          }));
          setProp(_el$39, "position", "absolute");
          setProp(_el$39, "right", 1);
          setProp(_el$39, "zIndex", 2);
          setProp(_el$39, "width", 1);
          setProp(_el$39, "selectable", false);
          setProp(_el$39, "onMouseOver", () => setCloseHovered(true));
          setProp(_el$39, "onMouseOut", () => setCloseHovered(false));
          setProp(_el$39, "onMouseDown", (event) => {
            if (event.button === RIGHT_MOUSE_BUTTON || hovered() !== tab.sessionID) return;
            didDrag = false;
            event.stopPropagation();
          });
          setProp(_el$39, "onMouseUp", (event) => {
            if (event.button === RIGHT_MOUSE_BUTTON) return;
            if (suppressClick) return;
            if (hovered() !== tab.sessionID) return;
            event.stopPropagation();
            holdCloseCell(tab.sessionID, event.x);
            tabs.close(tab === NEW_SESSION_TAB ? void 0 : tab.sessionID);
          });
          insert(_el$39, () => hovered() === tab.sessionID ? "✕" : "");
          effect((_p$) => {
            var _v$53 = width(), _v$54 = background(), _v$55 = availableTitleWidth(), _v$56 = foreground(), _v$57 = {
              pending: status().renaming,
              title: title()
            }, _v$58 = animations(), _v$59 = background(), _v$60 = status().renaming && !animations() ? TextAttributes2.DIM : bold(), _v$61 = closeHovered() ? theme.text.base : closeColor();
            _v$53 !== _p$.e && (_p$.e = setProp(_el$36, "width", _v$53, _p$.e));
            _v$54 !== _p$.t && (_p$.t = setProp(_el$36, "backgroundColor", _v$54, _p$.t));
            _v$55 !== _p$.a && (_p$.a = setProp(_el$38, "width", _v$55, _p$.a));
            _v$56 !== _p$.o && (_p$.o = setProp(_el$38, "fg", _v$56, _p$.o));
            _v$57 !== _p$.i && (_p$.i = setProp(_el$38, "rename", _v$57, _p$.i));
            _v$58 !== _p$.n && (_p$.n = setProp(_el$38, "enabled", _v$58, _p$.n));
            _v$59 !== _p$.s && (_p$.s = setProp(_el$38, "backdrop", _v$59, _p$.s));
            _v$60 !== _p$.h && (_p$.h = setProp(_el$38, "attributes", _v$60, _p$.h));
            _v$61 !== _p$.r && (_p$.r = setProp(_el$39, "fg", _v$61, _p$.r));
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
          return _el$36;
        })();
      }
    }), null);
    insert(_el$29, createComponent2(Show, {
      get when() {
        return layout().after > 0;
      },
      get children() {
        var _el$32 = createElement("text"), _el$33 = createTextNode(`›`);
        insertNode(_el$32, _el$33);
        setProp(_el$32, "selectable", false);
        insert(_el$32, () => " " + layout().after, _el$33);
        effect((_p$) => {
          var _v$49 = sessionTabOverflowWidth(layout().after), _v$50 = theme.text.muted;
          _v$49 !== _p$.e && (_p$.e = setProp(_el$32, "width", _v$49, _p$.e));
          _v$50 !== _p$.t && (_p$.t = setProp(_el$32, "fg", _v$50, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$32;
      }
    }), null);
    insert(_el$29, createComponent2(Show, {
      get when() {
        return showPlus();
      },
      get children() {
        var _el$34 = createElement("text");
        insertNode(_el$34, createTextNode(` + `));
        setProp(_el$34, "width", 3);
        setProp(_el$34, "selectable", false);
        setProp(_el$34, "onMouseOver", () => setAddHovered(true));
        setProp(_el$34, "onMouseOut", () => setAddHovered(false));
        setProp(_el$34, "onMouseDown", (event) => {
          releaseCloseHold();
          didDrag = false;
          setDragging(void 0);
          addPressed = event.button !== RIGHT_MOUSE_BUTTON;
          if (addPressed) return;
          setContextMenu({
            x: event.x,
            y: event.y
          });
          event.preventDefault();
          event.stopPropagation();
        });
        setProp(_el$34, "onMouseUp", (event) => {
          if (event.button === RIGHT_MOUSE_BUTTON) return;
          if (suppressClick) return;
          if (!addPressed) return;
          addPressed = false;
          tabs.add?.();
        });
        setProp(_el$34, "onMouseDragEnd", () => addPressed = false);
        effect((_p$) => {
          var _v$51 = addHovered() ? theme.text.base : theme.text.muted, _v$52 = addHovered() ? theme.background.action.primary.hovered : void 0;
          _v$51 !== _p$.e && (_p$.e = setProp(_el$34, "fg", _v$51, _p$.e));
          _v$52 !== _p$.t && (_p$.t = setProp(_el$34, "bg", _v$52, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$34;
      }
    }), null);
    insert(_el$29, createComponent2(Show, {
      get when() {
        return contextMenu();
      },
      children: (state) => createComponent2(TabContextMenu, {
        get state() {
          return state();
        },
        tabs,
        onClose: () => setContextMenu(void 0)
      })
    }), null);
    return _el$29;
  })();
}

export { EMPTY_SESSION_TAB_STATUS, SessionTabs, TAB_SPINNERS, TAB_UNREAD_MARKERS, createMarquee, createTabMarquee, fadeTitleColor };
