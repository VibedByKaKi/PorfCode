import { createComponent as createComponent2, useTerminalDimensions, createElement, insertNode, setProp, createTextNode, insert, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../../plugin/src/tui/plugin.mjs';
import { createSignal, For } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { StoryFooter } from './footer.mjs';
import { mermanLayoutsStory } from './merman-layouts.mjs';
import { sessionTabsStory } from './session-tabs.mjs';
import { sessionLocationMissingStory } from './session-location-missing.mjs';
import { oneCellSpinnerStory } from './one-cell-spinner.mjs';
import { linkClicksStory } from './link-clicks.mjs';
import { highlightsStory } from './highlights.mjs';
import { todoStory } from './todo.mjs';

const stories = [mermanLayoutsStory, sessionTabsStory, sessionLocationMissingStory, oneCellSpinnerStory, linkClicksStory, highlightsStory, todoStory];
function Commands(props) {
  props.context.keymap.layer(() => ({
    mode: "global",
    commands: [{
      id: "app.storybook",
      title: "Open storybook",
      group: "Debug",
      palette: true,
      run() {
        props.context.ui.router.navigate({
          type: "plugin",
          name: "storybook"
        });
        props.context.ui.dialog.clear();
      }
    }, ...stories.map((story) => ({
      id: `app.storybook.${story.id}`,
      title: `Storybook: ${story.title}`,
      group: "Debug",
      palette: true,
      run() {
        props.context.ui.router.navigate({
          type: "plugin",
          name: "storybook",
          data: {
            story: story.id
          }
        });
        props.context.ui.dialog.clear();
      }
    }))]
  }));
  return null;
}
function StorybookIndex(props) {
  const dimensions = useTerminalDimensions();
  const theme = props.context.theme;
  const [selected, setSelected] = createSignal(0);
  const open = (story) => props.context.ui.router.navigate({
    type: "plugin",
    name: "storybook",
    data: {
      story: story.id
    }
  });
  props.context.keymap.layer(() => ({
    commands: [{
      bind: "escape",
      title: "Back home",
      group: "Storybook",
      run() {
        props.context.ui.router.navigate({
          type: "home"
        });
      }
    }, {
      bind: "up,k",
      title: "Previous story",
      group: "Storybook",
      run: () => setSelected((current) => (current + stories.length - 1) % stories.length)
    }, {
      bind: "down,j",
      title: "Next story",
      group: "Storybook",
      run: () => setSelected((current) => (current + 1) % stories.length)
    }, {
      bind: "return",
      title: "Open story",
      group: "Storybook",
      run: () => open(stories[selected()])
    }, ...stories.map((story, index) => ({
      bind: String(index + 1),
      title: `Open ${story.title}`,
      group: "Storybook",
      run: () => open(story)
    }))]
  }));
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text"), _el$5 = createElement("text"), _el$7 = createElement("box"), _el$8 = createElement("box");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$8);
    setProp(_el$, "flexDirection", "column");
    insertNode(_el$2, _el$3);
    insertNode(_el$2, _el$5);
    insertNode(_el$2, _el$7);
    setProp(_el$2, "paddingTop", 2);
    setProp(_el$2, "paddingLeft", 2);
    setProp(_el$2, "flexDirection", "column");
    insertNode(_el$3, createTextNode(`storybook`));
    insertNode(_el$5, createTextNode(`fixture-driven simulations of production components`));
    setProp(_el$7, "height", 1);
    insert(_el$2, createComponent2(For, {
      each: stories,
      children: (story, index) => (() => {
        var _el$9 = createElement("text"), _el$0 = createTextNode(` `);
        insertNode(_el$9, _el$0);
        insert(_el$9, () => index() === selected() ? "› " : "  ", _el$0);
        insert(_el$9, () => index() + 1, _el$0);
        insert(_el$9, () => story.title, null);
        effect((_$p) => setProp(_el$9, "fg", index() === selected() ? theme.text.base : theme.text.muted, _$p));
        return _el$9;
      })()
    }), null);
    setProp(_el$8, "flexGrow", 1);
    insert(_el$, createComponent2(StoryFooter, {
      get context() {
        return props.context;
      },
      title: "storybook",
      controls: [{
        shortcut: "↑/↓",
        label: "select"
      }, {
        shortcut: "enter",
        label: "open"
      }, {
        shortcut: "esc",
        label: "home"
      }]
    }), null);
    effect((_p$) => {
      var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = theme.background.base, _v$4 = theme.text.base, _v$5 = theme.text.muted;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$3, "fg", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$5, "fg", _v$5, _p$.i));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0
    });
    return _el$;
  })();
}
const Storybook = define({
  id: "opencode.storybook",
  setup(context) {
    context.ui.router.register({
      name: "storybook",
      render: (input) => {
        const story = stories.find((story2) => story2.id === input.data?.story);
        if (story) return story.render(context);
        return createComponent2(StorybookIndex, {
          context
        });
      }
    });
    context.ui.slot({
      append: "app",
      render: () => createComponent2(Commands, {
        context
      })
    });
  }
});

export { Storybook as default };
