import * as Money from "./money.mjs";
import { statics } from './schema.mjs';
import { Finite, brand, annotate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const USD = Finite.pipe(
  brand("Money.USD"),
  annotate({ identifier: "Money.USD" }),
  statics((schema) => ({ zero: schema.make(0) }))
);
const USDPerMillionTokens = Finite.pipe(
  brand("Money.USDPerMillionTokens"),
  annotate({ identifier: "Money.USDPerMillionTokens" }),
  statics((schema) => ({ zero: schema.make(0) }))
);

export { USD, USDPerMillionTokens };
