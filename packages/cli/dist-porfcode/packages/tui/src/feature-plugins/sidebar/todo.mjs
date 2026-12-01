import { createComponent as createComponent2, createElement, insertNode, setProp, insert, effect, createTextNode, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createMemo, Show, For } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { TodoItem } from '../../component/todo-item.mjs';
import { sessionTodos } from '../../util/todo.mjs';

function SidebarTodo(props) {
  const [view, updateView] = props.context.storage.store("view", {
    initial: {
      open: true
    }
  });
  const theme = props.context.theme;
  const list = createMemo(() => sessionTodos(props.context.data.session.message.list(props.sessionID), props.context.data.session.get(props.sessionID)?.revert?.messageID));
  const remaining = createMemo(() => list().filter((item) => item.status === "pending" || item.status === "in_progress").length);
  return createComponent2(Show, {
    get when() {
      return list().length > 0;
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box"), _el$4 = createElement("text"), _el$5 = createElement("b");
      insertNode(_el$, _el$2);
      insertNode(_el$2, _el$4);
      setProp(_el$2, "flexDirection", "row");
      setProp(_el$2, "gap", 1);
      setProp(_el$2, "onMouseDown", () => {
        if (list().length <= 2) return;
        void updateView((draft) => {
          draft.open = !draft.open;
        }).catch((error) => console.error("Failed to persist todo sidebar state", error));
      });
      insert(_el$2, createComponent2(Show, {
        get when() {
          return list().length > 2;
        },
        get children() {
          var _el$3 = createElement("text");
          insert(_el$3, () => view.open ? "▼" : "▶");
          effect((_$p) => setProp(_el$3, "fg", theme.text.base, _$p));
          return _el$3;
        }
      }), _el$4);
      insertNode(_el$4, _el$5);
      insertNode(_el$5, createTextNode(`Todo`));
      insert(_el$4, createComponent2(Show, {
        get when() {
          return memo2(() => list().length > 2)() && !view.open;
        },
        get children() {
          var _el$7 = createElement("span"), _el$8 = createTextNode(` (`), _el$9 = createTextNode(` remaining)`);
          insertNode(_el$7, _el$8);
          insertNode(_el$7, _el$9);
          insert(_el$7, remaining, _el$9);
          effect((_$p) => setProp(_el$7, "style", {
            fg: theme.text.muted
          }, _$p));
          return _el$7;
        }
      }), null);
      insert(_el$, createComponent2(Show, {
        get when() {
          return list().length <= 2 || view.open;
        },
        get children() {
          return createComponent2(For, {
            get each() {
              return list();
            },
            children: (item) => createComponent2(TodoItem, {
              theme,
              todo: item
            })
          });
        }
      }), null);
      effect((_$p) => setProp(_el$4, "fg", theme.text.base, _$p));
      return _el$;
    }
  });
}
const SidebarTodo$1 = define({
  id: "opencode.sidebar.todo",
  setup(context) {
    context.ui.slot({
      append: "sidebar.content",
      render: (props) => createComponent2(SidebarTodo, {
        context,
        get sessionID() {
          return props.sessionID;
        }
      })
    });
  }
});

export { SidebarTodo, SidebarTodo$1 as default };
