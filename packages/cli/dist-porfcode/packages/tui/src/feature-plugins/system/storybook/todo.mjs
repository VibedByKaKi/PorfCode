import { createComponent as createComponent2, useTerminalDimensions, createElement, insertNode, setProp, createTextNode, insert, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo, For } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { SidebarTodo } from '../../sidebar/todo.mjs';
import { StoryFooter } from './footer.mjs';

const statuses = ["pending", "in_progress", "completed", "cancelled"];
const initial = [{
  content: "Read the existing sidebar plugins",
  status: "completed"
}, {
  content: "Derive the current list from the latest todowrite call",
  status: "in_progress"
}, {
  content: "Render the todowrite tool part like V1",
  status: "pending"
}, {
  content: "Add a database table for todos",
  status: "cancelled"
}];
function TodoStory(props) {
  const dimensions = useTerminalDimensions();
  const theme = props.context.theme;
  const [todos, setTodos] = createSignal(initial);
  const [selected, setSelected] = createSignal(0);
  const messages = createMemo(() => [{
    id: "fixture-message",
    type: "assistant",
    agent: "build",
    model: {
      providerID: "fixture",
      id: "fixture"
    },
    time: {
      created: 0,
      completed: 1
    },
    content: [{
      type: "tool",
      id: "fixture-todowrite",
      name: "todowrite",
      time: {
        created: 0,
        completed: 1
      },
      state: {
        status: "completed",
        input: {
          todos: todos()
        },
        content: [{
          type: "text",
          text: "updated"
        }]
      }
    }]
  }]);
  const fixture = {
    ...props.context,
    data: {
      ...props.context.data,
      session: {
        ...props.context.data.session,
        get: () => void 0,
        message: {
          ...props.context.data.session.message,
          list: () => messages()
        }
      }
    }
  };
  const cycle = () => setTodos((list) => list.map((todo, index) => index === selected() ? {
    ...todo,
    status: statuses[(statuses.indexOf(todo.status) + 1) % statuses.length]
  } : todo));
  props.context.keymap.layer(() => ({
    commands: [{
      bind: "escape",
      title: "Back to storybook",
      group: "Storybook",
      run: () => props.context.ui.router.navigate({
        type: "plugin",
        name: "storybook"
      })
    }, {
      bind: "up,k",
      title: "Previous todo",
      group: "Storybook",
      run: () => setSelected((index) => Math.max(0, index - 1))
    }, {
      bind: "down,j",
      title: "Next todo",
      group: "Storybook",
      run: () => setSelected((index) => Math.min(todos().length - 1, index + 1))
    }, {
      bind: "s",
      title: "Cycle status",
      group: "Storybook",
      run: cycle
    }, {
      bind: "a",
      title: "Add todo",
      group: "Storybook",
      run: () => setTodos((list) => [...list, {
        content: `Follow-up task ${list.length + 1} with a longer description that wraps`,
        status: "pending"
      }])
    }, {
      bind: "c",
      title: "Complete all",
      group: "Storybook",
      run: () => setTodos((list) => list.map((todo) => ({
        ...todo,
        status: "completed"
      })))
    }, {
      bind: "x",
      title: "Clear todos",
      group: "Storybook",
      run: () => {
        setTodos([]);
        setSelected(0);
      }
    }, {
      bind: "r",
      title: "Reset",
      group: "Storybook",
      run: () => {
        setTodos(initial);
        setSelected(0);
      }
    }]
  }));
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("text"), _el$6 = createElement("box"), _el$7 = createElement("box");
    insertNode(_el$, _el$2);
    insertNode(_el$2, _el$3);
    insertNode(_el$2, _el$7);
    setProp(_el$2, "flexDirection", "row");
    setProp(_el$2, "flexGrow", 1);
    setProp(_el$2, "paddingTop", 1);
    setProp(_el$2, "paddingLeft", 2);
    setProp(_el$2, "paddingRight", 2);
    setProp(_el$2, "gap", 4);
    insertNode(_el$3, _el$4);
    insertNode(_el$3, _el$6);
    setProp(_el$3, "flexGrow", 1);
    setProp(_el$3, "flexDirection", "column");
    insertNode(_el$4, createTextNode(`Fixture todowrite input`));
    setProp(_el$6, "height", 1);
    insert(_el$3, createComponent2(For, {
      get each() {
        return todos();
      },
      children: (todo, index) => (() => {
        var _el$8 = createElement("text"), _el$9 = createTextNode(` `);
        insertNode(_el$8, _el$9);
        insert(_el$8, () => index() === selected() ? "› " : "  ", _el$9);
        insert(_el$8, () => todo.status.padEnd(11), _el$9);
        insert(_el$8, () => todo.content, null);
        effect((_$p) => setProp(_el$8, "fg", index() === selected() ? theme.text.formfield.selected : theme.text.muted, _$p));
        return _el$8;
      })()
    }), null);
    setProp(_el$7, "width", 38);
    setProp(_el$7, "flexShrink", 0);
    setProp(_el$7, "padding", 1);
    insert(_el$7, createComponent2(SidebarTodo, {
      context: fixture,
      sessionID: "fixture-session"
    }));
    insert(_el$, createComponent2(StoryFooter, {
      get context() {
        return props.context;
      },
      title: "storybook / todo sidebar",
      get details() {
        return [`${todos().length} todos`];
      },
      message: "Hidden when there are no pending or in-progress todos",
      controls: [{
        shortcut: "↑↓",
        label: "select"
      }, {
        shortcut: "s",
        label: "cycle status"
      }, {
        shortcut: "a",
        label: "add"
      }, {
        shortcut: "c",
        label: "complete all"
      }, {
        shortcut: "x",
        label: "clear"
      }, {
        shortcut: "r",
        label: "reset"
      }, {
        shortcut: "esc",
        label: "back"
      }]
    }), null);
    effect((_p$) => {
      var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = theme.background.base, _v$4 = theme.text.base, _v$5 = theme.background.raised.base;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$4, "fg", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$7, "backgroundColor", _v$5, _p$.i));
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
const todoStory = {
  id: "todo",
  title: "Todo sidebar",
  render: (context) => createComponent2(TodoStory, {
    context
  })
};

export { todoStory };
