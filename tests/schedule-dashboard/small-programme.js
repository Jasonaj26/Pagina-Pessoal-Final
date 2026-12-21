// A four activity programme, small enough to work out every figure by hand.
//
//   A  40 h   baseline  1 Jan to 11 Jan
//   B  80 h   baseline 11 Jan to 31 Jan   (late dates 16 Jan to 5 Feb)
//   C  80 h   baseline 31 Jan to 20 Feb
//   M   0 h   finish milestone, baseline 20 Feb
//
// Live update, data date 21 Jan: A is complete, B started on time but has
// 60 of its 80 hours left, so B, C and M are each forecast 5 days late.
const { writeXer } = require('./xer');

const task = (code, fields) => ({
  task_id: code, proj_id: '1', wbs_id: '2', clndr_id: '1', task_code: code, task_name: `Activity ${code}`,
  task_type: 'TT_Task', status_code: 'TK_NotStart', complete_pct_type: 'CP_Drtn', phys_complete_pct: '0',
  target_drtn_hr_cnt: '0', remain_drtn_hr_cnt: '0', total_float_hr_cnt: '0',
  act_start_date: '', act_end_date: '', early_start_date: '', early_end_date: '',
  late_start_date: '', late_end_date: '', target_start_date: '', target_end_date: '',
  restart_date: '', reend_date: '', cstr_type: '', driving_path_flag: 'N',
  ...fields,
});

const early = (start, end) => ({ early_start_date: `${start} 00:00`, early_end_date: `${end} 00:00` });
const late = (start, end) => ({ late_start_date: `${start} 00:00`, late_end_date: `${end} 00:00` });
const actual = (start, end) => ({ act_start_date: `${start} 00:00`, act_end_date: end ? `${end} 00:00` : '' });
const hours = (target, remaining) => ({ target_drtn_hr_cnt: target, remain_drtn_hr_cnt: remaining });

function programme(dataDate, tasks, extra = {}) {
  return writeXer({
    PROJECT: [{ proj_id: '1', proj_short_name: 'TEST-01', last_recalc_date: `${dataDate} 00:00` }],
    CALENDAR: [{ clndr_id: '1', clndr_name: '7 day', day_hr_cnt: '8' }],
    PROJWBS: [
      { wbs_id: '1', proj_id: '1', parent_wbs_id: '', wbs_short_name: 'T', wbs_name: 'Test programme', proj_node_flag: 'Y' },
      { wbs_id: '2', proj_id: '1', parent_wbs_id: '1', wbs_short_name: 'Z', wbs_name: 'Zone 1', proj_node_flag: 'N' },
    ],
    TASK: tasks,
    TASKPRED: tasks.slice(1).map((t, i) => ({
      task_pred_id: i + 1, task_id: t.task_id, pred_task_id: tasks[i].task_id, pred_type: 'PR_FS', lag_hr_cnt: '0',
    })),
    ...extra,
  });
}

const baselineTasks = () => [
  task('A', { ...hours(40, 40), ...early('2026-01-01', '2026-01-11'), ...late('2026-01-01', '2026-01-11') }),
  task('B', { ...hours(80, 80), ...early('2026-01-11', '2026-01-31'), ...late('2026-01-16', '2026-02-05') }),
  task('C', { ...hours(80, 80), ...early('2026-01-31', '2026-02-20'), ...late('2026-01-31', '2026-02-20') }),
  task('M', { task_type: 'TT_FinMile', ...early('2026-02-20', '2026-02-20'), ...late('2026-02-20', '2026-02-20') }),
];

const liveTasks = (changes = {}) => [
  task('A', { status_code: 'TK_Complete', ...hours(40, 0), total_float_hr_cnt: '', ...actual('2026-01-01', '2026-01-11'), ...changes.A }),
  task('B', { status_code: 'TK_Active', ...hours(80, 60), ...actual('2026-01-11'), ...early('2026-01-21', '2026-02-05'), ...changes.B }),
  task('C', { ...hours(80, 80), ...early('2026-02-05', '2026-02-25'), ...changes.C }),
  task('M', { task_type: 'TT_FinMile', ...early('2026-02-25', '2026-02-25'), ...changes.M }),
];

const baseline = extra => programme('2026-01-01', baselineTasks(), extra);
const live = (changes, extra) => programme('2026-01-21', liveTasks(changes), extra);

// The update before: data date 11 Jan, A just finished, everything after it 2 days late.
const previousLive = () => programme('2026-01-11', [
  task('A', { status_code: 'TK_Complete', ...hours(40, 0), total_float_hr_cnt: '', ...actual('2026-01-01', '2026-01-11') }),
  task('B', { ...hours(80, 80), ...early('2026-01-13', '2026-02-02') }),
  task('C', { ...hours(80, 80), ...early('2026-02-02', '2026-02-22') }),
  task('M', { task_type: 'TT_FinMile', ...early('2026-02-22', '2026-02-22') }),
]);

module.exports = { baseline, live, previousLive };
