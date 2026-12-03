# PorfCode

A fork of [OpenCode](https://github.com/anomalyco/opencode) whose CLI is compiled to a native binary by [Porffor](https://github.com/CanadaHonk/porffor), an ahead-of-time JavaScript compiler. GitHub Actions builds it. There is no Node.js, Bun or other JavaScript runtime in the binary.

The upstream `README.md` at the repository root is unchanged. This file and `.github/AGENTS.md` belong to the fork.

## Download

The latest build from `dev` is on the [`latest` prerelease](https://github.com/VibedByKaKi/PorfCode/releases/tag/latest). Each file is a bare executable, not an archive. `SHA256SUMS` lists their checksums.

| Platform | Download |
| --- | --- |
| Linux (x86_64, any CPU with SSE2) | [porfcode-linux-x64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-x64) |
| Linux (arm64) | [porfcode-linux-arm64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-arm64) |
| macOS (Apple Silicon, cross-built, not run) | [porfcode-macos-arm64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-macos-arm64) |
| macOS (Intel) | [porfcode-macos-x64](https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-macos-x64) |

```sh
curl -fLo porfcode https://github.com/VibedByKaKi/PorfCode/releases/download/latest/porfcode-linux-x64
chmod +x porfcode
./porfcode --version
```

The macOS binaries are not signed or notarized, so Gatekeeper blocks the first launch. Run `xattr -d com.apple.quarantine porfcode` once.

## Old CPUs and systems

The Linux x86_64 binary is compiled for the plain x86-64 baseline (`-march=x86-64`, SSE2 only), including ada and uWebSockets. The aim is to run on Core 2, Pentium Dual-Core, Athlon 64 X2 and Phenom II, the CPUs where the official OpenCode build dies with `Illegal instruction`. It has not been run on one of those CPUs or under an emulator of one, so that is unconfirmed. OpenSSL and the C library come from Alpine's packages and pick CPU features at run time. [legacy-cpu-agents](https://github.com/Ulmaria/legacy-cpu-agents) rebuilds Bun, which takes hours, to get the same result. Porffor emits C, so choosing the CPU target is a compiler flag.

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

These commands are also disabled and exit with "This command is not available in PorfCode":

| Command | Why |
| --- | --- |
| `porfcode` with no arguments (the terminal UI) | Porffor stops with a `TypeError` while compiling it. |
| `serve` | Porffor stops with a `TypeError` while compiling it. |
| `acp`, `mini` | Porffor segfaults while compiling them. |
| `upgrade`, `uninstall` | Upgrading would replace this binary with the official build. Neither makes sense here. |

Every other command is compiled in. `PORFCODE_DISABLED_COMMANDS` in `packages/cli/script/porfcode-build.ts` holds the list.

The native add-ons OpenCode loads at run time (terminal UI library, pty, file watcher, FFI) are not part of a Porffor binary either. Features that need them fail when used.

## Status

The binaries start and run the command-line framework. They cannot yet do the main job of OpenCode.

What works, checked by running `porfcode-macos-x64` and, in CI, each Linux and macOS binary on the runner that built it:

- `--version` prints `opencode2-node v<version>-porfcode`, and `--help` and `<command> --help` print usage.
- Commands that only read local state, such as `debug paths` and `service status`.

What fails:

- Almost every other command, including `run`, `models`, `auth list` and `session list`, first starts OpenCode's background server by running `serve`. Porffor alpha 27 cannot compile `serve` (it stops with `TypeError: Cannot get property of null` while generating code for the server package), so the command exits with `Server process exited with code 1` and "This command is not available in PorfCode".
- The terminal UI, for the same reason.

A working agent needs a Porffor release that compiles `serve`, or a change here that finds and removes whatever in the server package trips it. The macOS arm64 binary is cross-built on an Intel runner and has not been run at all. Nothing has been measured for speed.

## How it is built

The `porfcode` workflow (`.github/workflows/porfcode.yml`) runs on every push to `dev` that touches `porfcode/` or the workflow, and on demand.

1. `generate` installs Bun 1.4.5 and Porffor, then runs [`packages/cli/script/porfcode-build.ts`](../packages/cli/script/porfcode-build.ts). It reuses the Vite config from upstream's Node build, which already turns the TSX of the terminal UI into plain JavaScript. It writes one unminified ESM file per module under short hashed names, because Porffor crashes on the single 15 MB minified bundle and names its C units after the file path (which must stay under 255 bytes). It points the built-ins above at the stubs and the disabled commands at a handler that fails. Porffor then compiles the entry module with `porf c <entry> -o units/`. A directory output makes it write one C unit per module. A single C file is corrupted once it passes 100 MiB, and this one is over that.
2. Each `build` job compiles the units in parallel with [`porfcode/build.sh`](../porfcode/build.sh), using the flags `porf native` uses, and links them with the libraries Porffor needs: [ada](https://github.com/ada-url/ada) for URL parsing, [libuv](https://libuv.org/), OpenSSL, zlib, brotli and zstd. It also builds uWebSockets and uSockets, at the commit and with the patches Porffor pins, for its HTTP server. Linux builds run in an Alpine container and link statically. macOS builds link the Homebrew static libraries.
3. `release` deletes the `latest` release and tag, then recreates them as a prerelease with the binaries and `SHA256SUMS`.

Upstream's own workflows are disabled in this fork.

## Develop

Do not compile with Porffor on a developer machine except to debug CI. Every released binary comes from GitHub Actions. To change the build:

```sh
git clone https://github.com/VibedByKaKi/PorfCode
bun install --ignore-scripts
cd packages/cli && bun run script/porfcode-build.ts   # writes dist-porfcode/
cd dist-porfcode && porf c "$(cat ENTRY)" -o units/    # about 4 minutes
```

Bun 1.4.5 or later is required. Do not commit the lockfile change that `bun install` makes. To use another Porffor release, change `PORFFOR_TAG` in the workflow. Set `PORFCODE_STUB_MODULES` (a space-separated list, default `dgram sea sqlite punycode`) to stub more built-ins, and `PORFCODE_DISABLED_COMMANDS` to change which commands are left out.

When Porffor stops on a missing built-in, add a module with the same exports to `porfcode/shims`, add its name to the default list, and document it in the table above.

## Syncing with upstream

The default branch is `dev`, the same as upstream. Rebase it on `anomalyco/opencode` `dev` and keep the fork's changes confined to `porfcode/`, `packages/cli/script/porfcode-build.ts`, `.github/README.md`, `.github/AGENTS.md` and `.github/workflows/porfcode.yml`.

## License

MIT, as upstream. See `LICENSE`. Porffor is MIT, and the binaries embed ada (Apache-2.0 and MIT), libuv (MIT), OpenSSL (Apache-2.0) and uWebSockets (Apache-2.0).
