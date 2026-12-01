const migration = {
  id: "20260211171708_add_project_commands",
  statements: [`ALTER TABLE \`project\` ADD \`commands\` text;`]
};

export { migration as default };
