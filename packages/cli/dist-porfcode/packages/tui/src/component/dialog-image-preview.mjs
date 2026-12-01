import { useTerminalDimensions, createComponent as createComponent2, createElement, setProp, effect, insertNode, insert, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogHeader } from '../ui/dialog.mjs';
import { createMediaSource } from './media-source.mjs';

function DialogImagePreview(props) {
  const dialog = useDialog();
  const dimensions = useTerminalDimensions();
  const theme = useTheme().surface("dialog");
  const [index, setIndex] = createSignal(Math.max(0, Math.min(props.images.length - 1, props.initial)));
  const current = createMemo(() => props.images[index()]);
  const media = createMediaSource(() => current().uri);
  const imageHeight = createMemo(() => Math.max(3, dimensions().height - 8));
  dialog.setSize("xlarge");
  dialog.setCentered(true);
  function move(direction) {
    if (props.images.length < 2) return;
    setIndex((value) => (value + direction + props.images.length) % props.images.length);
  }
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "left",
      title: "Previous image",
      group: "Dialog",
      run: () => move(-1)
    }, {
      bind: "right",
      title: "Next image",
      group: "Dialog",
      run: () => move(1)
    }]
  }));
  return createComponent2(DialogLayout, {
    id: "prompt-image-viewer",
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return `Image ${index() + 1} of ${props.images.length}`;
        }
      });
    },
    get footer() {
      return {
        actions: {
          primary: props.images.length > 1 ? [{
            title: "previous",
            key: "←",
            onTrigger: () => move(-1)
          }, {
            title: "next",
            key: "→",
            onTrigger: () => move(1)
          }] : []
        },
        get children() {
          return (() => {
            var _el$2 = createElement("text");
            setProp(_el$2, "wrapMode", "none");
            setProp(_el$2, "truncate", true);
            insert(_el$2, (() => {
              var _c$ = memo2(() => !!media.failed());
              return () => _c$() ? "No preview" : current().mention?.text ?? `Image ${index() + 1}`;
            })());
            effect((_$p) => setProp(_el$2, "fg", media.failed() ? theme.text.feedback.error.base : theme.text.muted, _$p));
            return _el$2;
          })();
        }
      };
    },
    get legacyFooter() {
      return (() => {
        var _el$3 = createElement("box"), _el$4 = createElement("text"), _el$5 = createElement("text"), _el$6 = createElement("text");
        insertNode(_el$3, _el$4);
        insertNode(_el$3, _el$5);
        insertNode(_el$3, _el$6);
        setProp(_el$3, "flexDirection", "row");
        setProp(_el$3, "justifyContent", "space-between");
        setProp(_el$4, "onMouseUp", () => move(-1));
        insert(_el$4, () => props.images.length > 1 ? "← previous" : "");
        setProp(_el$5, "wrapMode", "none");
        setProp(_el$5, "truncate", true);
        insert(_el$5, (() => {
          var _c$2 = memo2(() => !!media.failed());
          return () => _c$2() ? "No preview" : current().mention?.text ?? `Image ${index() + 1}`;
        })());
        setProp(_el$6, "onMouseUp", () => move(1));
        insert(_el$6, () => props.images.length > 1 ? "next →" : "");
        effect((_p$) => {
          var _v$4 = theme.text.muted, _v$5 = media.failed() ? theme.text.feedback.error.base : theme.text.muted, _v$6 = theme.text.muted;
          _v$4 !== _p$.e && (_p$.e = setProp(_el$4, "fg", _v$4, _p$.e));
          _v$5 !== _p$.t && (_p$.t = setProp(_el$5, "fg", _v$5, _p$.t));
          _v$6 !== _p$.a && (_p$.a = setProp(_el$6, "fg", _v$6, _p$.a));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0
        });
        return _el$3;
      })();
    },
    get children() {
      var _el$ = createElement("image");
      setProp(_el$, "id", "prompt-image-viewer-image");
      setProp(_el$, "fit", "fit");
      setProp(_el$, "protocol", "auto");
      setProp(_el$, "width", "100%");
      effect((_p$) => {
        var _v$ = media.source(), _v$2 = imageHeight(), _v$3 = media.onError;
        _v$ !== _p$.e && (_p$.e = setProp(_el$, "source", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$, "onError", _v$3, _p$.a));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0
      });
      return _el$;
    }
  });
}

export { DialogImagePreview };
