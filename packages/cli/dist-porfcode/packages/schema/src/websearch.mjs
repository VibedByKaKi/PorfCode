import * as WebSearch from "./websearch.mjs";
import { ephemeral, inventory } from './event.mjs';
import { optional } from './schema.mjs';
import { String, brand, annotate, Struct, Finite, Class, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.pipe(brand("WebSearch.ID"), annotate({ identifier: "WebSearch.ID" }));
const Provider = Struct({
  id: ID,
  name: String
}).annotate({ identifier: "WebSearch.Provider" });
const Input = Struct({
  query: String,
  providerID: ID.pipe(optional)
}).annotate({ identifier: "WebSearch.Input" });
const Result = Struct({
  url: String,
  title: String.pipe(optional),
  content: String.pipe(optional),
  time: Struct({
    published: Finite.pipe(optional).annotate({
      description: "Publication time in milliseconds since the Unix epoch"
    })
  })
}).annotate({ identifier: "WebSearch.Result" });
class Response extends Class("WebSearch.Response")({
  providerID: ID,
  results: ArraySchema(Result)
}) {
}
const Updated = ephemeral({
  type: "websearch.updated",
  schema: {}
});
const Event = { Updated, Definitions: inventory(Updated) };

export { Event, ID, Input, Provider, Response, Result };
