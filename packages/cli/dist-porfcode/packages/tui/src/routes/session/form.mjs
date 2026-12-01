import { useRenderer, useTerminalDimensions, usePaste, createElement, createTextNode, insertNode, setProp, insert, createComponent as createComponent2, effect, memo as memo2, use } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createStore, unwrap } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { createSignal, createMemo, createEffect, onCleanup, onMount, Show, For } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { openUrl } from '../../../../util/src/open.mjs';
import { useTheme } from '../../context/theme.mjs';
import { useData } from '../../context/data.mjs';
import { useClipboard } from '../../context/clipboard.mjs';
import { SplitBorder } from '../../ui/border.mjs';
import { useDialog } from '../../ui/dialog.mjs';
import { useToast } from '../../ui/toast.mjs';
import { Keymap } from '../../context/keymap.mjs';
import { useInteractivity } from '../../context/interactivity.mjs';
import { useCursorStyle } from '../../config/index.mjs';
import { errorMessage } from '../../util/error.mjs';
import { isFormAnswerField, formInitialValues, formSelected, formSetMultiselectCustom, formLabel, formDisplayValue, formValidateValue, formToggleMultiselect, formRows, formTextual, formCustom } from '../../util/form.mjs';
import { TextAttributes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { stripAnsiSequences2, decodePasteBytes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const FORM_MODE = "form";
function truncate(label, max) {
  return label.length > max ? label.slice(0, max - 1).trimEnd() + "…" : label;
}
const drafts = /* @__PURE__ */ new Map();
function FormPrompt(props) {
  const data = useData();
  const theme = useTheme();
  const renderer = useRenderer();
  const dimensions = useTerminalDimensions();
  const dialog = useDialog();
  const keymap = Keymap.use();
  const enabled = useInteractivity();
  const active = () => enabled() && dialog.stack.length === 0 && keymap.mode.current() === FORM_MODE;
  const cursorStyle = useCursorStyle();
  const clipboard = useClipboard();
  const toast = useToast();
  const configuredFields = props.form.fields.filter(isFormAnswerField);
  const initial = formInitialValues(props.form.fields);
  const draft = drafts.get(props.form.id);
  drafts.delete(props.form.id);
  const [tabHover, setTabHover] = createSignal(null);
  const [reviewContentHeight, setReviewContentHeight] = createSignal(0);
  const [store, setStore] = createStore(draft ?? {
    tab: 0,
    answers: initial.answers,
    custom: initial.custom,
    externalReady: {},
    selected: formSelected(configuredFields[0], configuredFields[0]?.default),
    editing: false,
    error: ""
  });
  let textarea;
  const [inputTarget, setInputTarget] = createSignal();
  let review;
  const message = createMemo(() => {
    const value = props.form.metadata?.["message"];
    return typeof value === "string" ? value : void 0;
  });
  const fields = createMemo(() => {
    const answers = {};
    return props.form.fields.filter((field2) => {
      if (field2.type === "external") return true;
      const active2 = (field2.when ?? []).every((when) => {
        const value = answers[when.key];
        if (value === void 0) return false;
        const hit = Array.isArray(value) ? value.some((item) => item === when.value) : value === when.value;
        return when.op === "eq" ? hit : !hit;
      });
      if (active2) answers[field2.key] = store.answers[field2.key];
      return active2;
    });
  });
  const single = createMemo(() => {
    const list = fields();
    if (list.length !== 1) return false;
    const field2 = list[0];
    if (field2.type === "external") return false;
    return field2.type === "boolean" || field2.type === "string" && field2.options !== void 0;
  });
  const tabs = createMemo(() => single() ? 1 : fields().length + 1);
  const tabbed = createMemo(() => {
    const width = fields().reduce((sum, item) => sum + truncate(formLabel(item), 24).length + 3, "Submit".length + 3);
    return width <= dimensions().width - 8;
  });
  const completed = (item) => {
    const value = store.answers[item.key];
    if (value === void 0) return false;
    if (item.type === "external") return value === true;
    return formValidateValue(item, value) === void 0;
  };
  const answered = createMemo(() => fields().filter(completed).length);
  const field = createMemo(() => fields()[store.tab]);
  const answerField = createMemo(() => {
    const current = field();
    return current && isFormAnswerField(current) ? current : void 0;
  });
  const externalField = createMemo(() => {
    const current = field();
    return current?.type === "external" ? current : void 0;
  });
  const confirm = createMemo(() => !single() && store.tab >= fields().length);
  const reviewMaxHeight = createMemo(() => Math.max(3, dimensions().height - 14));
  const configuredRows = createMemo(() => {
    const current = answerField();
    return current ? formRows(current) : [];
  });
  const rows = createMemo(() => {
    const current = answerField();
    if (!current) return [];
    const configured = configuredRows();
    const value = store.answers[current.key];
    if (current.type !== "multiselect" || !Array.isArray(value)) return configured;
    const known = new Set(configured.map((row) => row.value));
    return [...configured, ...value.filter((item) => !known.has(item) && item !== store.custom[current.key]).map((item) => ({
      value: item,
      label: item,
      description: void 0
    }))];
  });
  const textual = createMemo(() => {
    if (confirm()) return false;
    return formTextual(answerField());
  });
  const custom = createMemo(() => {
    return formCustom(answerField());
  });
  const multi = createMemo(() => answerField()?.type === "multiselect");
  const placeholder = createMemo(() => {
    const current = answerField();
    if (current?.type === "string") {
      if (current.placeholder) return current.placeholder;
      if (current.format === "email") return "name@example.com";
      if (current.format === "uri") return "https://example.com";
      if (current.format === "date") return "YYYY-MM-DD";
      if (current.format === "date-time") return "YYYY-MM-DDTHH:MM:SSZ";
    }
    if (current?.type === "number" || current?.type === "integer") {
      const minimum = typeof current.minimum === "number" ? current.minimum : void 0;
      const maximum = typeof current.maximum === "number" ? current.maximum : void 0;
      if (minimum !== void 0 && maximum !== void 0) return `${minimum}-${maximum}`;
      if (minimum !== void 0) return `at least ${minimum}`;
      if (maximum !== void 0) return `at most ${maximum}`;
    }
    return "Type your answer";
  });
  const other = createMemo(() => custom() && store.selected === rows().length);
  const input = createMemo(() => store.custom[answerField()?.key ?? ""] ?? "");
  const customPicked = createMemo(() => {
    const value = input();
    if (!value) return false;
    const answer2 = store.answers[answerField()?.key ?? ""];
    if (Array.isArray(answer2)) return answer2.includes(value);
    return answer2 === value;
  });
  const customChecked = createMemo(() => customPicked() || multi() && other() && store.editing);
  const actionLabel = createMemo(() => {
    if (confirm()) return "submit";
    const external = externalField();
    if (external) {
      if (store.answers[external.key] === true) return "continue";
      return store.externalReady[external.key] ? "I finished" : "open link";
    }
    if (multi()) {
      if (other() && store.editing) return "done";
      if (other() && !input()) return "edit";
      return "toggle";
    }
    if (single()) return "submit";
    return "confirm";
  });
  onCleanup(() => {
    const pending = data.session.form.list(props.form.sessionID, props.form.location)?.some((item) => item.id === props.form.id);
    if (!pending) return;
    const current = answerField();
    const snapshot = unwrap(store);
    drafts.set(props.form.id, {
      ...snapshot,
      custom: current && textarea && !textarea.isDestroyed ? {
        ...snapshot.custom,
        [current.key]: textarea.plainText
      } : snapshot.custom
    });
  });
  createEffect(() => {
    const target = inputTarget();
    if (!target || target.isDestroyed) return;
    if (!active()) {
      target.blur();
      target.focusable = false;
      return;
    }
    target.focusable = true;
    target.focus();
  });
  onCleanup(keymap.intercept("key", ({
    event,
    consume
  }) => {
    if (!active()) return;
    if (textual() || !other() || store.editing && renderer.currentFocusedEditor === textarea) return;
    if (event.ctrl || event.meta || event.option || event.super || event.hyper) return;
    if (!store.editing && event.sequence === " " || !/^[^\p{C}\p{Zl}\p{Zp}]$/u.test(event.sequence)) return;
    const current = answerField();
    if (!current) return;
    updateCustom(current, input() + event.sequence);
    if (!store.editing) setStore("editing", true);
    consume();
  }));
  function answer(key, value) {
    const field2 = fields().find((item) => item.key === key);
    setStore("answers", key, Array.isArray(value) && value.length === 0 && field2?.type === "multiselect" && !field2.required ? void 0 : value);
    setStore("error", "");
  }
  function reply(answer2) {
    void data.session.form.reply({
      sessionID: props.form.sessionID,
      formID: props.form.id,
      answer: answer2
    }, props.form.location).catch(showError);
  }
  function replySingle(field2, value) {
    reply({
      [field2.key]: value
    });
  }
  function pick(value, customValue) {
    const current = answerField();
    if (!current) return;
    const invalid = formValidateValue(current, value);
    if (invalid) {
      setStore("error", invalid);
      return;
    }
    answer(current.key, value);
    if (single()) {
      replySingle(current, value);
      return;
    }
    selectTab(store.tab + 1);
  }
  function toggle(value) {
    const current = answerField();
    if (!current) return;
    answer(current.key, formToggleMultiselect(store.answers[current.key], value));
  }
  function updateCustom(current, value) {
    const previous = store.custom[current.key];
    if (previous === value) return;
    setStore("custom", current.key, value);
    answer(current.key, current.type === "multiselect" ? formSetMultiselectCustom(store.answers[current.key], previous, value) : value || void 0);
  }
  function selectTab(index) {
    const next = fields()[index];
    setStore("tab", index);
    setStore("selected", next && isFormAnswerField(next) ? formSelected(next, store.answers[next.key]) : 0);
    setStore("editing", false);
    setStore("error", "");
  }
  function selectOption() {
    if (other()) {
      if (!multi()) {
        setStore("editing", true);
        return;
      }
      const value = input();
      if (value && customPicked()) {
        toggle(value);
        return;
      }
      setStore("editing", true);
      return;
    }
    const row = rows()[store.selected];
    if (!row) return;
    if (multi()) {
      toggle(String(row.value));
      return;
    }
    pick(row.value);
  }
  function pasteCustom(value) {
    const current = answerField();
    if (!current || textual() || !custom() || confirm()) return false;
    setStore("selected", rows().length);
    updateCustom(current, input() + value);
    setStore("editing", true);
    return true;
  }
  usePaste((event) => {
    if (!active()) return;
    const value = stripAnsiSequences2(decodePasteBytes2(event.bytes)).replace(/\r\n?/g, "\n");
    if (store.editing && renderer.currentFocusedEditor === textarea) {
      textarea.insertText(value);
      event.preventDefault();
      return;
    }
    if (!pasteCustom(value)) return;
    event.preventDefault();
  });
  function pasteClipboard() {
    return clipboard.read().then((content) => {
      if (!active() || content?.mime !== "text/plain") return;
      const value = stripAnsiSequences2(content.data).replace(/\r\n?/g, "\n");
      if (store.editing || textual()) {
        textarea?.insertText(value);
        return;
      }
      pasteCustom(value);
    }).catch(toast.error);
  }
  function commitInput(text) {
    const current = answerField();
    if (!current) return false;
    const isTextual = textual();
    const isMulti = multi();
    if (!text) {
      const value = !isTextual && isMulti ? formSetMultiselectCustom(store.answers[current.key], store.custom[current.key], "") : void 0;
      if (isTextual || !isMulti) {
        const invalid = formValidateValue(current, value);
        if (invalid) {
          setStore("error", invalid);
          return false;
        }
      }
      answer(current.key, value);
      setStore("custom", current.key, "");
      setStore("editing", false);
      return true;
    }
    if (isTextual && (current.type === "number" || current.type === "integer")) {
      const value = Number(text);
      const invalid = formValidateValue(current, value);
      if (invalid) {
        setStore("error", invalid);
        return false;
      }
      answer(current.key, value);
    }
    if (isTextual && current.type === "string") {
      const invalid = formValidateValue(current, text);
      if (invalid) {
        setStore("error", invalid);
        return false;
      }
      answer(current.key, text);
    }
    if (!isTextual && isMulti) {
      answer(current.key, formSetMultiselectCustom(store.answers[current.key], store.custom[current.key], text));
    }
    if (!isTextual && !isMulti) {
      const invalid = formValidateValue(current, text);
      if (invalid) {
        setStore("error", invalid);
        return false;
      }
      answer(current.key, text);
    }
    const configured = current.type === "string" && current.options?.some((option) => option.value === text);
    setStore("custom", current.key, configured ? "" : text);
    setStore("editing", false);
    return true;
  }
  function submitInput(text, direction = 1) {
    if (!commitInput(text)) {
      if (direction === -1) selectTab((store.tab + direction + tabs()) % tabs());
      return;
    }
    if (!single()) selectTab((store.tab + direction + tabs()) % tabs());
  }
  function selectTabFromMouse(target) {
    const targetIndex = () => {
      const index = target ? fields().findIndex((field2) => field2 === target) : fields().length;
      return index === -1 ? fields().length : index;
    };
    const move = () => selectTab(targetIndex());
    if (!textual() && !store.editing) {
      move();
      return;
    }
    if (!commitInput(textarea?.plainText?.trim() ?? "")) {
      if (targetIndex() < store.tab) move();
      return;
    }
    move();
  }
  function cancel() {
    void data.session.form.cancel({
      sessionID: props.form.sessionID,
      formID: props.form.id
    }, props.form.location).catch(showError);
  }
  function showError(error) {
    setStore("error", errorMessage(error));
  }
  function openExternal() {
    const current = externalField();
    if (!current) return;
    setStore("error", "");
    void openUrl(current.url).then(() => setStore("externalReady", {
      ...store.externalReady,
      [current.key]: true
    })).catch(() => setStore("error", "Could not open the browser. Copy the URL and continue manually."));
  }
  function copyExternal() {
    const current = externalField();
    if (!current) return;
    void clipboard.write(current.url).then(() => {
      setStore("externalReady", {
        ...store.externalReady,
        [current.key]: true
      });
      toast.show({
        message: "Copied URL to clipboard",
        variant: "info"
      });
    }).catch(toast.error);
  }
  function acknowledgeExternal() {
    const current = externalField();
    if (!current) return;
    if (store.answers[current.key] === true) {
      selectTab(store.tab + 1);
      return;
    }
    if (!store.externalReady[current.key]) {
      openExternal();
      return;
    }
    answer(current.key, true);
    selectTab(store.tab + 1);
  }
  function submit() {
    const unacknowledged = fields().find((field2) => field2.type === "external" && store.answers[field2.key] !== true);
    if (unacknowledged) {
      setStore("error", `External action must be acknowledged: ${formLabel(unacknowledged)}`);
      return;
    }
    const invalid = fields().filter(isFormAnswerField).find((field2) => formValidateValue(field2, store.answers[field2.key]));
    if (invalid) {
      setStore("error", formValidateValue(invalid, store.answers[invalid.key]) ?? "Invalid answer");
      return;
    }
    reply(Object.fromEntries(fields().flatMap((field2) => {
      const value = store.answers[field2.key];
      return value === void 0 ? [] : [[field2.key, value]];
    })));
  }
  onMount(() => onCleanup(keymap.mode.push(FORM_MODE, () => dialog.stack.length === 0)));
  Keymap.createLayer(() => ({
    mode: FORM_MODE,
    enabled: !confirm() && answerField() !== void 0,
    commands: [{
      id: "prompt.paste",
      title: "Paste from clipboard",
      group: "Form",
      run: (_input, event) => {
        event?.preventDefault();
        event?.stopPropagation();
        return pasteClipboard();
      }
    }]
  }));
  Keymap.createLayer(() => ({
    mode: FORM_MODE,
    priority: 1,
    enabled: (store.editing || textual()) && !confirm(),
    commands: [{
      id: "prompt.clear",
      title: "Clear answer edit",
      group: "Form",
      run() {
        const text = textarea?.plainText ?? "";
        if (!text) {
          if (textual()) {
            cancel();
            return;
          }
          setStore("editing", false);
          return;
        }
        textarea?.setText("");
      }
    }, {
      bind: "escape",
      title: textual() ? "Dismiss form" : "Close answer edit",
      group: "Form",
      run: () => {
        if (textual()) {
          cancel();
          return;
        }
        setStore("editing", false);
      }
    }, {
      bind: "tab",
      title: "Next field",
      group: "Form",
      run: () => {
        const text = textarea?.plainText?.trim() ?? "";
        submitInput(text);
      }
    }, {
      bind: "shift+tab",
      title: "Previous field",
      group: "Form",
      run: () => {
        const text = textarea?.plainText?.trim() ?? "";
        submitInput(text, -1);
      }
    }, {
      bind: "up",
      title: "Leave answer edit",
      group: "Form",
      run: () => {
        if (textual() || !textarea || textarea.isDestroyed || store.selected === 0) return false;
        if (textarea.scrollY + textarea.visualCursor.visualRow > 0) return false;
        setStore("editing", false);
        setStore("selected", store.selected - 1);
      }
    }, {
      bind: "return",
      title: "Submit answer edit",
      group: "Form",
      run: () => {
        const text = textarea?.plainText?.trim() ?? "";
        const current = answerField();
        if (!current) return;
        if (textual()) {
          submitInput(text);
          return;
        }
        const wasMulti = multi();
        if (!commitInput(text) || wasMulti || !text) return;
        if (single()) {
          replySingle(current, text);
          return;
        }
        selectTab(store.tab + 1);
      }
    }]
  }));
  Keymap.createLayer(() => {
    const total = rows().length + (custom() ? 1 : 0);
    const max = Math.min(total, 9);
    const external = externalField();
    return {
      mode: FORM_MODE,
      enabled: !store.editing && !textual(),
      commands: [{
        id: "app.exit",
        title: "Dismiss form",
        group: "Form",
        run: cancel
      }, {
        bind: "left",
        title: "Previous field",
        group: "Form",
        run: () => selectTab((store.tab - 1 + tabs()) % tabs())
      }, {
        bind: "h",
        title: "Previous field",
        group: "Form",
        run: () => selectTab((store.tab - 1 + tabs()) % tabs())
      }, {
        bind: "right",
        title: "Next field",
        group: "Form",
        run: () => selectTab((store.tab + 1) % tabs())
      }, {
        bind: "l",
        title: "Next field",
        group: "Form",
        run: () => selectTab((store.tab + 1) % tabs())
      }, {
        bind: "tab",
        title: "Next field",
        group: "Form",
        run: () => selectTab((store.tab + 1) % tabs())
      }, {
        bind: "shift+tab",
        title: "Previous field",
        group: "Form",
        run: () => selectTab((store.tab - 1 + tabs()) % tabs())
      }, ...external ? [{
        bind: "return",
        title: store.answers[external.key] === true ? "Continue" : store.externalReady[external.key] ? "Confirm completion" : "Open link",
        group: "Form",
        run: acknowledgeExternal
      }, {
        bind: "c",
        title: "Copy link",
        group: "Form",
        run: copyExternal
      }, {
        bind: "escape",
        title: "Dismiss form",
        group: "Form",
        run: cancel
      }] : confirm() ? [{
        bind: "return",
        title: "Submit form",
        group: "Form",
        run: submit
      }, {
        bind: "escape",
        title: "Dismiss form",
        group: "Form",
        run: cancel
      }, {
        bind: "up",
        title: "Scroll review",
        group: "Form",
        run: () => review?.scrollBy(-1)
      }, {
        bind: "k",
        title: "Scroll review",
        group: "Form",
        run: () => review?.scrollBy(-1)
      }, {
        bind: "down",
        title: "Scroll review",
        group: "Form",
        run: () => review?.scrollBy(1)
      }, {
        bind: "j",
        title: "Scroll review",
        group: "Form",
        run: () => review?.scrollBy(1)
      }] : [...Array.from({
        length: max
      }, (_, index) => ({
        bind: String(index + 1),
        title: `Select answer ${index + 1}`,
        group: "Form",
        run: () => {
          setStore("selected", index);
          selectOption();
        }
      })), {
        bind: "up",
        title: "Previous answer",
        group: "Form",
        run: () => setStore("selected", (store.selected - 1 + total) % total)
      }, {
        bind: "k",
        title: "Previous answer",
        group: "Form",
        run: () => setStore("selected", (store.selected - 1 + total) % total)
      }, {
        bind: "down",
        title: "Next answer",
        group: "Form",
        run: () => setStore("selected", (store.selected + 1) % total)
      }, {
        bind: "j",
        title: "Next answer",
        group: "Form",
        run: () => setStore("selected", (store.selected + 1) % total)
      }, {
        bind: "return",
        title: "Select answer",
        group: "Form",
        run: () => selectOption()
      }, ...multi() ? [{
        bind: "space",
        title: "Toggle answer",
        group: "Form",
        run: () => selectOption()
      }] : [], {
        bind: "escape",
        title: "Dismiss form",
        group: "Form",
        run: cancel
      }]]
    };
  });
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("text"), _el$32 = createElement("box"), _el$33 = createElement("box"), _el$49 = createElement("text"), _el$50 = createTextNode(`enter `), _el$51 = createElement("span"), _el$56 = createElement("text"), _el$57 = createTextNode(`esc `), _el$58 = createElement("span");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$32);
    setProp(_el$, "border", ["left"]);
    insertNode(_el$2, _el$3);
    setProp(_el$2, "gap", 1);
    setProp(_el$2, "paddingLeft", 1);
    setProp(_el$2, "paddingRight", 3);
    setProp(_el$2, "paddingTop", 1);
    setProp(_el$2, "paddingBottom", 1);
    insertNode(_el$3, _el$4);
    setProp(_el$3, "paddingLeft", 1);
    insert(_el$4, () => props.form.title);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return message();
      },
      get children() {
        var _el$5 = createElement("box"), _el$6 = createElement("text");
        insertNode(_el$5, _el$6);
        setProp(_el$5, "paddingLeft", 1);
        insert(_el$6, message);
        effect((_$p) => setProp(_el$6, "fg", theme.text.base, _$p));
        return _el$5;
      }
    }), null);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return memo2(() => !!!single())() && !tabbed();
      },
      get children() {
        var _el$7 = createElement("box"), _el$8 = createElement("text");
        insertNode(_el$7, _el$8);
        setProp(_el$7, "flexDirection", "row");
        setProp(_el$7, "gap", 3);
        setProp(_el$7, "paddingLeft", 1);
        insert(_el$8, (() => {
          var _c$ = memo2(() => !!confirm());
          return () => _c$() ? "Review" : `Field ${Math.min(store.tab, fields().length - 1) + 1} of ${fields().length}`;
        })());
        insert(_el$7, createComponent2(Show, {
          get when() {
            return fields().length > 0;
          },
          get children() {
            var _el$9 = createElement("text"), _el$0 = createTextNode(`· `), _el$1 = createTextNode(`/`), _el$10 = createTextNode(` completed`);
            insertNode(_el$9, _el$0);
            insertNode(_el$9, _el$1);
            insertNode(_el$9, _el$10);
            insert(_el$9, answered, _el$1);
            insert(_el$9, () => fields().length, _el$10);
            effect((_$p) => setProp(_el$9, "fg", theme.text.muted, _$p));
            return _el$9;
          }
        }), null);
        effect((_$p) => setProp(_el$8, "fg", theme.text.muted, _$p));
        return _el$7;
      }
    }), null);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return memo2(() => !!!single())() && tabbed();
      },
      get children() {
        var _el$11 = createElement("box"), _el$12 = createElement("box"), _el$13 = createElement("text");
        insertNode(_el$11, _el$12);
        setProp(_el$11, "flexDirection", "row");
        setProp(_el$11, "paddingLeft", 1);
        insert(_el$11, createComponent2(For, {
          get each() {
            return fields();
          },
          children: (item, index) => {
            const isTab = () => index() === store.tab;
            const color = () => isTab() ? theme.text.base : tabHover() === index() ? theme.text.formfield.focused : theme.text.muted;
            return (() => {
              var _el$60 = createElement("box"), _el$61 = createElement("text");
              insertNode(_el$60, _el$61);
              setProp(_el$60, "paddingRight", 2);
              setProp(_el$60, "onMouseOver", () => setTabHover(index()));
              setProp(_el$60, "onMouseOut", () => setTabHover(null));
              setProp(_el$60, "onMouseUp", () => {
                if (renderer.getSelection()?.getSelectedText()) return;
                selectTabFromMouse(item);
              });
              insert(_el$61, () => truncate(formLabel(item), 24));
              effect((_p$) => {
                var _v$34 = theme.background.raised.base, _v$35 = color(), _v$36 = isTab() ? TextAttributes2.BOLD : void 0;
                _v$34 !== _p$.e && (_p$.e = setProp(_el$60, "backgroundColor", _v$34, _p$.e));
                _v$35 !== _p$.t && (_p$.t = setProp(_el$61, "fg", _v$35, _p$.t));
                _v$36 !== _p$.a && (_p$.a = setProp(_el$61, "attributes", _v$36, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$60;
            })();
          }
        }), _el$12);
        insertNode(_el$12, _el$13);
        setProp(_el$12, "onMouseOver", () => setTabHover("confirm"));
        setProp(_el$12, "onMouseOut", () => setTabHover(null));
        setProp(_el$12, "onMouseUp", () => {
          if (renderer.getSelection()?.getSelectedText()) return;
          selectTabFromMouse();
        });
        insertNode(_el$13, createTextNode(`Submit`));
        effect((_p$) => {
          var _v$ = theme.background.raised.base, _v$2 = confirm() ? theme.text.base : tabHover() === "confirm" ? theme.text.formfield.focused : theme.text.muted, _v$3 = confirm() ? TextAttributes2.BOLD : void 0;
          _v$ !== _p$.e && (_p$.e = setProp(_el$12, "backgroundColor", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$13, "fg", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = setProp(_el$13, "attributes", _v$3, _p$.a));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0
        });
        return _el$11;
      }
    }), null);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return memo2(() => !!!confirm())() && externalField();
      },
      children: (external) => (() => {
        var _el$62 = createElement("box"), _el$65 = createElement("text"), _el$66 = createElement("text");
        insertNode(_el$62, _el$65);
        insertNode(_el$62, _el$66);
        setProp(_el$62, "paddingLeft", 1);
        setProp(_el$62, "gap", 1);
        insert(_el$62, createComponent2(Show, {
          get when() {
            return external().title;
          },
          get children() {
            var _el$63 = createElement("text");
            insert(_el$63, () => external().title);
            effect((_$p) => setProp(_el$63, "fg", theme.text.base, _$p));
            return _el$63;
          }
        }), _el$65);
        insert(_el$62, createComponent2(Show, {
          get when() {
            return external().description;
          },
          get children() {
            var _el$64 = createElement("text");
            insert(_el$64, () => external().description);
            effect((_$p) => setProp(_el$64, "fg", theme.text.muted, _$p));
            return _el$64;
          }
        }), _el$65);
        setProp(_el$65, "onMouseUp", () => {
          if (renderer.getSelection()?.getSelectedText()) return;
          openExternal();
        });
        insert(_el$65, () => external().url);
        insert(_el$66, (() => {
          var _c$2 = memo2(() => store.answers[external().key] === true);
          return () => _c$2() ? "✓ Acknowledged" : store.externalReady[external().key] ? "Complete the external action, then press enter to confirm." : "Open or copy the URL, complete the external action, then confirm.";
        })());
        effect((_p$) => {
          var _v$37 = theme.text.action.primary.base, _v$38 = store.answers[external().key] === true ? theme.text.feedback.success.base : theme.text.muted;
          _v$37 !== _p$.e && (_p$.e = setProp(_el$65, "fg", _v$37, _p$.e));
          _v$38 !== _p$.t && (_p$.t = setProp(_el$66, "fg", _v$38, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$62;
      })()
    }), null);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return memo2(() => !!!confirm())() && answerField();
      },
      get children() {
        var _el$15 = createElement("box"), _el$16 = createElement("box"), _el$17 = createElement("text");
        insertNode(_el$15, _el$16);
        setProp(_el$15, "paddingLeft", 1);
        setProp(_el$15, "gap", 1);
        insertNode(_el$16, _el$17);
        insert(_el$17, () => answerField().description ?? formLabel(answerField()));
        insert(_el$15, createComponent2(Show, {
          get when() {
            return memo2(() => !!textual())() ? answerField().key : void 0;
          },
          keyed: true,
          get children() {
            var _el$18 = createElement("box"), _el$19 = createElement("textarea");
            insertNode(_el$18, _el$19);
            setProp(_el$18, "paddingLeft", 1);
            use((val) => {
              textarea = val;
              val.traits = {
                status: "ANSWER"
              };
              queueMicrotask(() => {
                if (val.isDestroyed) return;
                val.gotoLineEnd();
                setInputTarget(val);
              });
            }, _el$19);
            setProp(_el$19, "minHeight", 1);
            setProp(_el$19, "maxHeight", 6);
            effect((_p$) => {
              var _v$4 = cursorStyle(), _v$5 = input() || formDisplayValue(answerField(), store.answers[answerField().key], "(none)"), _v$6 = placeholder(), _v$7 = theme.text.muted, _v$8 = theme.text.base, _v$9 = theme.text.base, _v$0 = theme.text.base;
              _v$4 !== _p$.e && (_p$.e = setProp(_el$19, "cursorStyle", _v$4, _p$.e));
              _v$5 !== _p$.t && (_p$.t = setProp(_el$19, "initialValue", _v$5, _p$.t));
              _v$6 !== _p$.a && (_p$.a = setProp(_el$19, "placeholder", _v$6, _p$.a));
              _v$7 !== _p$.o && (_p$.o = setProp(_el$19, "placeholderColor", _v$7, _p$.o));
              _v$8 !== _p$.i && (_p$.i = setProp(_el$19, "textColor", _v$8, _p$.i));
              _v$9 !== _p$.n && (_p$.n = setProp(_el$19, "focusedTextColor", _v$9, _p$.n));
              _v$0 !== _p$.s && (_p$.s = setProp(_el$19, "cursorColor", _v$0, _p$.s));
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
            return _el$18;
          }
        }), null);
        insert(_el$15, createComponent2(Show, {
          get when() {
            return !textual();
          },
          get children() {
            var _el$20 = createElement("box");
            insert(_el$20, createComponent2(For, {
              get each() {
                return rows();
              },
              children: (row, i) => {
                const active2 = () => i() === store.selected;
                const picked = () => {
                  const value = store.answers[answerField()?.key ?? ""];
                  if (Array.isArray(value)) return value.includes(String(row.value));
                  return value === row.value;
                };
                return (() => {
                  var _el$67 = createElement("box"), _el$68 = createElement("box"), _el$69 = createElement("box"), _el$70 = createElement("text"), _el$71 = createElement("box"), _el$75 = createElement("text");
                  insertNode(_el$67, _el$68);
                  setProp(_el$67, "onMouseMove", () => setStore("selected", i()));
                  setProp(_el$67, "onMouseDown", () => setStore("selected", i()));
                  setProp(_el$67, "onMouseUp", () => {
                    if (renderer.getSelection()?.getSelectedText()) return;
                    selectOption();
                  });
                  insertNode(_el$68, _el$69);
                  insertNode(_el$68, _el$71);
                  setProp(_el$68, "flexDirection", "row");
                  insertNode(_el$69, _el$70);
                  setProp(_el$69, "paddingRight", 1);
                  insert(_el$70, () => `${i() + 1}.`);
                  insertNode(_el$71, _el$75);
                  setProp(_el$71, "flexDirection", "row");
                  insert(_el$71, createComponent2(Show, {
                    get when() {
                      return multi();
                    },
                    get children() {
                      var _el$72 = createElement("text"), _el$73 = createTextNode(`[`), _el$74 = createTextNode(`]`);
                      insertNode(_el$72, _el$73);
                      insertNode(_el$72, _el$74);
                      setProp(_el$72, "width", 4);
                      setProp(_el$72, "flexShrink", 0);
                      insert(_el$72, () => picked() ? "✓" : " ", _el$74);
                      effect((_$p) => setProp(_el$72, "fg", active2() ? theme.text.formfield.focused : picked() ? theme.text.formfield.selected : theme.text.muted, _$p));
                      return _el$72;
                    }
                  }), _el$75);
                  insert(_el$75, () => row.label);
                  insert(_el$68, createComponent2(Show, {
                    get when() {
                      return !multi();
                    },
                    get children() {
                      var _el$76 = createElement("text");
                      insert(_el$76, () => picked() ? " ✓" : "");
                      effect((_$p) => setProp(_el$76, "fg", theme.text.formfield.selected, _$p));
                      return _el$76;
                    }
                  }), null);
                  insert(_el$67, createComponent2(Show, {
                    get when() {
                      return row.description;
                    },
                    get children() {
                      var _el$77 = createElement("box"), _el$78 = createElement("text");
                      insertNode(_el$77, _el$78);
                      insert(_el$78, () => row.description);
                      effect((_p$) => {
                        var _v$39 = multi() ? 7 : 3, _v$40 = theme.text.muted;
                        _v$39 !== _p$.e && (_p$.e = setProp(_el$77, "paddingLeft", _v$39, _p$.e));
                        _v$40 !== _p$.t && (_p$.t = setProp(_el$78, "fg", _v$40, _p$.t));
                        return _p$;
                      }, {
                        e: void 0,
                        t: void 0
                      });
                      return _el$77;
                    }
                  }), null);
                  effect((_p$) => {
                    var _v$41 = theme.background.raised.base, _v$42 = active2() ? theme.text.formfield.focused : theme.text.muted, _v$43 = theme.background.raised.base, _v$44 = active2() ? theme.text.formfield.focused : theme.text.formfield.base;
                    _v$41 !== _p$.e && (_p$.e = setProp(_el$69, "backgroundColor", _v$41, _p$.e));
                    _v$42 !== _p$.t && (_p$.t = setProp(_el$70, "fg", _v$42, _p$.t));
                    _v$43 !== _p$.a && (_p$.a = setProp(_el$71, "backgroundColor", _v$43, _p$.a));
                    _v$44 !== _p$.o && (_p$.o = setProp(_el$75, "fg", _v$44, _p$.o));
                    return _p$;
                  }, {
                    e: void 0,
                    t: void 0,
                    a: void 0,
                    o: void 0
                  });
                  return _el$67;
                })();
              }
            }), null);
            insert(_el$20, createComponent2(Show, {
              get when() {
                return custom();
              },
              get children() {
                var _el$21 = createElement("box"), _el$22 = createElement("box"), _el$23 = createElement("box"), _el$24 = createElement("text"), _el$25 = createElement("box");
                insertNode(_el$21, _el$22);
                setProp(_el$21, "onMouseMove", () => setStore("selected", rows().length));
                setProp(_el$21, "onMouseDown", () => setStore("selected", rows().length));
                setProp(_el$21, "onMouseUp", () => {
                  if (renderer.getSelection()?.getSelectedText()) return;
                  selectOption();
                });
                insertNode(_el$22, _el$23);
                insertNode(_el$22, _el$25);
                setProp(_el$22, "flexDirection", "row");
                insertNode(_el$23, _el$24);
                setProp(_el$23, "paddingRight", 1);
                insert(_el$24, () => `${rows().length + 1}.`);
                setProp(_el$25, "flexDirection", "row");
                setProp(_el$25, "flexGrow", 1);
                insert(_el$25, createComponent2(Show, {
                  get when() {
                    return multi();
                  },
                  get children() {
                    var _el$26 = createElement("text"), _el$27 = createTextNode(`[`), _el$28 = createTextNode(`]`);
                    insertNode(_el$26, _el$27);
                    insertNode(_el$26, _el$28);
                    setProp(_el$26, "width", 4);
                    setProp(_el$26, "flexShrink", 0);
                    insert(_el$26, () => customChecked() ? "✓" : " ", _el$28);
                    effect((_$p) => setProp(_el$26, "fg", other() ? theme.text.formfield.focused : customChecked() ? theme.text.formfield.selected : theme.text.muted, _$p));
                    return _el$26;
                  }
                }), null);
                insert(_el$25, createComponent2(Show, {
                  get when() {
                    return store.editing;
                  },
                  get fallback() {
                    return [(() => {
                      var _el$79 = createElement("text");
                      insert(_el$79, () => input() || "Type your own answer");
                      effect((_$p) => setProp(_el$79, "fg", other() ? theme.text.formfield.focused : theme.text.formfield.base, _$p));
                      return _el$79;
                    })(), createComponent2(Show, {
                      get when() {
                        return memo2(() => !!!multi())() && customPicked();
                      },
                      get children() {
                        var _el$80 = createElement("text");
                        insertNode(_el$80, createTextNode(`✓`));
                        effect((_$p) => setProp(_el$80, "fg", theme.text.formfield.selected, _$p));
                        return _el$80;
                      }
                    })];
                  },
                  get children() {
                    var _el$29 = createElement("textarea");
                    use((val) => {
                      textarea = val;
                      val.traits = {
                        status: "ANSWER"
                      };
                      queueMicrotask(() => {
                        if (val.isDestroyed) return;
                        val.setText(input());
                        val.gotoLineEnd();
                        setInputTarget(val);
                      });
                    }, _el$29);
                    setProp(_el$29, "flexGrow", 1);
                    setProp(_el$29, "placeholder", "Type your own answer");
                    setProp(_el$29, "minHeight", 1);
                    setProp(_el$29, "maxHeight", 6);
                    setProp(_el$29, "onContentChange", (value) => {
                      const current = answerField();
                      if (!current || !textarea || textarea.isDestroyed) return;
                      updateCustom(current, typeof value === "string" ? value : textarea.plainText);
                    });
                    effect((_p$) => {
                      var _v$1 = cursorStyle(), _v$10 = input(), _v$11 = theme.text.muted, _v$12 = theme.text.formfield.focused, _v$13 = theme.text.formfield.focused, _v$14 = theme.text.formfield.focused;
                      _v$1 !== _p$.e && (_p$.e = setProp(_el$29, "cursorStyle", _v$1, _p$.e));
                      _v$10 !== _p$.t && (_p$.t = setProp(_el$29, "initialValue", _v$10, _p$.t));
                      _v$11 !== _p$.a && (_p$.a = setProp(_el$29, "placeholderColor", _v$11, _p$.a));
                      _v$12 !== _p$.o && (_p$.o = setProp(_el$29, "textColor", _v$12, _p$.o));
                      _v$13 !== _p$.i && (_p$.i = setProp(_el$29, "focusedTextColor", _v$13, _p$.i));
                      _v$14 !== _p$.n && (_p$.n = setProp(_el$29, "cursorColor", _v$14, _p$.n));
                      return _p$;
                    }, {
                      e: void 0,
                      t: void 0,
                      a: void 0,
                      o: void 0,
                      i: void 0,
                      n: void 0
                    });
                    return _el$29;
                  }
                }), null);
                effect((_p$) => {
                  var _v$15 = theme.background.raised.base, _v$16 = other() ? theme.text.formfield.focused : theme.text.muted, _v$17 = theme.background.raised.base;
                  _v$15 !== _p$.e && (_p$.e = setProp(_el$23, "backgroundColor", _v$15, _p$.e));
                  _v$16 !== _p$.t && (_p$.t = setProp(_el$24, "fg", _v$16, _p$.t));
                  _v$17 !== _p$.a && (_p$.a = setProp(_el$25, "backgroundColor", _v$17, _p$.a));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0
                });
                return _el$21;
              }
            }), null);
            return _el$20;
          }
        }), null);
        effect((_$p) => setProp(_el$17, "fg", theme.text.base, _$p));
        return _el$15;
      }
    }), null);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return confirm();
      },
      get children() {
        var _el$30 = createElement("scrollbox"), _el$31 = createElement("box");
        insertNode(_el$30, _el$31);
        use((r) => review = r, _el$30);
        setProp(_el$30, "contentOptions", {
          minHeight: 0
        });
        setProp(_el$30, "scrollbarOptions", {
          visible: false
        });
        setProp(_el$31, "onSizeChange", function() {
          setReviewContentHeight(this.height);
        });
        insert(_el$31, createComponent2(For, {
          get each() {
            return fields();
          },
          children: (item) => {
            if (item.type === "external") {
              const acknowledged = () => store.answers[item.key] === true;
              return (() => {
                var _el$82 = createElement("box"), _el$83 = createElement("text"), _el$84 = createElement("span"), _el$85 = createTextNode(`:`), _el$86 = createTextNode(` `), _el$87 = createElement("span");
                insertNode(_el$82, _el$83);
                setProp(_el$82, "paddingLeft", 1);
                insertNode(_el$83, _el$84);
                insertNode(_el$83, _el$86);
                insertNode(_el$83, _el$87);
                insertNode(_el$84, _el$85);
                insert(_el$84, () => truncate(formLabel(item), 40), _el$85);
                insert(_el$87, () => acknowledged() ? "Acknowledged" : "(acknowledgement required)");
                effect((_p$) => {
                  var _v$45 = {
                    fg: theme.text.muted
                  }, _v$46 = {
                    fg: acknowledged() ? theme.text.feedback.success.base : theme.text.feedback.error.base
                  };
                  _v$45 !== _p$.e && (_p$.e = setProp(_el$84, "style", _v$45, _p$.e));
                  _v$46 !== _p$.t && (_p$.t = setProp(_el$87, "style", _v$46, _p$.t));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0
                });
                return _el$82;
              })();
            }
            const value = () => formDisplayValue(item, store.answers[item.key], "(none)");
            const answered2 = () => store.answers[item.key] !== void 0;
            const missing = () => !answered2() && item.required === true;
            const invalid = () => formValidateValue(item, store.answers[item.key]);
            return (() => {
              var _el$88 = createElement("box"), _el$89 = createElement("text"), _el$90 = createElement("span"), _el$91 = createTextNode(`:`), _el$92 = createTextNode(` `), _el$93 = createElement("span");
              insertNode(_el$88, _el$89);
              setProp(_el$88, "paddingLeft", 1);
              insertNode(_el$89, _el$90);
              insertNode(_el$89, _el$92);
              insertNode(_el$89, _el$93);
              insertNode(_el$90, _el$91);
              insert(_el$90, () => truncate(formLabel(item), 40), _el$91);
              insert(_el$93, () => invalid() ?? (answered2() ? value() : missing() ? "(required)" : "(not answered)"));
              effect((_p$) => {
                var _v$47 = {
                  fg: theme.text.muted
                }, _v$48 = {
                  fg: invalid() || missing() ? theme.text.feedback.error.base : answered2() ? theme.text.base : theme.text.muted
                };
                _v$47 !== _p$.e && (_p$.e = setProp(_el$90, "style", _v$47, _p$.e));
                _v$48 !== _p$.t && (_p$.t = setProp(_el$93, "style", _v$48, _p$.t));
                return _p$;
              }, {
                e: void 0,
                t: void 0
              });
              return _el$88;
            })();
          }
        }));
        effect((_$p) => setProp(_el$30, "maxHeight", reviewMaxHeight(), _$p));
        return _el$30;
      }
    }), null);
    insertNode(_el$32, _el$33);
    setProp(_el$32, "flexDirection", "row");
    setProp(_el$32, "flexShrink", 0);
    setProp(_el$32, "gap", 1);
    setProp(_el$32, "paddingLeft", 2);
    setProp(_el$32, "paddingRight", 3);
    setProp(_el$32, "paddingBottom", 1);
    setProp(_el$32, "justifyContent", "space-between");
    insertNode(_el$33, _el$49);
    insertNode(_el$33, _el$56);
    setProp(_el$33, "flexDirection", "row");
    setProp(_el$33, "gap", 2);
    insert(_el$33, createComponent2(Show, {
      get when() {
        return !single();
      },
      get children() {
        var _el$34 = createElement("text"), _el$35 = createTextNode(`⇆ `), _el$37 = createElement("span");
        insertNode(_el$34, _el$35);
        insertNode(_el$34, _el$37);
        insertNode(_el$37, createTextNode(`tab`));
        effect((_p$) => {
          var _v$18 = theme.text.base, _v$19 = {
            fg: theme.text.muted
          };
          _v$18 !== _p$.e && (_p$.e = setProp(_el$34, "fg", _v$18, _p$.e));
          _v$19 !== _p$.t && (_p$.t = setProp(_el$37, "style", _v$19, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$34;
      }
    }), _el$49);
    insert(_el$33, createComponent2(Show, {
      get when() {
        return memo2(() => !!(!confirm() && !textual() && !externalField()))() && !store.editing;
      },
      get children() {
        var _el$39 = createElement("text"), _el$40 = createTextNode(`↑↓ `), _el$42 = createElement("span");
        insertNode(_el$39, _el$40);
        insertNode(_el$39, _el$42);
        insertNode(_el$42, createTextNode(`select`));
        effect((_p$) => {
          var _v$20 = theme.text.base, _v$21 = {
            fg: theme.text.muted
          };
          _v$20 !== _p$.e && (_p$.e = setProp(_el$39, "fg", _v$20, _p$.e));
          _v$21 !== _p$.t && (_p$.t = setProp(_el$42, "style", _v$21, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$39;
      }
    }), _el$49);
    insert(_el$33, createComponent2(Show, {
      get when() {
        return memo2(() => !!confirm())() && reviewContentHeight() > reviewMaxHeight();
      },
      get children() {
        var _el$44 = createElement("text"), _el$45 = createTextNode(`↑↓ `), _el$47 = createElement("span");
        insertNode(_el$44, _el$45);
        insertNode(_el$44, _el$47);
        insertNode(_el$47, createTextNode(`scroll`));
        effect((_p$) => {
          var _v$22 = theme.text.base, _v$23 = {
            fg: theme.text.muted
          };
          _v$22 !== _p$.e && (_p$.e = setProp(_el$44, "fg", _v$22, _p$.e));
          _v$23 !== _p$.t && (_p$.t = setProp(_el$47, "style", _v$23, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$44;
      }
    }), _el$49);
    insertNode(_el$49, _el$50);
    insertNode(_el$49, _el$51);
    setProp(_el$49, "onMouseUp", () => {
      if (renderer.getSelection()?.getSelectedText()) return;
      if (confirm()) submit();
      if (externalField()) acknowledgeExternal();
    });
    insert(_el$51, actionLabel);
    insert(_el$33, createComponent2(Show, {
      get when() {
        return externalField();
      },
      get children() {
        var _el$52 = createElement("text"), _el$53 = createTextNode(`c `), _el$54 = createElement("span");
        insertNode(_el$52, _el$53);
        insertNode(_el$52, _el$54);
        setProp(_el$52, "onMouseUp", copyExternal);
        insertNode(_el$54, createTextNode(`copy`));
        effect((_p$) => {
          var _v$24 = theme.text.base, _v$25 = {
            fg: theme.text.muted
          };
          _v$24 !== _p$.e && (_p$.e = setProp(_el$52, "fg", _v$24, _p$.e));
          _v$25 !== _p$.t && (_p$.t = setProp(_el$54, "style", _v$25, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$52;
      }
    }), _el$56);
    insertNode(_el$56, _el$57);
    insertNode(_el$56, _el$58);
    setProp(_el$56, "onMouseUp", cancel);
    insert(_el$58, () => store.editing && !textual() ? "close" : "dismiss");
    insert(_el$32, createComponent2(Show, {
      get when() {
        return store.error;
      },
      get children() {
        var _el$59 = createElement("text");
        insert(_el$59, () => store.error);
        effect((_$p) => setProp(_el$59, "fg", theme.text.feedback.error.base, _$p));
        return _el$59;
      }
    }), null);
    effect((_p$) => {
      var _v$26 = theme.background.raised.base, _v$27 = theme.background.action.primary.focused, _v$28 = SplitBorder.customBorderChars, _v$29 = theme.text.muted, _v$30 = theme.text.base, _v$31 = {
        fg: theme.text.muted
      }, _v$32 = theme.text.base, _v$33 = {
        fg: theme.text.muted
      };
      _v$26 !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$26, _p$.e));
      _v$27 !== _p$.t && (_p$.t = setProp(_el$, "borderColor", _v$27, _p$.t));
      _v$28 !== _p$.a && (_p$.a = setProp(_el$, "customBorderChars", _v$28, _p$.a));
      _v$29 !== _p$.o && (_p$.o = setProp(_el$4, "fg", _v$29, _p$.o));
      _v$30 !== _p$.i && (_p$.i = setProp(_el$49, "fg", _v$30, _p$.i));
      _v$31 !== _p$.n && (_p$.n = setProp(_el$51, "style", _v$31, _p$.n));
      _v$32 !== _p$.s && (_p$.s = setProp(_el$56, "fg", _v$32, _p$.s));
      _v$33 !== _p$.h && (_p$.h = setProp(_el$58, "style", _v$33, _p$.h));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0,
      s: void 0,
      h: void 0
    });
    return _el$;
  })();
}

export { FORM_MODE, FormPrompt };
