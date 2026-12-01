import { define } from '../../../../plugin/src/tui/plugin.mjs';

function notify(context, sessionID, message, sound, title) {
  const session = sessionID ? context.data.session.get(sessionID) : void 0;
  const isSubagent = session?.parentID !== void 0;
  void context.attention.notify({
    title: title ?? session?.title,
    message,
    notification: isSubagent ? false : { when: "blurred" },
    sound: { name: sound, when: "always" }
  });
}
function hasRunningChild(context, sessionID) {
  return context.data.session.family(sessionID).some(
    (child) => child !== sessionID && context.data.session.get(child)?.parentID === sessionID && context.data.session.status(child) === "running"
  );
}
const Notifications = define({
  id: "opencode.notifications",
  setup(context) {
    const errored = /* @__PURE__ */ new Set();
    const terminal = /* @__PURE__ */ new Set();
    const forms = /* @__PURE__ */ new Set();
    const permissions = /* @__PURE__ */ new Set();
    const started = (sessionID) => {
      errored.delete(sessionID);
      terminal.delete(sessionID);
    };
    const ended = (sessionID) => {
      if (terminal.has(sessionID)) return;
      terminal.add(sessionID);
      if (errored.has(sessionID)) {
        errored.delete(sessionID);
        return;
      }
      const session = context.data.session.get(sessionID);
      notify(context, sessionID, "Session done", session?.parentID ? "subagent_done" : "done");
    };
    const dispose = [
      context.data.on("form.created", (event) => {
        if (forms.has(event.data.form.id)) return;
        forms.add(event.data.form.id);
        notify(context, event.data.form.sessionID, "Input needs response", "question", event.data.form.title);
      }),
      context.data.on("form.replied", (event) => forms.delete(event.data.id)),
      context.data.on("form.cancelled", (event) => forms.delete(event.data.id)),
      context.data.on("permission.asked", (event) => {
        if (permissions.has(event.data.id)) return;
        permissions.add(event.data.id);
        notify(context, event.data.sessionID, "Permission needs input", "permission");
      }),
      context.data.on("permission.replied", (event) => permissions.delete(event.data.requestID)),
      context.data.on("session.execution.started", (event) => started(event.data.sessionID)),
      context.data.on("session.execution.succeeded", (event) => {
        const session = context.data.session.get(event.data.sessionID);
        if (!session?.parentID && hasRunningChild(context, event.data.sessionID)) return;
        ended(event.data.sessionID);
      }),
      context.data.on("session.execution.interrupted", (event) => ended(event.data.sessionID)),
      context.data.on("session.execution.failed", (event) => {
        const sessionID = event.data.sessionID;
        if (terminal.has(sessionID)) return;
        if (errored.has(sessionID)) {
          ended(sessionID);
          return;
        }
        errored.add(sessionID);
        if (event.data.error.type !== "provider.free-limit" && event.data.error.type !== "provider.go-limit") {
          notify(context, sessionID, event.data.error.message, "error");
          context.ui.toast.show({
            sessionID,
            title: "Session failed",
            message: event.data.error.message,
            variant: "error"
          });
        }
        ended(sessionID);
      })
    ];
    return () => dispose.reverse().forEach((cleanup) => cleanup());
  }
});

export { Notifications as default };
