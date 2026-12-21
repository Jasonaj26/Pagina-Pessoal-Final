const { test, expect } = require('@playwright/test');
const { baseline, live, previousLive } = require('./small-programme');
const { openDashboard, card, valueOf, openTab } = require('./dashboard-page');
const { toCp1252 } = require('./xer');

// Expected figures are worked out by hand from the dates in small-programme.js.
let pageErrors;
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
});
test.afterEach(() => expect(pageErrors).toEqual([]));

test('progress is weighted by duration when there are no costs', async ({ page }) => {
  await openDashboard(page, { baseline: baseline(), lives: [live()] });
  const progress = card(page, 'Progress');
  // Earned: A 40 h + B 25% of 80 h = 60 of 200 h.
  await expect(valueOf(progress, 'Actual')).toHaveText('30.0%');
  // Early plan at 21 Jan: A 40 h + B 10 of 20 days = 80 of 200 h.
  await expect(valueOf(progress, 'Early planned')).toHaveText('40.0%');
  // Late plan at 21 Jan: A 40 h + B 5 of 20 days = 60 of 200 h.
  await expect(valueOf(progress, 'Late planned')).toHaveText('30.0%');
  await expect(valueOf(progress, 'Variance')).toHaveText('−10.00%');
});

test('progress is weighted by baseline cost when costs exist', async ({ page }) => {
  const costs = { TASKRSRC: [['A', 3000], ['B', 1000], ['C', 1000]].map(([task_id, target_cost]) => ({ task_id, target_cost })) };
  await openDashboard(page, { baseline: baseline(costs), lives: [live({}, costs)] });
  const progress = card(page, 'Progress');
  // Earned 3000 + 25% of 1000 = 3250 of 5000. Planned 3000 + 50% of 1000 = 3500 of 5000.
  await expect(valueOf(progress, 'Actual')).toHaveText('65.0%');
  await expect(valueOf(progress, 'Early planned')).toHaveText('70.0%');
});

test('a physical percent complete activity uses its physical percent', async ({ page }) => {
  await openDashboard(page, { baseline: baseline(), lives: [live({ B: { complete_pct_type: 'CP_Phys', phys_complete_pct: '75' } })] });
  // A 40 h + B 75% of 80 h = 100 of 200 h, whatever B's remaining duration says.
  await expect(valueOf(card(page, 'Progress'), 'Actual')).toHaveText('50.0%');
});

test('SPI is earned progress over early planned progress', async ({ page }) => {
  await openDashboard(page, { baseline: baseline(), lives: [live()] });
  // 30% / 40%
  await expect(card(page, 'Schedule performance').locator('.big')).toHaveText('0.75');
});

test('project delay compares forecast finish with baseline finish', async ({ page }) => {
  await openDashboard(page, { baseline: baseline(), lives: [live()] });
  const delay = card(page, 'Project delay');
  await expect(delay.locator('.big')).toHaveText('5 days');
  await expect(valueOf(delay, 'Forecast completion')).toHaveText('25 Feb 2026');
  await expect(valueOf(delay, 'Contract completion')).toHaveText('20 Feb 2026');
  await expect(delay).toContainText('From baseline finish');
});

test('project delay shows the slip since the previous update', async ({ page }) => {
  // Loaded newest first, so the page has to order them by data date.
  await openDashboard(page, { baseline: baseline(), lives: [live(), previousLive()] });
  // 2 days late on 11 Jan, 5 days late on 21 Jan.
  await expect(card(page, 'Project delay')).toContainText('3 days slipped this update');
});

test('milestone variance is measured against baseline and the previous update', async ({ page }) => {
  await openDashboard(page, { baseline: baseline(), lives: [previousLive(), live()] });
  await openTab(page, /Milestones/);
  const cells = page.locator('#tab-ms tr[data-open="M"] td');
  await expect(cells.nth(2)).toHaveText('20 Feb 26');
  await expect(cells.nth(3)).toHaveText('25 Feb 26');
  await expect(cells.nth(4)).toHaveText('+5 d');
  await expect(cells.nth(5)).toHaveText('▼ 3 d');
});

test('contract completion entered in Settings replaces the baseline finish', async ({ page }) => {
  await openDashboard(page, { baseline: baseline(), lives: [previousLive(), live()] });
  // After a reload only the latest file is restored, so the earlier update comes from stored history.
  await page.reload();
  await page.locator('#dash').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Contract completion').fill('2026-02-23');
  await page.getByRole('button', { name: 'Save' }).click();
  const delay = card(page, 'Project delay');
  // Forecast 25 Feb against 23 Feb. The earlier forecast of 22 Feb is restated as 1 day early, so the slip is still 3.
  await expect(delay.locator('.big')).toHaveText('2 days');
  await expect(delay).toContainText('From Settings date');
  await expect(delay).toContainText('3 days slipped this update');
});

test('reloading the page restores the latest update, whatever order the files were chosen in', async ({ page }) => {
  await openDashboard(page, { baseline: baseline(), lives: [live(), previousLive()] });
  await expect(page.locator('#subline')).toContainText('21 Jan 2026');
  await page.reload();
  await page.locator('#dash').waitFor({ state: 'visible' });
  await expect(page.locator('#subline')).toContainText('21 Jan 2026');
});

test.describe('longest path', () => {
  const onPath = async page => {
    await openTab(page, 'Drill down');
    await page.getByLabel('Longest path').check();
    return (await page.locator('#tab-drill tr[data-id]').evaluateAll(rows => rows.map(r => r.dataset.id))).sort();
  };

  test('uses the P6 flag when the file has it', async ({ page }) => {
    await openDashboard(page, { baseline: baseline(), lives: [live({
      B: { driving_path_flag: 'Y', total_float_hr_cnt: '16' }, C: { total_float_hr_cnt: '0' }, M: { driving_path_flag: 'Y', total_float_hr_cnt: '16' },
    })] });
    await expect(page.getByText('Longest path identified by P6 longest path flag')).toBeVisible();
    expect(await onPath(page)).toEqual(['B', 'M']);
  });

  test('falls back to the lowest total float among open activities', async ({ page }) => {
    // Lowest open float is -16 h. C at -15 h is within the one hour tolerance, M at 0 h is not.
    // A is complete, so its lower float must be ignored.
    await openDashboard(page, { baseline: baseline(), lives: [live({
      A: { total_float_hr_cnt: '-80' }, B: { total_float_hr_cnt: '-16' }, C: { total_float_hr_cnt: '-15' }, M: { total_float_hr_cnt: '0' },
    })] });
    await expect(page.getByText('Longest path identified by lowest total float')).toBeVisible();
    expect(await onPath(page)).toEqual(['B', 'C']);
  });
});

test.describe('file encoding', () => {
  const name = 'Café façade – £5k';
  for (const [encoding, encode] of [['Windows-1252', toCp1252], ['UTF-8', text => Buffer.from(text, 'utf8')]]) {
    test(`reads ${encoding} activity names`, async ({ page }) => {
      await openDashboard(page, { baseline: baseline(), lives: [encode(live({ C: { task_name: name } }))] });
      await openTab(page, 'Drill down');
      await expect(page.locator('#tab-drill tr[data-id="C"] td').nth(1)).toHaveText(name);
    });
  }
});
