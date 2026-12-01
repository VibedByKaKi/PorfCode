import open from '../../../node_modules/.bun/open@11.0.4/node_modules/open/index.mjs';

function openUrl(input) {
  const url = URL.canParse(input) ? new URL(input) : void 0;
  if (!url || url.protocol !== "http:" && url.protocol !== "https:")
    return Promise.reject(new Error(`Only http and https links can be opened in the browser: ${input}`));
  return open(url.href);
}
function openPath(path) {
  return open(path);
}

export { openPath, openUrl };
