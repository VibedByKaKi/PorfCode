import { isRecord } from '../../../util/src/record.mjs';
import '../../../util/src/fs-util.mjs';
import '../../../util/src/npm.mjs';
import '../../../util/src/process.mjs';
import { which } from '../util/which.mjs';
import { gen, orElseSucceed, forEach, option, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';

const WEB_EXTENSIONS = [
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".sass",
  ".less",
  ".vue",
  ".svelte",
  ".json",
  ".jsonc",
  ".yaml",
  ".yml",
  ".toml",
  ".xml",
  ".md",
  ".mdx",
  ".graphql",
  ".gql"
];
function make(input) {
  const disabled = false;
  const findExecutable = (name) => which(name, void 0, input.bin);
  const findUp = (target) => input.fs.findUp(target, input.directory, input.worktree);
  const readText = (file) => input.fs.readFileString(file).pipe(orElseSucceed(() => ""));
  const commandOutput = (command) => input.processes.run(
    make$1(command[0], command.slice(1), {
      cwd: input.directory,
      extendEnv: true,
      stdin: "ignore"
    })
  ).pipe(option);
  const gofmt = executable("gofmt", [".go"], ["-w", "$FILE"], findExecutable);
  const mix = executable(
    "mix",
    [".ex", ".exs", ".eex", ".heex", ".leex", ".neex", ".sface"],
    ["format", "$FILE"],
    findExecutable
  );
  const prettier = {
    name: "prettier",
    environment: { BUN_BE_BUN: "1" },
    extensions: WEB_EXTENSIONS,
    enabled: gen(function* () {
      for (const file of yield* findUp("package.json")) {
        if (!hasDependency(yield* input.fs.readJson(file), "prettier")) continue;
        const bin = yield* input.npm.which("prettier");
        if (bin) return [bin, "--write", "$FILE"];
      }
      return disabled;
    }).pipe(orElseSucceed(() => disabled))
  };
  const oxfmt = {
    name: "oxfmt",
    environment: { BUN_BE_BUN: "1" },
    extensions: [".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts"],
    enabled: gen(function* () {
      for (const file of yield* findUp("package.json")) {
        if (!hasDependency(yield* input.fs.readJson(file), "oxfmt")) continue;
        const bin = yield* input.npm.which("oxfmt");
        if (bin) return [bin, "$FILE"];
      }
      return disabled;
    }).pipe(orElseSucceed(() => disabled))
  };
  const biome = {
    name: "biome",
    environment: { BUN_BE_BUN: "1" },
    extensions: WEB_EXTENSIONS,
    enabled: gen(function* () {
      const found = yield* forEach(["biome.json", "biome.jsonc"], findUp, { concurrency: "unbounded" });
      if (!found.some((items) => items.length > 0)) return disabled;
      const bin = yield* input.npm.which("@biomejs/biome");
      return bin ? [bin, "format", "--write", "$FILE"] : disabled;
    }).pipe(orElseSucceed(() => disabled))
  };
  const zig = executable("zig", [".zig", ".zon"], ["fmt", "$FILE"], findExecutable);
  const clang = {
    name: "clang-format",
    extensions: [".c", ".cc", ".cpp", ".cxx", ".c++", ".h", ".hh", ".hpp", ".hxx", ".h++", ".ino", ".C", ".H"],
    enabled: gen(function* () {
      if (!(yield* findUp(".clang-format")).length) return disabled;
      const match = findExecutable("clang-format");
      return match ? [match, "-i", "$FILE"] : disabled;
    }).pipe(orElseSucceed(() => disabled))
  };
  const ktlint = executable("ktlint", [".kt", ".kts"], ["-F", "$FILE"], findExecutable);
  const ruff = {
    name: "ruff",
    extensions: [".py", ".pyi"],
    enabled: gen(function* () {
      const bin = findExecutable("ruff");
      if (!bin) return disabled;
      for (const config of ["pyproject.toml", "ruff.toml", ".ruff.toml"]) {
        const found = yield* findUp(config);
        if (!found.length) continue;
        if (config !== "pyproject.toml" || (yield* readText(found[0])).includes("[tool.ruff]")) {
          return [bin, "format", "$FILE"];
        }
      }
      for (const dependency of ["requirements.txt", "pyproject.toml", "Pipfile"]) {
        const found = yield* findUp(dependency);
        if (found.length && (yield* readText(found[0])).includes("ruff")) return [bin, "format", "$FILE"];
      }
      return disabled;
    }).pipe(orElseSucceed(() => disabled))
  };
  const air = {
    name: "air",
    extensions: [".R"],
    enabled: gen(function* () {
      const bin = findExecutable("air");
      if (!bin) return disabled;
      const output = yield* commandOutput([bin, "--help"]);
      if (output._tag === "None" || output.value.exitCode !== 0) return disabled;
      const first = output.value.stdout.toString("utf8").split("\n")[0];
      return first.includes("R language") && first.includes("formatter") ? [bin, "format", "$FILE"] : disabled;
    })
  };
  const uv = {
    name: "uv",
    extensions: [".py", ".pyi"],
    enabled: gen(function* () {
      const bin = findExecutable("uv");
      if (!bin) return disabled;
      const output = yield* commandOutput([bin, "format", "--help"]);
      return output._tag === "Some" && output.value.exitCode === 0 ? [bin, "format", "--", "$FILE"] : disabled;
    })
  };
  const rubocop = executable("rubocop", [".rb", ".rake", ".gemspec", ".ru"], ["--autocorrect", "$FILE"], findExecutable);
  const standardrb = executable("standardrb", [".rb", ".rake", ".gemspec", ".ru"], ["--fix", "$FILE"], findExecutable);
  const htmlbeautifier = executable("htmlbeautifier", [".erb", ".html.erb"], ["$FILE"], findExecutable);
  const dart = executable("dart", [".dart"], ["format", "$FILE"], findExecutable);
  const ocamlformat = {
    name: "ocamlformat",
    extensions: [".ml", ".mli"],
    enabled: gen(function* () {
      if (!(yield* findUp(".ocamlformat")).length) return disabled;
      const match = findExecutable("ocamlformat");
      return match ? [match, "-i", "$FILE"] : disabled;
    }).pipe(orElseSucceed(() => disabled))
  };
  const terraform = executable("terraform", [".tf", ".tfvars"], ["fmt", "$FILE"], findExecutable);
  const latexindent = executable("latexindent", [".tex"], ["-w", "-s", "$FILE"], findExecutable);
  const gleam = executable("gleam", [".gleam"], ["format", "$FILE"], findExecutable);
  const shfmt = executable("shfmt", [".sh", ".bash"], ["-w", "$FILE"], findExecutable);
  const nixfmt = executable("nixfmt", [".nix"], ["$FILE"], findExecutable);
  const rustfmt = executable("rustfmt", [".rs"], ["$FILE"], findExecutable);
  const pint = {
    name: "pint",
    extensions: [".php"],
    enabled: gen(function* () {
      for (const file of yield* findUp("composer.json")) {
        const json = yield* input.fs.readJson(file);
        if (hasRecordKey(json, "require", "laravel/pint") || hasRecordKey(json, "require-dev", "laravel/pint")) {
          return ["./vendor/bin/pint", "$FILE"];
        }
      }
      return disabled;
    }).pipe(orElseSucceed(() => disabled))
  };
  const ormolu = executable("ormolu", [".hs"], ["-i", "$FILE"], findExecutable);
  const cljfmt = executable("cljfmt", [".clj", ".cljs", ".cljc", ".edn"], ["fix", "--quiet", "$FILE"], findExecutable);
  const dfmt = executable("dfmt", [".d"], ["-i", "$FILE"], findExecutable);
  return [
    gofmt,
    mix,
    oxfmt,
    prettier,
    biome,
    zig,
    clang,
    ktlint,
    ruff,
    air,
    uv,
    rubocop,
    standardrb,
    htmlbeautifier,
    dart,
    ocamlformat,
    terraform,
    latexindent,
    gleam,
    shfmt,
    nixfmt,
    rustfmt,
    pint,
    ormolu,
    cljfmt,
    dfmt
  ];
}
function executable(name, extensions, args, findExecutable) {
  return {
    name,
    extensions,
    enabled: sync(() => {
      const match = findExecutable(name);
      return match ? [match, ...args] : false;
    })
  };
}
function hasDependency(input, dependency) {
  return hasRecordKey(input, "dependencies", dependency) || hasRecordKey(input, "devDependencies", dependency);
}
function hasRecordKey(input, field, key) {
  if (!isRecord(input)) return false;
  return isRecord(input[field]) && key in input[field];
}

export { make };
