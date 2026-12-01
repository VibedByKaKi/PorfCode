const SESSION_SIDEBAR_WIDTH = 42;
const SESSION_TABS_COMPACT_WIDTH = 5;
const SESSION_TABS_COMPACT_BREAKPOINT = 12;
const SESSION_SIDEBAR_MAX_WIDTH = 72;
const SESSION_CONTENT_MIN_WIDTH = 44;
const SESSION_CONTENT_PREFERRED_WIDTH = 64;
const SESSION_PANEL_SPLIT_MIN_WIDTH = SESSION_CONTENT_PREFERRED_WIDTH + SESSION_CONTENT_MIN_WIDTH;
function sessionTabsFitVertically(total, width = SESSION_SIDEBAR_WIDTH) {
  return total >= width + SESSION_CONTENT_PREFERRED_WIDTH;
}
function clampSessionTabsWidth(width, total) {
  return Math.max(
    SESSION_TABS_COMPACT_WIDTH,
    Math.min(width, SESSION_SIDEBAR_MAX_WIDTH, total - SESSION_CONTENT_MIN_WIDTH)
  );
}
function clampSessionPaneWidth(width, total) {
  const half = Math.max(1, Math.floor(total / 2));
  return Math.max(Math.min(24, half), Math.min(width, Math.max(half, total - SESSION_CONTENT_MIN_WIDTH)));
}

export { SESSION_PANEL_SPLIT_MIN_WIDTH, SESSION_SIDEBAR_MAX_WIDTH, SESSION_SIDEBAR_WIDTH, SESSION_TABS_COMPACT_BREAKPOINT, SESSION_TABS_COMPACT_WIDTH, clampSessionPaneWidth, clampSessionTabsWidth, sessionTabsFitVertically };
