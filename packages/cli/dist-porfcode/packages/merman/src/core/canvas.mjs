import stringWidth from '../../../../node_modules/.bun/string-width@7.2.0/node_modules/string-width/index.mjs';
import { diagramTextGraphemes } from './text.mjs';

const MAX_DIAGRAM_CELLS = 25e4;
class DiagramCanvasSizeError extends Error {
  constructor(width, height) {
    const invalid = !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 0 || height < 0;
    super(
      invalid ? `Diagram canvas dimensions must be non-negative safe integers, received ${width}x${height}` : `Diagram canvas ${width}x${height} exceeds the ${MAX_DIAGRAM_CELLS.toLocaleString()} cell limit`
    );
    this.width = width;
    this.height = height;
    this.name = "DiagramCanvasSizeError";
  }
}
function createEmptyCell() {
  return { char: " " };
}
function sameKey(left, right) {
  return Boolean(left && left.length === right.length && left.every((value, index) => Object.is(value, right[index])));
}
class DiagramCanvas {
  constructor(width, height, options = {}) {
    this.width = width;
    this.height = height;
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 0 || height < 0) {
      throw new DiagramCanvasSizeError(width, height);
    }
    if (width * height > MAX_DIAGRAM_CELLS) throw new DiagramCanvasSizeError(width, height);
    this.measure = options.measure ?? stringWidth;
    this.mergeCell = options.mergeCell;
    this.cells = Array.from({ length: height }, () => Array.from({ length: width }, () => createEmptyCell()));
    this.rowEnds = new Uint32Array(height);
  }
  cells;
  measure;
  mergeCell;
  rowEnds;
  get rows() {
    return this.cells;
  }
  rowText(row, rowEnd) {
    return row.slice(0, rowEnd).map((cell) => cell.char).join("");
  }
  textRowRange(trimTop, trimBottom) {
    let start = 0;
    let end = this.cells.length;
    if (trimTop) while (start < end && this.rowEnds[start] === 0) start += 1;
    if (trimBottom) while (end > start && this.rowEnds[end - 1] === 0) end -= 1;
    return { start, end };
  }
  setCell(x, y, char, style, metadata) {
    this.writeCell(x, y, char, style, metadata, true);
  }
  replaceCell(x, y, char, style, metadata) {
    this.writeCell(x, y, char, style, metadata, false);
  }
  writeCell(x, y, char, style, metadata, merge) {
    if (y < 0 || y >= this.cells.length || x < 0 || x >= this.cells[y].length) return;
    const incoming = { char, style, ...metadata };
    const cell = merge ? this.mergeCell?.(this.cells[y][x], incoming) ?? incoming : incoming;
    this.cells[y][x] = cell;
    if (cell.char !== " ") {
      this.rowEnds[y] = Math.max(this.rowEnds[y], x + 1);
    } else if (this.rowEnds[y] === x + 1) {
      let end = x;
      while (end > 0 && this.cells[y][end - 1]?.char === " ") end -= 1;
      this.rowEnds[y] = end;
    }
  }
  getCell(x, y) {
    return this.cells[y]?.[x];
  }
  setText(x, y, text, style, metadata) {
    const metadataAt = (cellX) => typeof metadata === "function" ? metadata(cellX, y) : metadata;
    if (this.measure === stringWidth && /^[\x20-\x7e]*$/.test(text)) {
      for (let index = 0; index < text.length; index++) {
        this.setCell(x + index, y, text[index], style, metadataAt(x + index));
      }
      return;
    }
    let offset = 0;
    for (const grapheme of diagramTextGraphemes(text)) {
      const width = Math.max(1, this.measure(grapheme));
      if (x + offset < 0 || x + offset + width > this.width) {
        offset += width;
        continue;
      }
      this.setCell(x + offset, y, grapheme, style, metadataAt(x + offset));
      for (let continuation = 1; continuation < width; continuation++) {
        this.setCell(x + offset + continuation, y, "", style, metadataAt(x + offset + continuation));
      }
      offset += width;
    }
  }
  toString(options = {}) {
    const lines = [];
    const rows = this.textRowRange(options.trimTop ?? false, options.trimBottom ?? false);
    for (let rowIndex = rows.start; rowIndex < rows.end; rowIndex++) {
      lines.push(this.rowText(this.cells[rowIndex], this.rowEnds[rowIndex]));
    }
    return lines.join("\n");
  }
  getTextSize(options = {}) {
    const rows = this.textRowRange(options.trimTop ?? false, options.trimBottom ?? false);
    let width = 0;
    for (let rowIndex = rows.start; rowIndex < rows.end; rowIndex++) {
      const row = this.cells[rowIndex];
      const rowEnd = this.rowEnds[rowIndex];
      if (rowEnd > 0) width = Math.max(width, this.measure(this.rowText(row, rowEnd)));
    }
    return { width, height: rows.end - rows.start };
  }
  getTextHeight(options = {}) {
    const rows = this.textRowRange(options.trimTop ?? false, options.trimBottom ?? false);
    return rows.end - rows.start;
  }
  forEachRun(onRun, onLineEnd, options = {}) {
    const key = options.key;
    const rows = this.textRowRange(options.trimTop ?? false, options.trimBottom ?? false);
    for (let rowIndex = rows.start; rowIndex < rows.end; rowIndex++) {
      const row = this.cells[rowIndex];
      let rowEnd = this.rowEnds[rowIndex];
      while (rowEnd < row.length && row[rowEnd]?.style !== void 0) rowEnd += 1;
      let currentCell;
      let currentKey;
      let currentText = "";
      const flush = () => {
        if (!currentText || !currentCell) return;
        onRun({ text: currentText, style: currentCell.style, cell: currentCell });
        currentText = "";
      };
      for (let x = 0; x < rowEnd; x++) {
        const cell = row[x];
        const nextKey = key?.(cell);
        const sameRun = currentCell && (key ? sameKey(currentKey, nextKey) : currentCell.style === cell.style);
        if (!sameRun) {
          flush();
          currentCell = cell;
          currentKey = nextKey;
        }
        currentText += cell.char;
      }
      flush();
      if (rowIndex < rows.end - 1) onLineEnd();
    }
  }
}

export { DiagramCanvas, DiagramCanvasSizeError };
