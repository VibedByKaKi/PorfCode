import { createComponent as createComponent2, useTerminalDimensions, createElement, insert, insertNode, createTextNode, setProp, effect, memo as memo2, use } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createMemo, createEffect, batch, Show, For } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { OneCellSpinner } from '../../../component/one-cell-spinner.mjs';
import { useConfig } from '../../../config/index.mjs';
import { entrySplashLayout } from '../../../mini/splash.mjs';
import { stringWidth } from '../../../util/string-width.node.mjs';
import { StoryFooter } from './footer.mjs';
import { ONE_CELL_SPINNERS } from './one-cell-spinner.fixtures.mjs';
import { TextAttributes2 } from '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function OneCellSpinnerStory(props) {
  const dimensions = useTerminalDimensions();
  const theme = props.context.theme;
  const config = useConfig();
  const [selected, setSelected] = createSignal(39);
  const [speed, setSpeed] = createSignal(1);
  const [animations, setAnimations] = createSignal(config.data.animations ?? true);
  const [paused, setPaused] = createSignal(false);
  const [glow, setGlow] = createSignal(true);
  const [solo, setSolo] = createSignal(false);
  const [epoch, setEpoch] = createSignal(0);
  const [age, setAge] = createSignal(0);
  const animation = () => ONE_CELL_SPINNERS[selected()];
  const timing = createMemo(() => {
    const item = animation();
    const cycle = item.frames.length * item.interval / speed();
    if (!item.pace) return `${Math.round(item.interval / speed() * 10) / 10}ms tick / ${cycle}ms cycle`;
    return `${(cycle / item.pace.initial / 1e3).toFixed(2)}s to ${(cycle / item.pace.final / 1e3).toFixed(2)}s cycle`;
  });
  const previewWidth = () => solo() ? Math.min(dimensions().width, 64) : dimensions().width;
  const speeds = createMemo(() => dimensions().width >= 60 ? [0.5, 1, 2] : [speed()]);
  const splash = createMemo(() => entrySplashLayout({
    width: Math.max(1, previewWidth() - 8),
    version: "1.18.4",
    detail: "~/src/opencode"
  }));
  let scroll;
  const revealSelected = () => {
    if (!scroll || scroll.isDestroyed) return;
    const rows = scroll.viewport.height;
    scroll.scrollTo(Math.max(0, Math.min(selected() - Math.floor(rows / 2), ONE_CELL_SPINNERS.length - rows)));
  };
  createEffect(revealSelected);
  props.context.keymap.layer(() => ({
    commands: [{
      bind: "escape",
      title: solo() ? "Leave focus" : "Back to storybook",
      group: "Storybook",
      run: () => {
        if (solo()) return setSolo(false);
        props.context.ui.router.navigate({
          type: "plugin",
          name: "storybook"
        });
      }
    }, {
      bind: "up,k",
      title: "Previous animation",
      group: "Storybook",
      run: () => setSelected((value) => (value + ONE_CELL_SPINNERS.length - 1) % ONE_CELL_SPINNERS.length)
    }, {
      bind: "down,j",
      title: "Next animation",
      group: "Storybook",
      run: () => setSelected((value) => (value + 1) % ONE_CELL_SPINNERS.length)
    }, {
      bind: "s",
      title: "Cycle preview speed",
      group: "Storybook",
      run: () => setSpeed((value) => value === 0.5 ? 1 : value === 1 ? 2 : 0.5)
    }, {
      bind: "space",
      title: "Pause / resume",
      group: "Storybook",
      run: () => setPaused((value) => !value)
    }, {
      bind: "a",
      title: "Toggle animations",
      group: "Storybook",
      run: () => setAnimations((value) => !value)
    }, {
      bind: "g",
      title: "Toggle intensity pulse",
      group: "Storybook",
      run: () => setGlow((value) => !value)
    }, {
      bind: "f",
      title: "Focus selected animation",
      group: "Storybook",
      run: () => batch(() => {
        setSolo((value) => !value);
        if (solo()) setEpoch((value) => value + 1);
      })
    }, {
      bind: "p",
      title: "Replay animation",
      group: "Storybook",
      run: () => batch(() => {
        setAge(0);
        setEpoch((value) => value + 1);
      })
    }, ...animation().pace ? [{
      bind: "t",
      title: "Cycle work age",
      group: "Storybook",
      run: () => setAge((value) => value === 0 ? 3e4 : value === 3e4 ? 6e4 : 0)
    }] : [], {
      bind: "r",
      title: "Reset comparison",
      group: "Storybook",
      run: () => batch(() => {
        setSelected(39);
        setSpeed(1);
        setAnimations(config.data.animations ?? true);
        setPaused(false);
        setGlow(true);
        setSolo(false);
        setAge(0);
        setEpoch((value) => value + 1);
      })
    }]
  }));
  return (() => {
    var _el$ = createElement("box");
    insert(_el$, createComponent2(Show, {
      get when() {
        return !solo();
      },
      get children() {
        var _el$2 = createElement("text");
        insertNode(_el$2, createTextNode(`one-cell motion lab.`));
        setProp(_el$2, "flexShrink", 0);
        effect((_$p) => setProp(_el$2, "fg", theme.text.base, _$p));
        return _el$2;
      }
    }), null);
    insert(_el$, createComponent2(For, {
      get each() {
        return [epoch()];
      },
      children: () => [createComponent2(Show, {
        get when() {
          return !solo();
        },
        get children() {
          return [(() => {
            var _el$4 = createElement("box"), _el$5 = createElement("text"), _el$7 = createElement("text");
            insertNode(_el$4, _el$5);
            insertNode(_el$4, _el$7);
            setProp(_el$4, "flexDirection", "row");
            setProp(_el$4, "height", 1);
            setProp(_el$4, "flexShrink", 0);
            setProp(_el$4, "paddingLeft", 1);
            insertNode(_el$5, createTextNode(`pattern`));
            setProp(_el$5, "width", 22);
            insert(_el$4, createComponent2(For, {
              get each() {
                return speeds();
              },
              children: (value) => (() => {
                var _el$25 = createElement("text"), _el$26 = createTextNode(`x`);
                insertNode(_el$25, _el$26);
                setProp(_el$25, "width", 7);
                insert(_el$25, value, _el$26);
                effect((_$p) => setProp(_el$25, "fg", theme.text.muted, _$p));
                return _el$25;
              })()
            }), _el$7);
            insertNode(_el$7, createTextNode(`cycle @1x`));
            effect((_p$) => {
              var _v$6 = theme.text.muted, _v$7 = theme.text.muted;
              _v$6 !== _p$.e && (_p$.e = setProp(_el$5, "fg", _v$6, _p$.e));
              _v$7 !== _p$.t && (_p$.t = setProp(_el$7, "fg", _v$7, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$4;
          })(), (() => {
            var _el$9 = createElement("scrollbox");
            var _ref$ = scroll;
            typeof _ref$ === "function" ? use(_ref$, _el$9) : scroll = _el$9;
            setProp(_el$9, "flexGrow", 1);
            setProp(_el$9, "minHeight", 1);
            setProp(_el$9, "viewportOptions", {
              paddingLeft: 1
            });
            setProp(_el$9, "onSizeChange", () => queueMicrotask(revealSelected));
            insert(_el$9, createComponent2(For, {
              each: ONE_CELL_SPINNERS,
              children: (item, index) => (() => {
                var _el$27 = createElement("box"), _el$28 = createElement("text"), _el$29 = createTextNode(` `), _el$30 = createTextNode(`.`), _el$31 = createElement("text");
                insertNode(_el$27, _el$28);
                insertNode(_el$27, _el$31);
                setProp(_el$27, "height", 1);
                setProp(_el$27, "flexShrink", 0);
                setProp(_el$27, "flexDirection", "row");
                insertNode(_el$28, _el$29);
                insertNode(_el$28, _el$30);
                setProp(_el$28, "width", 22);
                setProp(_el$28, "wrapMode", "none");
                insert(_el$28, () => index() === selected() ? ">" : " ", _el$29);
                insert(_el$28, () => String(index() + 1).padStart(2), _el$29);
                insert(_el$28, () => item.name.toLowerCase(), _el$30);
                insert(_el$27, createComponent2(For, {
                  get each() {
                    return speeds();
                  },
                  children: (value) => (() => {
                    var _el$33 = createElement("box");
                    setProp(_el$33, "width", 7);
                    setProp(_el$33, "flexShrink", 0);
                    insert(_el$33, createComponent2(OneCellSpinner, {
                      animation: item,
                      get age() {
                        return age();
                      },
                      speed: value,
                      get animations() {
                        return animations();
                      },
                      get paused() {
                        return paused();
                      },
                      get glow() {
                        return glow();
                      },
                      get color() {
                        return theme.hue.interactive[200];
                      }
                    }));
                    return _el$33;
                  })()
                }), _el$31);
                setProp(_el$31, "width", 10);
                insert(_el$31, (() => {
                  var _c$ = memo2(() => !!item.pace);
                  return () => _c$() ? "adaptive" : `${item.frames.length * item.interval}ms`;
                })());
                insert(_el$27, createComponent2(Show, {
                  get when() {
                    return dimensions().width >= 80;
                  },
                  get children() {
                    var _el$32 = createElement("text");
                    insert(_el$32, () => [...new Set(item.frames)].join(" "), null);
                    insert(_el$32, () => item.levels ? "  + intensity" : "", null);
                    effect((_$p) => setProp(_el$32, "fg", theme.text.muted, _$p));
                    return _el$32;
                  }
                }), null);
                effect((_p$) => {
                  var _v$17 = index() === selected() ? theme.text.formfield.selected : theme.text.formfield.base, _v$18 = theme.text.muted;
                  _v$17 !== _p$.e && (_p$.e = setProp(_el$28, "fg", _v$17, _p$.e));
                  _v$18 !== _p$.t && (_p$.t = setProp(_el$31, "fg", _v$18, _p$.t));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0
                });
                return _el$27;
              })()
            }));
            return _el$9;
          })()];
        }
      }), (() => {
        var _el$0 = createElement("box"), _el$1 = createElement("text"), _el$10 = createTextNode(`.`), _el$14 = createElement("box"), _el$15 = createElement("box"), _el$16 = createElement("text"), _el$18 = createElement("text"), _el$20 = createElement("box"), _el$21 = createElement("text"), _el$23 = createElement("text"), _el$24 = createElement("span");
        insertNode(_el$0, _el$1);
        insertNode(_el$0, _el$14);
        setProp(_el$0, "flexShrink", 0);
        setProp(_el$0, "paddingLeft", 1);
        setProp(_el$0, "paddingRight", 1);
        insertNode(_el$1, _el$10);
        setProp(_el$1, "maxWidth", "100%");
        insert(_el$1, createComponent2(Show, {
          get when() {
            return !solo();
          },
          get children() {
            return [memo2(() => String(selected() + 1).padStart(2, "0")), " / "];
          }
        }), _el$10);
        insert(_el$1, () => animation().name.toLowerCase(), _el$10);
        insert(_el$0, createComponent2(Show, {
          get when() {
            return !solo();
          },
          get children() {
            return [(() => {
              var _el$11 = createElement("text");
              setProp(_el$11, "maxWidth", "100%");
              insert(_el$11, () => animation().description);
              effect((_$p) => setProp(_el$11, "fg", theme.text.muted, _$p));
              return _el$11;
            })(), (() => {
              var _el$12 = createElement("text"), _el$13 = createTextNode(`x: `);
              insertNode(_el$12, _el$13);
              insert(_el$12, speed, _el$13);
              insert(_el$12, timing, null);
              effect((_$p) => setProp(_el$12, "fg", theme.text.muted, _$p));
              return _el$12;
            })()];
          }
        }), _el$14);
        insertNode(_el$14, _el$15);
        insertNode(_el$14, _el$20);
        insertNode(_el$15, _el$16);
        insertNode(_el$15, _el$18);
        setProp(_el$15, "height", 1);
        setProp(_el$15, "flexDirection", "row");
        insertNode(_el$16, createTextNode(`work`));
        setProp(_el$16, "width", 7);
        insert(_el$15, createComponent2(OneCellSpinner, {
          get animation() {
            return animation();
          },
          get age() {
            return age();
          },
          get speed() {
            return speed();
          },
          get animations() {
            return animations();
          },
          get paused() {
            return paused();
          },
          get glow() {
            return glow();
          },
          get color() {
            return theme.hue.interactive[200];
          }
        }), _el$18);
        insertNode(_el$18, createTextNode(` esc stop`));
        insertNode(_el$20, _el$21);
        insertNode(_el$20, _el$23);
        setProp(_el$20, "height", 1);
        setProp(_el$20, "flexDirection", "row");
        insertNode(_el$21, createTextNode(`launch`));
        setProp(_el$21, "width", 7);
        insert(_el$20, createComponent2(OneCellSpinner, {
          get animation() {
            return animation().launch ?? animation();
          },
          get speed() {
            return speed();
          },
          get animations() {
            return animations();
          },
          get paused() {
            return paused();
          },
          get glow() {
            return glow();
          },
          get color() {
            return theme.text.base;
          }
        }), _el$23);
        insertNode(_el$23, _el$24);
        setProp(_el$23, "wrapMode", "none");
        insert(_el$23, () => splash().label.slice(1), _el$24);
        insert(_el$24, () => splash().metadata);
        effect((_p$) => {
          var _v$8 = previewWidth(), _v$9 = solo() ? "center" : void 0, _v$0 = theme.text.base, _v$1 = solo() ? TextAttributes2.BOLD : 0, _v$10 = solo() ? Math.min(previewWidth() - 2, stringWidth(splash().label + splash().metadata) + 7) : "100%", _v$11 = solo() ? 1 : 0, _v$12 = theme.text.muted, _v$13 = theme.text.base, _v$14 = theme.text.muted, _v$15 = theme.text.base, _v$16 = {
            fg: theme.text.muted
          };
          _v$8 !== _p$.e && (_p$.e = setProp(_el$0, "width", _v$8, _p$.e));
          _v$9 !== _p$.t && (_p$.t = setProp(_el$0, "alignItems", _v$9, _p$.t));
          _v$0 !== _p$.a && (_p$.a = setProp(_el$1, "fg", _v$0, _p$.a));
          _v$1 !== _p$.o && (_p$.o = setProp(_el$1, "attributes", _v$1, _p$.o));
          _v$10 !== _p$.i && (_p$.i = setProp(_el$14, "width", _v$10, _p$.i));
          _v$11 !== _p$.n && (_p$.n = setProp(_el$14, "marginTop", _v$11, _p$.n));
          _v$12 !== _p$.s && (_p$.s = setProp(_el$16, "fg", _v$12, _p$.s));
          _v$13 !== _p$.h && (_p$.h = setProp(_el$18, "fg", _v$13, _p$.h));
          _v$14 !== _p$.r && (_p$.r = setProp(_el$21, "fg", _v$14, _p$.r));
          _v$15 !== _p$.d && (_p$.d = setProp(_el$23, "fg", _v$15, _p$.d));
          _v$16 !== _p$.l && (_p$.l = setProp(_el$24, "style", _v$16, _p$.l));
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
          r: void 0,
          d: void 0,
          l: void 0
        });
        return _el$0;
      })()]
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return !solo();
      },
      get children() {
        return createComponent2(StoryFooter, {
          get context() {
            return props.context;
          },
          title: "motion lab.",
          get details() {
            return [animations() ? paused() ? "paused" : "playing" : "motion off", glow() ? "glow on" : "shape only"];
          },
          get status() {
            return memo2(() => !!animation().pace)() ? `start at ${age() / 1e3}s | slows after 30s` : void 0;
          },
          get controls() {
            return [{
              shortcut: "j/k",
              label: "select"
            }, {
              shortcut: "s",
              label: "speed"
            }, {
              shortcut: "space",
              label: "pause"
            }, {
              shortcut: "a",
              label: "motion"
            }, {
              shortcut: "g",
              label: "glow"
            }, {
              shortcut: "f",
              label: "focus"
            }, {
              shortcut: "p",
              label: "replay"
            }, ...animation().pace ? [{
              shortcut: "t",
              label: "age 0/30/60s"
            }] : [], {
              shortcut: "r",
              label: "reset"
            }, {
              shortcut: "esc",
              label: "back"
            }];
          }
        });
      }
    }), null);
    effect((_p$) => {
      var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = theme.background.base, _v$4 = solo() ? "center" : void 0, _v$5 = solo() ? "center" : void 0;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$, "justifyContent", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$, "alignItems", _v$5, _p$.i));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0
    });
    return _el$;
  })();
}
const oneCellSpinnerStory = {
  id: "one-cell-spinners",
  title: "one-cell spinners.",
  render: (context) => createComponent2(OneCellSpinnerStory, {
    context
  })
};

export { oneCellSpinnerStory };
