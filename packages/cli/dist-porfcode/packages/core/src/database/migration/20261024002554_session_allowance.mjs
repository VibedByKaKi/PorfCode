const migration = {
  id: "20261024002554_session_allowance",
  statements: [`ALTER TABLE \`session_v2\` ADD \`allowance\` real DEFAULT 0 NOT NULL;`]
};

export { migration as default };
