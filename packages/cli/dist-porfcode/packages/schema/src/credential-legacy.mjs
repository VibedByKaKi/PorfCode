import * as CredentialLegacy from "./credential-legacy.mjs";
import { Entry as Entry$1, OAuth, External, Key as Key$1 } from './credential.mjs';
import { Answer } from './form.mjs';
import { optional } from './schema.mjs';
import { Struct, Union, decodeTo } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { transform } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaTransformation.mjs';

const Key = Struct({ ...Key$1.fields, configuration: optional(Answer) }).pipe(
  decodeTo(
    Key$1,
    transform({
      // Form answers overrode metadata when both reached provider settings, so they keep precedence.
      decode: ({ configuration, ...key }) => configuration === void 0 ? key : { ...key, metadata: { ...key.metadata, ...configuration } },
      encode: (key) => key
    })
  )
);
const Value = Union([OAuth, Key, External]);
const Entry = Struct({ ...Entry$1.fields, value: Value });

export { Entry, Value };
