const migration = {
  id: "20260622170816_reset_v2_session_state",
  statements: [
    `DELETE FROM \`session_context_epoch\`;`,
    `DELETE FROM \`session_input\`;`,
    `DELETE FROM \`session_message\`;`,
    `DELETE FROM \`event\`;`,
    `DELETE FROM \`event_sequence\`;`
  ]
};

export { migration as default };
