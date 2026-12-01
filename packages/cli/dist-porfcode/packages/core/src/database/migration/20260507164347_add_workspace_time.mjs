const migration = {
  id: "20260507164347_add_workspace_time",
  statements: [`ALTER TABLE \`workspace\` ADD \`time_used\` integer NOT NULL DEFAULT 0;`]
};

export { migration as default };
