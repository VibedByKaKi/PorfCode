import { make } from '../../route/protocol.mjs';
import '../../schema/ids.mjs';
import { mergeJsonRecords } from '../../schema/options.mjs';
import '../../schema/messages.mjs';
import { LLMEvent } from '../../schema/events.mjs';
import '../../schema/errors.mjs';
import { JsonObject, lenient } from '../shared.mjs';
import { map, fnUntraced } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const GatewayHolder = Struct({
  provider_metadata: lenient(
    Struct({
      gateway: lenient(JsonObject)
    })
  )
});
const GatewayEvent = Struct({
  ...GatewayHolder.fields,
  response: lenient(GatewayHolder),
  choices: lenient(
    ArraySchema(
      Struct({
        delta: lenient(GatewayHolder)
      })
    )
  )
});
const decodeGatewayEvent = decodeUnknownOption(GatewayEvent);
function attachGatewayMetadata(events, gateway) {
  if (!gateway || !events.some(LLMEvent.is.finish)) return events;
  return events.map(
    (event) => LLMEvent.is.finish(event) ? { ...event, providerMetadata: { ...event.providerMetadata, gateway } } : event
  );
}
function gatewayProtocol(protocol, input) {
  const initial = (request) => ({
    inner: protocol.stream.initial(request)
  });
  const onHalt = protocol.stream.onHalt;
  return make({
    id: input.id,
    body: {
      schema: JsonObject,
      from: fnUntraced(function* (request) {
        const prepared = yield* input.prepare(request);
        const body = yield* protocol.body.from(prepared.request);
        return { ...body, ...prepared.body };
      })
    },
    supportsEffortUpdates: protocol.supportsEffortUpdates,
    toolUpdates: protocol.toolUpdates,
    namespaces: protocol.namespaces,
    sanitizer: protocol.sanitizer,
    stream: {
      event: protocol.stream.event,
      initial,
      step: fnUntraced(function* (state, event) {
        const decoded = getOrUndefined(decodeGatewayEvent(event));
        const gateway = decoded ? mergeJsonRecords(
          state.gateway,
          decoded.provider_metadata?.gateway,
          decoded.response?.provider_metadata?.gateway,
          ...(decoded.choices ?? []).map((choice) => choice.delta?.provider_metadata?.gateway)
        ) : state.gateway;
        const [inner, events] = yield* protocol.stream.step(state.inner, event);
        return [{ inner, gateway }, attachGatewayMetadata(events, gateway)];
      }),
      terminal: protocol.stream.terminal,
      onHalt: onHalt ? (state) => onHalt(state.inner).pipe(map((events) => attachGatewayMetadata(events, state.gateway))) : void 0
    }
  });
}

export { gatewayProtocol };
