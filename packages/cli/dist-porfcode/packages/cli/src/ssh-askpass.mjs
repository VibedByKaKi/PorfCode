import { gen, catchReason, void as void_, scoped, timeout, orElseSucceed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, NumberFromString, isInt, isGreaterThan, isLessThanOrEqualTo, fromJsonString, Struct, NullOr, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Stdio } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stdio.mjs';
import { makeNet } from '../../../node_modules/.bun/@effect_platform-node-shared@4.1.0_2155bb14b3e64f80/node_modules/@effect/platform-node-shared/dist/NodeSocket.mjs';
import { readerBytes } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';
import { make, run } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const Response = fromJsonString(Struct({ value: NullOr(String) }));
const Port = NumberFromString.check(isInt(), isGreaterThan(0), isLessThanOrEqualTo(65535));
const askpass = gen(function* () {
  const port = yield* decodeUnknownEffect(Port)(process.env.OPENCODE_SSH_ASKPASS_PORT);
  const stdio = yield* Stdio;
  const socket = yield* makeNet({ host: "127.0.0.1", port });
  const pull = yield* readerBytes(socket);
  const writer = yield* socket.writer;
  yield* writer.write(
    JSON.stringify({
      token: process.env.OPENCODE_SSH_ASKPASS_TOKEN,
      text: process.argv.slice(2).join(" "),
      confirm: process.env.SSH_ASKPASS_PROMPT === "confirm"
    }) + "\n"
  );
  const decoder = new TextDecoder();
  const response = { text: "" };
  yield* gen(function* () {
    while (true) for (const chunk of yield* pull) response.text += decoder.decode(chunk, { stream: true });
  }).pipe(catchReason("SocketError", "SocketCloseError", () => void_));
  const result = yield* decodeUnknownEffect(Response)(response.text);
  if (result.value === null) return 1;
  yield* make(result.value + "\n").pipe(run(stdio.stdout({ endOnDone: false })));
  return 0;
}).pipe(
  scoped,
  timeout("5 minutes"),
  orElseSucceed(() => 1)
);

export { askpass };
