import { formInitialValues, formTextual, formSelected, formDisplayValue, formLabel, formValidateValue, formRows, formCustom, formToggleMultiselect, formSetMultiselectCustom } from '../util/form.mjs';

function createFormBodyState(form) {
  const initial = formInitialValues(form.fields);
  return {
    formID: form.id,
    field: 0,
    answers: initial.answers,
    custom: initial.custom,
    selected: formSelected(form.fields[0], initial.answers[form.fields[0]?.key ?? ""]),
    editing: formTextual(form.fields[0]),
    externalReady: {},
    submitting: false,
    error: ""
  };
}
function formSync(state, form) {
  return state.formID === form.id ? state : createFormBodyState(form);
}
function formUnsupported(form) {
  if (!Array.isArray(form.fields) || form.fields.length === 0) return "This form has no supported fields.";
  for (const field of form.fields) {
    if (!field || typeof field !== "object" || typeof field.type !== "string") return "This form uses an unknown field.";
    if (!("key" in field) || typeof field.key !== "string") return "This form uses an invalid field.";
    if ("when" in field && Array.isArray(field.when) && field.when.length > 0)
      return "Conditional forms are not supported in Mini yet.";
    if (field.type === "string" && "pattern" in field && field.pattern !== void 0)
      return "Pattern-constrained forms are not supported in Mini yet.";
    if (!["string", "number", "integer", "boolean", "multiselect", "external"].includes(field.type))
      return `Field type ${field.type} is not supported in Mini yet.`;
  }
}
function formCurrent(form, state) {
  return form.fields[state.field];
}
function formConfirm(form, state) {
  return state.field >= form.fields.length;
}
function formSingle(form) {
  if (form.fields.length !== 1) return false;
  const field = form.fields[0];
  return field?.type === "boolean" || field?.type === "number" || field?.type === "integer" || field?.type === "external" || field?.type === "string";
}
function formPlaceholder(field) {
  if (field?.type === "string") return field.placeholder ?? "Type your answer";
  return "Enter a number";
}
function formMove(state, form, direction) {
  const field = formCurrent(form, state);
  const total = formRows(field).length + (formCustom(field) ? 1 : 0);
  if (total === 0) return state;
  return { ...state, selected: (state.selected + direction + total) % total, error: "" };
}
function formSetSelected(state, selected) {
  return { ...state, selected, error: "" };
}
function formSetEditing(state, editing) {
  return { ...state, editing, error: "" };
}
function formSetSubmitting(state, submitting, error = "") {
  return { ...state, submitting, error };
}
function formSetError(state, error) {
  return { ...state, error, submitting: false };
}
function formSetExternalReady(state, key) {
  return { ...state, externalReady: { ...state.externalReady, [key]: true }, error: "" };
}
function formInput(state, field) {
  if (!field || field.type === "external") return "";
  return state.custom[field.key] ?? formDisplay(field, state.answers[field.key]);
}
function formSetDraft(state, field, value) {
  if (!field || field.type === "external") return state;
  return { ...state, custom: { ...state.custom, [field.key]: value } };
}
function formValidate(form, state) {
  const unsupported = formUnsupported(form);
  if (unsupported) return unsupported;
  for (const field of form.fields) {
    if (field.type === "external") {
      if (state.answers[field.key] !== true) return `Acknowledge ${formLabel(field)}`;
      continue;
    }
    const invalid = formValidateValue(field, state.answers[field.key]);
    if (invalid) return `${formLabel(field)}: ${invalid}`;
  }
}
function formAnswer(form, state) {
  if (formValidate(form, state)) return;
  return Object.fromEntries(
    form.fields.flatMap((field) => {
      const value = state.answers[field.key];
      return value === void 0 ? [] : [[field.key, value]];
    })
  );
}
function formReply(form, state) {
  const answer = formAnswer(form, state);
  if (!answer) return;
  return { sessionID: form.sessionID, formID: form.id, answer, location: form.location };
}
function formSetField(state, form, index) {
  const bounded = Math.max(0, Math.min(form.fields.length, index));
  const field = form.fields[bounded];
  return {
    ...state,
    field: bounded,
    selected: formSelected(field, field ? state.answers[field.key] : void 0),
    editing: formTextual(field),
    error: ""
  };
}
function formPick(state, form) {
  const field = formCurrent(form, state);
  if (!field || field.type === "external" || formTextual(field)) return state;
  const rows = formRows(field);
  if (state.selected === rows.length && formCustom(field)) return formSetEditing(state, true);
  const row = rows[state.selected];
  if (!row) return state;
  if (field.type === "multiselect") {
    return {
      ...state,
      answers: { ...state.answers, [field.key]: formToggleMultiselect(state.answers[field.key], String(row.value)) },
      error: ""
    };
  }
  const next = {
    ...state,
    answers: { ...state.answers, [field.key]: row.value },
    error: ""
  };
  return formSetField(next, form, formSingle(form) ? state.field : state.field + 1);
}
function formCommitInput(state, form, text) {
  const field = formCurrent(form, state);
  if (!field || field.type === "external" || field.type === "boolean") return state;
  const input = text.trim();
  const value = !input ? void 0 : field.type === "number" || field.type === "integer" ? Number(input) : input;
  if (field.type === "multiselect") {
    const values = formSetMultiselectCustom(state.answers[field.key], state.custom[field.key], input);
    const invalid2 = formValidateValue(field, values);
    if (invalid2) return formSetError(state, invalid2);
    return {
      ...state,
      answers: { ...state.answers, [field.key]: values },
      custom: { ...state.custom, [field.key]: input },
      editing: false,
      error: ""
    };
  }
  const invalid = formValidateValue(field, value);
  if (invalid) return formSetError(state, invalid);
  return {
    ...state,
    answers: { ...state.answers, [field.key]: value },
    custom: { ...state.custom, [field.key]: typeof value === "string" ? value : input },
    editing: false,
    error: ""
  };
}
function formAcknowledge(state, form) {
  const field = formCurrent(form, state);
  if (field?.type !== "external" || !state.externalReady[field.key]) return state;
  const next = {
    ...state,
    answers: { ...state.answers, [field.key]: true },
    error: ""
  };
  return formSetField(next, form, formSingle(form) ? state.field : state.field + 1);
}
function formDisplay(field, value) {
  return formDisplayValue(field, value, "");
}
function formErrorMessage(error) {
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object") {
    const message = "message" in error ? error.message : void 0;
    if (typeof message === "string" && message.trim()) return message;
    const tag = "_tag" in error ? error._tag : void 0;
    if (typeof tag === "string" && tag.trim()) return tag;
  }
  return "Form request failed";
}

export { createFormBodyState, formAcknowledge, formAnswer, formCommitInput, formConfirm, formCurrent, formCustom, formDisplay, formErrorMessage, formInput, formLabel, formMove, formPick, formPlaceholder, formReply, formRows, formSetDraft, formSetError, formSetExternalReady, formSetField, formSetSelected, formSetSubmitting, formSingle, formSync, formTextual, formUnsupported, formValidate, formValidateValue };
