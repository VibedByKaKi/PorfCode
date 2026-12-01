import { useRenderer, createComponent as createComponent2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useData } from '../../context/data.mjs';
import { DialogSelect } from '../../ui/dialog-select.mjs';
import { useClipboard } from '../../context/clipboard.mjs';
import { useToast } from '../../ui/toast.mjs';
import { useClient } from '../../context/client.mjs';
import { errorMessage } from '../../util/error.mjs';
import { DialogFork } from './dialog-fork.mjs';
import { usePromptRestore } from '../../prompt/restore.mjs';
import { appendToSessionPrompt } from '../../component/prompt/draft-stash.mjs';

function DialogMessage(props) {
  const data = useData();
  const clipboard = useClipboard();
  const toast = useToast();
  const client = useClient();
  const renderer = useRenderer();
  const restorePrompt = usePromptRestore();
  const message = createMemo(() => data.session.message.get(props.sessionID, props.messageID));
  return createComponent2(DialogSelect, {
    title: "Message Actions",
    searchInTitle: true,
    titlePlaceholder: "Search actions",
    options: [{
      title: "Jump to",
      value: "message.jump",
      description: "view message in session",
      onSelect: (dialog) => dialog.clear()
    }, {
      title: "Revert",
      value: "session.revert",
      description: "undo messages and file changes",
      onSelect: (dialog) => {
        const value = message();
        const {
          sessionID,
          messageID
        } = props;
        void (async () => {
          const restored = value?.type === "user" ? await restorePrompt(value) : void 0;
          await client.api.session.revert.stage({
            sessionID,
            messageID
          });
          if (restored) appendToSessionPrompt(sessionID, restored, renderer.widthMethod);
        })().catch((error) => toast.show({
          message: errorMessage(error),
          variant: "error",
          duration: 5e3
        }));
        dialog.clear();
      }
    }, {
      title: "Copy",
      value: "message.copy",
      description: "message text to clipboard",
      onSelect: async (dialog) => {
        const value = message();
        if (!value) return;
        const text = value.type === "user" ? value.text : value.type === "assistant" ? value.content.filter((content) => content.type === "text").map((content) => content.text).join("\n") : "text" in value ? value.text : "";
        try {
          await clipboard.write(text);
          dialog.clear();
        } catch (error) {
          toast.error(error);
        }
      }
    }, {
      title: "Fork",
      value: "session.fork",
      description: "create a new session",
      onSelect: (dialog) => {
        const value = message();
        if (!value || value.type !== "user") return;
        dialog.replace(() => createComponent2(DialogFork, {
          get sessionID() {
            return props.sessionID;
          },
          get messageID() {
            return props.messageID;
          }
        }));
      }
    }]
  });
}

export { DialogMessage };
