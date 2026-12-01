import { createComponent as createComponent2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, onMount, createMemo, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useData } from '../../context/data.mjs';
import { useRoute } from '../../context/route.mjs';
import { useClient } from '../../context/client.mjs';
import { Spinner } from '../../component/spinner.mjs';
import { DialogSelect } from '../../ui/dialog-select.mjs';
import { useDialog, DialogLayout, DIALOG_LIST_INSET, DialogHeader } from '../../ui/dialog.mjs';
import { useToast } from '../../ui/toast.mjs';
import { errorMessage } from '../../util/error.mjs';
import { time } from '../../util/locale.mjs';
import { usePromptRestore } from '../../prompt/restore.mjs';

function DialogFork(props) {
  const data = useData();
  const dialog = useDialog();
  const client = useClient();
  const route = useRoute();
  const toast = useToast();
  const restorePrompt = usePromptRestore();
  const [pending, setPending] = createSignal(!!props.messageID);
  const fork = async (messageID) => {
    setPending(true);
    const message = messageID ? data.session.message.get(props.sessionID, messageID) : void 0;
    const prompt = message?.type === "user" ? await restorePrompt(message, {
      allowMissing: false
    }).catch((error) => {
      toast.show({
        message: errorMessage(error),
        variant: "error",
        duration: 5e3
      });
      return null;
    }) : void 0;
    if (prompt === null) return dialog.clear();
    const result = await client.api.session.fork({
      sessionID: props.sessionID,
      before: messageID
    }).catch((error) => {
      toast.show({
        message: errorMessage(error),
        variant: "error",
        duration: 5e3
      });
      return void 0;
    });
    if (!result) return dialog.clear();
    route.navigate({
      sessionID: result.id,
      type: "session",
      prompt: prompt && {
        ...prompt,
        agents: prompt.agents ?? []
      }
    });
    dialog.clear();
    toast.show({
      message: "Forked session",
      variant: "success",
      duration: 4e3
    });
  };
  onMount(() => {
    dialog.setSize("large");
    if (props.messageID) void fork(props.messageID);
  });
  const options = createMemo(() => [{
    title: "Full session",
    value: void 0,
    onSelect: () => fork()
  }, ...data.session.message.list(props.sessionID).filter((message) => message.type === "user").toReversed().map((message) => ({
    title: message.text.replace(/\n/g, " "),
    value: message.id,
    footer: time(message.time.created),
    onSelect: () => fork(message.id)
  }))]);
  return createComponent2(Show, {
    get when() {
      return !pending();
    },
    get fallback() {
      return createComponent2(DialogLayout, {
        inset: DIALOG_LIST_INSET,
        get header() {
          return createComponent2(DialogHeader, {
            title: "Fork session"
          });
        },
        get children() {
          return createComponent2(Spinner, {
            children: "Forking session…"
          });
        }
      });
    },
    get children() {
      return createComponent2(DialogSelect, {
        onMove: (option) => props.onMove?.(option.value),
        title: "Fork session",
        get options() {
          return options();
        }
      });
    }
  });
}

export { DialogFork };
