import { useRenderer, useTerminalDimensions, useKeyboard, createElement, insertNode, setProp, insert, createComponent as createComponent2, memo as memo2, effect, use, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createMemo, createEffect, onCleanup, Show, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createFormBodyState, formUnsupported, formCurrent, formConfirm, formSingle, formDisplay, formInput, formPlaceholder, formSetSubmitting, formSetError, formErrorMessage, formSetField, formValidate, formReply, formAcknowledge, formSetExternalReady, formSetSelected, formPick, formCommitInput, formSync, formSetDraft, formMove } from './form.shared.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { formRows, formCustom, formTextual, formLabel, formValidateValue } from '../util/form.mjs';
import { measureEditText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function RunFormBody(props) {
  const renderer = useRenderer();
  const dims = useTerminalDimensions();
  const [size, setSize] = createSignal(dims());
  const [contentHeight, setContentHeight] = createSignal(1);
  const [viewportHeight, setViewportHeight] = createSignal(0);
  const compact = () => size().width < 56 || size().height < 12;
  const [state, setLocalState] = createSignal(props.state ?? createFormBodyState(props.request));
  const setState = (next) => {
    const value = typeof next === "function" ? next(state()) : next;
    setLocalState(value);
    props.onState?.(value);
  };
  const unsupported = createMemo(() => formUnsupported(props.request));
  const current = createMemo(() => formCurrent(props.request, state()));
  const answerField = createMemo(() => {
    const field = current();
    return field?.type === "external" ? void 0 : field;
  });
  const externalField = createMemo(() => {
    const field = current();
    return field?.type === "external" ? field : void 0;
  });
  const confirm = createMemo(() => formConfirm(props.request, state()));
  const rows = createMemo(() => formRows(current()));
  const custom = createMemo(() => formCustom(current()));
  const textual = createMemo(() => formTextual(current()));
  const multiple = createMemo(() => current()?.type === "multiselect");
  const editing = () => !unsupported() && !confirm() && (textual() || state().editing);
  const message = createMemo(() => {
    const value = props.request.metadata?.message;
    return typeof value === "string" ? value : void 0;
  });
  let area;
  let scroll;
  const choices = /* @__PURE__ */ new Map();
  const revealChoice = () => {
    const row = choices.get(state().selected);
    if (!scroll || scroll.isDestroyed || !row || row.isDestroyed || state().editing || confirm()) return;
    if (row.y < scroll.viewport.y) scroll.scrollBy(row.y - scroll.viewport.y);
    const height = Math.min(row.height, scroll.viewport.height);
    if (row.y + height > scroll.viewport.y + scroll.viewport.height) scroll.scrollBy(row.y + height - scroll.viewport.y - scroll.viewport.height);
  };
  createEffect(() => {
    state().field;
    state().selected;
    size();
    revealChoice();
  });
  const action = createMemo(() => {
    if (confirm()) return "submit";
    if (textual() || state().editing) return "save";
    const field = externalField();
    if (!field) return "choose";
    if (state().answers[field.key] === true) return formSingle(props.request) ? "submit" : "next";
    return state().externalReady[field.key] ? size().width < 24 ? "done" : "acknowledge" : "open URL";
  });
  createEffect(() => {
    setState((previous) => formSync(previous, props.request));
  });
  onCleanup(() => {
    const currentArea = area;
    if (!currentArea || currentArea.isDestroyed) return;
    setState((previous) => formSetDraft(previous, current(), currentArea.plainText));
  });
  createEffect(() => {
    if (!state().editing || !area || area.isDestroyed) return;
    const value = formInput(state(), current());
    if (area.plainText !== value) {
      area.setText(value);
      area.cursorOffset = measureEditText2(value, {
        widthMethod: renderer.widthMethod
      });
    }
    queueMicrotask(() => {
      if (!area || area.isDestroyed || !state().editing) return;
      area.focus();
      area.cursorOffset = measureEditText2(area.plainText, {
        widthMethod: renderer.widthMethod
      });
    });
  });
  const beginReply = async (input) => {
    const formID = props.request.id;
    setState((previous) => formSetSubmitting(previous, true));
    try {
      await props.onReply(input);
    } catch (error) {
      setState((previous) => previous.formID === formID ? formSetError(previous, formErrorMessage(error)) : previous);
    }
  };
  const submit = (next = state()) => {
    const invalid = formValidate(props.request, next);
    if (invalid) {
      setState((previous) => formSetError(previous, invalid));
      return;
    }
    const reply = formReply(props.request, next);
    if (reply) void beginReply(reply);
  };
  const cancel = async () => {
    const formID = props.request.id;
    setState((previous) => formSetSubmitting(previous, true));
    try {
      await props.onCancel({
        sessionID: props.request.sessionID,
        formID: props.request.id,
        location: props.request.location
      });
    } catch (error) {
      setState((previous) => previous.formID === formID ? formSetError(previous, formErrorMessage(error)) : previous);
    }
  };
  const commitInput = () => {
    const next = formCommitInput(state(), props.request, area?.plainText ?? formInput(state(), current()));
    setState(next);
    if (next.error) return;
    if (formSingle(props.request)) {
      submit(next);
      return;
    }
    setState(formSetField(next, props.request, next.field + 1));
  };
  const choose = (selected = state().selected) => {
    const base = formSetSelected(state(), selected);
    const row = choices.get(selected);
    if (scroll && row && (row.y < scroll.viewport.y || row.y >= scroll.viewport.y + scroll.viewport.height)) {
      setState(base);
      revealChoice();
      return;
    }
    const next = formPick(base, props.request);
    setState(next);
    if (next.editing || multiple()) return;
    if (formSingle(props.request)) submit(next);
  };
  const moveField = (direction) => {
    const next = (state().field + direction + props.request.fields.length + 1) % (props.request.fields.length + 1);
    if (direction < 0 || confirm()) {
      setState((previous) => formSetField(previous, props.request, next));
      return;
    }
    const field = current();
    if (field?.type === "external") {
      if (state().answers[field.key] !== true) {
        setState((previous) => formSetError(previous, `Acknowledge ${formLabel(field)}`));
        return;
      }
    } else if (field) {
      const invalid = formValidateValue(field, state().answers[field.key]);
      if (invalid) {
        setState((previous) => formSetError(previous, invalid));
        return;
      }
    }
    setState((previous) => formSetField(previous, props.request, next));
  };
  const external = async () => {
    const field = current();
    if (field?.type !== "external") return;
    if (state().answers[field.key] === true) {
      if (formSingle(props.request)) submit();
      else moveField(1);
      return;
    }
    if (state().externalReady[field.key]) {
      const next = formAcknowledge(state(), props.request);
      setState(next);
      if (formSingle(props.request)) submit(next);
      return;
    }
    try {
      if (props.openExternal) await props.openExternal(field.url);
      else {
        const {
          openUrl
        } = await import('../../../util/src/open.mjs');
        await openUrl(field.url);
      }
      setState((previous) => formSetExternalReady(previous, field.key));
    } catch {
      setState((previous) => formSetExternalReady(previous, field.key));
      setState((previous) => formSetError(previous, "Could not open the URL. Open it manually, then press enter."));
    }
  };
  useKeyboard((event) => {
    if (state().submitting) {
      event.preventDefault();
      return;
    }
    if (event.name === "escape") {
      void cancel();
      event.preventDefault();
      return;
    }
    if (event.name === "pageup" || event.name === "pagedown") {
      scroll?.scrollBy(event.name === "pageup" ? -1 : 1, "viewport");
      event.preventDefault();
      return;
    }
    if (unsupported()) return;
    if (state().editing) return;
    if (event.name === "tab" || event.name === "left" || event.name === "right" || event.name === "h" || event.name === "l") {
      const direction = event.shift || event.name === "left" || event.name === "h" ? -1 : 1;
      moveField(direction);
      event.preventDefault();
      return;
    }
    if (confirm() && event.name === "return") {
      submit();
      event.preventDefault();
      return;
    }
    if (current()?.type === "external" && event.name === "return") {
      void external();
      event.preventDefault();
      return;
    }
    const total = rows().length + (custom() ? 1 : 0);
    const digit = Number(event.name);
    if (!Number.isNaN(digit) && digit >= 1 && digit <= Math.min(total, 9)) {
      choose(digit - 1);
      event.preventDefault();
      return;
    }
    if (event.name === "up" || event.name === "k") {
      setState((previous) => formMove(previous, props.request, -1));
      event.preventDefault();
      return;
    }
    if (event.name === "down" || event.name === "j") {
      setState((previous) => formMove(previous, props.request, 1));
      event.preventDefault();
      return;
    }
    if (event.name === "return") {
      choose();
      event.preventDefault();
    }
  });
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text"), _el$4 = createElement("text"), _el$6 = createElement("scrollbox"), _el$7 = createElement("box");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$6);
    setProp(_el$, "width", "100%");
    setProp(_el$, "height", "100%");
    setProp(_el$, "minHeight", 0);
    setProp(_el$, "flexDirection", "column");
    setProp(_el$, "onSizeChange", function() {
      setSize({
        width: this.width,
        height: this.height
      });
    });
    insertNode(_el$2, _el$3);
    insertNode(_el$2, _el$4);
    setProp(_el$2, "height", 1);
    setProp(_el$2, "flexDirection", "row");
    setProp(_el$2, "gap", 1);
    setProp(_el$2, "flexShrink", 0);
    setProp(_el$3, "wrapMode", "none");
    setProp(_el$3, "flexShrink", 0);
    insert(_el$3, () => props.mono ? "*" : "◆");
    setProp(_el$4, "wrapMode", "none");
    setProp(_el$4, "truncate", true);
    setProp(_el$4, "minWidth", 0);
    insert(_el$4, () => props.request.title);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return memo2(() => !!!unsupported())() && !formSingle(props.request);
      },
      get children() {
        var _el$5 = createElement("text");
        setProp(_el$5, "wrapMode", "none");
        setProp(_el$5, "flexShrink", 0);
        insert(_el$5, (() => {
          var _c$ = memo2(() => !!confirm());
          return () => _c$() ? "Review" : `${Math.min(state().field + 1, props.request.fields.length)}/${props.request.fields.length}`;
        })());
        effect((_$p) => setProp(_el$5, "fg", props.theme.muted, _$p));
        return _el$5;
      }
    }), null);
    insertNode(_el$6, _el$7);
    use((item) => {
      scroll = item;
    }, _el$6);
    setProp(_el$6, "width", "100%");
    setProp(_el$6, "minHeight", 0);
    setProp(_el$6, "onSizeChange", revealChoice);
    setProp(_el$7, "width", "100%");
    setProp(_el$7, "flexDirection", "column");
    setProp(_el$7, "flexShrink", 0);
    setProp(_el$7, "onSizeChange", function() {
      setContentHeight(this.height);
    });
    insert(_el$7, createComponent2(Show, {
      get when() {
        return message();
      },
      children: (value) => (() => {
        var _el$24 = createElement("text");
        setProp(_el$24, "width", "100%");
        setProp(_el$24, "flexShrink", 0);
        insert(_el$24, value);
        effect((_$p) => setProp(_el$24, "fg", props.theme.muted, _$p));
        return _el$24;
      })()
    }), null);
    insert(_el$7, createComponent2(Show, {
      get when() {
        return unsupported();
      },
      children: (value) => (() => {
        var _el$25 = createElement("box"), _el$26 = createElement("text"), _el$27 = createElement("text");
        insertNode(_el$25, _el$26);
        insertNode(_el$25, _el$27);
        setProp(_el$25, "width", "100%");
        setProp(_el$25, "flexDirection", "column");
        setProp(_el$25, "flexShrink", 0);
        setProp(_el$26, "width", "100%");
        setProp(_el$26, "wrapMode", "word");
        setProp(_el$26, "flexShrink", 0);
        insert(_el$26, value);
        insertNode(_el$27, createTextNode(`This request remains pending until you dismiss it.`));
        setProp(_el$27, "width", "100%");
        setProp(_el$27, "flexShrink", 0);
        effect((_p$) => {
          var _v$27 = compact() ? 0 : 1, _v$28 = props.theme.warning, _v$29 = props.theme.muted;
          _v$27 !== _p$.e && (_p$.e = setProp(_el$25, "gap", _v$27, _p$.e));
          _v$28 !== _p$.t && (_p$.t = setProp(_el$26, "fg", _v$28, _p$.t));
          _v$29 !== _p$.a && (_p$.a = setProp(_el$27, "fg", _v$29, _p$.a));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0
        });
        return _el$25;
      })()
    }), null);
    insert(_el$7, createComponent2(Show, {
      get when() {
        return memo2(() => !!!unsupported())() && externalField();
      },
      children: (field) => (() => {
        var _el$29 = createElement("box"), _el$30 = createElement("text"), _el$31 = createElement("text"), _el$32 = createElement("text");
        insertNode(_el$29, _el$30);
        insertNode(_el$29, _el$31);
        insertNode(_el$29, _el$32);
        setProp(_el$29, "width", "100%");
        setProp(_el$29, "flexDirection", "column");
        setProp(_el$29, "flexShrink", 0);
        setProp(_el$30, "width", "100%");
        setProp(_el$30, "wrapMode", "word");
        setProp(_el$30, "flexShrink", 0);
        insert(_el$30, () => field().description ?? formLabel(field()));
        setProp(_el$31, "width", "100%");
        setProp(_el$31, "wrapMode", "word");
        setProp(_el$31, "flexShrink", 0);
        insert(_el$31, () => field().url);
        setProp(_el$32, "width", "100%");
        setProp(_el$32, "flexShrink", 0);
        insert(_el$32, (() => {
          var _c$4 = memo2(() => state().answers[field().key] === true);
          return () => _c$4() ? "Acknowledged" : state().externalReady[field().key] ? "Press enter to acknowledge completion" : "Press enter to open the URL";
        })());
        effect((_p$) => {
          var _v$30 = compact() ? 0 : 1, _v$31 = props.theme.text, _v$32 = props.theme.link, _v$33 = state().answers[field().key] === true ? props.theme.selection : props.theme.muted;
          _v$30 !== _p$.e && (_p$.e = setProp(_el$29, "gap", _v$30, _p$.e));
          _v$31 !== _p$.t && (_p$.t = setProp(_el$30, "fg", _v$31, _p$.t));
          _v$32 !== _p$.a && (_p$.a = setProp(_el$31, "fg", _v$32, _p$.a));
          _v$33 !== _p$.o && (_p$.o = setProp(_el$32, "fg", _v$33, _p$.o));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0
        });
        return _el$29;
      })()
    }), null);
    insert(_el$7, createComponent2(Show, {
      get when() {
        return memo2(() => !!(!unsupported() && answerField()))() && !confirm();
      },
      get children() {
        var _el$8 = createElement("box"), _el$9 = createElement("text");
        insertNode(_el$8, _el$9);
        setProp(_el$8, "width", "100%");
        setProp(_el$8, "flexDirection", "column");
        setProp(_el$8, "flexShrink", 0);
        setProp(_el$9, "width", "100%");
        setProp(_el$9, "wrapMode", "word");
        setProp(_el$9, "flexShrink", 0);
        insert(_el$9, () => answerField().description ?? formLabel(answerField()), null);
        insert(_el$9, () => answerField().required ? " (required)" : "", null);
        insert(_el$9, () => multiple() ? " (select all that apply)" : "", null);
        insert(_el$8, createComponent2(Show, {
          get when() {
            return memo2(() => !!!textual())() && !state().editing;
          },
          get children() {
            var _el$0 = createElement("box");
            setProp(_el$0, "width", "100%");
            setProp(_el$0, "flexDirection", "column");
            setProp(_el$0, "flexShrink", 0);
            insert(_el$0, createComponent2(For, {
              get each() {
                return rows();
              },
              children: (row, index) => {
                const active = () => state().selected === index();
                const picked = () => {
                  const field = current();
                  if (!field) return false;
                  const value = state().answers[field.key];
                  return Array.isArray(value) ? value.includes(String(row.value)) : value === row.value;
                };
                const ordinal = () => props.mono ? `${active() ? ">" : " "}${index() + 1}.` : `${index() + 1}.`;
                const inline = () => !!row.description && stringWidth(ordinal()) + 2 + stringWidth(row.label) + (multiple() ? 4 : picked() ? 2 : 0) + stringWidth(row.description) <= size().width - (compact() ? 0 : 5) - (props.mono ? 0 : 1);
                return (() => {
                  var _el$33 = createElement("box"), _el$34 = createElement("text"), _el$35 = createElement("box"), _el$36 = createElement("text"), _el$37 = createElement("span"), _el$38 = createElement("span");
                  insertNode(_el$33, _el$34);
                  insertNode(_el$33, _el$35);
                  use((item) => {
                    choices.set(index(), item);
                  }, _el$33);
                  setProp(_el$33, "onSizeChange", revealChoice);
                  setProp(_el$33, "flexShrink", 0);
                  setProp(_el$33, "flexDirection", "row");
                  setProp(_el$33, "gap", 1);
                  setProp(_el$33, "alignItems", "flex-start");
                  setProp(_el$33, "onMouseMove", () => setState((previous) => formSetSelected(previous, index())));
                  setProp(_el$33, "onMouseUp", () => choose(index()));
                  setProp(_el$34, "wrapMode", "none");
                  setProp(_el$34, "flexShrink", 0);
                  insert(_el$34, ordinal);
                  insertNode(_el$35, _el$36);
                  setProp(_el$35, "flexGrow", 1);
                  setProp(_el$35, "minWidth", 0);
                  insertNode(_el$36, _el$37);
                  insertNode(_el$36, _el$38);
                  setProp(_el$36, "wrapMode", "word");
                  setProp(_el$36, "flexShrink", 0);
                  insert(_el$37, (() => {
                    var _c$5 = memo2(() => !!multiple());
                    return () => _c$5() ? `[${picked() ? "x" : " "}] ` : "";
                  })());
                  insert(_el$36, () => row.label, _el$38);
                  insert(_el$38, () => !multiple() && picked() ? " *" : "");
                  insert(_el$35, createComponent2(Show, {
                    get when() {
                      return row.description;
                    },
                    get children() {
                      var _el$39 = createElement("text");
                      setProp(_el$39, "wrapMode", "word");
                      setProp(_el$39, "flexShrink", 0);
                      insert(_el$39, () => row.description);
                      effect((_$p) => setProp(_el$39, "fg", props.theme.muted, _$p));
                      return _el$39;
                    }
                  }), null);
                  effect((_p$) => {
                    var _v$34 = active() ? props.theme.formfieldFocusedBg : "transparent", _v$35 = active() ? props.theme.formfieldFocusedText : props.theme.formfieldText, _v$36 = inline() ? "row" : "column", _v$37 = inline() ? 1 : 0, _v$38 = active() ? props.theme.formfieldFocusedText : props.theme.formfieldText, _v$39 = {
                      fg: picked() ? props.theme.selection : void 0
                    }, _v$40 = {
                      fg: props.theme.selection
                    };
                    _v$34 !== _p$.e && (_p$.e = setProp(_el$33, "backgroundColor", _v$34, _p$.e));
                    _v$35 !== _p$.t && (_p$.t = setProp(_el$34, "fg", _v$35, _p$.t));
                    _v$36 !== _p$.a && (_p$.a = setProp(_el$35, "flexDirection", _v$36, _p$.a));
                    _v$37 !== _p$.o && (_p$.o = setProp(_el$35, "gap", _v$37, _p$.o));
                    _v$38 !== _p$.i && (_p$.i = setProp(_el$36, "fg", _v$38, _p$.i));
                    _v$39 !== _p$.n && (_p$.n = setProp(_el$37, "style", _v$39, _p$.n));
                    _v$40 !== _p$.s && (_p$.s = setProp(_el$38, "style", _v$40, _p$.s));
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
                  return _el$33;
                })();
              }
            }), null);
            insert(_el$0, createComponent2(Show, {
              get when() {
                return custom();
              },
              get children() {
                var _el$1 = createElement("box"), _el$10 = createElement("text"), _el$11 = createElement("text");
                insertNode(_el$1, _el$10);
                insertNode(_el$1, _el$11);
                use((item) => {
                  choices.set(rows().length, item);
                }, _el$1);
                setProp(_el$1, "onSizeChange", revealChoice);
                setProp(_el$1, "flexShrink", 0);
                setProp(_el$1, "flexDirection", "row");
                setProp(_el$1, "gap", 1);
                setProp(_el$1, "onMouseUp", () => choose(rows().length));
                setProp(_el$10, "wrapMode", "none");
                setProp(_el$10, "flexShrink", 0);
                insert(_el$10, (() => {
                  var _c$2 = memo2(() => !!props.mono);
                  return () => _c$2() ? `${state().selected === rows().length ? ">" : " "}${rows().length + 1}.` : `${rows().length + 1}.`;
                })());
                insertNode(_el$11, createTextNode(`Type your own answer`));
                setProp(_el$11, "wrapMode", "word");
                setProp(_el$11, "flexGrow", 1);
                setProp(_el$11, "minWidth", 0);
                effect((_p$) => {
                  var _v$ = state().selected === rows().length ? props.theme.formfieldFocusedBg : "transparent", _v$2 = state().selected === rows().length ? props.theme.formfieldFocusedText : props.theme.formfieldText, _v$3 = state().selected === rows().length ? props.theme.formfieldFocusedText : props.theme.formfieldText;
                  _v$ !== _p$.e && (_p$.e = setProp(_el$1, "backgroundColor", _v$, _p$.e));
                  _v$2 !== _p$.t && (_p$.t = setProp(_el$10, "fg", _v$2, _p$.t));
                  _v$3 !== _p$.a && (_p$.a = setProp(_el$11, "fg", _v$3, _p$.a));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0
                });
                return _el$1;
              }
            }), null);
            return _el$0;
          }
        }), null);
        effect((_p$) => {
          var _v$4 = compact() ? 0 : 1, _v$5 = props.theme.text;
          _v$4 !== _p$.e && (_p$.e = setProp(_el$8, "gap", _v$4, _p$.e));
          _v$5 !== _p$.t && (_p$.t = setProp(_el$9, "fg", _v$5, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$8;
      }
    }), null);
    insert(_el$7, createComponent2(Show, {
      get when() {
        return memo2(() => !!!unsupported())() && confirm();
      },
      get children() {
        var _el$13 = createElement("box");
        setProp(_el$13, "width", "100%");
        setProp(_el$13, "flexDirection", "column");
        setProp(_el$13, "flexShrink", 0);
        insert(_el$13, createComponent2(For, {
          get each() {
            return props.request.fields;
          },
          children: (field) => (() => {
            var _el$40 = createElement("text"), _el$41 = createTextNode(`: `);
            insertNode(_el$40, _el$41);
            setProp(_el$40, "width", "100%");
            setProp(_el$40, "wrapMode", "word");
            setProp(_el$40, "flexShrink", 0);
            insert(_el$40, () => formLabel(field), _el$41);
            insert(_el$40, (() => {
              var _c$6 = memo2(() => field.type === "external");
              return () => _c$6() ? state().answers[field.key] === true ? "acknowledged" : "required" : formDisplay(field, state().answers[field.key]) || "(not answered)";
            })(), null);
            effect((_$p) => setProp(_el$40, "fg", props.theme.muted, _$p));
            return _el$40;
          })()
        }));
        return _el$13;
      }
    }), null);
    insert(_el$7, createComponent2(Show, {
      get when() {
        return stringWidth(state().error) > size().width || state().error.includes("\n");
      },
      get children() {
        var _el$14 = createElement("text");
        setProp(_el$14, "width", "100%");
        setProp(_el$14, "wrapMode", "word");
        setProp(_el$14, "flexShrink", 0);
        insert(_el$14, () => state().error);
        effect((_$p) => setProp(_el$14, "fg", props.theme.error, _$p));
        return _el$14;
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return memo2(() => !!(!unsupported() && answerField()))() && editing();
      },
      get children() {
        var _el$15 = createElement("textarea");
        use((item) => {
          area = item;
        }, _el$15);
        setProp(_el$15, "width", "100%");
        setProp(_el$15, "minHeight", 1);
        setProp(_el$15, "flexShrink", 0);
        setProp(_el$15, "focused", true);
        setProp(_el$15, "onSubmit", commitInput);
        setProp(_el$15, "onContentChange", () => {
          const currentArea = area;
          if (!currentArea || currentArea.isDestroyed) return;
          setState((previous) => formSetDraft(previous, current(), currentArea.plainText));
        });
        setProp(_el$15, "onKeyDown", (event) => {
          if (event.name === "escape") {
            event.preventDefault();
            void cancel();
          }
        });
        effect((_p$) => {
          var _v$6 = Math.max(1, Math.min(3, size().height - 6)), _v$7 = compact() ? 0 : 1, _v$8 = formInput(state(), current()), _v$9 = formPlaceholder(answerField()), _v$0 = props.theme.muted, _v$1 = props.theme.formfieldText, _v$10 = props.theme.formfieldFocusedText, _v$11 = props.theme.surface, _v$12 = props.theme.formfieldFocusedBg, _v$13 = props.theme.formfieldFocusedText;
          _v$6 !== _p$.e && (_p$.e = setProp(_el$15, "maxHeight", _v$6, _p$.e));
          _v$7 !== _p$.t && (_p$.t = setProp(_el$15, "marginTop", _v$7, _p$.t));
          _v$8 !== _p$.a && (_p$.a = setProp(_el$15, "initialValue", _v$8, _p$.a));
          _v$9 !== _p$.o && (_p$.o = setProp(_el$15, "placeholder", _v$9, _p$.o));
          _v$0 !== _p$.i && (_p$.i = setProp(_el$15, "placeholderColor", _v$0, _p$.i));
          _v$1 !== _p$.n && (_p$.n = setProp(_el$15, "textColor", _v$1, _p$.n));
          _v$10 !== _p$.s && (_p$.s = setProp(_el$15, "focusedTextColor", _v$10, _p$.s));
          _v$11 !== _p$.h && (_p$.h = setProp(_el$15, "backgroundColor", _v$11, _p$.h));
          _v$12 !== _p$.r && (_p$.r = setProp(_el$15, "focusedBackgroundColor", _v$12, _p$.r));
          _v$13 !== _p$.d && (_p$.d = setProp(_el$15, "cursorColor", _v$13, _p$.d));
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
          d: void 0
        });
        return _el$15;
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return memo2(() => !!state().error)() && compact();
      },
      get children() {
        var _el$16 = createElement("text");
        setProp(_el$16, "height", 1);
        setProp(_el$16, "wrapMode", "none");
        setProp(_el$16, "truncate", true);
        setProp(_el$16, "flexShrink", 0);
        insert(_el$16, () => state().error);
        effect((_$p) => setProp(_el$16, "fg", props.theme.error, _$p));
        return _el$16;
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return memo2(() => !!!compact())() && editing();
      },
      get children() {
        var _el$17 = createElement("box");
        setProp(_el$17, "flexGrow", 1);
        setProp(_el$17, "minHeight", 0);
        return _el$17;
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return compact();
      },
      get fallback() {
        return (() => {
          var _el$43 = createElement("box"), _el$44 = createElement("text");
          insertNode(_el$43, _el$44);
          setProp(_el$43, "flexDirection", "row");
          setProp(_el$43, "justifyContent", "space-between");
          setProp(_el$43, "gap", 1);
          setProp(_el$43, "flexShrink", 0);
          setProp(_el$44, "wrapMode", "word");
          setProp(_el$44, "flexShrink", 1);
          setProp(_el$44, "minWidth", 0);
          insert(_el$44, (() => {
            var _c$7 = memo2(() => !!state().submitting);
            return () => _c$7() ? "submitting…" : memo2(() => !!unsupported())() ? "esc dismiss" : memo2(() => !!confirm())() ? "enter submit   esc dismiss" : memo2(() => !!editing())() ? "enter save   esc dismiss" : memo2(() => !!externalField())() ? `enter ${action()}   esc dismiss` : props.mono ? "up/down select   enter choose   tab next   esc dismiss" : "↑↓ select   enter choose   tab next   esc dismiss";
          })());
          insert(_el$43, createComponent2(Show, {
            get when() {
              return state().error;
            },
            get children() {
              var _el$45 = createElement("text");
              setProp(_el$45, "wrapMode", "none");
              setProp(_el$45, "truncate", true);
              setProp(_el$45, "flexShrink", 1);
              insert(_el$45, () => state().error);
              effect((_$p) => setProp(_el$45, "fg", props.theme.error, _$p));
              return _el$45;
            }
          }), null);
          effect((_$p) => setProp(_el$44, "fg", state().submitting ? props.theme.running : props.theme.muted, _$p));
          return _el$43;
        })();
      },
      get children() {
        var _el$18 = createElement("box");
        setProp(_el$18, "flexDirection", "row");
        setProp(_el$18, "flexWrap", "wrap");
        setProp(_el$18, "columnGap", 1);
        setProp(_el$18, "flexShrink", 0);
        insert(_el$18, createComponent2(Show, {
          get when() {
            return !unsupported();
          },
          get children() {
            var _el$19 = createElement("text");
            setProp(_el$19, "height", 1);
            setProp(_el$19, "wrapMode", "none");
            setProp(_el$19, "flexShrink", 0);
            insert(_el$19, (() => {
              var _c$3 = memo2(() => !!state().submitting);
              return () => _c$3() ? "submitting…" : `enter ${action()}`;
            })());
            effect((_$p) => setProp(_el$19, "fg", state().submitting ? props.theme.running : props.theme.muted, _$p));
            return _el$19;
          }
        }), null);
        insert(_el$18, createComponent2(Show, {
          get when() {
            return !state().submitting;
          },
          get children() {
            var _el$20 = createElement("text");
            insertNode(_el$20, createTextNode(`esc dismiss`));
            setProp(_el$20, "height", 1);
            setProp(_el$20, "wrapMode", "none");
            setProp(_el$20, "flexShrink", 0);
            effect((_$p) => setProp(_el$20, "fg", props.theme.muted, _$p));
            return _el$20;
          }
        }), null);
        insert(_el$18, createComponent2(Show, {
          get when() {
            return memo2(() => !!!state().submitting)() && size().height >= 10;
          },
          get children() {
            var _el$22 = createElement("text"), _el$23 = createTextNode(`pgup/pgdn scroll`);
            insertNode(_el$22, _el$23);
            setProp(_el$22, "wrapMode", "word");
            setProp(_el$22, "maxWidth", "100%");
            setProp(_el$22, "flexShrink", 0);
            insert(_el$22, () => size().width >= 56 && rows().length > 0 && !state().editing ? "up/down select  tab next  " : "", _el$23);
            effect((_$p) => setProp(_el$22, "fg", props.theme.muted, _$p));
            return _el$22;
          }
        }), null);
        return _el$18;
      }
    }), null);
    effect((_p$) => {
      var _v$14 = props.theme.surface, _v$15 = compact() ? 0 : 2, _v$16 = compact() ? 0 : 3, _v$17 = compact() ? 0 : 1, _v$18 = compact() ? 0 : 1, _v$19 = compact() ? 0 : 1, _v$20 = unsupported() ? props.theme.warning : props.theme.question, _v$21 = props.theme.text, _v$22 = !compact() && editing() ? Math.min(contentHeight(), Math.max(1, size().height - 9)) : void 0, _v$23 = !compact() && editing() ? 0 : 1, _v$24 = {
        paddingRight: props.mono ? 0 : 1,
        onSizeChange() {
          setViewportHeight(this.height);
        }
      }, _v$25 = {
        visible: !props.mono && contentHeight() > viewportHeight(),
        trackOptions: {
          backgroundColor: props.theme.surface,
          foregroundColor: props.theme.line
        }
      }, _v$26 = compact() ? 0 : 1;
      _v$14 !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$14, _p$.e));
      _v$15 !== _p$.t && (_p$.t = setProp(_el$, "paddingLeft", _v$15, _p$.t));
      _v$16 !== _p$.a && (_p$.a = setProp(_el$, "paddingRight", _v$16, _p$.a));
      _v$17 !== _p$.o && (_p$.o = setProp(_el$, "paddingTop", _v$17, _p$.o));
      _v$18 !== _p$.i && (_p$.i = setProp(_el$, "paddingBottom", _v$18, _p$.i));
      _v$19 !== _p$.n && (_p$.n = setProp(_el$2, "marginBottom", _v$19, _p$.n));
      _v$20 !== _p$.s && (_p$.s = setProp(_el$3, "fg", _v$20, _p$.s));
      _v$21 !== _p$.h && (_p$.h = setProp(_el$4, "fg", _v$21, _p$.h));
      _v$22 !== _p$.r && (_p$.r = setProp(_el$6, "height", _v$22, _p$.r));
      _v$23 !== _p$.d && (_p$.d = setProp(_el$6, "flexGrow", _v$23, _p$.d));
      _v$24 !== _p$.l && (_p$.l = setProp(_el$6, "viewportOptions", _v$24, _p$.l));
      _v$25 !== _p$.u && (_p$.u = setProp(_el$6, "verticalScrollbarOptions", _v$25, _p$.u));
      _v$26 !== _p$.c && (_p$.c = setProp(_el$7, "gap", _v$26, _p$.c));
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
      l: void 0,
      u: void 0,
      c: void 0
    });
    return _el$;
  })();
}

export { RunFormBody };
