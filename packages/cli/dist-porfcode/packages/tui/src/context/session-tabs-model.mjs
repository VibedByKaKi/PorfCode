const NEW_SESSION_TAB_TITLE = "New session";
function sessionTabNumberLabel(index) {
  return String(index + 1);
}
function sessionTabDetail(project, current, defaultBranch, worktree) {
  const branch = worktree && current !== defaultBranch ? current : void 0;
  return branch && project ? `${project} ⎇ ${branch}` : branch ?? project;
}
function sessionTabComplete(unread, busy) {
  return unread === "activity" && !busy;
}
const SESSION_TAB_WIDTH = 22;
const SESSION_TAB_MAX_WIDTH = 32;
const SESSION_TAB_MIN_WIDTH = 8;
const sessionTabOverflowWidth = (count) => String(count).length + 2;
function openSessionTab(tabs, tab) {
  const index = tabs.findIndex((item) => item.sessionID === tab.sessionID);
  if (index === -1) return [...tabs, tab];
  if (!tab.title || tabs[index]?.title === tab.title) return tabs;
  return tabs.map((item, position) => position === index ? { ...item, title: tab.title } : item);
}
function closeSessionTab(tabs, sessionID, lastIndex) {
  const index = tabs.findIndex((tab) => tab.sessionID === sessionID);
  if (index === -1)
    return { tabs, next: lastIndex === void 0 ? void 0 : tabs[Math.min(lastIndex, tabs.length - 1)]?.sessionID };
  return {
    tabs: tabs.filter((tab) => tab.sessionID !== sessionID),
    next: tabs[index + 1]?.sessionID ?? tabs[index - 1]?.sessionID
  };
}
function recordClosedSessionTab(stack, tab, index) {
  return [...stack.filter((entry) => entry.tab.sessionID !== tab.sessionID), { tab, index }].slice(
    -25
  );
}
function reopenSessionTab(stack, tabs, sessionID) {
  const remaining = [...stack];
  while (remaining.length > 0) {
    const index = sessionID ? remaining.findIndex((entry2) => entry2.tab.sessionID === sessionID) : remaining.length - 1;
    if (index === -1) break;
    const [entry] = remaining.splice(index, 1);
    if (tabs.some((tab) => tab.sessionID === entry.tab.sessionID)) continue;
    const next = [...tabs];
    next.splice(Math.min(entry.index, tabs.length), 0, entry.tab);
    return { stack: remaining, tabs: next, sessionID: entry.tab.sessionID };
  }
  return { stack: remaining, tabs: void 0, sessionID: void 0 };
}
function moveSessionTab(tabs, sessionID, index) {
  const from = tabs.findIndex((tab) => tab.sessionID === sessionID);
  const to = Math.max(0, Math.min(tabs.length - 1, index));
  if (from === -1 || from === to) return tabs;
  const next = tabs.filter((tab) => tab.sessionID !== sessionID);
  next.splice(to, 0, tabs[from]);
  return next;
}
function cycleSessionTab(tabs, active, direction, matches = () => true) {
  if (tabs.length === 0) return;
  const index = tabs.findIndex((tab) => tab.sessionID === active);
  const start = index === -1 ? direction === 1 ? -1 : 0 : index;
  return Array.from(
    { length: tabs.length },
    (_, offset) => tabs[(start + direction * (offset + 1) + tabs.length * 2) % tabs.length]
  ).find(matches);
}
function recordSessionTabHistory(history, sessionID) {
  if (history.entries[history.index] === sessionID) return history;
  const entries = [...history.entries.slice(0, history.index + 1), sessionID].slice(-100);
  return { entries, index: entries.length - 1 };
}
function moveSessionTabHistory(history, tabs, active, direction) {
  if (!active) {
    const sessionID = history.entries[history.index];
    return tabs.some((tab) => tab.sessionID === sessionID) ? { history, sessionID } : { history, sessionID: void 0 };
  }
  const entries = history.entries.map((sessionID, index) => ({ sessionID, index }));
  const candidates = entries.slice(0, history.index).reverse() ;
  const target = candidates.find(
    (entry) => entry.sessionID !== active && tabs.some((tab) => tab.sessionID === entry.sessionID)
  );
  if (!target) return { history, sessionID: void 0 };
  return { history: { ...history, index: target.index }, sessionID: target.sessionID };
}
function seedSessionTabMotion(previous, ids, current, next) {
  const positions = ids.map((id) => previous.indexOf(id));
  if (positions.every((position) => position === -1)) return void 0;
  return {
    widths: positions.map(
      (position, index) => position === -1 ? 0 : current.widths[position] ?? next.widths[index] ?? 0
    ),
    selections: positions.map(
      (position, index) => (position === -1 ? next.selections[index] : current.selections[position]) ?? 0
    ),
    activities: positions.map(
      (position, index) => (position === -1 ? next.activities[index] : current.activities[position]) ?? 0
    )
  };
}
function adaptiveSessionTabLayout(tabs, active, available, previousStart = 0) {
  if (tabs.length === 0) return { tabs: [], widths: [], before: 0, after: 0, start: 0, total: 0 };
  const activeIndex = tabs.findIndex((tab) => tab.sessionID === active);
  const fit = (width) => Math.min(
    tabs.length,
    Math.max(
      1,
      activeIndex === -1 ? Math.floor(Math.max(0, width) / SESSION_TAB_MIN_WIDTH) : 1 + Math.floor((Math.max(0, width) - SESSION_TAB_WIDTH) / SESSION_TAB_MIN_WIDTH)
    )
  );
  const solve = (count, start, attempts) => {
    const boundedStart = Math.min(Math.max(0, start), tabs.length - count);
    const nextStart = Math.min(
      Math.max(
        0,
        activeIndex === -1 ? boundedStart : activeIndex < boundedStart ? activeIndex : activeIndex >= boundedStart + count ? activeIndex - count + 1 : boundedStart
      ),
      tabs.length - count
    );
    const markers = (nextStart > 0 ? sessionTabOverflowWidth(nextStart) : 0) + (nextStart + count < tabs.length ? sessionTabOverflowWidth(tabs.length - nextStart - count) : 0);
    const nextCount = fit(available - markers);
    if (nextCount === count || attempts === 0) return { count, start: nextStart };
    return solve(nextCount, nextStart, attempts - 1);
  };
  const solved = solve(fit(available), previousStart, 3);
  const visible = tabs.slice(solved.start, solved.start + solved.count);
  const before = solved.start;
  const after = tabs.length - solved.start - solved.count;
  const contentWidth = Math.max(
    1,
    available - (before > 0 ? sessionTabOverflowWidth(before) : 0) - (after > 0 ? sessionTabOverflowWidth(after) : 0)
  );
  const roomy = contentWidth >= SESSION_TAB_WIDTH * visible.length;
  const total = roomy ? Math.min(contentWidth, SESSION_TAB_MAX_WIDTH * visible.length) : contentWidth;
  if (roomy || activeIndex === -1) {
    const width = Math.floor(total / visible.length);
    const remainder = total - width * visible.length;
    return {
      tabs: visible,
      widths: visible.map((_, index) => width + Number(index < remainder)),
      before,
      after,
      start: solved.start,
      total
    };
  }
  const inactiveWidth = visible.length === 1 ? 0 : Math.min(
    SESSION_TAB_WIDTH,
    Math.max(
      SESSION_TAB_MIN_WIDTH,
      Math.floor((total - Math.min(SESSION_TAB_WIDTH, total)) / (visible.length - 1))
    )
  );
  const activeWidth = visible.length === 1 ? total : total - inactiveWidth * (visible.length - 1);
  return {
    tabs: visible,
    widths: visible.map((tab) => tab.sessionID === active ? activeWidth : inactiveWidth),
    before,
    after,
    start: solved.start,
    total
  };
}

export { NEW_SESSION_TAB_TITLE, SESSION_TAB_MAX_WIDTH, SESSION_TAB_MIN_WIDTH, SESSION_TAB_WIDTH, adaptiveSessionTabLayout, closeSessionTab, cycleSessionTab, moveSessionTab, moveSessionTabHistory, openSessionTab, recordClosedSessionTab, recordSessionTabHistory, reopenSessionTab, seedSessionTabMotion, sessionTabComplete, sessionTabDetail, sessionTabNumberLabel, sessionTabOverflowWidth };
