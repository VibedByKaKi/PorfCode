// PorfCode: handler for commands that Porffor cannot compile yet. See .github/README.md.
import { Effect } from "effect"

export default () => Effect.fail(new Error("This command is not available in PorfCode: Porffor cannot compile it yet."))
