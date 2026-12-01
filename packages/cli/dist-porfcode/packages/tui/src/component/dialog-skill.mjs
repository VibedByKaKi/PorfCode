import { createComponent as createComponent2, createElement, insertNode, setProp, createTextNode, effect, insert, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { createSignal, createResource, createMemo, Switch, Match } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useDialog, DIALOG_LIST_INSET } from '../ui/dialog.mjs';
import { useTheme } from '../context/theme.mjs';
import { errorMessage } from '../util/error.mjs';
import { useData } from '../context/data.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function DialogSkill(props) {
  const dialog = useDialog();
  const data = useData();
  const theme = useTheme();
  dialog.setSize("large");
  const [loadError, setLoadError] = createSignal();
  const [skills] = createResource(() => Promise.resolve().then(async () => {
    const current = data.location.skill.list(props.location);
    if (current) return current;
    await data.location.skill.sync(props.location);
    return data.location.skill.list(props.location) ?? [];
  }).catch((error) => {
    setLoadError(error);
    return void 0;
  }));
  const showError = createMemo(() => Boolean(loadError()));
  const options = createMemo(() => {
    if (showError()) return [];
    const list = skills() ?? [];
    const maxWidth = Math.max(0, ...list.map((s) => s.name.length));
    return list.map((skill) => ({
      title: skill.name.padEnd(maxWidth),
      description: skill.description?.replace(/\s+/g, " ").trim(),
      value: skill.id,
      onSelect: () => {
        props.onSelect(skill.id);
        dialog.clear();
      }
    }));
  });
  return createComponent2(DialogSelect, {
    title: "Skills",
    get options() {
      return options();
    },
    get renderFilter() {
      return memo2(() => !!!showError())() && !skills.loading;
    },
    get locked() {
      return showError() || skills.loading;
    },
    get emptyView() {
      return createComponent2(Switch, {
        get fallback() {
          return (() => {
            var _el$0 = createElement("box"), _el$1 = createElement("text");
            insertNode(_el$0, _el$1);
            setProp(_el$0, "paddingLeft", DIALOG_LIST_INSET);
            setProp(_el$0, "paddingRight", DIALOG_LIST_INSET);
            insertNode(_el$1, createTextNode(`No skills available`));
            effect((_$p) => setProp(_el$1, "fg", theme.text.muted, _$p));
            return _el$0;
          })();
        },
        get children() {
          return [createComponent2(Match, {
            get when() {
              return showError();
            },
            get children() {
              var _el$ = createElement("box"), _el$2 = createElement("text"), _el$4 = createElement("text"), _el$5 = createElement("text");
              insertNode(_el$, _el$2);
              insertNode(_el$, _el$4);
              insertNode(_el$, _el$5);
              setProp(_el$, "paddingLeft", DIALOG_LIST_INSET);
              setProp(_el$, "paddingRight", DIALOG_LIST_INSET);
              insertNode(_el$2, createTextNode(`Could not load skills`));
              insert(_el$4, () => errorMessage(loadError()));
              insertNode(_el$5, createTextNode(`Close and reopen Skills to try again.`));
              effect((_p$) => {
                var _v$ = theme.text.feedback.error.base, _v$2 = TextAttributes2.BOLD, _v$3 = theme.text.muted, _v$4 = theme.text.muted;
                _v$ !== _p$.e && (_p$.e = setProp(_el$2, "fg", _v$, _p$.e));
                _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "attributes", _v$2, _p$.t));
                _v$3 !== _p$.a && (_p$.a = setProp(_el$4, "fg", _v$3, _p$.a));
                _v$4 !== _p$.o && (_p$.o = setProp(_el$5, "fg", _v$4, _p$.o));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0,
                o: void 0
              });
              return _el$;
            }
          }), createComponent2(Match, {
            get when() {
              return skills.loading;
            },
            get children() {
              var _el$7 = createElement("box"), _el$8 = createElement("text");
              insertNode(_el$7, _el$8);
              setProp(_el$7, "paddingLeft", DIALOG_LIST_INSET);
              setProp(_el$7, "paddingRight", DIALOG_LIST_INSET);
              insertNode(_el$8, createTextNode(`Loading skills…`));
              effect((_$p) => setProp(_el$8, "fg", theme.text.muted, _$p));
              return _el$7;
            }
          })];
        }
      });
    },
    get noMatchView() {
      return (() => {
        var _el$11 = createElement("box"), _el$12 = createElement("text");
        insertNode(_el$11, _el$12);
        setProp(_el$11, "paddingLeft", DIALOG_LIST_INSET);
        setProp(_el$11, "paddingRight", DIALOG_LIST_INSET);
        insertNode(_el$12, createTextNode(`No skills found`));
        effect((_$p) => setProp(_el$12, "fg", theme.text.muted, _$p));
        return _el$11;
      })();
    }
  });
}

export { DialogSkill };
