import * as ConfigWarming from "./warming.mjs";
import { optional } from '../schema.mjs';
import { Union, Boolean, Class, DurationFromString, Literal, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Info extends Class("Config.Warming")({
  prompt: String.pipe(optional).annotate({
    description: "Prompt sent for keep-alive requests"
  }),
  interval: Union([Literal("auto"), DurationFromString]).pipe(optional).annotate({
    description: `Idle time between keep-alive requests (default: "auto"). "auto" uses 90% of the model's cache.ttl, or 4 minutes when it has none.`
  }),
  duration: DurationFromString.pipe(optional).annotate({
    description: 'Time after the last active request to keep a session warm (default: "30 minutes")'
  })
}) {
}
const Warming = Union([Boolean, Info]);

export { Info, Warming };
