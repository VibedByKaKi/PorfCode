import * as ConfigWebSearch from "./websearch.mjs";
import { ID } from '../websearch.mjs';
import { Union, Literal, Class } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Info extends Class("ConfigWebSearch.Info")({
  provider: Union([
    Literal("random").annotate({
      description: "Reuse a randomly selected provider until it is rate limited, then switch to another available provider."
    }),
    ID
  ])
}) {
}
const Selection = Union([Literal(false), Info]);

export { Info, Selection };
