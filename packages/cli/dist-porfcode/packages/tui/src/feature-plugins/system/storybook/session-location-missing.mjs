import { createComponent as createComponent2, useTerminalDimensions, createElement, insertNode, setProp, createTextNode, insert, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { DialogWorkspaces } from '../../../component/dialog-workspaces.mjs';
import { SessionLocationUnavailable } from '../../../routes/session/location-missing.mjs';
import { StoryFooter } from './footer.mjs';
import { TextAttributes2 } from '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const directory = "/Users/kit/code/open-source/opencode-workerd-profile";
function SessionLocationMissingStory(props) {
  const dimensions = useTerminalDimensions();
  const theme = props.context.theme;
  const [message, setMessage] = createSignal("Choose another directory to continue");
  const open = () => props.context.ui.dialog.show(() => createComponent2(DialogWorkspaces, {
    projectID: "fixture-project",
    initialDirectories: [{
      directory: "/Users/kit/code/open-source/opencode"
    }, {
      directory: "/Users/kit/code/open-source/opencode-instruction-rename",
      strategy: "git_worktree"
    }],
    fixture: true,
    onSelect: (selection) => {
      if (selection.type !== "directory") return;
      setMessage(`Selected ${selection.directory}`);
      props.context.ui.dialog.clear();
    }
  }));
  props.context.keymap.layer(() => ({
    commands: [{
      bind: "escape",
      title: "Back to storybook",
      group: "Storybook",
      run: () => props.context.ui.router.navigate({
        type: "plugin",
        name: "storybook"
      })
    }]
  }));
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text"), _el$5 = createElement("text"), _el$7 = createElement("box"), _el$8 = createElement("text"), _el$0 = createElement("text"), _el$10 = createElement("box"), _el$11 = createElement("text"), _el$13 = createElement("text"), _el$15 = createElement("box");
    insertNode(_el$, _el$2);
    insertNode(_el$2, _el$3);
    insertNode(_el$2, _el$5);
    insertNode(_el$2, _el$7);
    insertNode(_el$2, _el$8);
    insertNode(_el$2, _el$0);
    insertNode(_el$2, _el$10);
    insertNode(_el$2, _el$11);
    insertNode(_el$2, _el$13);
    insertNode(_el$2, _el$15);
    setProp(_el$2, "paddingLeft", 2);
    setProp(_el$2, "paddingRight", 2);
    setProp(_el$2, "paddingTop", 1);
    setProp(_el$2, "flexGrow", 1);
    insertNode(_el$3, createTextNode(`Workerd Modal workspace driver`));
    insertNode(_el$5, createTextNode(`build · GPT-5.6 Sol (high)`));
    setProp(_el$7, "height", 1);
    insertNode(_el$8, createTextNode(`You`));
    insertNode(_el$0, createTextNode(`Test the mounted workspace and verify the deployment.`));
    setProp(_el$10, "height", 1);
    insertNode(_el$11, createTextNode(`Build · GPT-5.6 Sol (high)`));
    insertNode(_el$13, createTextNode(`The deployment is verified and the worktree is clean.`));
    setProp(_el$15, "flexGrow", 1);
    insert(_el$2, createComponent2(SessionLocationUnavailable, {
      directory,
      onMove: open
    }), null);
    insert(_el$, createComponent2(StoryFooter, {
      get context() {
        return props.context;
      },
      title: "storybook / missing session directory",
      get status() {
        return message();
      },
      controls: [{
        shortcut: "enter",
        label: "confirm"
      }, {
        shortcut: "esc",
        label: "back"
      }]
    }), null);
    effect((_p$) => {
      var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = theme.background.raised.base, _v$4 = theme.text.base, _v$5 = TextAttributes2.BOLD, _v$6 = theme.text.muted, _v$7 = theme.text.base, _v$8 = theme.text.muted, _v$9 = theme.text.base, _v$0 = theme.text.muted;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$3, "fg", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$3, "attributes", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = setProp(_el$5, "fg", _v$6, _p$.n));
      _v$7 !== _p$.s && (_p$.s = setProp(_el$8, "fg", _v$7, _p$.s));
      _v$8 !== _p$.h && (_p$.h = setProp(_el$0, "fg", _v$8, _p$.h));
      _v$9 !== _p$.r && (_p$.r = setProp(_el$11, "fg", _v$9, _p$.r));
      _v$0 !== _p$.d && (_p$.d = setProp(_el$13, "fg", _v$0, _p$.d));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0,
      s: void 0,
      h: void 0,
      r: void 0,
      d: void 0
    });
    return _el$;
  })();
}
const sessionLocationMissingStory = {
  id: "session-location-missing",
  title: "Missing session directory",
  render: (context) => createComponent2(SessionLocationMissingStory, {
    context
  })
};

export { sessionLocationMissingStory };
