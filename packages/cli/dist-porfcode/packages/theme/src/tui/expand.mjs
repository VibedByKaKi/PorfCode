import { ActionState } from './schema.mjs';

function expandTheme(definition) {
  return {
    ...definition,
    ...expandTokens(definition),
    ...definition["@dialog"] ? { "@dialog": expandDialog(definition["@dialog"]) } : {}
  };
}
function expandDialog(definition) {
  return {
    ...expandTokens(definition),
    ...definition["@footer"] ? { "@footer": expandTokens(definition["@footer"]) } : {}
  };
}
function expandTokens(definition) {
  return {
    ...definition,
    text: expandText(definition.text),
    background: expandBackground(definition.background)
  };
}
function mergeTheme(...values) {
  return values.reduce((result, value) => {
    if (!isRecord(value)) return result;
    return Object.entries(value).reduce((next, [key, item]) => {
      if (item === void 0) return next;
      return {
        ...next,
        [key]: isRecord(item) ? mergeTheme(next[key], item) : item
      };
    }, result);
  }, {});
}
function expandText(definition) {
  if (!definition) return;
  return {
    ...definition,
    muted: definition.muted ?? (definition.base ? "$text.base" : void 0),
    faint: definition.faint ?? (definition.muted || definition.base ? "$text.muted" : void 0),
    // Selected text reads like the focused row of a list unless the theme picks its own colors.
    selection: definition.selection ?? (definition.base ? "$text.action.primary.$focused" : void 0),
    action: expandActions(definition.action, "text.action"),
    formfield: expandFormfield(definition.formfield, "text.formfield"),
    feedback: definition.feedback ? Object.fromEntries(
      Object.entries(definition.feedback).map(([kind, feedback]) => {
        return [
          kind,
          {
            ...feedback,
            muted: feedback.muted ?? (feedback.base ? `$text.feedback.${kind}.base` : void 0)
          }
        ];
      })
    ) : void 0
  };
}
function expandBackground(definition) {
  if (!definition) return;
  return {
    ...definition,
    selection: definition.selection ?? (definition.base ? "$background.action.primary.$focused" : void 0),
    action: expandActions(definition.action, "background.action"),
    formfield: expandFormfield(definition.formfield, "background.formfield")
  };
}
function expandFormfield(definition, path) {
  if (!definition?.base) return definition;
  return {
    ...definition,
    ...Object.fromEntries(
      ActionState.literals.map((state) => [`$${state}`, definition[`$${state}`] ?? `$${path}.base`])
    )
  };
}
function expandActions(definition, path) {
  if (!definition) return;
  return Object.fromEntries(
    Object.entries(definition).map(([variant, value]) => {
      if (!value?.base) return [variant, value];
      return [
        variant,
        {
          ...value,
          ...Object.fromEntries(
            ActionState.literals.map((state) => [`$${state}`, value[`$${state}`] ?? `$${path}.${variant}.base`])
          )
        }
      ];
    })
  );
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export { expandTheme, expandTokens, mergeTheme };
