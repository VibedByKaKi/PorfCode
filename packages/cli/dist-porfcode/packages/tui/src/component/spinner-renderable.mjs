import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { extend } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { SPINNER_FRAMES } from './spinner-frames.mjs';
import { Renderable2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { RGBA2, parseColor2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const graphemes = new Intl.Segmenter(void 0, { granularity: "grapheme" });
class SpinnerRenderable extends Renderable2 {
  frameTexts = [];
  glyphs = [];
  frameWidth = 0;
  _interval;
  _autoplay;
  _color;
  _backgroundColor;
  index = 0;
  constructor(ctx, options = {}) {
    super(ctx, options);
    this._interval = options.interval ?? 80;
    this._autoplay = options.autoplay ?? true;
    this._color = toColor(options.color ?? RGBA2.defaultForeground());
    this._backgroundColor = parseColor2(options.backgroundColor ?? "transparent");
    this.setMeasureProvider(() => ({ width: this.frameWidth, height: 1 }));
    this.frames = options.frames ?? SPINNER_FRAMES;
  }
  set frames(value) {
    if (value.length === this.frameTexts.length && value.every((frame, index) => frame === this.frameTexts[index]))
      return;
    this.frameTexts = value;
    this.glyphs = value.map(
      (frame) => Array.from(graphemes.segment(frame), (part) => ({ char: part.segment, width: stringWidth(part.segment) }))
    );
    this.index = 0;
    const width = Math.max(0, ...this.glyphs.map((glyphs) => glyphs.reduce((sum, glyph) => sum + glyph.width, 0)));
    if (width !== this.frameWidth) {
      this.frameWidth = width;
      this.invalidateIntrinsicSize();
    }
    this.restart();
  }
  set interval(value) {
    if (value === this._interval) return;
    this._interval = value;
    this.restart();
  }
  set autoplay(value) {
    if (value === this._autoplay) return;
    this._autoplay = value;
    this.restart();
  }
  set color(value) {
    this._color = toColor(value);
    this.requestRender();
  }
  set backgroundColor(value) {
    this._backgroundColor = parseColor2(value);
    this.requestRender();
  }
  restart() {
    this.animationFps = this._autoplay && this.glyphs.length > 1 ? 1e3 / this._interval : void 0;
    this.requestRender();
  }
  onAnimationTick(_deltaTime, ticks) {
    this.index = (this.index + ticks) % this.glyphs.length;
    this.requestRender();
  }
  renderSelf(buffer) {
    const glyphs = this.glyphs[this.index];
    if (!glyphs) return;
    let x = this.screenX;
    glyphs.forEach((glyph, char) => {
      const color = typeof this._color === "function" ? parseColor2(this._color(this.index, char, this.glyphs.length, glyphs.length)) : this._color;
      buffer.drawText(glyph.char, x, this.screenY, color, this._backgroundColor);
      x += glyph.width;
    });
  }
}
function toColor(value) {
  return typeof value === "function" ? value : parseColor2(value);
}
extend({ spinner: SpinnerRenderable });

export { SpinnerRenderable };
