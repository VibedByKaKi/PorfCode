import stringWidth$1 from '../../../../node_modules/.bun/string-width@7.2.0/node_modules/string-width/index.mjs';
import stripAnsi from '../../../../node_modules/.bun/strip-ansi@7.1.2/node_modules/strip-ansi/index.mjs';
import { eastAsianWidth } from '../../../../node_modules/.bun/get-east-asian-width@1.6.0/node_modules/get-east-asian-width/index.mjs';

const graphemes = new Intl.Segmenter(void 0, { granularity: "grapheme" });
const textEmoji = /^\p{Emoji}\p{Mark}*$/u;
const emojiPresentation = /^\p{Emoji_Presentation}/u;
function stringWidth(value) {
  return Array.from(graphemes.segment(stripAnsi(value))).reduce((total, part) => {
    const width = stringWidth$1(part.segment);
    const codePoint = part.segment.codePointAt(0);
    if (width !== 2 || codePoint === void 0 || eastAsianWidth(codePoint) === 2 || !textEmoji.test(part.segment) || emojiPresentation.test(part.segment) || part.segment.includes("️") || part.segment.includes("⃣") || part.segment.includes("‍"))
      return total + width;
    return total + 1;
  }, 0);
}

export { stringWidth };
