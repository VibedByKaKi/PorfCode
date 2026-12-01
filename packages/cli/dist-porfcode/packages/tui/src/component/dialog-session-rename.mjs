import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { DialogPrompt } from '../ui/dialog-prompt.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { useClient } from '../context/client.mjs';
import { useToast } from '../ui/toast.mjs';
import { errorMessage } from '../util/error.mjs';

function DialogSessionRename(props) {
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  return createComponent2(DialogPrompt, {
    title: "Rename session",
    placeholder: "Session title",
    get value() {
      return props.currentTitle;
    },
    onConfirm: (value) => {
      const title = value.trim();
      if (!title) return;
      void client.api.session.update({
        sessionID: props.sessionID,
        title
      }).then(() => dialog.clear()).catch((error) => toast.show({
        message: `Failed to rename session: ${errorMessage(error)}`,
        variant: "error",
        duration: 5e3
      }));
    },
    onCancel: () => dialog.clear()
  });
}
DialogSessionRename.show = (dialog, sessionID, currentTitle) => dialog.replace(() => createComponent2(DialogSessionRename, {
  sessionID,
  currentTitle
}));

export { DialogSessionRename };
