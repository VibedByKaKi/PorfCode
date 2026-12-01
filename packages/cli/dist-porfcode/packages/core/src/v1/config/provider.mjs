import * as ConfigProviderV1 from "./provider.mjs";
import { PositiveInt } from '../../../../schema/src/schema.mjs';
import { Struct, optional, Record, String, StructWithRest, Any, Union, Literal, Boolean, mutable, Array as ArraySchema, Literals, Finite } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ModelStatus = Literals(["alpha", "beta", "deprecated", "active"]);
const Model = Struct({
  id: optional(String),
  name: optional(String),
  family: optional(String),
  release_date: optional(String),
  attachment: optional(Boolean),
  reasoning: optional(Boolean),
  temperature: optional(Boolean),
  tool_call: optional(Boolean),
  interleaved: optional(
    Union([
      Boolean,
      String,
      Struct({
        field: String
      })
    ])
  ),
  cost: optional(
    Struct({
      input: Finite,
      output: Finite,
      cache_read: optional(Finite),
      cache_write: optional(Finite),
      context_over_200k: optional(
        Struct({
          input: Finite,
          output: Finite,
          cache_read: optional(Finite),
          cache_write: optional(Finite)
        })
      )
    })
  ),
  limit: optional(
    Struct({
      context: optional(Finite),
      input: optional(Finite),
      output: optional(Finite)
    })
  ),
  modalities: optional(
    Struct({
      input: optional(mutable(ArraySchema(Literals(["text", "audio", "image", "video", "pdf"])))),
      output: optional(
        mutable(ArraySchema(Literals(["text", "audio", "image", "video", "pdf"])))
      )
    })
  ),
  experimental: optional(Boolean),
  status: optional(ModelStatus),
  provider: optional(
    Struct({ npm: optional(String), api: optional(String) })
  ),
  options: optional(Record(String, Any)),
  headers: optional(Record(String, String)),
  variants: optional(
    Record(
      String,
      StructWithRest(
        Struct({
          disabled: optional(Boolean).annotate({ description: "Disable this variant for the model" })
        }),
        [Record(String, Any)]
      )
    ).annotate({ description: "Variant-specific configuration" })
  )
});
const Info = Struct({
  api: optional(String),
  name: optional(String),
  env: optional(mutable(ArraySchema(String))),
  id: optional(String),
  npm: optional(String),
  whitelist: optional(mutable(ArraySchema(String))),
  blacklist: optional(mutable(ArraySchema(String))),
  options: optional(
    StructWithRest(
      Struct({
        apiKey: optional(String),
        baseURL: optional(String),
        enterpriseUrl: optional(String).annotate({
          description: "GitHub Enterprise URL for copilot authentication"
        }),
        setCacheKey: optional(Boolean).annotate({
          description: "Enable promptCacheKey for this provider (default false)"
        }),
        timeout: optional(Union([PositiveInt, Literal(false)])).annotate({
          description: "Timeout in milliseconds for full requests to this provider. Set to false to disable timeout."
        }),
        headerTimeout: optional(Union([PositiveInt, Literal(false)])).annotate({
          description: "Timeout in milliseconds to wait for response headers. Provider integrations may set defaults. Set to false to disable timeout."
        }),
        chunkTimeout: optional(PositiveInt).annotate({
          description: "Timeout in milliseconds between streamed SSE chunks for this provider. If no chunk arrives within this window, the request is aborted."
        })
      }),
      [Record(String, Any)]
    )
  ),
  models: optional(Record(String, Model))
}).annotate({ identifier: "ProviderConfig" });

export { Info, Model, ModelStatus };
