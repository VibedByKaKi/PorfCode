import './schema/ids.mjs';
import './schema/options.mjs';
import { ToolResultValue, ToolOutput } from './schema/messages.mjs';
import { LLMEvent } from './schema/events.mjs';
import { ToolFailure } from './schema/errors.mjs';
import { compiled, project } from './tool.mjs';
import { forEach, succeed, map, catchTag, mapError, flatMap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const dispatch = (tools, call) => {
  const name = call.namespace === void 0 ? call.name : `${call.namespace}.${call.name}`;
  const tool = tools.find((item) => item.name === name);
  if (!tool)
    return succeed(
      result(call, {
        type: "error",
        value: `No tool named "${name}" is currently available. Please use a tool from the available tool list.`
      })
    );
  if (!tool.execute)
    return succeed(result(call, { type: "error", value: `Tool has no execute handler: ${name}` }));
  return decodeAndExecute(tool, call).pipe(
    map((value) => result(call, value)),
    catchTag("Tool.Error", (failure) => succeed(result(call, { type: "error", value: failure.message })))
  );
};
const runTools = (tools, calls) => forEach(
  calls,
  (item) => item.error === void 0 ? dispatch(tools, item.call) : succeed(result(item.call, { type: "error", value: item.error })),
  { concurrency: "unbounded" }
);
const decodeAndExecute = (tool, call) => {
  const codecs = compiled(tool);
  return codecs.decode(call.input).pipe(
    mapError((error) => new ToolFailure({ message: `Invalid tool input: ${error.message}` })),
    flatMap(
      (decoded) => tool.execute(decoded, {
        id: call.id,
        name: call.name,
        namespace: call.namespace
      }).pipe(
        flatMap(
          (value) => codecs.encode(value).pipe(
            mapError(
              (error) => new ToolFailure({
                message: `Tool returned an invalid value for its output schema: ${error.message}`
              })
            )
          )
        ),
        map((encoded) => {
          if (codecs.legacyResult && ToolResultValue.is(encoded))
            return { result: encoded, output: ToolOutput.fromResultValue(encoded) };
          const output = project(tool, decoded, call.id, encoded);
          const result2 = ToolOutput.toResultValue(output);
          return result2.type === "error" ? { result: result2 } : { result: result2, output };
        })
      )
    )
  );
};
const result = (call, value) => {
  const settlement = ToolResultValue.is(value) ? { result: value } : value;
  return {
    result: settlement.result,
    output: settlement.output,
    events: [
      LLMEvent.toolResult({
        id: call.id,
        name: call.name,
        namespace: call.namespace,
        result: settlement.result,
        output: settlement.output,
        providerMetadata: call.providerMetadata
      })
    ]
  };
};

export { dispatch, runTools };
