import { createComponent as createComponent2, createElement, insertNode, setProp, createTextNode, insert, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useNewDesigns } from '../config/index.mjs';
import { useTheme } from '../context/theme.mjs';
import { DialogLayout, DialogHeader } from './dialog.mjs';
import { DialogSelectChoice, DialogSelect } from './dialog-select.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { Show, createSignal, createMemo, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

function DialogExportOptions(props) {
  const newDesigns = useNewDesigns();
  return createComponent2(Show, {
    get when() {
      return newDesigns();
    },
    get fallback() {
      return createComponent2(LegacyDialogExportOptions, props);
    },
    get children() {
      return createComponent2(DialogExportOptionsList, props);
    }
  });
}
function DialogExportOptionsList(props) {
  const [store, setStore] = createStore({
    format: "markdown",
    location: "project",
    thinking: props.defaultThinking,
    tools: true,
    sanitize: false
  });
  const [selected, setSelected] = createSignal("format");
  const confirm = (action) => props.onConfirm?.({
    action,
    format: store.format,
    location: store.location,
    thinking: store.thinking,
    tools: store.tools,
    sanitize: store.sanitize
  });
  const change = (row) => {
    if (row === "format") return setStore("format", store.format === "markdown" ? "json" : "markdown");
    if (row === "location") return setStore("location", store.location === "project" ? "temp" : "project");
    setStore(row, !store[row]);
  };
  const include = (value) => value ? "include" : "exclude";
  const options = createMemo(() => [{
    title: "Format",
    value: "format",
    onSelect: () => change("format"),
    footerOverhang: 2,
    footer: createComponent2(DialogSelectChoice, {
      get value() {
        return store.format;
      },
      get active() {
        return selected() === "format";
      }
    })
  }, {
    title: "Location",
    value: "location",
    onSelect: () => change("location"),
    footerOverhang: 2,
    footer: createComponent2(DialogSelectChoice, {
      get value() {
        return store.location;
      },
      get active() {
        return selected() === "location";
      }
    })
  }, ...store.format === "markdown" ? [{
    title: "Thinking",
    value: "thinking",
    onSelect: () => change("thinking"),
    category: "Options",
    footerOverhang: 2,
    footer: createComponent2(DialogSelectChoice, {
      get value() {
        return include(store.thinking);
      },
      get active() {
        return selected() === "thinking";
      }
    })
  }, {
    title: "Tools",
    value: "tools",
    onSelect: () => change("tools"),
    category: "Options",
    footerOverhang: 2,
    footer: createComponent2(DialogSelectChoice, {
      get value() {
        return include(store.tools);
      },
      get active() {
        return selected() === "tools";
      }
    })
  }] : [{
    title: "Sanitize",
    value: "sanitize",
    onSelect: () => change("sanitize"),
    category: "Options",
    footerOverhang: 2,
    footer: createComponent2(DialogSelectChoice, {
      get value() {
        return store.sanitize ? "on" : "off";
      },
      get active() {
        return selected() === "sanitize";
      }
    })
  }]]);
  return createComponent2(DialogSelect, {
    title: "Export session",
    renderFilter: false,
    get options() {
      return options();
    },
    onMove: (option) => setSelected(option.value),
    actions: [{
      command: "dialog.export.copy",
      title: "copy",
      bind: "c",
      selection: "none",
      group: "primary",
      onTrigger: () => confirm("copy")
    }],
    footerHints: [{
      title: "save to file",
      label: "enter",
      group: "primary"
    }],
    bindings: [{
      bind: "left",
      title: "Previous value",
      group: "Dialog",
      run: () => change(selected())
    }, {
      bind: "right",
      title: "Next value",
      group: "Dialog",
      run: () => change(selected())
    }, {
      bind: "space",
      title: "Change export option",
      group: "Dialog",
      run: () => change(selected())
    }, {
      bind: "return",
      title: "Save to file",
      group: "Dialog",
      run: () => confirm("export")
    }]
  });
}
function LegacyDialogExportOptions(props) {
  const theme = useTheme().surface("dialog");
  const markColor = (active, checked) => active ? theme.text.formfield.focused : checked ? theme.text.formfield.selected : theme.text.muted;
  const labelColor = (active) => active ? theme.text.formfield.focused : theme.text.formfield.base;
  const [store, setStore] = createStore({
    format: "markdown",
    thinking: props.defaultThinking,
    tools: true,
    sanitize: false,
    active: "markdown"
  });
  const confirm = (action) => props.onConfirm?.({
    action,
    format: store.format,
    thinking: store.thinking,
    tools: store.tools,
    sanitize: store.sanitize
  });
  const activate = () => {
    if (store.active === "markdown" || store.active === "json") {
      setStore("format", store.active);
      return;
    }
    if (store.active === "thinking") setStore("thinking", !store.thinking);
    if (store.active === "tools") setStore("tools", !store.tools);
    if (store.active === "sanitize") setStore("sanitize", !store.sanitize);
    if (store.active === "copy" || store.active === "export") confirm(store.active);
  };
  const move = (offset) => {
    const options = store.format === "markdown" ? ["markdown", "json", "thinking", "tools"] : ["markdown", "json", "sanitize"];
    const order = [...options, "copy", "export"];
    setStore("active", order[(order.indexOf(store.active) + offset + order.length) % order.length]);
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "tab",
      title: "Next export option",
      group: "Dialog",
      run: () => move(1)
    }, {
      bind: "shift+tab",
      title: "Previous export option",
      group: "Dialog",
      run: () => move(-1)
    }, {
      bind: "return",
      title: "Select export option",
      group: "Dialog",
      run: activate
    }]
  }));
  const selectFormat = (format) => {
    setStore("format", format);
    setStore("active", format);
  };
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        title: "Export session"
      });
    },
    get legacyFooter() {
      return (() => {
        var _el$16 = createElement("box"), _el$17 = createElement("box"), _el$18 = createElement("text"), _el$20 = createElement("box"), _el$21 = createElement("text");
        insertNode(_el$16, _el$17);
        insertNode(_el$16, _el$20);
        setProp(_el$16, "flexDirection", "row");
        setProp(_el$16, "justifyContent", "flex-end");
        setProp(_el$16, "gap", 1);
        insertNode(_el$17, _el$18);
        setProp(_el$17, "paddingLeft", 4);
        setProp(_el$17, "paddingRight", 4);
        setProp(_el$17, "onMouseUp", () => confirm("copy"));
        insertNode(_el$18, createTextNode(`Copy`));
        insertNode(_el$20, _el$21);
        setProp(_el$20, "paddingLeft", 4);
        setProp(_el$20, "paddingRight", 4);
        setProp(_el$20, "onMouseUp", () => confirm("export"));
        insertNode(_el$21, createTextNode(`Export`));
        effect((_p$) => {
          var _v$7 = store.active === "copy" ? theme.background.action.primary.focused : theme.background.action.primary.base, _v$8 = store.active === "copy" ? theme.text.action.primary.focused : theme.text.action.primary.base, _v$9 = store.active === "export" ? theme.background.action.primary.focused : theme.background.action.primary.base, _v$0 = store.active === "export" ? theme.text.action.primary.focused : theme.text.action.primary.base;
          _v$7 !== _p$.e && (_p$.e = setProp(_el$17, "backgroundColor", _v$7, _p$.e));
          _v$8 !== _p$.t && (_p$.t = setProp(_el$18, "fg", _v$8, _p$.t));
          _v$9 !== _p$.a && (_p$.a = setProp(_el$20, "backgroundColor", _v$9, _p$.a));
          _v$0 !== _p$.o && (_p$.o = setProp(_el$21, "fg", _v$0, _p$.o));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0
        });
        return _el$16;
      })();
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text"), _el$5 = createElement("box");
      insertNode(_el$, _el$2);
      setProp(_el$, "gap", 1);
      insertNode(_el$2, _el$3);
      insertNode(_el$2, _el$5);
      setProp(_el$2, "flexDirection", "row");
      setProp(_el$2, "gap", 1);
      insertNode(_el$3, createTextNode(`Export as:`));
      setProp(_el$5, "flexDirection", "row");
      setProp(_el$5, "gap", 1);
      insert(_el$5, createComponent2(For, {
        each: ["markdown", "json"],
        children: (format) => (() => {
          var _el$23 = createElement("box"), _el$24 = createElement("text"), _el$25 = createElement("text");
          insertNode(_el$23, _el$24);
          insertNode(_el$23, _el$25);
          setProp(_el$23, "flexDirection", "row");
          setProp(_el$23, "gap", 1);
          setProp(_el$23, "paddingLeft", 1);
          setProp(_el$23, "paddingRight", 1);
          setProp(_el$23, "onMouseUp", () => selectFormat(format));
          insert(_el$24, () => store.format === format ? "◉" : "○");
          insert(_el$25, format === "markdown" ? "Markdown" : "JSON");
          effect((_p$) => {
            var _v$1 = markColor(store.active === format, store.format === format), _v$10 = labelColor(store.active === format);
            _v$1 !== _p$.e && (_p$.e = setProp(_el$24, "fg", _v$1, _p$.e));
            _v$10 !== _p$.t && (_p$.t = setProp(_el$25, "fg", _v$10, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$23;
        })()
      }));
      insert(_el$, createComponent2(Show, {
        get when() {
          return store.format === "markdown";
        },
        get children() {
          return [(() => {
            var _el$6 = createElement("box"), _el$7 = createElement("text"), _el$8 = createElement("text");
            insertNode(_el$6, _el$7);
            insertNode(_el$6, _el$8);
            setProp(_el$6, "flexDirection", "row");
            setProp(_el$6, "gap", 1);
            setProp(_el$6, "onMouseUp", () => {
              setStore("active", "thinking");
              setStore("thinking", !store.thinking);
            });
            insert(_el$7, () => store.thinking ? "[x]" : "[ ]");
            insertNode(_el$8, createTextNode(`Include thinking`));
            effect((_p$) => {
              var _v$ = markColor(store.active === "thinking", store.thinking), _v$2 = labelColor(store.active === "thinking");
              _v$ !== _p$.e && (_p$.e = setProp(_el$7, "fg", _v$, _p$.e));
              _v$2 !== _p$.t && (_p$.t = setProp(_el$8, "fg", _v$2, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$6;
          })(), (() => {
            var _el$0 = createElement("box"), _el$1 = createElement("text"), _el$10 = createElement("text");
            insertNode(_el$0, _el$1);
            insertNode(_el$0, _el$10);
            setProp(_el$0, "flexDirection", "row");
            setProp(_el$0, "gap", 1);
            setProp(_el$0, "onMouseUp", () => {
              setStore("active", "tools");
              setStore("tools", !store.tools);
            });
            insert(_el$1, () => store.tools ? "[x]" : "[ ]");
            insertNode(_el$10, createTextNode(`Include tools`));
            effect((_p$) => {
              var _v$3 = markColor(store.active === "tools", store.tools), _v$4 = labelColor(store.active === "tools");
              _v$3 !== _p$.e && (_p$.e = setProp(_el$1, "fg", _v$3, _p$.e));
              _v$4 !== _p$.t && (_p$.t = setProp(_el$10, "fg", _v$4, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$0;
          })()];
        }
      }), null);
      insert(_el$, createComponent2(Show, {
        get when() {
          return store.format === "json";
        },
        get children() {
          var _el$12 = createElement("box"), _el$13 = createElement("text"), _el$14 = createElement("text");
          insertNode(_el$12, _el$13);
          insertNode(_el$12, _el$14);
          setProp(_el$12, "flexDirection", "row");
          setProp(_el$12, "gap", 1);
          setProp(_el$12, "onMouseUp", () => {
            setStore("active", "sanitize");
            setStore("sanitize", !store.sanitize);
          });
          insert(_el$13, () => store.sanitize ? "[x]" : "[ ]");
          insertNode(_el$14, createTextNode(`Sanitize sensitive data`));
          effect((_p$) => {
            var _v$5 = markColor(store.active === "sanitize", store.sanitize), _v$6 = labelColor(store.active === "sanitize");
            _v$5 !== _p$.e && (_p$.e = setProp(_el$13, "fg", _v$5, _p$.e));
            _v$6 !== _p$.t && (_p$.t = setProp(_el$14, "fg", _v$6, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$12;
        }
      }), null);
      effect((_$p) => setProp(_el$3, "fg", theme.text.base, _$p));
      return _el$;
    }
  });
}
DialogExportOptions.show = (dialog, defaultThinking) => {
  return new Promise((resolve) => {
    dialog.replace(() => createComponent2(DialogExportOptions, {
      defaultThinking,
      onConfirm: (options) => resolve(options),
      onCancel: () => resolve(null)
    }), () => resolve(null));
  });
};

export { DialogExportOptions };
