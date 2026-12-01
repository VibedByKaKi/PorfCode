const migration = {
  id: "20261116181958_automation_event_position",
  statements: [`ALTER TABLE \`automation\` ADD \`event_position\` text;`]
};

export { migration as default };
