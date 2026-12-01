const PROMPT_AUTOMATION = "Manage this project's automations.\n\nRequest: $ARGUMENTS\n\nUse the `automation` tools: `tools.automation.create` to add one, and `list`, `pause`, `resume` or `delete` to manage them (find ids with `list`). Their descriptions explain triggers and actions. If the request is empty, list the automations with their name, trigger, status and next run.\n\nReply in one line: what changed and when it runs.\n";

export { PROMPT_AUTOMATION as default };
