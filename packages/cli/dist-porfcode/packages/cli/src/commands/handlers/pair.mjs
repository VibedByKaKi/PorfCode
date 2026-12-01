import { log as T, cancel as De, confirm as ke } from '../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { EOL } from 'os';
import { Service } from '../../../../client/src/effect/service.mjs';
import { make } from '../../../../client/src/promise/client.mjs';
import { renderUnicodeCompact } from '../../../../util/src/qr.mjs';
import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { hostname } from '../../services/remote-tunnel.mjs';
import { read, set, options, acceptRemote } from '../../services/service-config.mjs';
import { isLoopback, serverURLs } from '../../services/service-urls.mjs';
import { isCancel as Vu } from '../../../../../node_modules/.bun/@clack_core@1.0.0-alpha.1/node_modules/@clack/core/dist/index.mjs';
import { fn, fail, tryPromise, promise, fnUntraced, gen, retry, timeoutOrElse } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { spaced } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';

const pair = handler(
  Commands.commands.pair,
  fn("cli.pair")(function* (input) {
    const config = yield* read();
    if (config.disabled === true)
      return yield* fail(
        new Error("Pairing requires the background service; run `opencode service unset disabled` first")
      );
    if (input.remote && isSome(input.url))
      return yield* fail(new Error("--remote cannot be combined with --url"));
    if (input.remote && config.remote === void 0) {
      if (!(yield* remoteConsent(config, input))) return;
      yield* set("remote", "true");
    }
    const endpoint = yield* Service.ensure(yield* options());
    const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
    const urls = yield* pairingURLs(client$1, input);
    const pairing = yield* tryPromise(() => client$1.server.pair());
    const links = urls.map((url2) => new URL(`/auth/connect/${pairing.code}`, url2).href);
    const remote = urls.filter((url2) => !isLoopback(new URL(url2).hostname));
    process.stdout.write(
      [
        "",
        `  Open a link to connect. Links work once and expire in ${Math.round(pairing.expires_in / 60)} minutes.`,
        "",
        ...links.length ? links.map((link) => `  ${link}`) : ["  (no server URLs)"],
        ...remote.length ? [
          "",
          // renderUnicodeCompact separates rows with "\n" on every platform, so splitting on EOL ("\r\n" on Windows) indents only the first row.
          renderUnicodeCompact(JSON.stringify({ code: pairing.code, urls: remote }), {
            border: 2
          }).split("\n").map((line) => "  " + line).join(EOL)
        ] : [],
        ""
      ].join(EOL) + EOL
    );
    if (input.remote || isSome(input.url)) return;
    const url = new URL(endpoint.url);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return;
    process.stderr.write(
      [
        `  Over SSH? Forward the port, then open the link on your machine:`,
        `  ssh -L ${url.port}:${url.hostname}:${url.port} <host>`,
        `  If port ${url.port} is busy locally, forward another port and use it in the link.`,
        "",
        "  To connect from other devices, run `opencode service set hostname 0.0.0.0`.",
        ""
      ].join(EOL) + EOL
    );
  })
);
const remoteWarning = [
  "This will expose your OpenCode server to the internet.",
  "Traffic is end-to-end encrypted, and access requires your server password.",
  "To pair locally instead, run `opencode pair` without the --remote flag."
].join(EOL);
const terminalPrompt = {
  interactive: () => Boolean(process.stdin.isTTY && process.stdout.isTTY),
  confirm: () => ke({ message: "Expose your server to the internet?", initialValue: true })
};
const remoteConsent = fn("cli.pair.remote-consent")(function* (config, input, terminal = terminalPrompt) {
  if (config.remote !== void 0 || config.remoteAccepted === true) return true;
  if (!input.yes && !terminal.interactive()) {
    process.stderr.write([remoteWarning, "Run interactively or pass --yes to continue."].join(EOL) + EOL);
    process.exitCode = 1;
    return false;
  }
  T.warn(remoteWarning);
  if (!input.yes) {
    const accepted = yield* promise(terminal.confirm);
    if (Vu(accepted)) {
      De("Remote access was not enabled. To pair locally, run `opencode pair`.");
      process.exitCode = 130;
      return false;
    }
    if (accepted !== true) {
      T.info("Remote access was not enabled. To pair locally, run `opencode pair`.");
      return false;
    }
  }
  yield* acceptRemote();
  return true;
});
const pairingURLs = fnUntraced(function* (client, input) {
  if (input.remote) return [yield* remoteURL(client)];
  return yield* serverURLs(client, input.url);
});
const remoteURL = fnUntraced(function* (client) {
  const tunnelURL = gen(function* () {
    const route = (yield* read()).remote?.route;
    const hostname$1 = route === void 0 ? void 0 : yield* hostname(route);
    const info = yield* tryPromise(() => client.server.info());
    const url = info.urls.find((candidate) => hostname$1 !== void 0 && new URL(candidate).hostname === hostname$1);
    if (url === void 0) return yield* fail(new Error("Remote tunnel is not ready"));
    return url;
  });
  return yield* tunnelURL.pipe(
    retry({ schedule: spaced("1 second") }),
    timeoutOrElse({
      duration: "3 minutes",
      orElse: () => fail(
        new Error(
          [
            "Timed out waiting for the remote tunnel; run `opencode pair --remote` again to retry.",
            // The service may not inherit the shell's environment, and Bun ignores the Windows system (WinINET) proxy.
            "Behind an HTTP proxy, give the background service its address with `opencode service set env HTTPS_PROXY <url>` (and `NO_PROXY` for hosts to reach directly)."
          ].join(EOL)
        )
      )
    })
  );
});

export { pair as default, remoteConsent, remoteWarning };
