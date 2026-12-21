// Generates a large synthetic programme shaped like a real P6 export: the full
// TASK column set, a three level WBS, costs, activity codes and cross links.
// The same options always give the same file.
const { writeXer } = require('./xer');

const DAY = 864e5;
const START = Date.UTC(2025, 0, 6, 8);
const CHAINS = 400;
const MILESTONE_EVERY = 100;
const DISCIPLINES = ['Engineering', 'Procurement', 'Civils', 'Installation', 'Commissioning'];

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const stamp = t => (t == null ? '' : new Date(t).toISOString().slice(0, 16).replace('T', ' '));

function network(count) {
  const rnd = random(7);
  const tasks = [];
  for (let i = 0; i < count; i++) {
    const milestone = i % MILESTONE_EVERY === MILESTONE_EVERY - 1;
    const preds = [];
    if (i >= CHAINS) {
      preds.push(i - CHAINS);
      if (rnd() < 0.8) {
        const step = Math.floor(i / CHAINS) - 1;
        const other = step * CHAINS + Math.floor(rnd() * CHAINS);
        if (other !== i - CHAINS) preds.push(other);
      }
    }
    tasks.push({ i, chain: i % CHAINS, milestone, preds, days: milestone ? 0 : 5 + Math.floor(rnd() * 20), overrun: 0.9 + rnd() * 0.4, cost: 1000 + Math.floor(rnd() * 90000) });
  }
  return tasks;
}

/** Forward and backward pass. dataDate null gives the baseline. */
function schedule(tasks, dataDate) {
  const out = [];
  for (const t of tasks) {
    let start = START;
    for (const p of t.preds) start = Math.max(start, out[p].end);
    const started = dataDate != null && start < dataDate;
    if (dataDate != null && !started) start = Math.max(start, dataDate);
    const end = start + Math.round(t.days * (started ? t.overrun : 1)) * DAY;
    out.push({ start, end, status: !started ? 'TK_NotStart' : end <= dataDate ? 'TK_Complete' : 'TK_Active', lateEnd: Infinity });
  }
  const finish = out.reduce((m, o) => Math.max(m, o.end), 0);
  for (let i = tasks.length - 1; i >= 0; i--) {
    const o = out[i];
    if (o.lateEnd === Infinity) o.lateEnd = finish;
    o.lateStart = o.lateEnd - (o.end - o.start);
    for (const p of tasks[i].preds) out[p].lateEnd = Math.min(out[p].lateEnd, o.lateStart);
  }
  return out;
}

