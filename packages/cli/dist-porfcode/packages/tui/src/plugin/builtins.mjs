import HomeFooter from '../feature-plugins/home/footer.mjs';
import PromptBtw from '../feature-plugins/prompt/btw.mjs';
import PromptFooter from '../feature-plugins/prompt/footer.mjs';
import SidebarContext from '../feature-plugins/sidebar/context.mjs';
import SidebarFooter from '../feature-plugins/sidebar/footer.mjs';
import SidebarLimit from '../feature-plugins/sidebar/limit.mjs';
import SidebarMcp from '../feature-plugins/sidebar/mcp.mjs';
import SidebarTodo from '../feature-plugins/sidebar/todo.mjs';
import DiffViewer from '../feature-plugins/system/diff-viewer.mjs';
import Notifications from '../feature-plugins/system/notifications.mjs';
import Plugins from '../feature-plugins/system/plugins.mjs';
import Storybook from '../feature-plugins/system/storybook/index.mjs';
import Stats from '../feature-plugins/system/stats.mjs';
import Latex from '../../../latex/src/plugin.mjs';
import Merman from '../../../merman/src/plugin.mjs';

const builtins = [
  HomeFooter,
  PromptFooter,
  PromptBtw,
  SidebarContext,
  SidebarLimit,
  SidebarMcp,
  SidebarTodo,
  SidebarFooter,
  Notifications,
  Plugins,
  Stats,
  Merman,
  Latex,
  // The storybook is a development tool; keep its route and palette commands out of
  // normal launches and register it only for OPENCODE_STORY runs.
  ...process.env.OPENCODE_STORY ? [Storybook] : [],
  DiffViewer
];

export { builtins };
