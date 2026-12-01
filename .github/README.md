# PorfCode

A fork of [OpenCode](https://github.com/anomalyco/opencode) whose CLI is compiled to a native binary by [Porffor](https://github.com/CanadaHonk/porffor), an ahead-of-time JavaScript compiler. GitHub Actions builds it. There is no Node.js, Bun or other JavaScript runtime in the binary.

The upstream `README.md` at the repository root is unchanged. This file and `.github/AGENTS.md` belong to the fork.

## Download

The latest build from `dev` is on the [`latest` prerelease](https://github.com/VibedByKaKi/PorfCode/releases/tag/latest). Each file is a bare executable, not an archive. `SHA256SUMS` lists their checksums.

| Platform | Download |
| --- | --- |
| Linux (x86_64, any CPU with SSE2) | [porfcode-linux-x64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-x64) |
| Linux (arm64) | [porfcode-linux-arm64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-arm64) |
| macOS (Apple Silicon) | [porfcode-macos-arm64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-macos-arm64) |
| macOS (Intel) | [porfcode-macos-x64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-macos-x64) |

```sh
curl -fLo porfcode https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-x64
chmod +x porfcode
./porfcode --version
```

The macOS binaries are not signed or notarized, so Gatekeeper blocks the first launch. Run `xattr -d com.apple.quarantine porfcode` once.

## Old CPUs and systems

The Linux x86_64 binary is built for the plain x86-64 baseline (`-march=x86-64`, SSE2 only). It does not need SSE4.2, POPCNT or AVX, so it runs on Core 2, Pentium Dual-Core, Athlon 64 X2 and Phenom II, the CPUs where the official OpenCode build dies with `Illegal instruction`. [legacy-cpu-agents](https://github.com/Ulmaria/legacy-cpu-agents) rebuilds Bun, which takes hours, to get the same result. Porffor emits C, so choosing the CPU target is a compiler flag.

The Linux binaries are static musl executables. They run on any kernel and any libc, with no glibc version to match. The macOS Intel binary is built with `-march=core2`.

Not covered:

- Windows. The C that Porffor emits uses POSIX headers (`sys/mman.h`, `termios.h`), and Porffor itself has no Windows build.
- 32-bit x86 and 32-bit ARM. Nothing in the build rules them out, but they are not built or tested.
- macOS before 11. The runners that build it are newer, and the system libraries it links are not built for older releases.

## What is disabled

Porffor alpha 27 does not implement every Node.js built-in the OpenCode CLI uses. Those imports point at stubs in [`porfcode/shims`](../porfcode/shims) that throw when called:

| Built-in | Effect |
| --- | --- |
| `node:sqlite` | Nothing that opens the database works, such as stored sessions. |
| `node:dgram` | UDP sockets are not available. |
| `node:sea` | The binary is never treated as a single-executable application, so no embedded assets are unpacked. |
| `node:punycode` | Internationalized domain names are not converted. |

The native add-ons OpenCode loads at run time (terminal UI library, pty, file watcher, FFI) are not part of a Porffor binary either. Features that need them fail when used. See [Status](#status) for what was run.

## Status

Porffor compiles the CLI (about 4,300 modules) to a single C file. The release workflow builds that file for each platform and runs `porfcode --version` and `porfcode --help` on the runner that built it. Nothing else is run in CI. The binary has not been used to talk to a model, open a terminal UI or run a session. Assume those paths are broken until the release notes say otherwise.

## How it is built

The `porfcode` workflow (`.github/workflows/porfcode.yml`) runs on every push to `dev` that touches `porfcode/` or the workflow, and on demand.

1. `generate` installs Bun 1.4.5 and Porffor, then runs [`packages/cli/script/porfcode-build.ts`](../packages/cli/script/porfcode-build.ts). It reuses the Vite config from upstream's Node build, which already turns the TSX of the terminal UI into plain JavaScript. It writes one ESM file per module, unminified, because Porffor crashes on the single 15 MB minified bundle. It points the built-ins above at the stubs. Porffor then compiles the entry module to `porfcode.c`.
2. Each `build` job compiles `porfcode.c` with [`porfcode/build.sh`](../porfcode/build.sh), together with the three libraries Porffor links: [ada](https://github.com/ada-url/ada) for URL parsing, [libuv](https://libuv.org/) for the event loop and OpenSSL for TLS. It also builds uWebSockets and uSockets, at the commit and with the patches Porffor pins, for its HTTP server. Linux builds run in an Alpine container and link statically. macOS builds link libuv and OpenSSL statically from Homebrew.
3. `release` deletes the `latest` release and tag, then recreates them as a prerelease with the binaries and `SHA256SUMS`.

Upstream's own workflows are disabled in this fork.

## Develop

Do not compile with Porffor on a developer machine except to debug CI. Every released binary comes from GitHub Actions. To change the build:

```sh
git clone https://github.com/VibedByKaKi/PorfCode
bun install --ignore-scripts
cd packages/cli && bun run script/porfcode-build.ts   # writes dist-porfcode/
cd dist-porfcode && porf c packages/cli/src/node/index.mjs -o porfcode.c
```

Bun 1.4.5 or later is required. `porf c` stops after generating C, which takes about 20 seconds. To use another Porffor release, change `PORFFOR_TAG` in the workflow. Set `PORFCODE_STUB_MODULES` (a space-separated list, default `dgram sea sqlite punycode`) to stub more built-ins.

When Porffor stops on a missing built-in, add a module with the same exports to `porfcode/shims`, add its name to the default list, and document it in the table above.

## Syncing with upstream

The default branch is `dev`, the same as upstream. Rebase it on `anomalyco/opencode` `dev` and keep the fork's changes confined to `porfcode/`, `packages/cli/script/porfcode-build.ts`, `.github/README.md`, `.github/AGENTS.md` and `.github/workflows/porfcode.yml`.

## License

MIT, as upstream. See `LICENSE`. Porffor is MIT, and the binaries embed ada (Apache-2.0 and MIT), libuv (MIT), OpenSSL (Apache-2.0) and uWebSockets (Apache-2.0).