function largeProgramme({ activities = 20000, dataDate = null } = {}) {
  const tasks = network(activities);
  const planned = schedule(tasks, null);
  const now = dataDate == null ? planned : schedule(tasks, dataDate);
  const id = i => 100000 + i;

  const wbs = [{ wbs_id: 1, proj_id: 1, parent_wbs_id: '', wbs_short_name: 'LARGE', wbs_name: 'Large synthetic programme', proj_node_flag: 'Y' }];
  for (let a = 0; a < 20; a++) wbs.push({ wbs_id: 10 + a, proj_id: 1, parent_wbs_id: 1, wbs_short_name: `A${a + 1}`, wbs_name: `Area ${a + 1}`, proj_node_flag: 'N' });
  for (let c = 0; c < CHAINS; c++) wbs.push({ wbs_id: 1000 + c, proj_id: 1, parent_wbs_id: 10 + (c % 20), wbs_short_name: `P${c + 1}`, wbs_name: `Work package ${c + 1}`, proj_node_flag: 'N' });

  const pred = [];
  tasks.forEach(t => t.preds.forEach(p => pred.push({
    task_pred_id: pred.length + 1, task_id: id(t.i), pred_task_id: id(p), proj_id: 1, pred_proj_id: 1, pred_type: 'PR_FS', lag_hr_cnt: 0,
    comments: '', float_path: '', aref: '', arls: '',
  })));

  return writeXer({
    PROJECT: [{ proj_id: 1, proj_short_name: 'LARGE-01', last_recalc_date: stamp(dataDate ?? START), plan_start_date: stamp(START) }],
    CALENDAR: [{ clndr_id: 1, clndr_name: '7 day', day_hr_cnt: 8 }],
    PROJWBS: wbs,
    ACTVTYPE: [{ actv_code_type_id: 1, actv_code_type: 'Discipline' }],
    ACTVCODE: DISCIPLINES.map((name, i) => ({ actv_code_id: i + 1, actv_code_type_id: 1, short_name: name.slice(0, 3), actv_code_name: name })),
    TASK: tasks.map(t => {
      const o = now[t.i], b = planned[t.i];
      const complete = o.status === 'TK_Complete', active = o.status === 'TK_Active';
      const remaining = complete ? 0 : Math.round((o.end - (active ? dataDate : o.start)) / DAY) * 8;
      const target = t.days * 8;
      return {
        task_id: id(t.i), proj_id: 1, wbs_id: 1000 + t.chain, clndr_id: 1,
        phys_complete_pct: complete ? 100 : 0, rev_fdbk_flag: 'N', est_wt: 1, lock_plan_flag: 'N', auto_compute_act_flag: 'N',
        complete_pct_type: 'CP_Drtn', task_type: t.milestone ? 'TT_FinMile' : 'TT_Task', duration_type: 'DT_FixedDUR2', status_code: o.status,
        task_code: `LP-${String(t.i * 10).padStart(7, '0')}`,
        task_name: t.milestone ? `Work package ${t.chain + 1} stage complete` : `Install and inspect section ${t.i + 1} of work package ${t.chain + 1} – phase ${Math.floor(t.i / CHAINS) + 1}`,
        rsrc_id: '', total_float_hr_cnt: complete ? '' : Math.round((o.lateEnd - o.end) / DAY) * 8, free_float_hr_cnt: complete ? '' : 0,
        remain_drtn_hr_cnt: remaining, act_work_qty: 0, remain_work_qty: remaining, target_work_qty: target, target_drtn_hr_cnt: target,
        target_equip_qty: 0, act_equip_qty: 0, remain_equip_qty: 0, cstr_date: '',
        act_start_date: complete || active ? stamp(o.start) : '', act_end_date: complete ? stamp(o.end) : '',
        late_start_date: complete ? '' : stamp(o.lateStart), late_end_date: complete ? '' : stamp(o.lateEnd), expect_end_date: '',
        early_start_date: complete ? '' : stamp(active ? dataDate : o.start), early_end_date: complete ? '' : stamp(o.end),
        restart_date: complete ? '' : stamp(active ? dataDate : o.start), reend_date: complete ? '' : stamp(o.end),
        target_start_date: stamp(b.start), target_end_date: stamp(b.end), rem_late_start_date: '', rem_late_end_date: '',
        cstr_type: '', priority_type: 'PT_Normal', suspend_date: '', resume_date: '', float_path: '', float_path_order: '',
        guid: `synthetic-${String(t.i).padStart(12, '0')}`, tmpl_guid: '', cstr_date2: '', cstr_type2: '', driving_path_flag: 'N',
        act_this_per_work_qty: 0, act_this_per_equip_qty: 0, external_early_start_date: '', external_late_end_date: '',
        create_date: stamp(START), update_date: stamp(START), create_user: 'synthetic', update_user: 'synthetic', location_id: '', crt_path_num: '',
      };
    }),
    TASKPRED: pred,
    TASKRSRC: tasks.filter(t => !t.milestone).map((t, i) => ({ taskrsrc_id: i + 1, task_id: id(t.i), proj_id: 1, target_cost: t.cost, remain_cost: 0, act_reg_cost: 0, act_ot_cost: 0 })),
    TASKACTV: tasks.map(t => ({ task_id: id(t.i), actv_code_type_id: 1, actv_code_id: (t.chain % 5) + 1, proj_id: 1 })),
  });
}

const updateDate = month => Date.UTC(2025, month, 6, 8);

module.exports = { largeProgramme, updateDate };
