import { useRenderer, createComponent as createComponent2, createElement, insertNode, setProp, insert, use, effect, createTextNode, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogFooter, DialogButtons, DialogHeader } from './dialog.mjs';
import { createSignal, onMount, createEffect, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { Spinner } from '../component/spinner.mjs';
import { useCursorStyle, useNewDesigns } from '../config/index.mjs';

function DialogPrompt(props) {
  const dialog = useDialog();
  const renderer = useRenderer();
  const theme = useTheme().surface("dialog");
  const cursorStyle = useCursorStyle();
  const newDesigns = useNewDesigns();
  const [textareaTarget, setTextareaTarget] = createSignal();
  let textarea;
  function confirm() {
    if (props.busy) return;
    props.onConfirm?.(textarea.plainText);
  }
  const handle = {
    setValue(value) {
      textarea.setText(value);
      textarea.gotoLineEnd();
    }
  };
  const extraActions = () => (props.actions ?? []).map((action) => ({
    title: action.title,
    command: action.command,
    disabled: props.busy,
    onTrigger: () => action.onTrigger(handle)
  }));
  Keymap.createLayer(() => ({
    mode: "modal",
    target: textareaTarget,
    enabled: textareaTarget() !== void 0 && !props.busy,
    // Dialog form semantics must win over the global managed textarea input layer.
    priority: 1,
    commands: [{
      id: "dialog.prompt.submit",
      title: "Submit dialog prompt",
      group: "Dialog",
      run: confirm
    }, ...(props.actions ?? []).map((action) => ({
      id: action.command,
      title: action.commandTitle ?? action.title,
      group: "Dialog",
      run: () => action.onTrigger(handle)
    }))]
  }));
  Keymap.createLayer(() => ({
    mode: "modal",
    enabled: props.onCancel !== void 0,
    priority: 1,
    commands: [{
      bind: "escape",
      title: "Back",
      group: "Dialog",
      run: () => {
        if (renderer.getSelection()) {
          renderer.clearSelection();
          return;
        }
        if (!props.busy) props.onCancel?.();
      }
    }]
  }));
  onMount(() => {
    dialog.setSize(props.size ?? "medium");
    setTimeout(() => {
      if (!textarea || textarea.isDestroyed) return;
      if (props.busy) return;
      textarea.focus();
    }, 1);
    textarea.gotoLineEnd();
  });
  createEffect(() => {
    if (!textarea || textarea.isDestroyed) return;
    const traits = props.busy ? {
      suspend: true,
      status: "BUSY"
    } : {};
    textarea.traits = traits;
    if (props.busy) {
      textarea.blur();
      return;
    }
    textarea.focus();
  });
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return props.title;
        },
        get description() {
          return props.subtitle;
        },
        onClose: () => {
          if (!props.busy) (props.onCancel ?? dialog.clear)();
        }
      });
    },
    get buttons() {
      return memo2(() => !!newDesigns())() ? createComponent2(DialogButtons, {
        buttons: [{
          label: "Submit",
          run: confirm
        }],
        active: 0,
        get hints() {
          return extraActions();
        }
      }) : void 0;
    },
    get legacyFooter() {
      return createComponent2(Show, {
        get when() {
          return !props.busy;
        },
        get fallback() {
          return (() => {
            var _el$3 = createElement("text");
            insertNode(_el$3, createTextNode(`processing…`));
            effect((_$p) => setProp(_el$3, "fg", theme.text.muted, _$p));
            return _el$3;
          })();
        },
        get children() {
          return createComponent2(DialogFooter, {
            get actions() {
              return {
                secondary: [{
                  title: "submit",
                  command: "dialog.prompt.submit",
                  onTrigger: confirm
                }, ...extraActions()]
              };
            }
          });
        }
      });
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("textarea");
      insertNode(_el$, _el$2);
      setProp(_el$, "gap", 1);
      insert(_el$, () => props.description?.(), _el$2);
      use((val) => {
        textarea = val;
        setTextareaTarget(val);
      }, _el$2);
      setProp(_el$2, "height", 1);
      setProp(_el$2, "wrapMode", "none");
      insert(_el$, createComponent2(Show, {
        get when() {
          return props.busy;
        },
        get children() {
          return createComponent2(Spinner, {
            get color() {
              return theme.text.muted;
            },
            get children() {
              return props.busyText ?? "Working…";
            }
          });
        }
      }), null);
      effect((_p$) => {
        var _v$ = props.value, _v$2 = props.placeholder ?? "Enter text", _v$3 = theme.text.muted, _v$4 = props.busy ? theme.text.formfield.disabled : theme.text.formfield.base, _v$5 = props.busy ? theme.text.formfield.disabled : theme.text.formfield.base, _v$6 = props.busy ? theme.background.formfield.disabled : theme.text.base, _v$7 = cursorStyle();
        _v$ !== _p$.e && (_p$.e = setProp(_el$2, "initialValue", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "placeholder", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "placeholderColor", _v$3, _p$.a));
        _v$4 !== _p$.o && (_p$.o = setProp(_el$2, "textColor", _v$4, _p$.o));
        _v$5 !== _p$.i && (_p$.i = setProp(_el$2, "focusedTextColor", _v$5, _p$.i));
        _v$6 !== _p$.n && (_p$.n = setProp(_el$2, "cursorColor", _v$6, _p$.n));
        _v$7 !== _p$.s && (_p$.s = setProp(_el$2, "cursorStyle", _v$7, _p$.s));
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
      return _el$;
    }
  });
}

export { DialogPrompt };
