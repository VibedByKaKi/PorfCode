import * as UI from "./ui.mjs";
import { EOL } from 'node:os';

const Style = {
  TEXT_DIM: "\x1B[90m",
  TEXT_NORMAL: "\x1B[0m",
  TEXT_WARNING_BOLD: "\x1B[93m\x1B[1m",
  TEXT_DANGER_BOLD: "\x1B[91m\x1B[1m"
};
function println(...message) {
  process.stderr.write(message.join(" ") + EOL);
}
let blank = false;
function empty() {
  if (blank) return;
  println(Style.TEXT_NORMAL);
  blank = true;
}
function error(message) {
  if (message.startsWith("Error: ")) message = message.slice("Error: ".length);
  println(Style.TEXT_DANGER_BOLD + "Error: " + Style.TEXT_NORMAL + message);
}

export { Style, empty, error, println };
