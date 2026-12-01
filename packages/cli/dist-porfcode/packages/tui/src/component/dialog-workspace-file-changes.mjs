import { useTerminalDimensions, useKeyboard, createComponent as createComponent2, createElement, insertNode, setProp, insert, createTextNode, memo as memo2, effect, mergeProps as mergeProps3 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { FilePath } from '../ui/file-path.mjs';
import { useTheme } from '../context/theme.mjs';
import { useConfig, useNewDesigns } from '../config/index.mjs';
import { useDialog, DialogLayout, DialogBleed, DIALOG_INSET, DialogHeader, dialogWidth } from '../ui/dialog.mjs';
import { getScrollAcceleration } from '../util/scroll.mjs';

const options = ["no", "yes"];
function statusLabel(status) {
  if (status === "added") return "A";
  if (status === "deleted") return "D";
  return "M";
}
function changeCountWidth(file) {
  return `${file.additions ? `+${file.additions}` : ""}${file.deletions ? ` -${file.deletions}` : ""}`.length + 2;
}
function DialogWorkspaceFileChanges(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const overlayTheme = useTheme();
  const config = useConfig().data;
  const dimensions = useTerminalDimensions();
  const scrollAcceleration = createMemo(() => getScrollAcceleration(config));
  const newDesigns = useNewDesigns();
  const [store, setStore] = createStore({
    active: "yes"
  });
  const height = createMemo(() => Math.min(props.files.length, 8));
  const fileNameWidth = createMemo(() => Math.max(2, Math.min(dialogWidth("medium"), dimensions().width - 2) - DIALOG_INSET * 2 - 2 - Math.max(7, ...props.files.map(changeCountWidth))));
  function choose(choice) {
    props.onSelect(choice);
    dialog.clear();
  }
  const confirmAction = () => props.confirm ?? {
    title: "confirm",
    key: "enter"
  };
  useKeyboard((evt) => {
    if (newDesigns()) {
      if (evt.name !== (confirmAction().key === "enter" ? "return" : confirmAction().key)) return;
      evt.preventDefault();
      evt.stopPropagation();
      choose("yes");
      return;
    }
    if (evt.name === "return") {
      evt.preventDefault();
      evt.stopPropagation();
      choose(store.active);
      return;
    }
    if (evt.name === "left") {
      evt.preventDefault();
      evt.stopPropagation();
      const index = options.indexOf(store.active);
      setStore("active", options[Math.max(index - 1, 0)]);
      return;
    }
    if (evt.name === "right") {
      evt.preventDefault();
      evt.stopPropagation();
      const index = options.indexOf(store.active);
      setStore("active", options[Math.min(index + 1, options.length - 1)]);
    }
  });
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return props.title ?? "File Changes Found";
        }
      });
    },
    get footer() {
      return {
        actions: {
          primary: [{
            title: "cancel",
            key: "esc",
            onTrigger: () => choose("no")
          }, {
            title: confirmAction().title,
            key: confirmAction().key,
            onTrigger: () => choose("yes")
          }]
        }
      };
    },
    get legacyFooter() {
      return (() => {
        var _el$4 = createElement("box");
        setProp(_el$4, "flexDirection", "row");
        setProp(_el$4, "justifyContent", "flex-end");
        insert(_el$4, createComponent2(For, {
          each: options,
          children: (item) => (() => {
            var _el$5 = createElement("box"), _el$6 = createElement("text");
            insertNode(_el$5, _el$6);
            setProp(_el$5, "paddingLeft", 2);
            setProp(_el$5, "paddingRight", 2);
            setProp(_el$5, "onMouseUp", () => {
              setStore("active", item);
              props.onSelect(item);
              dialog.clear();
            });
            insert(_el$6, item);
            effect((_p$) => {
              var _v$4 = item === store.active ? theme.background.action.primary.focused : void 0, _v$5 = item === store.active ? theme.text.action.primary.focused : theme.text.muted;
              _v$4 !== _p$.e && (_p$.e = setProp(_el$5, "backgroundColor", _v$4, _p$.e));
              _v$5 !== _p$.t && (_p$.t = setProp(_el$6, "fg", _v$5, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$5;
          })()
        }));
        return _el$4;
      })();
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("text");
      insertNode(_el$, _el$2);
      setProp(_el$, "gap", 1);
      setProp(_el$2, "wrapMode", "word");
      insert(_el$2, () => props.message ?? "Do you want to move these changes with the session?");
      insert(_el$, createComponent2(DialogBleed, {
        get children() {
          var _el$3 = createElement("scrollbox");
          setProp(_el$3, "scrollbarOptions", {
            visible: false
          });
          insert(_el$3, createComponent2(For, {
            get each() {
              return props.files;
            },
            children: (item) => (() => {
              var _el$7 = createElement("box"), _el$8 = createElement("box"), _el$9 = createElement("box"), _el$0 = createElement("text"), _el$1 = createElement("box"), _el$10 = createElement("text"), _el$11 = createTextNode(` `);
              insertNode(_el$7, _el$8);
              insertNode(_el$7, _el$1);
              setProp(_el$7, "flexDirection", "row");
              setProp(_el$7, "justifyContent", "space-between");
              setProp(_el$7, "paddingLeft", DIALOG_INSET);
              setProp(_el$7, "paddingRight", DIALOG_INSET);
              insertNode(_el$8, _el$9);
              setProp(_el$8, "flexDirection", "row");
              setProp(_el$8, "minWidth", 0);
              setProp(_el$8, "flexShrink", 1);
              insertNode(_el$9, _el$0);
              setProp(_el$9, "width", 2);
              setProp(_el$9, "flexShrink", 0);
              insert(_el$0, () => statusLabel(item.status));
              insert(_el$8, createComponent2(FilePath, {
                get value() {
                  return item.file;
                },
                get maxWidth() {
                  return fileNameWidth();
                },
                get fg() {
                  return overlayTheme.text.muted;
                }
              }), null);
              insertNode(_el$1, _el$10);
              setProp(_el$1, "flexDirection", "row");
              setProp(_el$1, "gap", 1);
              setProp(_el$1, "minWidth", 7);
              setProp(_el$1, "flexShrink", 0);
              setProp(_el$1, "justifyContent", "flex-end");
              insertNode(_el$10, _el$11);
              insert(_el$10, (() => {
                var _c$ = memo2(() => !!item.additions);
                return () => _c$() ? (() => {
                  var _el$12 = createElement("span"), _el$13 = createTextNode(`+`);
                  insertNode(_el$12, _el$13);
                  insert(_el$12, () => item.additions, null);
                  effect((_$p) => setProp(_el$12, "style", {
                    fg: overlayTheme.diff.text.added
                  }, _$p));
                  return _el$12;
                })() : null;
              })(), null);
              insert(_el$10, (() => {
                var _c$2 = memo2(() => !!item.deletions);
                return () => _c$2() ? (() => {
                  var _el$14 = createElement("span"), _el$15 = createTextNode(` -`);
                  insertNode(_el$14, _el$15);
                  insert(_el$14, () => item.deletions, null);
                  effect((_$p) => setProp(_el$14, "style", {
                    fg: overlayTheme.diff.text.removed
                  }, _$p));
                  return _el$14;
                })() : null;
              })(), null);
              effect((_$p) => setProp(_el$0, "fg", overlayTheme.text.muted, _$p));
              return _el$7;
            })()
          }));
          effect((_p$) => {
            var _v$ = height(), _v$2 = overlayTheme.background.raised.high, _v$3 = scrollAcceleration();
            _v$ !== _p$.e && (_p$.e = setProp(_el$3, "height", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "backgroundColor", _v$2, _p$.t));
            _v$3 !== _p$.a && (_p$.a = setProp(_el$3, "scrollAcceleration", _v$3, _p$.a));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0
          });
          return _el$3;
        }
      }), null);
      effect((_$p) => setProp(_el$2, "fg", theme.text.muted, _$p));
      return _el$;
    }
  });
}
DialogWorkspaceFileChanges.show = (dialog, files, options2) => {
  return new Promise((resolve) => {
    dialog.replace(() => createComponent2(DialogWorkspaceFileChanges, mergeProps3({
      files,
      onSelect: resolve
    }, options2)), () => resolve(void 0));
  });
};

export { DialogWorkspaceFileChanges, statusLabel };
