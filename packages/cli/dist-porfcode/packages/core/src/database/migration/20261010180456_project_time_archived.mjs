const migration = {
  id: "20261010180456_project_time_archived",
  statements: [`ALTER TABLE \`project\` ADD \`time_archived\` integer;`]
};

export { migration as default };
