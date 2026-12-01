import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { MacOSScrollAccel2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

class CustomSpeedScroll {
  constructor(speed) {
    this.speed = speed;
  }
  tick(_now) {
    return this.speed;
  }
  reset() {
  }
}
function getScrollAcceleration(config) {
  if (config?.scroll?.acceleration) {
    return new MacOSScrollAccel2();
  }
  if (config?.scroll?.speed !== void 0) {
    return new CustomSpeedScroll(config.scroll.speed);
  }
  return new CustomSpeedScroll(3);
}

export { CustomSpeedScroll, getScrollAcceleration };
