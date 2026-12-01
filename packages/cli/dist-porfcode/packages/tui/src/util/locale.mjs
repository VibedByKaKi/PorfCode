import * as Locale from "./locale.mjs";
function titlecase(str) {
  return str.replace(/\b\w/g, (c) => c.toUpperCase());
}

export { titlecase };
