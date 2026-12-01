import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, onMount, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createSimpleContext } from './helper.mjs';
import { useLog } from './log.mjs';
import { useStorage } from './storage.mjs';
import { useEvent } from './event.mjs';
import { errorMessage } from '../util/error.mjs';
import { useExit } from './exit.mjs';
import { useEpilogue } from './epilogue.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { DialogUpdate } from '../component/dialog-update.mjs';

const {
  use: useUpdateNotification,
  provider: UpdateNotificationProvider
} = createSimpleContext({
  name: "UpdateNotification",
  init: (props) => {
    const event = useEvent();
    const exit = useExit();
    const epilogue = useEpilogue();
    const dialog = useDialog();
    const log = useLog({
      component: "update-notification"
    });
    const [state, setState] = createSignal();
    const [notification, setNotification] = createSignal();
    const [notifications, markNotification] = useStorage().store("update-notifications", {
      initial: {
        versions: []
      }
    });
    const notify = (notice) => {
      if (!props.updater) return;
      if (notice.type === "installed" && !(notice.source === "server" && notice.remote)) epilogue.updatedVersion(notice.version);
      if (notifications.versions.includes(`${notice.source}:${notice.version}`) || notice.source === "client" && notifications.versions.includes(notice.version)) return;
      setNotification((current) => {
        if (notice.source === "server" && current?.source === "client") return current;
        return notice;
      });
    };
    const dismiss = () => {
      const current = notification();
      if (!current) return;
      setNotification(void 0);
      void markNotification((draft) => {
        draft.versions = [...draft.versions, `${current.source}:${current.version}`].slice(-100);
      }).catch((error) => log.error("failed to persist update notification", {
        error
      }));
    };
    const install = async () => {
      const updater = props.updater;
      const current = state();
      if (!updater || !current || current.type !== "available") return;
      setState({
        type: "installing",
        version: current.version
      });
      await updater.apply(current.version).then(() => {
        epilogue.updatedVersion(current.version);
        setState({
          type: "installed",
          version: current.version
        });
      }, (error) => setState({
        type: "failed",
        message: errorMessage(error)
      }));
    };
    const check = async (signal) => {
      const updater = props.updater;
      if (!updater || state()?.type === "installing") return;
      const result = await updater.check(signal, (version) => {
        if (!signal.aborted) setState({
          type: "installing",
          version
        });
      }).finally(() => {
        if (state()?.type === "installing") setState(void 0);
      });
      if (signal.aborted) return;
      if (result?.type === "unavailable") return result.message;
      if (result?.type === "installed") epilogue.updatedVersion(result.version);
      setState(result);
    };
    const restart = () => {
      const current = state();
      if (current?.type !== "installed") return;
      exit();
    };
    const open = (origin) => {
      if (!props.updater) return;
      const current = notification();
      const known = current && (current.source === "client" || !current.remote) ? current : void 0;
      if (origin === "notification" && !known) return;
      const active = state();
      if (known && active?.type !== "installing" && !(active?.type === "installed" && active.version === known.version)) setState({
        type: known.type,
        version: known.version
      });
      const status = state()?.type;
      dialog.replace(() => createComponent2(DialogUpdate, {
        check: status === void 0 || status === "failed" ? check : void 0,
        state,
        skip: dismiss,
        install,
        restart
      }));
    };
    onMount(() => {
      if (!props.updater) return;
      onCleanup(props.updater.subscribe((notice) => notify({
        ...notice,
        source: "client"
      })));
    });
    onCleanup(event.on("installation.update-available", (event2) => notify({
      source: "server",
      remote: props.updater?.remote ?? false,
      type: "available",
      version: event2.data.version
    })));
    onCleanup(event.on("installation.updated", (event2) => notify({
      source: "server",
      remote: props.updater?.remote ?? false,
      type: "installed",
      version: event2.data.version
    })));
    return {
      notification,
      dismiss,
      open: props.updater ? open : void 0
    };
  }
});

export { UpdateNotificationProvider, useUpdateNotification };
