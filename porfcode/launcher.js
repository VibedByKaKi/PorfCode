// PorfCode launcher, compiled with Porffor. The full OpenCode CLI does not compile with Porffor yet
// (see .github/README.md), so this binary only answers --version and --help.
const version = "__VERSION__";
const args = process.argv.slice(2);

if (args.includes("--version") || args.includes("-v")) {
  console.log(version);
} else if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
  console.log("PorfCode " + version + " (OpenCode compiled with Porffor)");
  console.log("");
  console.log("This build only prints its version and this help text. Porffor alpha 27 cannot compile");
  console.log("the full OpenCode CLI yet. See https://github.com/VibedByKaKi/PorfCode");
} else {
  console.log("porfcode: the full OpenCode CLI is not available in this build.");
  console.log("Run 'porfcode --help' for details.");
  process.exit(1);
}
