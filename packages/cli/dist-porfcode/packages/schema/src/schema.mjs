import { Int, isGreaterThan, isGreaterThanOrEqualTo, String, brand, annotate, Finite, decodeTo, DateTimeUtc, optionalKey, optional as optional$1, toType } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { transform, transformOptional, passthrough } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { filter } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { toEpochMillis, makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';

const PositiveInt = Int.check(isGreaterThan(0));
const NonNegativeInt = Int.check(isGreaterThanOrEqualTo(0));
const RelativePath = String.pipe(
  brand("RelativePath"),
  annotate({ identifier: "RelativePath" })
);
const AbsolutePath = String.pipe(
  brand("AbsolutePath"),
  annotate({ identifier: "AbsolutePath" })
);
const optional = (schema) => optionalKey(schema).pipe(
  decodeTo(optional$1(toType(schema)), {
    decode: passthrough(),
    encode: transformOptional(filter((value) => value !== void 0))
  })
);
const withStatics = (schema, methods) => Object.defineProperties(schema, Object.getOwnPropertyDescriptors(methods));
const statics = (methods) => (schema) => withStatics(schema, methods(schema));
const DateTimeUtcFromMillis = Finite.pipe(
  decodeTo(DateTimeUtc, {
    decode: transform((value) => makeUnsafe(value)),
    encode: transform((value) => toEpochMillis(value))
  })
);

export { AbsolutePath, DateTimeUtcFromMillis, NonNegativeInt, PositiveInt, RelativePath, optional, statics, withStatics };
