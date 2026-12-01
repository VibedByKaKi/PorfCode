const migration = {
  id: "20261029165540_schedule_checks",
  statements: [
    `ALTER TABLE \`schedule\` ADD \`check\` text;`,
    `ALTER TABLE \`schedule\` ADD \`checks\` integer DEFAULT 0 NOT NULL;`,
    `ALTER TABLE \`schedule\` ADD \`failures\` integer DEFAULT 0 NOT NULL;`,
    `ALTER TABLE \`schedule\` ADD \`state\` text;`
  ]
};

export { migration as default };
