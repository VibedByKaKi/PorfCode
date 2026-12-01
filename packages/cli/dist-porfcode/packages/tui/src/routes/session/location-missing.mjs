import { createComponent as createComponent2, createElement, insertNode, setProp, insert, createTextNode, effect } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTuiPaths } from '../../context/runtime.mjs';
import { useTheme } from '../../context/theme.mjs';
import { truncateMiddle } from '../../util/locale.mjs';
import { abbreviateHome } from '../../util/path-format.mjs';
import { SessionQuestion } from './permission.mjs';
import { useDialog } from '../../ui/dialog.mjs';
import { useClient } from '../../context/client.mjs';
import { useToast } from '../../ui/toast.mjs';
import { errorMessage } from '../../util/error.mjs';
import { DialogWorkspaces } from '../../component/dialog-workspaces.mjs';
import { useData } from '../../context/data.mjs';

function SessionLocationMissing(props) {
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  const data = useData();
  function open() {
    dialog.replace(() => createComponent2(DialogWorkspaces, {
      get projectID() {
        return props.projectID;
      },
      get location() {
        return {
          directory: props.directory
        };
      },
      get current() {
        return {
          type: "directory",
          directory: props.directory,
          subdirectory: !!data.session.get(props.sessionID)?.subpath
        };
      },
      onSelect: (selection) => void select(selection)
    }));
  }
  async function select(selection) {
    dialog.clear();
    const directory = selection.type === "directory" ? selection.directory : await client.api.worktree.create({
      projectID: props.projectID,
      name: selection.name
    }).then((result) => {
      if (!result.directory) throw new Error("No worktree directory returned");
      return result.directory;
    }).catch((error) => {
      toast.show({
        title: "Creating workspace failed",
        message: errorMessage(error),
        variant: "error"
      });
      return void 0;
    });
    if (!directory) return;
    await client.api.session.move({
      sessionID: props.sessionID,
      directory
    }).catch((error) => {
      toast.show({
        title: "Failed to move session",
        message: errorMessage(error),
        variant: "error"
      });
    });
  }
  return createComponent2(SessionLocationUnavailable, {
    get directory() {
      return props.directory;
    },
    onMove: open
  });
}
function SessionLocationUnavailable(props) {
  const paths = useTuiPaths();
  const theme = useTheme();
  const directory = createMemo(() => truncateMiddle(abbreviateHome(props.directory, paths.home), 72));
  return createComponent2(SessionQuestion, {
    id: "session.location-missing",
    group: "Session recovery",
    choicesLabel: "Recovery actions",
    get instance() {
      return props.directory;
    },
    title: "Session location unavailable",
    get body() {
      return (() => {
        var _el$ = createElement("box"), _el$2 = createElement("text"), _el$3 = createElement("text");
        insertNode(_el$, _el$2);
        insertNode(_el$, _el$3);
        setProp(_el$, "paddingLeft", 1);
        setProp(_el$, "gap", 1);
        insert(_el$2, directory);
        insertNode(_el$3, createTextNode(`Choose another directory to continue this session.`));
        effect((_p$) => {
          var _v$ = theme.text.muted, _v$2 = theme.text.base;
          _v$ !== _p$.e && (_p$.e = setProp(_el$2, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$;
      })();
    },
    options: {
      move: "Choose directory"
    },
    get onSelect() {
      return props.onMove;
    }
  });
}

export { SessionLocationMissing, SessionLocationUnavailable };
