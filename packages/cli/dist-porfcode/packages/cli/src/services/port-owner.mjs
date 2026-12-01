import * as PortOwner from "./port-owner.mjs";
import { Service } from '../../../util/src/process.mjs';
import Net__default from 'node:net';
import { fnUntraced, map, orElseSucceed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';

const describe = fnUntraced(function* (port, hostname) {
  if (process.platform === "win32") return void 0;
  const appProcess = yield* Service;
  const run = (command2, args) => appProcess.run(make(command2, args, { stdin: "ignore", killSignal: "SIGKILL" }), {
    timeout: "1 second",
    maxOutputBytes: 4096
  }).pipe(
    map((result) => result.exitCode === 0 ? result.stdout.toString("utf8").trim() : ""),
    orElseSucceed(() => "")
  );
  const pid = listeners(yield* run("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fpn"])).find(
    (listener) => matches(listener.address, hostname)
  )?.pid;
  if (pid === void 0) return void 0;
  const command = (yield* run("ps", ["-o", "command=", "-p", pid])).replace(/\s+/g, " ");
  if (!command) return `PID ${pid}`;
  return `PID ${pid} (${command.length > 200 ? command.slice(0, 199) + "…" : command})`;
});
function listeners(output) {
  const found = [];
  let pid;
  for (const line of output.split("\n")) {
    if (line.startsWith("p")) pid = /^\d+$/.test(line.slice(1)) ? line.slice(1) : void 0;
    if (line.startsWith("n") && pid !== void 0)
      found.push({ pid, address: line.slice(1, line.lastIndexOf(":")).replace(/^\[(.*)\]$/, "$1") });
  }
  return found;
}
function matches(address, hostname) {
  const host = hostname?.replace(/^\[(.*)\]$/, "$1");
  if (host === void 0 || Net__default.isIP(host) === 0 || host === "0.0.0.0" || host === "::") return true;
  return address === "*" || address === host;
}

export { describe };
