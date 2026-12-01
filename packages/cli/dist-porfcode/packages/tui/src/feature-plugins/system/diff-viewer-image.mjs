import { useTerminalDimensions, createElement, insertNode, setProp, insert, createComponent as createComponent2, createTextNode, effect, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createResource, onCleanup, Switch, Match, createSignal, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { DialogImagePreview } from '../../component/dialog-image-preview.mjs';
import { useTheme } from '../../context/theme.mjs';
import { useDialog } from '../../ui/dialog.mjs';

function isDiffImageFile(file) {
  return /\.(png|jpe?g|webp|gif)$/i.test(file);
}
function DiffViewerImage(props) {
  const theme = useTheme();
  const dialog = useDialog();
  const dimensions = useTerminalDimensions();
  const height = () => Math.max(3, Math.min(8, Math.floor(dimensions().height / 4)));
  const [image] = createResource(() => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    return {
      file: props.file,
      signal: controller.signal
    };
  }, (input) => props.load(input.file, input.signal));
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("text"), _el$3 = createElement("box");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$3);
    setProp(_el$, "width", "100%");
    setProp(_el$, "flexShrink", 0);
    setProp(_el$, "gap", 1);
    setProp(_el$, "paddingLeft", 1);
    setProp(_el$, "paddingRight", 1);
    setProp(_el$, "paddingBottom", 1);
    insert(_el$2, () => props.label ?? "Working tree preview");
    setProp(_el$3, "flexShrink", 0);
    setProp(_el$3, "gap", 1);
    insert(_el$3, createComponent2(Switch, {
      get children() {
        return [createComponent2(Match, {
          get when() {
            return image.error;
          },
          get children() {
            var _el$4 = createElement("text");
            insertNode(_el$4, createTextNode(`Could not load image`));
            effect((_$p) => setProp(_el$4, "fg", theme.text.feedback.error.base, _$p));
            return _el$4;
          }
        }), createComponent2(Match, {
          get when() {
            return image.loading;
          },
          get children() {
            var _el$6 = createElement("text");
            insertNode(_el$6, createTextNode(`Loading image…`));
            effect((_$p) => setProp(_el$6, "fg", theme.text.muted, _$p));
            return _el$6;
          }
        }), createComponent2(Match, {
          get when() {
            return memo2(() => !!!image.error)() && image();
          },
          keyed: true,
          children: (bytes) => {
            const [failed, setFailed] = createSignal(false);
            const [size, setSize] = createSignal();
            const open = (event) => {
              if (event.button !== 0 || !size() || failed()) return;
              event.stopPropagation();
              dialog.replace(() => createComponent2(DialogImagePreview, {
                get images() {
                  return [{
                    uri: `data:application/octet-stream;base64,${Buffer.from(bytes).toString("base64")}`,
                    mention: {
                      text: props.file
                    }
                  }];
                },
                initial: 0
              }));
            };
            return createComponent2(Show, {
              get when() {
                return !failed();
              },
              get fallback() {
                return (() => {
                  var _el$0 = createElement("text");
                  insertNode(_el$0, createTextNode(`Could not decode image`));
                  effect((_$p) => setProp(_el$0, "fg", theme.text.feedback.error.base, _$p));
                  return _el$0;
                })();
              },
              get children() {
                return [(() => {
                  var _el$8 = createElement("box"), _el$9 = createElement("image");
                  insertNode(_el$8, _el$9);
                  setProp(_el$8, "width", "100%");
                  setProp(_el$8, "onMouseUp", open);
                  setProp(_el$9, "source", bytes);
                  setProp(_el$9, "fit", "fit");
                  setProp(_el$9, "protocol", "auto");
                  setProp(_el$9, "width", "100%");
                  setProp(_el$9, "height", "100%");
                  setProp(_el$9, "onLoad", (loaded) => setSize(`${loaded.width} x ${loaded.height}`));
                  setProp(_el$9, "onError", () => setFailed(true));
                  effect((_p$) => {
                    var _v$3 = height(), _v$4 = `diff-image-${props.file}`;
                    _v$3 !== _p$.e && (_p$.e = setProp(_el$8, "height", _v$3, _p$.e));
                    _v$4 !== _p$.t && (_p$.t = setProp(_el$9, "id", _v$4, _p$.t));
                    return _p$;
                  }, {
                    e: void 0,
                    t: void 0
                  });
                  return _el$8;
                })(), createComponent2(Show, {
                  get when() {
                    return size();
                  },
                  children: (value) => (() => {
                    var _el$10 = createElement("box"), _el$11 = createElement("text"), _el$12 = createElement("text");
                    insertNode(_el$10, _el$11);
                    insertNode(_el$10, _el$12);
                    setProp(_el$10, "flexDirection", "row");
                    setProp(_el$10, "justifyContent", "space-between");
                    insert(_el$11, value);
                    insertNode(_el$12, createTextNode(`Click to enlarge`));
                    setProp(_el$12, "onMouseUp", open);
                    effect((_p$) => {
                      var _v$5 = theme.text.muted, _v$6 = theme.text.action.secondary.base;
                      _v$5 !== _p$.e && (_p$.e = setProp(_el$11, "fg", _v$5, _p$.e));
                      _v$6 !== _p$.t && (_p$.t = setProp(_el$12, "fg", _v$6, _p$.t));
                      return _p$;
                    }, {
                      e: void 0,
                      t: void 0
                    });
                    return _el$10;
                  })()
                })];
              }
            });
          }
        })];
      }
    }));
    effect((_p$) => {
      var _v$ = theme.text.muted, _v$2 = height() + 2;
      _v$ !== _p$.e && (_p$.e = setProp(_el$2, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "height", _v$2, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$;
  })();
}

export { DiffViewerImage, isDiffImageFile };
