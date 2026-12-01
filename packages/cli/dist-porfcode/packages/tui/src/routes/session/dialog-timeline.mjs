import { createComponent as createComponent2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { onMount, createMemo } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useData } from '../../context/data.mjs';
import { DialogSelect } from '../../ui/dialog-select.mjs';
import { time } from '../../util/locale.mjs';
import { DialogMessage } from './dialog-message.mjs';
import { useDialog } from '../../ui/dialog.mjs';

function DialogTimeline(props) {
  const data = useData();
  const dialog = useDialog();
  onMount(() => {
    dialog.setSize("large");
  });
  const options = createMemo(() => {
    const messages = data.session.message.list(props.sessionID);
    const result = [];
    for (const message of messages) {
      if (message.type !== "user") continue;
      result.push({
        title: message.text.replace(/\n/g, " "),
        value: message.id,
        footer: time(message.time.created),
        onSelect: (dialog2) => {
          dialog2.replace(() => createComponent2(DialogMessage, {
            get messageID() {
              return message.id;
            },
            get sessionID() {
              return props.sessionID;
            }
          }));
        }
      });
    }
    result.reverse();
    return result;
  });
  return createComponent2(DialogSelect, {
    onMove: (option) => props.onMove(option.value),
    title: "Timeline",
    searchInTitle: true,
    titlePlaceholder: "Search timeline",
    get options() {
      return options();
    }
  });
}

export { DialogTimeline };
