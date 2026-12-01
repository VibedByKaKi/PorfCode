import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { RGBA2, TargetChannel2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { TextRenderable2, OptimizedBuffer2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const TRANSPARENT = RGBA2.fromValues(0, 0, 0, 0);
const CONTINUATION = 3221225472 | 0;
class MaskedTextRenderable extends TextRenderable2 {
  matrix = new Float32Array(16);
  scratch;
  mask = new Float32Array(0);
  renderMasked(buffer, initialStrength, shade) {
    if (!this.scratch)
      this.scratch = OptimizedBuffer2.create(this.width, this.height, this._ctx.widthMethod, {
        owner: this._ctx.nativeScene,
        respectAlpha: true
      });
    if (this.scratch.width !== this.width || this.scratch.height !== this.height)
      this.scratch.resize(this.width, this.height);
    this.scratch.clear(TRANSPARENT);
    this.drawToBuffer(this.scratch, 0, 0);
    this.scratch.withBuffers((cells) => {
      const characters = cells.char;
      let end = 0;
      for (let row = 0; row < this.height; row++) {
        let column = this.width;
        while (column > 0 && (characters[row * this.width + column - 1] === 32 || characters[row * this.width + column - 1] === 0))
          column--;
        end = Math.max(end, column);
      }
      const intensity = shade(end);
      if (this.mask.length !== this.width * this.height * 3) this.mask = new Float32Array(this.width * this.height * 3);
      let strength = initialStrength;
      for (let cell = 0; cell < characters.length; cell++) {
        const column = cell % this.width;
        if ((characters[cell] & CONTINUATION) !== CONTINUATION) strength = intensity(column);
        this.mask[cell * 3] = column;
        this.mask[cell * 3 + 1] = Math.floor(cell / this.width);
        this.mask[cell * 3 + 2] = strength;
      }
    });
    this.scratch.colorMatrix(this.matrix, this.mask, 1, TargetChannel2.FG);
    buffer.drawFrameBuffer(this.screenX, this.screenY, this.scratch);
  }
  destroySelf() {
    this.scratch?.destroy();
    this.scratch = void 0;
    super.destroySelf();
  }
}

export { MaskedTextRenderable };
