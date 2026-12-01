import { isForbiddenError, isInvalidRequestError, isMachineNotFoundError, isConflictError } from '../../../../../client/src/promise/generated/types.mjs';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { MACHINE_LINK_PATH } from '../../../../../protocol/src/groups/machine.mjs';
import { EOL } from 'node:os';
import { Standalone, Server } from '../../commands.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { read } from '../../../services/service-config.mjs';
import { isLoopback } from '../../../services/service-urls.mjs';
import { errorMessage } from '../../../util/error.mjs';
import { sync, fn, serviceOption, fail, map } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrElse, flatten, isNone } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const ensureMachineClient = fn("cli.machine.client")(function* () {
  const standalone = yield* serviceOption(Standalone);
  if (getOrElse(standalone, () => false))
    return yield* fail(
      new Error("--standalone starts a server for this command only; a machine needs one that keeps running.")
    );
  const serverFlag = yield* serviceOption(Server).pipe(map(flatten));
  if (isNone(serverFlag) && (yield* read()).disabled === true)
    return yield* fail(
      new Error("Managing machines requires the background service; run `opencode service unset disabled` first.")
    );
  const server = yield* resolve();
  return make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) });
});
function machineReach(urls) {
  const parsed = urls.map((raw) => {
    const url = new URL(MACHINE_LINK_PATH, raw);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    return { href: url.href, loopback: isLoopback(url.hostname) };
  });
  const ordered = [...parsed.filter((entry) => !entry.loopback), ...parsed.filter((entry) => entry.loopback)];
  return [...new Set(ordered.map((entry) => entry.href))].map((url) => ({ type: "url", url }));
}
function formatMachineAdd(input) {
  if (!input.tty) return input.join + EOL;
  const addresses = input.reach.length ? input.reach.map((entry) => `  ${entry.type === "iroh" ? "iroh" : entry.url}`) : ["  (none)"];
  const access = input.reach.some((entry) => entry.type === "iroh") ? "Works from any network." : input.reach.some((entry) => entry.type === "url" && !isLoopback(new URL(entry.url).hostname)) ? "Works from computers that can reach one of these addresses." : "Only works on this computer. Pass --url with an address other computers can reach.";
  return [
    `Machine: ${input.name}`,
    formatExpiry(input.expires, input.now),
    "",
    input.join,
    "",
    access,
    "Addresses:",
    ...addresses
  ].join(EOL) + EOL;
}
function formatMachineList(machines) {
  if (machines.length === 0) return "No machines added.";
  const nameWidth = Math.max(...machines.map((machine) => machine.id.length));
  const statusWidth = Math.max(...machines.map((machine) => machine.status.type.length));
  return machines.map((machine) => {
    const details = formatMachineDetails(machine.status);
    if (!details) return `${machine.id.padEnd(nameWidth)}  ${machine.status.type}`;
    return `${machine.id.padEnd(nameWidth)}  ${machine.status.type.padEnd(statusWidth)}  ${details}`;
  }).join(EOL);
}
function formatMachineDetails(status) {
  if (status.type === "online") {
    const connection = status.connection;
    const route = connection?.type === "iroh" ? connection.route : void 0;
    const carrier = connection ? [connection.type, route?.path, route && `${Math.round(route.rtt)}ms`].filter((part) => part).join(" ") : void 0;
    return [`${status.os}/${status.arch}`, carrier].filter((part) => part !== void 0).join("  ");
  }
  if (status.type !== "incompatible") return void 0;
  const reason = status.reason;
  if (reason.type === "protocol-error")
    return "worker sent a first message this server can't read; update opencode-worker on that machine";
  const update = reason.worker < reason.server ? "update opencode-worker on that machine" : "update OpenCode on this server";
  return `worker speaks protocol ${reason.worker}, this server needs ${reason.server}; ${update}`;
}
function formatMachineError(error, name) {
  if (isForbiddenError(error)) {
    return "Machines are experimental and disabled on this server. Turn them on with OPENCODE_FLAGS=machines or experimental.machines: true in your config.";
  }
  if (isInvalidRequestError(error) && error.kind === "invalid_name") {
    const label = name === void 0 ? "That name" : JSON.stringify(name);
    return `${label} is not a valid machine name. Use lowercase letters, digits, and hyphens, starting with a letter, 2 to 63 characters, and not "local".`;
  }
  if (isMachineNotFoundError(error)) return `No machine named ${JSON.stringify(name ?? error.machine)}.`;
  if (isConflictError(error)) {
    const target = name ?? error.resource;
    const label = target === void 0 ? "This machine" : `Machine ${JSON.stringify(target)}`;
    return `${label} is already paired. Pass --replace to issue a new join string; once the new computer joins, the computer currently paired stops being able to connect.`;
  }
  return errorMessage(error);
}
function reportMachineError(error, name) {
  return sync(() => {
    process.stderr.write(formatMachineError(error, name) + EOL);
    process.exitCode = 1;
  });
}
function formatExpiry(expires, now = Date.now()) {
  const remaining = Math.max(0, expires - now);
  const minutes = Math.round(remaining / 6e4);
  const at = new Date(expires).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (minutes === 0) return `Expires in less than a minute (at ${at}).`;
  return `Expires in ${minutes} ${minutes === 1 ? "minute" : "minutes"} (at ${at}).`;
}

export { ensureMachineClient, formatMachineAdd, formatMachineError, formatMachineList, machineReach, reportMachineError };
