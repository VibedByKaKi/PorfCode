const migration = {
  id: "20260605042240_add_context_epoch_agent",
  statements: [`ALTER TABLE \`session_context_epoch\` ADD \`agent\` text DEFAULT 'build' NOT NULL;`]
};

export { migration as default };
