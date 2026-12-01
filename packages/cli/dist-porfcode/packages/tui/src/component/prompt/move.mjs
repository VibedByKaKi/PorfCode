import { createComponent as createComponent2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo, createEffect, onCleanup } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTuiPaths } from '../../context/runtime.mjs';
import { errorMessage } from '../../util/error.mjs';
import { useDialog } from '../../ui/dialog.mjs';
import { useClient } from '../../context/client.mjs';
import { useToast } from '../../ui/toast.mjs';
import { DialogWorkspaces } from '../dialog-workspaces.mjs';
import { useData } from '../../context/data.mjs';
import { useLocation } from '../../context/location.mjs';
import { useRoute } from '../../context/route.mjs';

function usePromptMove(input) {
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  const data = useData();
  const currentLocation = useLocation();
  const route = useRoute();
  const paths = useTuiPaths();
  const [creating, setCreating] = createSignal(false);
  const [creatingDots, setCreatingDots] = createSignal(3);
  const [progress, setProgress] = createSignal();
  const [destination, setDestination] = createSignal();
  function homeLocation() {
    const location = currentLocation.ref ?? data.location.default();
    return {
      ...location,
      directory: location.directory || paths.cwd
    };
  }
  async function create(name) {
    setCreating(true);
    setProgress("Creating worktree");
    try {
      const sessionID = input.sessionID();
      const session = sessionID ? await resolveSession(sessionID) : void 0;
      if (sessionID && !session) throw new Error("Unable to determine current session location");
      const location = session?.location ?? homeLocation();
      if (!data.location.info(location)) await data.location.syncInfo(location);
      const project = data.location.info(location)?.project;
      if (!project) throw new Error("Unable to determine current project");
      const result = await client.api.worktree.create({
        projectID: project.id,
        name
      });
      const directory = result.directory;
      if (!directory) throw new Error("No worktree directory returned");
      await data.location.syncInfo({
        directory
      });
      setProgress("Creating session");
      return directory;
    } catch (err) {
      setDestination(void 0);
      setProgress(void 0);
      setCreating(false);
      toast.show({
        title: "Creating workspace failed",
        message: errorMessage(err),
        variant: "error"
      });
      return;
    }
  }
  async function open() {
    const projectID = await resolveProjectID();
    if (!projectID) {
      toast.show({
        message: "Unable to determine current project",
        variant: "error"
      });
      return;
    }
    const sessionID = input.sessionID();
    const session = sessionID ? await resolveSession(sessionID) : void 0;
    dialog.replace(() => createComponent2(DialogWorkspaces, {
      projectID,
      get location() {
        return session?.location ?? homeLocation();
      },
      get current() {
        return destination() ?? (session ? {
          type: "directory",
          directory: session.location.directory,
          subdirectory: !!session.subpath
        } : {
          type: "directory",
          directory: homeLocation().directory,
          subdirectory: homeLocation().directory !== data.location.info(homeLocation())?.project.directory
        });
      },
      onCurrentChange: setDestination,
      onSelect: (selection) => {
        if (!input.sessionID() && selection.type === "new") {
          setDestination(selection);
          dialog.clear();
          return;
        }
        void selectWorkspace(selection);
      }
    }));
  }
  async function selectWorkspace(selection) {
    dialog.clear();
    const directory = selection.type === "new" ? await create(selection.name) : selection.directory;
    if (!directory) {
      setProgress(void 0);
      dialog.clear();
      return;
    }
    finishSubmit();
    route.navigate({
      type: "home",
      location: {
        directory
      }
    });
  }
  async function resolveProjectID() {
    const sessionID = input.sessionID();
    if (sessionID) return input.projectID() ?? (await resolveSession(sessionID))?.projectID;
    const location = homeLocation();
    const current = data.location.info(location);
    if (current) return current.project.id;
    return client.api.location.get({
      location: {
        directory: location.directory
      }
    }).then((result) => result.project.id).catch(() => void 0);
  }
  async function resolveSession(sessionID) {
    const session = data.session.get(sessionID);
    if (session) return session;
    await data.session.sync(sessionID).catch(() => void 0);
    return data.session.get(sessionID);
  }
  const pending = createMemo(() => Boolean(destination()));
  const pendingNew = createMemo(() => destination()?.type === "new");
  async function getDirectory() {
    const value = destination();
    if (!value) return;
    if (value.type === "directory") {
      return value.directory;
    }
    return await create(value.name);
  }
  function startSubmit() {
    if (progress()) setProgress("Submitting prompt");
  }
  function finishSubmit() {
    setDestination(void 0);
    setProgress(void 0);
    setCreating(false);
  }
  function setDirectory(directory, subdirectory) {
    setDestination({
      type: "directory",
      directory,
      subdirectory
    });
  }
  createEffect(() => {
    if (!creating()) {
      setCreatingDots(3);
      return;
    }
    const timer = setInterval(() => setCreatingDots((dots) => dots % 3 + 1), 1e3);
    onCleanup(() => clearInterval(timer));
  });
  return {
    creating,
    creatingDots,
    finishSubmit,
    getDirectory,
    open,
    pending,
    pendingNew,
    progress,
    setDirectory,
    startSubmit
  };
}

export { usePromptMove };
