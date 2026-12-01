import * as BackgroundResult from "./background-result.mjs";
function render(attributes, body) {
  return `<background-result ${attributes}>
${body}
</background-result>`;
}

export { render };
