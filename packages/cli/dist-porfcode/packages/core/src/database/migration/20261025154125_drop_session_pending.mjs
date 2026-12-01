const migration = {
  id: "20261025154125_drop_session_pending",
  statements: [
    `DROP INDEX IF EXISTS \`session_pending_session_delivery_seq_idx\`;`,
    `DROP INDEX IF EXISTS \`session_pending_session_compaction_idx\`;`,
    `DROP INDEX IF EXISTS \`session_pending_session_admitted_seq_idx\`;`,
    `DROP TABLE IF EXISTS \`session_pending\`;`
  ]
};

export { migration as default };
