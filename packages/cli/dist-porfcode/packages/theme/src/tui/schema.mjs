import { Union, Struct, optional, Literals, String, makeFilter, Array as ArraySchema, NonEmptyString, isMinLength, Record, optionalKey, Literal, TemplateLiteral, isPattern } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const HueStep = Literals([100, 200, 300, 400, 500, 600, 700, 800, 900]);
const ActionVariant = Literals(["primary", "secondary", "destructive"]);
const ActionState = Literals(["disabled", "pressed", "focused", "selected", "hovered"]);
Literals(["dialog", "dialog.footer"]);
Literals(["error", "warning", "success", "info"]);
Literals(["light", "dark"]);
const HexColor = String.check(isPattern(/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i));
const ColorValue = Union([
  HexColor,
  Literal("transparent"),
  TemplateLiteral(["$", NonEmptyString])
]);
const HueName = NonEmptyString;
const CategoricalDefinition = ArraySchema(HueName).check(isMinLength(1));
const HueColorValue = Union([
  HexColor,
  String.check(isPattern(/^\$hue\..+\.(?:100|200|300|400|500|600|700|800|900)$/))
]);
const HueScaleDefinition = Record(HueStep, HexColor);
const HueValueDefinition = Union([
  String.check(isPattern(/^\$hue\..+$/)),
  HueScaleDefinition
]);
const HueRecord = Record(HueName, HueValueDefinition);
const HueDefinition = HueRecord.check(
  makeFilter((hues) => {
    const missing = ["accent", "interactive", "neutral"].filter(
      (name) => hues[name] === void 0
    );
    return missing.length ? `Missing required semantic hues: ${missing.join(", ")}` : void 0;
  })
);
const StatefulColorDefinition = Struct({
  base: optional(ColorValue),
  $hovered: optional(ColorValue),
  $focused: optional(ColorValue),
  $pressed: optional(ColorValue),
  $selected: optional(ColorValue),
  $disabled: optional(ColorValue)
});
const ActionColorDefinition = Struct({
  primary: optional(StatefulColorDefinition),
  secondary: optional(StatefulColorDefinition),
  destructive: optional(StatefulColorDefinition)
});
const TextFeedbackDefinition = Struct({
  base: optional(ColorValue),
  muted: optional(ColorValue)
});
const BackgroundFeedbackDefinition = Struct({
  base: optional(ColorValue)
});
const TextDefinition = Struct({
  base: optional(ColorValue),
  muted: optional(ColorValue),
  faint: optional(ColorValue),
  selection: optional(ColorValue),
  action: optional(ActionColorDefinition),
  formfield: optional(StatefulColorDefinition),
  feedback: optional(
    Struct({
      error: optional(TextFeedbackDefinition),
      warning: optional(TextFeedbackDefinition),
      success: optional(TextFeedbackDefinition),
      info: optional(TextFeedbackDefinition)
    })
  )
});
const BackgroundDefinition = Struct({
  base: optional(ColorValue),
  selection: optional(ColorValue),
  raised: optional(
    Struct({
      base: optional(ColorValue),
      high: optional(ColorValue),
      max: optional(ColorValue)
    })
  ),
  action: optional(ActionColorDefinition),
  formfield: optional(StatefulColorDefinition),
  feedback: optional(
    Struct({
      error: optional(BackgroundFeedbackDefinition),
      warning: optional(BackgroundFeedbackDefinition),
      success: optional(BackgroundFeedbackDefinition),
      info: optional(BackgroundFeedbackDefinition)
    })
  )
});
const SyntaxToken = Literals([
  "comment",
  "keyword",
  "function",
  "variable",
  "string",
  "number",
  "type",
  "operator",
  "punctuation"
]);
const SyntaxDefinition = Record(SyntaxToken, optionalKey(HueColorValue));
const MarkdownToken = Literals([
  "text",
  "heading",
  "link",
  "linkText",
  "code",
  "blockQuote",
  "emphasis",
  "strong",
  "horizontalRule",
  "listItem",
  "listEnumeration",
  "image",
  "imageText",
  "codeBlock"
]);
const MarkdownDefinition = Record(MarkdownToken, optionalKey(HueColorValue));
const DiffDefinition = Struct({
  text: optional(
    Struct({
      added: optional(ColorValue),
      removed: optional(ColorValue),
      context: optional(ColorValue),
      hunkHeader: optional(ColorValue)
    })
  ),
  background: optional(
    Struct({
      added: optional(ColorValue),
      removed: optional(ColorValue),
      context: optional(ColorValue)
    })
  ),
  highlight: optional(
    Struct({ added: optional(ColorValue), removed: optional(ColorValue) })
  ),
  lineNumber: optional(
    Struct({
      text: optional(ColorValue),
      background: optional(
        Struct({ added: optional(ColorValue), removed: optional(ColorValue) })
      )
    })
  )
});
const FindDefinition = Struct({
  text: optional(Struct({ current: optional(ColorValue) })),
  background: optional(
    Struct({ match: optional(ColorValue), current: optional(ColorValue) })
  )
});
const ThemeTokensDefinition = Struct({
  text: optional(TextDefinition),
  background: optional(BackgroundDefinition),
  border: optional(Struct({ base: optional(ColorValue) })),
  scrollbar: optional(Struct({ base: optional(ColorValue) })),
  diff: optional(DiffDefinition),
  find: optional(FindDefinition),
  syntax: optional(SyntaxDefinition),
  markdown: optional(MarkdownDefinition)
});
const DialogTokensDefinition = Struct({
  ...ThemeTokensDefinition.fields,
  "@footer": optional(ThemeTokensDefinition)
});
const CompleteStatefulColorDefinition = Struct({
  base: ColorValue,
  $hovered: optional(ColorValue),
  $focused: optional(ColorValue),
  $pressed: optional(ColorValue),
  $selected: optional(ColorValue),
  $disabled: optional(ColorValue)
});
const CompleteActionColorDefinition = Struct({
  primary: CompleteStatefulColorDefinition,
  secondary: CompleteStatefulColorDefinition,
  destructive: CompleteStatefulColorDefinition
});
const CompleteTextFeedbackDefinition = Struct({ base: ColorValue, muted: optional(ColorValue) });
const CompleteBackgroundFeedbackDefinition = Struct({ base: ColorValue });
const CompleteThemeTokensDefinition = Struct({
  text: Struct({
    base: ColorValue,
    muted: ColorValue,
    faint: optional(ColorValue),
    selection: optional(ColorValue),
    action: CompleteActionColorDefinition,
    formfield: CompleteStatefulColorDefinition,
    feedback: Struct({
      error: CompleteTextFeedbackDefinition,
      warning: CompleteTextFeedbackDefinition,
      success: CompleteTextFeedbackDefinition,
      info: CompleteTextFeedbackDefinition
    })
  }),
  background: Struct({
    base: ColorValue,
    selection: optional(ColorValue),
    raised: Struct({ base: ColorValue, high: ColorValue, max: ColorValue }),
    action: CompleteActionColorDefinition,
    formfield: CompleteStatefulColorDefinition,
    feedback: Struct({
      error: CompleteBackgroundFeedbackDefinition,
      warning: CompleteBackgroundFeedbackDefinition,
      success: CompleteBackgroundFeedbackDefinition,
      info: CompleteBackgroundFeedbackDefinition
    })
  }),
  border: Struct({ base: ColorValue }),
  scrollbar: Struct({ base: ColorValue }),
  diff: Struct({
    text: Struct({ added: ColorValue, removed: ColorValue, context: ColorValue, hunkHeader: ColorValue }),
    background: Struct({ added: ColorValue, removed: ColorValue, context: ColorValue }),
    highlight: Struct({ added: ColorValue, removed: ColorValue }),
    lineNumber: Struct({
      text: ColorValue,
      background: Struct({ added: ColorValue, removed: ColorValue })
    })
  }),
  find: optional(FindDefinition),
  syntax: Record(SyntaxToken, HueColorValue),
  markdown: Record(MarkdownToken, HueColorValue)
});
const ThemeDefinitionFields = Struct({
  hue: HueDefinition,
  categorical: CategoricalDefinition,
  ...CompleteThemeTokensDefinition.fields,
  "@dialog": optional(DialogTokensDefinition)
});
const ThemeDefinition = ThemeDefinitionFields;
const BaseThemeDefinition = Struct({
  categorical: CategoricalDefinition,
  ...CompleteThemeTokensDefinition.fields,
  "@dialog": optional(DialogTokensDefinition)
});
const ModeDefinition = Struct({
  hue: HueDefinition,
  categorical: optional(CategoricalDefinition),
  ...ThemeTokensDefinition.fields,
  "@dialog": optional(DialogTokensDefinition)
});
const FileMetadata = {
  $schema: optional(String)
};
const ThemeDocument = Union([
  Struct({
    ...FileMetadata,
    base: BaseThemeDefinition,
    light: ModeDefinition,
    dark: optional(ModeDefinition)
  }),
  Struct({
    ...FileMetadata,
    base: BaseThemeDefinition,
    light: optional(ModeDefinition),
    dark: ModeDefinition
  })
]);

export { ActionState, ActionVariant, BaseThemeDefinition, CategoricalDefinition, HueName, HueStep, MarkdownDefinition, MarkdownToken, ModeDefinition, SyntaxDefinition, SyntaxToken, ThemeDefinition, ThemeDocument };
