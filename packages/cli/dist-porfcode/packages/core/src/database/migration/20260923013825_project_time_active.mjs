const migration = {
  id: "20260923013825_project_time_active",
  statements: [
    `ALTER TABLE \`project\` ADD \`time_active\` integer DEFAULT 0 NOT NULL;`,
    `UPDATE \`project\` SET \`time_active\` = \`time_updated\`;`
  ]
};

export { migration as default };
