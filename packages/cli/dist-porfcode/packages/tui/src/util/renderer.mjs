import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { RendererControlState2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function setTerminalTitle(renderer, title) {
  if (renderer.isDestroyed || renderer.controlState === RendererControlState2.EXPLICIT_SUSPENDED) return;
  renderer.setTerminalTitle(title.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " "));
}
function destroyRenderer(renderer) {
  if (renderer.isDestroyed) return;
  setTerminalTitle(renderer, "");
  renderer.destroy();
}

export { destroyRenderer, setTerminalTitle };
