import { useRenderer, createElement, setProp, insert, createComponent as createComponent2, use, effect, extend } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { EmbeddedTerminalRenderable } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import '../../../schema/src/worktree.mjs';
import '../../../schema/src/session-id.mjs';
import '../../../schema/src/session-message.mjs';
import { createSignal, createEffect, onCleanup, onMount, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { decodePersistentPtyMessage, persistentPtyFrame } from '../../../client/src/solid/pty.mjs';
import '../../../theme/src/tui/schema.mjs';
import { rgbToOklch } from '../../../theme/src/tui/color.mjs';
import '../../../theme/src/tui/v1-migrate.mjs';
import '../../../theme/src/tui/resolve.mjs';
import { useClient } from '../context/client.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useSessionTerminals } from '../context/session-terminals.mjs';
import { useTheme, useThemes } from '../context/theme.mjs';
import { errorMessage } from '../util/error.mjs';
import { isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

extend({
  embeddedTerminal: EmbeddedTerminalRenderable
});
function TerminalPane(props) {
  const client = useClient();
  const keymap = Keymap.use();
  const leader = Keymap.useLeaderActive();
  const theme = useTheme();
  const themes = useThemes();
  const renderer = useRenderer();
  const terminals = useSessionTerminals();
  const [failure, setFailure] = createSignal();
  const attachmentID = crypto.randomUUID();
  const stream = [];
  const pendingInput = [];
  let terminal;
  let socket;
  let attached = false;
  let controller = false;
  let restored = false;
  let wantsControl = false;
  let disposed = false;
  let exited = false;
  let size;
  let canonicalSize;
  let terminalSize;
  let lastIntermediateRender = 0;
  let terminalTheme;
  let waitingSize;
  const setCanonicalSize = (value) => {
    canonicalSize = value;
    if (!terminal) return;
    terminal.width = value.cols;
    terminal.height = value.rows;
  };
  const applyTerminalTheme = () => {
    if (terminalTheme) terminal?.write(terminalTheme);
  };
  const send = (data) => {
    if (attached && socket?.readyState === WebSocket.OPEN) socket.send(data);
  };
  const interact = () => {
    if (!restored) {
      wantsControl = true;
      return;
    }
    if (!size) return;
    send(persistentPtyFrame(size));
  };
  createEffect(() => {
    if (props.resizing) interact();
  });
  const sendInput = (data) => {
    if (!restored) {
      pendingInput.push(data);
      return;
    }
    if (size) send(persistentPtyFrame(size, data));
  };
  onCleanup(terminals.attachWriter(props.ptyID, sendInput));
  const processStream = () => {
    if (disposed || !terminal || !sameSize(canonicalSize, terminalSize)) return;
    while (stream.length > 0) {
      const item = stream[0];
      if (item.type === "output") {
        stream.shift();
        const output = [item.data];
        while (true) {
          const next = stream[0];
          if (!next || next.type !== "output") break;
          output.push(next.data);
          stream.shift();
        }
        terminal.write(output.length === 1 ? output[0] : Buffer.concat(output));
        continue;
      }
      if (item.type === "resize") {
        setCanonicalSize(item.size);
        if (!sameSize(canonicalSize, terminalSize)) return;
        stream.shift();
        if (item.checkpoint) {
          terminal.write(Buffer.concat([Buffer.from("\x1Bc"), Buffer.from(item.checkpoint)]));
          applyTerminalTheme();
        }
        continue;
      }
      stream.shift();
      restored = true;
      const input = pendingInput.splice(0);
      if (input.length > 0) input.forEach(sendInput);
      if (input.length === 0 && (controller || wantsControl)) interact();
      wantsControl = false;
    }
  };
  const enqueue = (item) => {
    stream.push(item);
    processStream();
  };
  const waitForTerminalSize = (value) => {
    if (sameSize(value, terminalSize)) return Promise.resolve();
    return new Promise((resolve) => {
      waitingSize = {
        size: value,
        resolve
      };
    });
  };
  const offKeys = keymap.intercept("key", ({
    event
  }) => {
    if (!terminal?.focused) return;
    if (keymap.isLeader(event) || leader()) return;
    event.preventDefault();
    event.stopPropagation();
    terminal.handleKeyPress(event);
  }, {
    priority: 100
  });
  createEffect(() => {
    if (!props.autoFocus || !terminal) return;
    terminal.focus();
    props.onAutoFocus?.();
  });
  createEffect(() => {
    const tokens = themes.currentTokens();
    terminalTheme = terminalPalette(tokens, themes.mode(), tokens.background.raised.base);
    applyTerminalTheme();
  });
  onMount(() => {
    void connect().catch((error) => setFailure(errorMessage(error)));
  });
  onCleanup(() => {
    disposed = true;
    waitingSize?.resolve();
    socket?.close();
    offKeys();
    props.onFocusRequest?.(void 0);
  });
  async function connect() {
    const snapshot = await client.api.experimental.persistentPty.snapshot({
      ptyID: props.ptyID
    });
    if (disposed) return;
    setCanonicalSize(snapshot.info.size);
    await waitForTerminalSize(snapshot.info.size);
    if (disposed) return;
    terminal?.write(Buffer.from(snapshot.checkpoint, "base64"));
    applyTerminalTheme();
    const next = await client.persistentPty.connect({
      ptyID: props.ptyID,
      cursor: snapshot.info.output.tail,
      attachmentID,
      takeover: true
    });
    if (disposed) {
      next.close();
      return;
    }
    next.addEventListener("message", (event) => {
      if (disposed) return;
      if (event.data instanceof ArrayBuffer) {
        enqueue({
          type: "output",
          data: new Uint8Array(event.data)
        });
        const now = performance.now();
        if (now - lastIntermediateRender >= 16) {
          lastIntermediateRender = now;
          renderer.intermediateRender();
        }
        return;
      }
      if (typeof event.data !== "string") return;
      const decoded = decodePersistentPtyMessage(event.data);
      if (isNone(decoded)) return;
      const message = decoded.value;
      if (message.type === "exited") {
        exited = true;
        return;
      }
      if (message.type === "resized") {
        enqueue({
          type: "resize",
          size: {
            cols: message.cols,
            rows: message.rows
          },
          checkpoint: Buffer.from(message.checkpoint, "base64")
        });
        return;
      }
      if (message.type === "replay_complete") {
        enqueue({
          type: "ready"
        });
        return;
      }
      if (message.type === "controller_changed") {
        const previous = controller;
        controller = message.attachmentID === attachmentID;
        if (controller && !previous && restored) interact();
        return;
      }
      if (message.type !== "attached") return;
      if (message.inputProtocol !== 1) {
        setFailure("Persistent terminal server is out of date; restart OpenCode");
        next.close();
        return;
      }
      enqueue({
        type: "resize",
        size: {
          cols: message.info.size.cols,
          rows: message.info.size.rows
        }
      });
      controller = message.role === "controller";
      attached = true;
    });
    next.addEventListener("error", () => {
      if (disposed) return;
      const focused = terminal?.focused;
      terminal = void 0;
      setFailure("Terminal connection failed");
      if (focused) props.onDisconnect?.();
    });
    next.addEventListener("close", () => {
      if (disposed) return;
      const focused = terminal?.focused;
      terminal = void 0;
      if (!exited) setFailure("Terminal disconnected");
      if (focused) props.onDisconnect?.();
    });
    socket = next;
  }
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "flexGrow", 1);
    setProp(_el$, "minWidth", 0);
    setProp(_el$, "minHeight", 0);
    setProp(_el$, "overflow", "hidden");
    setProp(_el$, "onSizeChange", function() {
      size = {
        cols: Math.max(1, this.width - 2),
        rows: this.height
      };
      if (controller && restored) interact();
    });
    setProp(_el$, "onMouseDown", () => interact());
    insert(_el$, createComponent2(Show, {
      get when() {
        return !failure();
      },
      get fallback() {
        return (() => {
          var _el$3 = createElement("text");
          insert(_el$3, failure);
          effect((_$p) => setProp(_el$3, "fg", theme.text.feedback.error.base, _$p));
          return _el$3;
        })();
      },
      get children() {
        var _el$2 = createElement("embeddedTerminal");
        use((value) => {
          terminal = value;
          props.onFocusRequest?.(() => {
            value.focus();
            interact();
          });
          terminalSize = {
            cols: 80,
            rows: 24
          };
          if (canonicalSize) {
            value.width = canonicalSize.cols;
            value.height = canonicalSize.rows;
          }
          applyTerminalTheme();
        }, _el$2);
        setProp(_el$2, "position", "absolute");
        setProp(_el$2, "left", 1);
        setProp(_el$2, "top", 0);
        setProp(_el$2, "width", 80);
        setProp(_el$2, "height", 24);
        setProp(_el$2, "onData", (data, source) => {
          if (source === "input") sendInput(data);
        });
        setProp(_el$2, "onTerminalResize", (cols, rows) => {
          terminalSize = {
            cols,
            rows
          };
          if (waitingSize && sameSize(waitingSize.size, terminalSize)) {
            waitingSize.resolve();
            waitingSize = void 0;
          }
          processStream();
        });
        effect((_$p) => setProp(_el$2, "transparentBackground", themes.currentTokens().background.raised.base.a === 0, _$p));
        return _el$2;
      }
    }));
    effect((_$p) => setProp(_el$, "backgroundColor", themes.currentTokens().background.raised.base, _$p));
    return _el$;
  })();
}
function sameSize(first, second) {
  return !!first && !!second && first.cols === second.cols && first.rows === second.rows;
}
function terminalPalette(theme, mode, background) {
  const black = theme.hue.neutral[mode === "dark" ? 800 : 200];
  const white = theme.hue.neutral[mode === "dark" ? 200 : 800];
  const brightWhite = theme.hue.neutral[mode === "dark" ? 100 : 900];
  const blue = terminalHue(theme, rgbToOklch(0, 0, 1).h);
  const magenta = terminalHue(theme, rgbToOklch(1, 0, 1).h);
  const normal = [theme.text.feedback.error.base, theme.text.feedback.success.base, theme.text.feedback.warning.base, blue, magenta, theme.text.feedback.info.base, white];
  const colors = [black, ...normal, theme.text.muted, ...normal.slice(0, -1).map((color) => theme.decrease(color)), brightWhite];
  return Buffer.from(colors.map((color, index) => `\x1B]4;${index};${hex(color)}\x1B\\`).concat(`\x1B]10;${hex(theme.text.base)}\x1B\\`, `\x1B]11;${hex(background)}\x1B\\`).join(""));
}
function terminalHue(theme, target) {
  const nearest = Object.values(theme.hue).map((scale) => {
    const color = scale[400];
    const [red, green, blue, alpha] = color.toInts();
    const converted = rgbToOklch(red / 255, green / 255, blue / 255);
    return {
      color,
      alpha,
      chroma: converted.c,
      distance: hueDistance(converted.h, target)
    };
  }).filter((item) => item.alpha > 0 && item.chroma >= 0.03).sort((first, second) => first.distance - second.distance)[0];
  if (!nearest || nearest.distance > 30) return theme.hue.accent[400];
  return nearest.color;
}
function hueDistance(first, second) {
  const difference = Math.abs(first - second);
  return Math.min(difference, 360 - difference);
}
function hex(color) {
  return `#${color.toInts().slice(0, 3).map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

export { TerminalPane, terminalPalette };
