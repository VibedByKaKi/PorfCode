import * as Form from "./form.mjs";
import { ephemeral, inventory } from './event.mjs';
import { ascending } from './identifier.mjs';
import { statics, optional, NonNegativeInt } from './schema.mjs';
import { String, isStartingWith, brand, annotate, Record, Unknown, Struct, Union, Literals, Array as ArraySchema, Boolean, Literal, Number, toTaggedUnion, NonEmptyArray } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const IDSchema = String.check(isStartingWith("frm_")).pipe(
  brand("Form.ID"),
  annotate({ identifier: "Form.ID" })
);
const ID = IDSchema.pipe(
  statics((schema) => ({ create: (id) => schema.make(id ?? "frm_" + ascending()) }))
);
const Metadata = Record(String, Unknown).annotate({ identifier: "Form.Metadata" });
const Option = Struct({
  value: String,
  label: String,
  description: String.pipe(optional)
}).annotate({ identifier: "Form.Option" });
const When = Struct({
  key: String,
  op: Literals(["eq", "neq"]),
  value: Union([String, Number, Boolean])
}).annotate({ identifier: "Form.When" });
const FieldBase = {
  key: String,
  title: String.pipe(optional),
  description: String.pipe(optional),
  required: Boolean.pipe(optional),
  hidden: Boolean.pipe(optional).annotate({
    description: "Skip the interactive authentication prompt and use the default unless an answer is supplied"
  }),
  when: ArraySchema(When).pipe(optional)
};
const StringField = Struct({
  ...FieldBase,
  type: Literal("string"),
  format: Literals(["email", "uri", "date", "date-time"]).pipe(optional),
  minLength: NonNegativeInt.pipe(optional),
  maxLength: NonNegativeInt.pipe(optional),
  pattern: String.pipe(optional),
  placeholder: String.pipe(optional),
  default: String.pipe(optional),
  options: ArraySchema(Option).pipe(optional),
  custom: Boolean.pipe(optional)
}).annotate({ identifier: "Form.StringField" });
const NumberField = Struct({
  ...FieldBase,
  type: Literal("number"),
  minimum: Number.pipe(optional),
  maximum: Number.pipe(optional),
  default: Number.pipe(optional)
}).annotate({ identifier: "Form.NumberField" });
const IntegerField = Struct({
  ...FieldBase,
  type: Literal("integer"),
  minimum: Number.pipe(optional),
  maximum: Number.pipe(optional),
  default: Number.pipe(optional)
}).annotate({ identifier: "Form.IntegerField" });
const BooleanField = Struct({
  ...FieldBase,
  type: Literal("boolean"),
  default: Boolean.pipe(optional)
}).annotate({ identifier: "Form.BooleanField" });
const MultiselectField = Struct({
  ...FieldBase,
  type: Literal("multiselect"),
  options: ArraySchema(Option),
  minItems: NonNegativeInt.pipe(optional),
  maxItems: NonNegativeInt.pipe(optional),
  custom: Boolean.pipe(optional),
  default: ArraySchema(String).pipe(optional)
}).annotate({ identifier: "Form.MultiselectField" });
const ExternalField = Struct({
  key: String,
  type: Literal("external"),
  url: String,
  title: String.pipe(optional),
  description: String.pipe(optional)
}).annotate({ identifier: "Form.ExternalField" });
const Field = Union([
  StringField,
  NumberField,
  IntegerField,
  BooleanField,
  MultiselectField,
  ExternalField
]).pipe(toTaggedUnion("type"), annotate({ identifier: "Form.Field" }));
const Fields = NonEmptyArray(Field).annotate({ identifier: "Form.Fields" });
const InfoBase = {
  id: ID,
  // This should be typed as SessionID. It is a plain string only because MCP elicitation
  // temporarily needs the `"global"` sentinel owner, which is not a real session. Once
  // elicitations can be attributed to real sessions, revert this to SessionID. Do not rely
  // on non-session owners anywhere else.
  sessionID: String,
  title: String,
  metadata: Metadata.pipe(optional)
};
const Info = Struct({
  ...InfoBase,
  fields: Fields
}).annotate({ identifier: "Form.Info" });
const Value = Union([String, Number, Boolean, ArraySchema(String)]).annotate(
  {
    identifier: "Form.Value"
  }
);
const Answer = Record(String, Value).annotate({ identifier: "Form.Answer" });
const State = Union([
  Struct({ status: Literal("pending") }),
  Struct({ status: Literal("answered"), answer: Answer }),
  // A message tells the asker why nobody answered, e.g. a non-interactive client.
  Struct({ status: Literal("cancelled"), message: String.pipe(optional) })
]).pipe(toTaggedUnion("status")).annotate({ identifier: "Form.State" });
const Detail = Struct({
  ...Info.fields,
  state: State
}).annotate({ identifier: "Form.Detail" });
const Reply = Struct({
  answer: Answer
}).annotate({ identifier: "Form.Reply" });
const Created = ephemeral({ type: "form.created", schema: { form: Info } });
const Replied = ephemeral({ type: "form.replied", schema: { id: ID, sessionID: String, answer: Answer } });
const Cancelled = ephemeral({ type: "form.cancelled", schema: { id: ID, sessionID: String } });
const Event = { Created, Replied, Cancelled, Definitions: inventory(Created, Replied, Cancelled) };

export { Answer, BooleanField, Detail, Event, ExternalField, Field, Fields, ID, Info, IntegerField, Metadata, MultiselectField, NumberField, Option, Reply, State, StringField, Value, When };
