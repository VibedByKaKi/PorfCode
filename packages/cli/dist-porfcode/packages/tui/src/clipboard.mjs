import '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createClipboard2, createHostClipboard2, decodePasteBytes2, createRendererClipboardAdapter2 } from '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function createTuiClipboard(renderer) {
  return createClipboardAdapter(
    createClipboard2({
      host: createHostClipboard2(),
      terminal: createRendererClipboardAdapter2(renderer)
    })
  );
}
function createClipboardAdapter(clipboard) {
  return {
    async read() {
      const result = await clipboard.read({
        preferredTypes: ["image/png", "text/plain"],
        selection: "clipboard"
      });
      if (result.status !== "read") {
        if (result.status === "failed") throw result.error;
        if (result.status === "timed-out") throw new Error("Clipboard read timed out");
        if (result.status === "unsupported") throw new Error("Clipboard read is not supported on this system");
        if (result.status === "limit-exceeded") {
          throw new RangeError("Clipboard content exceeded configured read or image conversion limits");
        }
        return void 0;
      }
      if (result.representation.mimeType === "image/png") {
        return {
          data: Buffer.from(result.representation.bytes).toString("base64"),
          mime: result.representation.mimeType
        };
      }
      if (result.representation.mimeType === "text/plain") {
        if (result.representation.bytes.length === 0) return void 0;
        return {
          data: decodePasteBytes2(result.representation.bytes),
          mime: result.representation.mimeType
        };
      }
      throw new Error(`Unexpected clipboard MIME type: ${result.representation.mimeType}`);
    },
    async write(text) {
      const result = await clipboard.writeText(text.replaceAll("\0", ""), {
        destination: "all-available",
        selection: "clipboard"
      });
      if (result.host.status === "written" || result.terminal.status === "attempted") return;
      if (result.host.status === "failed") throw result.host.error;
      throw new Error(`Clipboard write failed (host: ${result.host.status}, terminal: ${result.terminal.status})`);
    },
    dispose() {
      return clipboard.dispose();
    }
  };
}

export { createClipboardAdapter, createTuiClipboard };
