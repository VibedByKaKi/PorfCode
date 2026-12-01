import * as SimulationRecording from "./recording.mjs";
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Writable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { Struct, Number, Literal, String, Union, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Header = Struct({
  type: Literal("header"),
  version: Literal(1),
  cols: Number,
  rows: Number,
  encoding: Literal("base64")
});
const Output = Struct({
  type: Literal("output"),
  at_ms: Number,
  data: String
});
const Resize = Struct({
  type: Literal("resize"),
  at_ms: Number,
  cols: Number,
  rows: Number
});
Union([Header, Output, Resize]);
Struct({
  atMs: Number,
  action: Literals(["move", "down", "up", "click", "scroll"]),
  x: Number,
  y: Number
});
class Timeline extends Writable {
  isTTY = true;
  path;
  columns;
  rows;
  output;
  started = performance.now();
  timestamps = [];
  done;
  pointers;
  constructor(path, cols, rows, output) {
    super();
    this.path = path;
    this.columns = cols;
    this.rows = rows;
    this.output = output;
    this.on("error", () => {
    });
    output.on("error", (error) => this.destroy(error));
  }
  static async create(path, cols, rows) {
    await mkdir(dirname(path), { recursive: true });
    const output = createWriteStream(path);
    const timeline = new Timeline(path, cols, rows, output);
    await new Promise((resolve, reject) => {
      output.write(
        `${JSON.stringify({ type: "header", version: 1, cols, rows, encoding: "base64" })}
`,
        (error) => error ? reject(error) : resolve()
      );
    });
    return timeline;
  }
  getColorDepth() {
    return 24;
  }
  write(chunk, encoding, callback) {
    if (!this.writableEnded) {
      this.timestamps.push(this.elapsed());
      if (typeof encoding === "function") return super.write(chunk, encoding);
      if (encoding === void 0) return super.write(chunk, callback);
      return super.write(chunk, encoding, callback);
    }
    const done = typeof encoding === "function" ? encoding : callback;
    queueMicrotask(() => done?.(null));
    return true;
  }
  _write(chunk, _encoding, callback) {
    this.writeOutput(chunk, this.timestamps.shift() ?? this.elapsed(), callback);
  }
  _final(callback) {
    this.writeOutput(Buffer.alloc(0), this.elapsed(), (error) => {
      if (error) return callback(error);
      this.output.end();
      this.pointers?.end();
      void Promise.all(this.streams().map((stream) => finished(stream, { cleanup: true }))).then(
        () => callback(),
        callback
      );
    });
  }
  _destroy(error, callback) {
    const streams = this.streams();
    const closed = streams.map((stream) => finished(stream, { cleanup: true }));
    streams.forEach((stream) => stream.destroy());
    void Promise.allSettled(closed).then(() => callback(error));
  }
  finish() {
    if (this.done) return this.done;
    this.end();
    this.done = finished(this, { cleanup: true }).then(() => this.path);
    return this.done;
  }
  resize(cols, rows) {
    if (this.writableEnded) return;
    const event = { type: "resize", at_ms: this.elapsed(), cols, rows };
    this.output.write(`${JSON.stringify(event)}
`);
  }
  // Input and terminal output share one monotonic clock. A sidecar leaves
  // the existing terminal timeline readable by older Drive releases.
  pointer(action, x, y) {
    if (this.writableEnded || this.destroyed) return;
    if (!this.pointers) {
      this.pointers = createWriteStream(`${this.path.replace(/\.jsonl$/, "")}.pointers.jsonl`);
      this.pointers.on("error", (error) => this.destroy(error));
    }
    this.pointers.write(`${JSON.stringify({ atMs: this.elapsed(), action, x, y })}
`);
  }
  streams() {
    return this.pointers ? [this.output, this.pointers] : [this.output];
  }
  elapsed() {
    return Math.max(0, Math.round(performance.now() - this.started));
  }
  writeOutput(data, at_ms, callback) {
    const event = {
      type: "output",
      at_ms,
      data: data.toString("base64")
    };
    this.output.write(`${JSON.stringify(event)}
`, callback);
  }
}

export { Header, Output, Resize, Timeline };
