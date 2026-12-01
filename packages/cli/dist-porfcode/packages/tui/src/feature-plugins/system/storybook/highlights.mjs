import { createComponent as createComponent2, useTerminalDimensions, createElement, insertNode, setProp, insert, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { onMount } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { DialogHighlights } from '../../../component/dialog-highlights.mjs';
import { StoryFooter } from './footer.mjs';

const items = [{
  title: "Built-In Worktree Tools",
  body: "Ask OpenCode to use `worktree_create`, `worktree_list`, and `worktree_remove` in Code Mode. You can create isolated worktrees, move sessions into them, and remove them with normal edit approval."
}, {
  title: "Safer Remote Pairing",
  body: "The first `opencode pair --remote` now warns that it will expose your server and asks for confirmation. For non-interactive use, pass `opencode pair --remote --yes`."
}, {
  title: "Installable Web App",
  body: "Use Chrome or Edge’s Install button to install the OpenCode web app, including when it runs behind an authenticating proxy."
}, {
  title: "Clear Session Failures",
  body: "Desktop and TUI timelines now show execution errors that happen before or between model steps instead of ending without an explanation."
}, {
  title: "Automatic Project Cleanup",
  body: "Projects whose directories no longer exist are automatically hidden from the project list. Opening the directory again restores the project."
}];
function HighlightsStory(props) {
  const dimensions = useTerminalDimensions();
  const open = (count) => props.context.ui.dialog.show(() => createComponent2(DialogHighlights, {
    version: "2.0.27",
    get items() {
      return items.slice(0, count);
    }
  }));
  props.context.keymap.layer(() => ({
    commands: [{
      bind: "o",
      title: "Open five highlights",
      group: "Storybook",
      run: () => open(5)
    }, {
      bind: "t",
      title: "Open two highlights",
      group: "Storybook",
      run: () => open(2)
    }, {
      bind: "escape",
      title: "Back to storybook",
      group: "Storybook",
      run: () => props.context.ui.router.navigate({
        type: "plugin",
        name: "storybook"
      })
    }]
  }));
  onMount(() => open(5));
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box");
    insertNode(_el$, _el$2);
    setProp(_el$2, "flexGrow", 1);
    insert(_el$, createComponent2(StoryFooter, {
      get context() {
        return props.context;
      },
      title: "storybook / release highlights",
      controls: [{
        shortcut: "o",
        label: "five highlights"
      }, {
        shortcut: "t",
        label: "two highlights"
      }, {
        shortcut: "esc",
        label: "back"
      }]
    }), null);
    effect((_p$) => {
      var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = props.context.theme.background.base;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$3, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$;
  })();
}
const highlightsStory = {
  id: "highlights",
  title: "Release highlights",
  render: (context) => createComponent2(HighlightsStory, {
    context
  })
};

export { highlightsStory };
