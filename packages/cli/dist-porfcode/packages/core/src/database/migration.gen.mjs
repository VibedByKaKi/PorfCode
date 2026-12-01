import migration from './migration/20260127222353_familiar_lady_ursula.mjs';
import migration$1 from './migration/20260211171708_add_project_commands.mjs';
import migration$2 from './migration/20260213144116_wakeful_the_professor.mjs';
import migration$3 from './migration/20260225215848_workspace.mjs';
import migration$4 from './migration/20260227213759_add_session_workspace_id.mjs';
import migration$5 from './migration/20260228203230_blue_harpoon.mjs';
import migration$6 from './migration/20260303231226_add_workspace_fields.mjs';
import migration$7 from './migration/20260309230000_move_org_to_state.mjs';
import migration$8 from './migration/20260312043431_session_message_cursor.mjs';
import migration$9 from './migration/20260323234822_events.mjs';
import migration$a from './migration/20260410174513_workspace-name.mjs';
import migration$b from './migration/20260413175956_chief_energizer.mjs';
import migration$c from './migration/20260423070820_add_icon_url_override.mjs';
import migration$d from './migration/20260427172553_slow_nightmare.mjs';
import migration$e from './migration/20260428004200_add_session_path.mjs';
import migration$f from './migration/20260501142318_next_venus.mjs';
import migration$g from './migration/20260504145000_add_sync_owner.mjs';
import migration$h from './migration/20260507164347_add_workspace_time.mjs';
import migration$i from './migration/20260510033149_session_usage.mjs';
import migration$j from './migration/20260511000411_data_migration_state.mjs';
import migration$k from './migration/20260511173437_session-metadata.mjs';
import migration$l from './migration/20260601010001_normalize_storage_paths.mjs';
import migration$m from './migration/20260601202201_amazing_prowler.mjs';
import migration$n from './migration/20260602002951_lowly_union_jack.mjs';
import migration$o from './migration/20260602182828_add_project_directories.mjs';
import migration$p from './migration/20260603001617_session_message_projection_indexes.mjs';
import migration$q from './migration/20260603040000_session_message_projection_order.mjs';
import migration$r from './migration/20260603141458_session_input_inbox.mjs';
import migration$s from './migration/20260603160727_jittery_ezekiel_stane.mjs';
import migration$t from './migration/20260604172448_event_sourced_session_input.mjs';
import migration$u from './migration/20260605003541_add_session_context_snapshot.mjs';
import migration$v from './migration/20260605042240_add_context_epoch_agent.mjs';
import migration$w from './migration/20260611035744_credential.mjs';
import migration$x from './migration/20260611192811_lush_chimera.mjs';
import migration$y from './migration/20260612174303_project_dir_strategy.mjs';
import migration$z from './migration/20260622142730_simplify_session_context_epoch.mjs';
import migration$A from './migration/20260622170816_reset_v2_session_state.mjs';
import migration$B from './migration/20260622202450_simplify_session_input.mjs';
import migration$C from './migration/20260804233008_loose_psylocke.mjs';
import migration$D from './migration/20260805200742_import_legacy_credentials.mjs';
import migration$E from './migration/20260808023530_workspace_domain.mjs';
import migration$F from './migration/20260811161259_execution_claim_attempts.mjs';
import migration$G from './migration/20260812181746_session_inbox.mjs';
import migration$H from './migration/20260812213948_worktree.mjs';
import migration$I from './migration/20260819222447_session_viewed_state.mjs';
import migration$J from './migration/20260823191254_nullable_workspace_binding.mjs';
import migration$K from './migration/20260910120000_clear_v1_session_permission.mjs';
import migration$L from './migration/20260923013825_project_time_active.mjs';
import migration$M from './migration/20261007190000_azure_cli_external_credential.mjs';
import migration$N from './migration/20261010180456_project_time_archived.mjs';
import migration$O from './migration/20261024002554_session_allowance.mjs';
import migration$P from './migration/20261024175301_drop_session_allowance.mjs';
import migration$Q from './migration/20261025123711_blob.mjs';
import migration$R from './migration/20261025154125_drop_session_pending.mjs';
import migration$S from './migration/20261026223005_schedule.mjs';
import migration$T from './migration/20261029002625_session_part.mjs';
import migration$U from './migration/20261029073502_session_time_busy.mjs';
import migration$V from './migration/20261029165540_schedule_checks.mjs';
import migration$W from './migration/20261030054400_job.mjs';
import migration$X from './migration/20261116043204_automation.mjs';
import migration$Y from './migration/20261116181958_automation_event_position.mjs';
import migration$Z from './migration/20261116213417_automation_active_index.mjs';
import migration$_ from './migration/20261119211416_machine.mjs';
import migration$$ from './migration/20261120004954_machine-key.mjs';
import migration$10 from './migration/20261123115523_space.mjs';
import migration$11 from './migration/20261130201611_blob_catalog.mjs';

const migrations = [
  migration,
  migration$1,
  migration$2,
  migration$3,
  migration$4,
  migration$5,
  migration$6,
  migration$7,
  migration$8,
  migration$9,
  migration$a,
  migration$b,
  migration$c,
  migration$d,
  migration$e,
  migration$f,
  migration$g,
  migration$h,
  migration$i,
  migration$j,
  migration$k,
  migration$l,
  migration$m,
  migration$n,
  migration$o,
  migration$p,
  migration$q,
  migration$r,
  migration$s,
  migration$t,
  migration$u,
  migration$v,
  migration$w,
  migration$x,
  migration$y,
  migration$z,
  migration$A,
  migration$B,
  migration$C,
  migration$D,
  migration$E,
  migration$F,
  migration$G,
  migration$H,
  migration$I,
  migration$J,
  migration$K,
  migration$L,
  migration$M,
  migration$N,
  migration$O,
  migration$P,
  migration$Q,
  migration$R,
  migration$S,
  migration$T,
  migration$U,
  migration$V,
  migration$W,
  migration$X,
  migration$Y,
  migration$Z,
  migration$_,
  migration$$,
  migration$10,
  migration$11
];

export { migrations };
