const migration = {
  id: "20260504145000_add_sync_owner",
  statements: [`ALTER TABLE \`event_sequence\` ADD \`owner_id\` text;`]
};

export { migration as default };
