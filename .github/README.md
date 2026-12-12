[![](https://shields.kaki87.net/github/stars/anomalyco/opencode?label=upstream)](https://github.com/anomalyco/opencode)

[![](https://shields.kaki87.net/badge/github.com-main-blue?style=flat&logo=github)](https://github.com/VibedByKaKi/PorfCode)
[![](https://shields.kaki87.net/github/stars/VibedByKaKi/PorfCode)](https://github.com/VibedByKaKi/PorfCode)

# VibedByKaKi/PorfCode

A fork of [OpenCode](https://github.com/anomalyco/opencode) whose CLI is compiled to a native binary by [Porffor](https://github.com/CanadaHonk/porffor), an ahead-of-time JavaScript compiler. GitHub Actions builds it. There is no Node.js, Bun or other JavaScript runtime in the binary.

The upstream `README.md` at the repository root is unchanged. This file and `.github/AGENTS.md` belong to the fork.

[![](assets/get-it-on-github.png)](https://github.com/VibedByKaKi/PorfCode/releases/tag/latest)

## Download

The latest build from `dev` is on the [`latest` prerelease](https://github.com/VibedByKaKi/PorfCode/releases/tag/latest). Each file is a bare executable, not an archive. `SHA256SUMS` lists their checksums.

| Platform | Download |
| --- | --- |
| Linux (x86_64, any CPU with SSE2) | [porfcode-linux-x64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-x64) |
| Linux (arm64) | [porfcode-linux-arm64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-arm64) |
| macOS (Apple Silicon, cross-built) | [porfcode-macos-arm64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-macos-arm64) |
| macOS (Intel) | [porfcode-macos-x64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-macos-x64) |

```sh
curl -fLo porfcode https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-x64
chmod +x porfcode
./porfcode --version
```

The macOS binaries are not signed or notarized, so Gatekeeper blocks the first launch. Run `xattr -d com.apple.quarantine porfcode` once.

## Old CPUs and systems

The Linux x86_64 binary is compiled for the plain x86-64 baseline (`-march=x86-64`, SSE2 only), including ada and uWebSockets. The aim is to run on Core 2, Pentium Dual-Core, Athlon 64 X2 and Phenom II, the CPUs where the official OpenCode build dies with `Illegal instruction`. [legacy-cpu-agents](https://github.com/Ulmaria/legacy-cpu-agents) rebuilds Bun, which takes hours, to get the same result. Porffor emits C, so choosing the CPU target is a compiler flag.

What was checked, by the `verify` workflow (run on demand) against the published binary:

- Under QEMU user-mode emulation of a Core 2 (`-cpu Conroe`, which has no SSE4.1, SSE4.2 or AVX), `--version`, `auth list` (which starts the background server and queries SQLite), `models` (a live TLS fetch) and `session list` all exit 0.
- The full mock agent turn from the Status section (local model discovery, a session, the streamed chat request and the answer) also passes on emulated Conroe, Penryn and Opteron_G1 (an AMD K8-class model with no SSSE3). That runs the background server on the same emulated CPU.
- A scan of the binary's disassembly still finds instructions beyond the baseline: about 3,700 `vpshufb`, 3,300 `vpxor`, 2,300 `vmovdqu` and a few `pinsrd`, 10,244 in total by that scan. They come from the C library code that Porffor's output links (OpenSSL, ada's SIMD code, Alpine's libraries), which pick an implementation at run time from the CPU's features. None of them ran in those tests. A code path that skips that check would die with `Illegal instruction` on an old CPU, and this has not been ruled out. It has not been run on a real old CPU either.

The Linux binaries are static musl executables. They run on any kernel and any libc, with no glibc version to match. The macOS Intel binary is built with `-march=core2`.

Not covered:

- Windows. The C that Porffor emits uses POSIX headers (`sys/mman.h`, `termios.h`), and Porffor itself has no Windows build.
- 32-bit x86 and 32-bit ARM. Nothing in the build rules them out, but they are not built or tested.
- macOS before 11. The runners that build it are newer, and the system libraries it links are not built for older releases.

## What this fork changes

Porffor alpha 27 lacks several things the OpenCode CLI uses. The build replaces them at compile time, mostly in [`packages/cli/script/porfcode-build.ts`](../packages/cli/script/porfcode-build.ts):

| Missing in Porffor | What PorfCode does |
| --- | --- |
| `node:sqlite` | A real implementation in [`porfcode/shims/sqlite.mjs`](../porfcode/shims/sqlite.mjs), written as C blocks over the SQLite library. It covers what OpenCode uses (`exec`, `prepare`, `get`, `all`, `run`, `columns`, transactions, BigInt reads). User functions, sessions, backup and extension loading are not implemented. |
| `node:dgram`, `node:sea`, `node:punycode` | Stubs in [`porfcode/shims`](../porfcode/shims) that throw when called. UDP is unavailable, and no embedded assets are unpacked. |
| `DecompressionStream` | The model catalog is gunzipped with `node:zlib` instead. |
| `MessagePort` | A placeholder class, so undici's web-IDL setup loads. |
| WebAssembly | Image resizing is off: the module that locates the resizer's `.wasm` file returns a placeholder path. |
| BigInts over about 65,000 bits | The script sandbox's size limit is lowered to 2^15 bits so it can load. |
| `stream/consumers`, `process.stdin.destroy` | Piped stdin is read with `readFileSync(0)`, and the missing method is skipped. |

The native add-ons OpenCode loads at run time (terminal UI library, pty, file watcher, FFI) are not part of a Porffor binary. Features that need them fail when used. The file watcher is one: the server logs "watcher backend not supported".

`upgrade` and `uninstall` are disabled and exit with "This command is not available in PorfCode". Upgrading would replace this binary with the official build. `PORFCODE_DISABLED_COMMANDS` in the build script holds the list.

Porffor itself is patched in CI ([`porfcode/porffor.patch`](../porfcode/porffor.patch)). The released alpha-27 binary stops with a `TypeError` on the server code, so CI compiles Porffor's source with Bun. The patch gives the heap 4 KiB of slack past its committed end, and makes the garbage collector skip a conservative root that only looks like a closure environment. Without those, the server died with a bus error in the collector.

## Status

Checked on the published binaries. The macOS Intel binary was run by hand, and the Linux x86_64 binary by the [`verify`](workflows/verify.yml) workflow, which anyone can re-run from the Actions tab:

- **Commands:** `--version`, `--help`, `auth list`, `session list`, `debug paths` and `models` work. `models` fetches the live model list over TLS.
- **A complete agent turn:** the workflow starts a stand-in for Ollama on localhost ([`porfcode/mock-ollama.py`](../porfcode/mock-ollama.py)), and `porfcode run --model ollama/mock:latest "Reply with the single word pong"` exits 0 and prints `pong`. That covers local model discovery, the background server, the SQLite database, session creation, the event stream, the streamed chat request and the rendered answer. The mock saw the discovery calls and two chat requests.
- **A real model:** the [`verify-real-model`](workflows/verify-real-model.yml) workflow installs Ollama on a runner, pulls `qwen2.5:0.5b`, and `porfcode run --model ollama/qwen2.5:0.5b "What is the capital of France? Answer with one word."` exits 0 and prints `Paris`. That is a genuine model reply through OpenCode's Ollama provider.
- **Hosted providers:** nothing has been run against Anthropic, OpenAI or other paid services with a valid key. Against OpenCode's own free models the request reaches the service and its answer is shown, but from GitHub's runner addresses every free model replied "Free usage limit reached". With a deliberately fake `ANTHROPIC_API_KEY`, Anthropic's API answered `invalid x-api-key`.
- **An emulated Core 2** (QEMU `-cpu Conroe`, no SSE4.1, SSE4.2 or AVX): `--version`, `auth list`, `models` (a TLS fetch, so OpenSSL's CPU-dispatched code runs) and `session list` all exit 0.
- **Speed and memory** on a GitHub Linux runner: `--version` takes 0.06 to 0.12 s and 144 MB of resident memory. `auth list`, which also starts the background server, takes 1.5 to 5.3 s and 148 MB.

Known gaps:

- **The terminal UI does not work, and cannot in this form.** `porfcode` with no arguments starts the background server and then stops with "Failed to initialize OpenTUI render library: Cannot find package '@opentui/core-linux-x64'". The renderer is `libopentui.so`, a dynamically linked glibc shared library (checked in the npm package), and the Linux binaries are static musl executables, which cannot load shared libraries. Supporting it would mean giving up the single static binary: a dynamic glibc build that ships the library beside it, and an extra FFI path through Porffor that has not been tried. Use `run`, or `serve` with another client.
- **The macOS arm64 binary is cross-built on an Intel runner.** It was run on a hosted Apple Silicon runner by the [`verify-arm64`](workflows/verify-arm64.yml) workflow: `--version`, `auth list` and the mock agent turn all pass, and the terminal UI fails the same way as on Linux. GitHub's arm64 runners are often unavailable to this account, so that workflow can sit queued and fail for lack of a machine. Re-run it until it gets one.
- **Real old CPUs.** Nothing has run on one. See the section above for the instructions that remain in the binary.
- **Proxies that inspect TLS.** Porffor reads a PEM bundle, not the macOS keychain, so a corporate root CA has to be given with `NODE_EXTRA_CA_CERTS`. Behind such a proxy, fetching the live model list fails with "self-signed certificate in certificate chain", and OpenCode falls back to the bundled catalog.
- **Size.** The binaries are 150 to 330 MB, because the whole OpenCode program is compiled in. The macOS ones also carry symbols. The units are compiled at `-O1` on Linux and `-O0` on macOS to keep the build under the runners' time limits.

## How it is built

The `porfcode` workflow (`.github/workflows/porfcode.yml`) runs on every push to `dev` that touches `porfcode/` or the workflow, and on demand.

1. `generate` installs Bun 1.4.5 and gets Porffor's source, then runs [`packages/cli/script/porfcode-build.ts`](../packages/cli/script/porfcode-build.ts). It reuses the Vite config from upstream's Node build, which already turns the TSX of the terminal UI into plain JavaScript. It writes one unminified ESM file per module under short hashed names, because Porffor crashes on the single 15 MB minified bundle and names its C units after the file path (which must stay under 255 bytes). It points the built-ins above at the stubs and the disabled commands at a handler that fails. Porffor, patched and run from its source by Bun, then compiles the entry module with `bun runtime/index.js c <entry> -o units/`. A directory output makes it write one C unit per module. A single C file is corrupted once it passes 100 MiB, and this one is over that.
2. Each `build` job compiles the units in parallel with [`porfcode/build.sh`](../porfcode/build.sh), using the flags `porf native` uses, and links them with the libraries Porffor needs: [ada](https://github.com/ada-url/ada) for URL parsing, [libuv](https://libuv.org/), OpenSSL, zlib, brotli, zstd and SQLite. It also builds uWebSockets and uSockets, at the commit and with the patches Porffor pins, for its HTTP server. Linux builds run in an Alpine container and link statically. macOS builds link the Homebrew static libraries.
3. `release` deletes the `latest` release and tag, then recreates them as a prerelease with the binaries and `SHA256SUMS`. On one run GitHub refused that step with HTTP 403 for the workflow token and the release was missing for a while. It was published by hand from the same build artifacts. A probe workflow could not reproduce the refusal, so it looks transient. The step now retries the creation, creates the release before uploading the large files, and the next full run published normally.

Upstream's own workflows are disabled in this fork.

## Develop

Do not compile with Porffor on a developer machine except to debug CI. Every released binary comes from GitHub Actions. To change the build:

```sh
git clone https://github.com/VibedByKaKi/PorfCode
bun install --ignore-scripts
cd packages/cli && bun run script/porfcode-build.ts   # writes dist-porfcode/
cd dist-porfcode && bun /path/to/porffor/runtime/index.js c "$(cat ENTRY)" -o units/   # about 4 minutes, with porfcode/porffor.patch applied to Porffor
```

Bun 1.4.5 or later is required. Do not commit the lockfile change that `bun install` makes. To use another Porffor release, change `PORFFOR_TAG` in the workflow and check that `porfcode/porffor.patch` still applies. Set `PORFCODE_STUB_MODULES` (a space-separated list, default `dgram sea sqlite punycode`) to stub more built-ins, and `PORFCODE_DISABLED_COMMANDS` to change which commands are left out.

When Porffor stops on a missing built-in, add a module with the same exports to `porfcode/shims`, add its name to the default list, and document it in the table above.

## Syncing with upstream

The default branch is `dev`, the same as upstream. Rebase it on `anomalyco/opencode` `dev` and keep the fork's changes confined to `porfcode/`, `packages/cli/script/porfcode-build.ts`, `.github/README.md`, `.github/AGENTS.md` and `.github/workflows/porfcode.yml`.

## License

MIT, as upstream. See `LICENSE`. Porffor is MIT, and the binaries embed ada (Apache-2.0 and MIT), libuv (MIT), OpenSSL (Apache-2.0) and uWebSockets (Apache-2.0).
