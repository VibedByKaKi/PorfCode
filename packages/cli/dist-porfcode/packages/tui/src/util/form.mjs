function isFormAnswerField(field) {
  return field.type !== "external";
}
function formLabel(field) {
  return field.title ?? (field.type === "external" ? field.url : field.key);
}
function formInitialValues(fields) {
  return {
    answers: Object.fromEntries(
      fields.flatMap(
        (field) => isFormAnswerField(field) && field.default !== void 0 ? [[field.key, field.default]] : []
      )
    ),
    custom: Object.fromEntries(
      fields.flatMap((field) => {
        if (field.type !== "string" || !field.options || !field.custom || typeof field.default !== "string") return [];
        if (field.options.some((option) => option.value === field.default)) return [];
        return [[field.key, field.default]];
      })
    )
  };
}
function formTextual(field) {
  if (!field) return false;
  return field.type === "number" || field.type === "integer" || field.type === "string" && !field.options;
}
function formCustom(field) {
  if (!field) return false;
  if (field.type === "string" && field.options) return field.custom === true;
  return field.type === "multiselect" && field.custom === true;
}
function formRows(field) {
  if (!field) return [];
  if (field.type === "boolean")
    return [
      { value: true, label: "Yes" },
      { value: false, label: "No" }
    ];
  const options = field.type === "multiselect" ? field.options : field.type === "string" ? field.options : void 0;
  if (!options) return [];
  return options.map((option) => ({
    value: option.value,
    label: option.label,
    description: option.description
  }));
}
function formSelected(field, value) {
  if (!field || value === void 0 || Array.isArray(value)) return 0;
  const rows = formRows(field);
  const index = rows.findIndex((row) => row.value === value);
  if (index !== -1) return index;
  if (typeof value === "string" && formCustom(field)) return rows.length;
  return 0;
}
function formValidateValue(field, value) {
  if (value === void 0) return field.required ? "Answer required" : void 0;
  if (field.required && (value === "" || Array.isArray(value) && value.length === 0))
    return field.type === "multiselect" ? "Select at least one option" : "Answer required";
  if (field.type === "string") {
    if (typeof value !== "string") return "Expected text";
    if (field.minLength !== void 0 && value.length < field.minLength)
      return `Must be at least ${field.minLength} characters`;
    if (field.maxLength !== void 0 && value.length > field.maxLength)
      return `Must be at most ${field.maxLength} characters`;
    if (field.pattern !== void 0) {
      try {
        if (!new RegExp(field.pattern).test(value)) return `Must match pattern: ${field.pattern}`;
      } catch {
        return `Invalid pattern: ${field.pattern}`;
      }
    }
    if (field.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Expected an email address";
    if (field.format === "uri" && !validURL(value)) return "Expected a URL";
    if (field.format === "date" && !validDate(value)) return "Expected a date (YYYY-MM-DD)";
    if (field.format === "date-time" && Number.isNaN(new Date(value).getTime())) return "Expected a date and time";
    if (field.options && !field.custom && !field.options.some((option) => option.value === value))
      return "Select an available option";
    return;
  }
  if (field.type === "number" || field.type === "integer") {
    if (typeof value !== "number" || !Number.isFinite(value)) return "Expected a number";
    if (field.type === "integer" && !Number.isInteger(value)) return "Expected an integer";
    if (typeof field.minimum === "number" && value < field.minimum) return `Must be at least ${field.minimum}`;
    if (typeof field.maximum === "number" && value > field.maximum) return `Must be at most ${field.maximum}`;
    return;
  }
  if (field.type === "boolean") return typeof value === "boolean" ? void 0 : "Expected yes or no";
  if (!Array.isArray(value)) return "Expected selections";
  if (field.minItems !== void 0 && value.length < field.minItems) return `Select at least ${field.minItems}`;
  if (field.maxItems !== void 0 && value.length > field.maxItems) return `Select at most ${field.maxItems}`;
  if (!field.custom && value.some((item) => !field.options.some((option) => option.value === item)))
    return "Select only available options";
}
function formDisplayValue(field, value, emptyMultiselect) {
  if (value === void 0) return "";
  const label = (item) => formRows(field).find((row) => row.value === item)?.label ?? String(item);
  if (Array.isArray(value)) return value.length === 0 ? emptyMultiselect : value.map(label).join(", ");
  return label(value);
}
function formToggleMultiselect(value, item) {
  const values = Array.isArray(value) ? value : [];
  const index = values.indexOf(item);
  return index === -1 ? [...values, item] : values.toSpliced(index, 1);
}
function formSetMultiselectCustom(value, previous, next) {
  const values = Array.isArray(value) ? value : [];
  const index = previous ? values.indexOf(previous) : -1;
  const current = index === -1 ? [...values] : values.toSpliced(index, 1);
  return next && !current.includes(next) ? [...current, next] : current;
}
function validURL(value) {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = /* @__PURE__ */ new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export { formCustom, formDisplayValue, formInitialValues, formLabel, formRows, formSelected, formSetMultiselectCustom, formTextual, formToggleMultiselect, formValidateValue, isFormAnswerField };
