const graphemeSegmenter = new Intl.Segmenter(void 0, { granularity: "grapheme" });
const superscripts = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ"
};
const subscripts = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  h: "ₕ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  l: "ₗ",
  m: "ₘ",
  n: "ₙ",
  o: "ₒ",
  p: "ₚ",
  r: "ᵣ",
  s: "ₛ",
  t: "ₜ",
  u: "ᵤ",
  v: "ᵥ",
  x: "ₓ"
};
function layoutMath(node, options = {}) {
  const context = {
    displayMode: options.displayMode ?? true,
    compactScripts: options.compactScripts ?? true,
    ...options.color ? { style: { color: options.color } } : {}
  };
  return asPublicLayout(layoutNode(node, context));
}
function layoutNode(node, context) {
  switch (node.type) {
    case "row":
      return layoutRow(node.body, context);
    case "symbol":
    case "text":
    case "operator":
      return textBox(applyVariant(node.value, context.variant), context.style);
    case "space":
      return blank(node.width, 1, 0);
    case "fraction":
      return layoutFraction(node, context);
    case "root":
      return layoutRoot(node.body, node.index, context);
    case "scripts":
      return layoutScripts(node, context);
    case "delimited":
      return layoutDelimited(node.left, node.body, node.right, context);
    case "matrix":
      return layoutMatrix(node, context);
    case "brace":
      return layoutBrace(node, context);
    case "accent":
      return layoutAccent(node.accent, node.body, context);
    case "variant":
      return layoutNode(node.body, withVariant(context, node.variant));
    case "overunder":
      return layoutOverUnder(node.base, node.over, node.under, context);
    case "color":
      return layoutNode(node.body, { ...context, style: { ...context.style, color: node.color } });
  }
  throw new Error("Unsupported math node");
}
function layoutRow(nodes, context) {
  if (nodes.length === 0) return blank(0, 1, 0);
  const boxes = [];
  let previousRole;
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    const rawRole = nodeRole(node);
    const role = normalizeBinaryRole(rawRole, previousRole, nextSignificantRole(nodes, index + 1));
    if (needsMathSpace(previousRole, role, boxes.length)) boxes.push(blank(1, 1, 0));
    boxes.push(layoutNode(node, context));
    if (node.type !== "space") previousRole = role ?? "ordinary";
  }
  return hpack(boxes);
}
function layoutFraction(node, context) {
  const numerator = layoutNode(node.numerator, context);
  const denominator = layoutNode(node.denominator, context);
  const width = Math.max(numerator.width, denominator.width) + 2;
  const gap = 1;
  const height = numerator.height + denominator.height + gap;
  const baseline = numerator.height;
  const result = blank(width, height, baseline);
  const numeratorX = node.numeratorAlign === "left" ? 1 : node.numeratorAlign === "right" ? width - numerator.width - 1 : Math.floor((width - numerator.width) / 2);
  overlay(result, numerator, numeratorX, 0);
  if (node.bar) drawHorizontal(result, numerator.height, 0, width, "─", context.style);
  overlay(result, denominator, Math.floor((width - denominator.width) / 2), numerator.height + gap);
  return result;
}
function layoutRoot(bodyNode, indexNode, context) {
  const body = layoutNode(bodyNode, context);
  const index = indexNode ? layoutNode(indexNode, context) : void 0;
  const indexWidth = index ? Math.max(0, index.width - 1) : 0;
  const top = Math.max(0, (index?.height ?? 1) - 1);
  const bodyX = indexWidth + 2;
  const width = bodyX + body.width;
  const height = top + body.height + 1;
  const baseline = top + body.baseline + 1;
  const result = blank(width, height, baseline);
  setCell(result, bodyX - 1, top, "╭", context.style);
  drawHorizontal(result, top, bodyX, body.width, "─", context.style);
  for (let y = top + 1; y < height - 1; y++) setCell(result, bodyX - 1, y, "│", context.style);
  setCell(result, bodyX - 2, height - 1, "╰", context.style);
  setCell(result, bodyX - 1, height - 1, "╯", context.style);
  overlay(result, body, bodyX, top + 1);
  if (index) overlay(result, index, 0, 0);
  return result;
}
function layoutScripts(node, context) {
  const superscriptNode = node.superscript && simpleNodeText(node.superscript) !== "" ? node.superscript : void 0;
  const subscriptNode = node.subscript && simpleNodeText(node.subscript) !== "" ? node.subscript : void 0;
  if (node.base.type === "brace" || node.base.type === "operator" && node.base.limits && context.displayMode) {
    return layoutOverUnder(node.base, superscriptNode, subscriptNode, context);
  }
  const base = layoutNode(node.base, context);
  if (context.compactScripts && base.height === 1) {
    const superscript2 = mapScript(superscriptNode ? simpleNodeText(superscriptNode) : "", superscripts);
    const subscript2 = mapScript(subscriptNode ? simpleNodeText(subscriptNode) : "", subscripts);
    if (superscript2 !== void 0 && subscript2 !== void 0) {
      return hpack([base, textBox(superscript2 + subscript2, context.style)]);
    }
  }
  const superscript = superscriptNode ? layoutNode(superscriptNode, context) : void 0;
  const subscript = subscriptNode ? layoutNode(subscriptNode, context) : void 0;
  const scriptWidth = Math.max(superscript?.width ?? 0, subscript?.width ?? 0);
  const topHeight = superscript?.height ?? 0;
  const bottomHeight = subscript?.height ?? 0;
  const width = base.width + scriptWidth;
  const height = topHeight + base.height + bottomHeight;
  const baseline = topHeight + base.baseline;
  const result = blank(width, height, baseline);
  overlay(result, base, 0, topHeight);
  if (superscript) overlay(result, superscript, base.width, 0);
  if (subscript) overlay(result, subscript, base.width, topHeight + base.height);
  return result;
}
function layoutOverUnder(baseNode, overNode, underNode, context) {
  const base = layoutNode(baseNode, context);
  const over = overNode ? layoutNode(overNode, context) : void 0;
  const under = underNode ? layoutNode(underNode, context) : void 0;
  const width = Math.max(base.width, over?.width ?? 0, under?.width ?? 0);
  const overHeight = over?.height ?? 0;
  const height = overHeight + base.height + (under?.height ?? 0);
  const baseline = overHeight + base.baseline;
  const result = blank(width, height, baseline);
  if (over) overlay(result, over, Math.floor((width - over.width) / 2), 0);
  overlay(result, base, Math.floor((width - base.width) / 2), overHeight);
  if (under) overlay(result, under, Math.floor((width - under.width) / 2), overHeight + base.height);
  return result;
}
function layoutDelimited(left, bodyNode, right, context) {
  const body = layoutNode(bodyNode, context);
  const leftBox = delimiterBox(left, body.height, body.baseline, true, context.style);
  const rightBox = delimiterBox(right, body.height, body.baseline, false, context.style);
  return hpack([leftBox, body, rightBox]);
}
function layoutMatrix(node, context) {
  const cellRows = node.rows.map((row) => row.map((cell) => layoutNode(cell, context)));
  const columns = node.columns?.match(/[lcr]/g);
  const rules = node.columns?.split(/[lcr]/).map((rule) => rule.length) ?? [];
  const columnCount = Math.max(columns?.length ?? 0, ...cellRows.map((row) => row.length));
  const columnWidths = Array.from(
    { length: columnCount },
    (_, column) => Math.max(0, ...cellRows.map((row) => row[column]?.width ?? 0))
  );
  const rowAscents = cellRows.map((row) => Math.max(0, ...row.map((cell) => cell.baseline)));
  const rowDescents = cellRows.map((row) => Math.max(0, ...row.map((cell) => cell.height - cell.baseline - 1)));
  const rowHeights = rowAscents.map((ascent, index) => ascent + 1 + rowDescents[index]);
  const aligned = node.environment === "aligned" || node.environment === "align";
  const columnGap = node.environment === "cases" || aligned ? 2 : 1;
  const gaps = Array.from({ length: columnCount + 1 }, (_, boundary) => {
    const edge = boundary === 0 || boundary === columnCount;
    return rules[boundary] ? rules[boundary] + (edge ? 1 : 2) : edge ? 0 : columnGap;
  });
  const width = columnWidths.reduce((sum, value) => sum + value, 0) + gaps.reduce((sum, value) => sum + value, 0);
  const height = Math.max(1, rowHeights.reduce((sum, value) => sum + value, 0) + Math.max(0, node.rows.length - 1));
  const result = blank(width, height, Math.floor(height / 2));
  let y = 0;
  for (let rowIndex = 0; rowIndex < cellRows.length; rowIndex++) {
    let x = gaps[0];
    const cells = cellRows[rowIndex];
    for (let column = 0; column < columnCount; column++) {
      const cell = cells[column];
      const columnWidth = columnWidths[column];
      if (cell) {
        const alignment = columns?.[column] ?? (node.environment === "cases" ? "l" : aligned ? column % 2 === 0 ? "r" : "l" : "c");
        const cellX = x + (alignment === "l" ? 0 : alignment === "r" ? columnWidth - cell.width : Math.floor((columnWidth - cell.width) / 2));
        const cellY = y + rowAscents[rowIndex] - cell.baseline;
        overlay(result, cell, cellX, cellY);
      }
      x += columnWidth + gaps[column + 1];
    }
    y += rowHeights[rowIndex] + 1;
  }
  let boundaryX = 0;
  for (let boundary = 0; boundary <= columnCount; boundary++) {
    for (let rule = 0; rule < (rules[boundary] ?? 0); rule++) {
      for (let row = 0; row < height; row++) {
        setCell(result, boundaryX + (boundary === 0 ? 0 : 1) + rule, row, "│", context.style);
      }
    }
    boundaryX += gaps[boundary] + (columnWidths[boundary] ?? 0);
  }
  const delimiters = matrixDelimiters(node.environment);
  return delimiters ? hpack([
    delimiterBox(delimiters[0], height, result.baseline, true, context.style),
    result,
    delimiterBox(delimiters[1], height, result.baseline, false, context.style)
  ]) : result;
}
function layoutBrace(node, context) {
  const body = layoutNode(node.body, context);
  const over = node.position === "over";
  const width = Math.max(3, body.width);
  const result = blank(width, body.height + 1, body.baseline + (over ? 1 : 0));
  const y = over ? 0 : body.height;
  overlay(result, body, Math.floor((width - body.width) / 2), over ? 1 : 0);
  drawHorizontal(result, y, 0, width, "─", context.style);
  setCell(result, 0, y, over ? "╭" : "╰", context.style);
  setCell(result, width - 1, y, over ? "╮" : "╯", context.style);
  setCell(result, Math.floor((width - 1) / 2), y, over ? "┴" : "┬", context.style);
  return result;
}
function layoutAccent(accent, bodyNode, context) {
  const body = layoutNode(bodyNode, context);
  if (accent === "underline") {
    const result2 = blank(body.width, body.height + 1, body.baseline);
    overlay(result2, body, 0, 0);
    drawHorizontal(result2, body.height, 0, body.width, "─", context.style);
    return result2;
  }
  const result = blank(body.width, body.height + 1, body.baseline + 1);
  overlay(result, body, 0, 1);
  const mark = accent === "hat" || accent === "widehat" ? body.width === 1 ? "^" : "⌢" : accent === "bar" || accent === "overline" ? "─" : accent === "vec" ? "→" : accent === "tilde" ? "~" : accent === "dot" ? "·" : "¨";
  if (accent === "bar" || accent === "overline") drawHorizontal(result, 0, 0, body.width, mark, context.style);
  else setCell(result, Math.max(0, Math.floor((body.width - cellWidth(mark)) / 2)), 0, mark, context.style);
  return result;
}
function delimiterBox(delimiter, height, baseline, left, style) {
  if (!delimiter) return blank(0, height, baseline);
  if (height <= 1) return textBox(delimiter, style);
  const glyphs = delimiterGlyphs(delimiter);
  const width = Math.max(...glyphs.map(cellWidth));
  const result = blank(width, height, baseline);
  for (let y = 0; y < height; y++) {
    const glyph = y === 0 ? glyphs[0] : y === height - 1 ? glyphs[2] : glyphs[1];
    setCell(result, 0, y, glyph, style);
  }
  if ((delimiter === "{" || delimiter === "}") && height >= 3) {
    setCell(result, 0, Math.floor(height / 2), left ? "⎨" : "⎬", style);
  }
  return result;
}
function delimiterGlyphs(delimiter) {
  switch (delimiter) {
    case "(":
      return ["⎛", "⎜", "⎝"];
    case ")":
      return ["⎞", "⎟", "⎠"];
    case "[":
      return ["⎡", "⎢", "⎣"];
    case "]":
      return ["⎤", "⎥", "⎦"];
    case "{":
      return ["⎧", "⎪", "⎩"];
    case "}":
      return ["⎫", "⎪", "⎭"];
    case "⌊":
      return ["│", "│", "⌊"];
    case "⌋":
      return ["│", "│", "⌋"];
    case "⌈":
      return ["⌈", "│", "│"];
    case "⌉":
      return ["⌉", "│", "│"];
    case "⟨":
      return ["/", "│", "\\"];
    case "⟩":
      return ["\\", "│", "/"];
    default:
      return [delimiter, delimiter, delimiter];
  }
}
function matrixDelimiters(environment) {
  switch (environment) {
    case "pmatrix":
      return ["(", ")"];
    case "bmatrix":
      return ["[", "]"];
    case "Bmatrix":
      return ["{", "}"];
    case "vmatrix":
      return ["│", "│"];
    case "Vmatrix":
      return ["║", "║"];
    case "cases":
      return ["{", ""];
    default:
      return void 0;
  }
}
function hpack(boxes) {
  if (boxes.length === 0) return blank(0, 1, 0);
  const ascent = Math.max(...boxes.map((box) => box.baseline));
  const descent = Math.max(...boxes.map((box) => box.height - box.baseline - 1));
  const width = boxes.reduce((sum, box) => sum + box.width, 0);
  const result = blank(width, ascent + descent + 1, ascent);
  let x = 0;
  for (const box of boxes) {
    overlay(result, box, x, ascent - box.baseline);
    x += box.width;
  }
  return result;
}
function textBox(text, style) {
  const graphemes = Array.from(graphemeSegmenter.segment(text), (item) => item.segment);
  const width = graphemes.reduce((sum, grapheme) => sum + cellWidth(grapheme), 0);
  const result = blank(width, 1, 0);
  let x = 0;
  for (const grapheme of graphemes) {
    setCell(result, x, 0, grapheme, style);
    x += cellWidth(grapheme);
  }
  return result;
}
function blank(width, height, baseline) {
  return {
    width: Math.max(0, width),
    height: Math.max(1, height),
    baseline: Math.max(0, baseline),
    cells: Array.from({ length: Math.max(1, height) }, () => Array(Math.max(0, width)))
  };
}
function overlay(target, source, x, y) {
  for (let sourceY = 0; sourceY < source.height; sourceY++) {
    for (let sourceX = 0; sourceX < source.width; sourceX++) {
      const cell = source.cells[sourceY]?.[sourceX];
      if (cell) target.cells[y + sourceY][x + sourceX] = cell;
    }
  }
}
function drawHorizontal(box, y, x, width, char, style) {
  for (let offset = 0; offset < width; offset++) setCell(box, x + offset, y, char, style);
}
function setCell(box, x, y, char, style) {
  if (x < 0 || y < 0 || x >= box.width || y >= box.height) return;
  box.cells[y][x] = style ? { char, style } : { char };
}
function nodeRole(node) {
  if (node.type === "symbol") return node.role;
  if (node.type === "operator") return "operator";
  if (node.type === "fraction" || node.type === "root" || node.type === "matrix") return "operator";
  if (node.type === "scripts") return nodeRole(node.base);
  return void 0;
}
function needsMathSpace(previous, current, count) {
  if (count === 0) return false;
  if (previous === "punctuation" || previous === "opening" || current === "punctuation" || current === "closing") {
    return false;
  }
  return previous === "binary" || previous === "relation" || previous === "operator" || current === "binary" || current === "relation" || current === "operator";
}
function normalizeBinaryRole(role, previous, next) {
  if (role !== "binary") return role;
  if (previous === void 0 || previous === "binary" || previous === "relation" || previous === "operator" || previous === "punctuation" || previous === "opening" || next === void 0 || next === "binary" || next === "relation" || next === "punctuation" || next === "closing") {
    return "ordinary";
  }
  return role;
}
function nextSignificantRole(nodes, start) {
  for (let index = start; index < nodes.length; index++) {
    const node = nodes[index];
    if (node.type === "space") continue;
    return nodeRole(node) ?? "ordinary";
  }
  return void 0;
}
function simpleNodeText(node) {
  if (node.type === "symbol" || node.type === "text" || node.type === "operator") return node.value;
  if (node.type === "row") {
    const values = node.body.map(simpleNodeText);
    return values.every((value) => value !== void 0) ? values.join("") : void 0;
  }
  return void 0;
}
function mapScript(value, table) {
  if (value === void 0) return void 0;
  let result = "";
  for (const char of value) {
    const mapped = table[char];
    if (!mapped) return void 0;
    result += mapped;
  }
  return result;
}
function withVariant(context, variant) {
  const style = variant === "bold" ? { bold: true } : variant === "italic" ? { italic: true } : {};
  return { ...context, variant, style: { ...context.style, ...style } };
}
function applyVariant(value, variant) {
  if (!variant || variant === "normal" || variant === "bold" || variant === "italic") return value;
  const exceptions = {
    "double-struck": {
      C: "ℂ",
      H: "ℍ",
      N: "ℕ",
      P: "ℙ",
      Q: "ℚ",
      R: "ℝ",
      Z: "ℤ"
    },
    script: {
      B: "ℬ",
      E: "ℰ",
      F: "ℱ",
      H: "ℋ",
      I: "ℐ",
      L: "ℒ",
      M: "ℳ",
      R: "ℛ",
      e: "ℯ",
      g: "ℊ",
      o: "ℴ"
    },
    fraktur: {
      C: "ℭ",
      H: "ℌ",
      I: "ℑ",
      R: "ℜ",
      Z: "ℨ"
    }
  };
  const ranges = {
    "double-struck": [120120, 120146, 120792],
    script: [119964, 119990],
    fraktur: [120068, 120094],
    sans: [120224, 120250, 120802],
    monospace: [120432, 120458, 120822]
  };
  const range = ranges[variant];
  if (!range) return value;
  return Array.from(value).map((char) => {
    const exception = exceptions[variant]?.[char];
    if (exception) return exception;
    const code = char.codePointAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(range[0] + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(range[1] + code - 97);
    if (range[2] !== void 0 && code >= 48 && code <= 57) return String.fromCodePoint(range[2] + code - 48);
    return char;
  }).join("");
}
function cellWidth(value) {
  if (value.length === 0) return 0;
  if (/^(?:[\u0000-\u001f\u007f-\u009f]|[\u0300-\u036f]|[\ufe00-\ufe0f])$/u.test(value)) return 0;
  const code = value.codePointAt(0) ?? 0;
  if (code >= 4352 && (code <= 4447 || code === 9001 || code === 9002 || code >= 11904 && code <= 42191 || code >= 44032 && code <= 55203 || code >= 63744 && code <= 64255 || code >= 65040 && code <= 65135 || code >= 65280 && code <= 65376 || code >= 65504 && code <= 65510 || code >= 127744 && code <= 129791)) {
    return 2;
  }
  return 1;
}
function asPublicLayout(box) {
  return {
    width: box.width,
    height: box.height,
    baseline: box.baseline,
    cells: box.cells,
    toString() {
      return box.cells.map((row) => {
        let output = "";
        for (let x = 0; x < box.width; x++) {
          const cell = row[x];
          output += cell?.char ?? " ";
          if (cell && cellWidth(cell.char) > 1) x += cellWidth(cell.char) - 1;
        }
        return output.trimEnd();
      }).join("\n");
    }
  };
}

export { layoutMath };
