const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { largeProgramme, updateDate } = require('./large-programme');
const { toCp1252 } = require('./xer');
const { PAGE_URL } = require('./dashboard-page');

const ACTIVITIES = 20000;
const UPDATES = 12;
// Generous, so a slow CI runner passes. Typical figures are in the pull request that added this.
const LOAD_BUDGET_MS = 15000;
const FREEZE_BUDGET_MS = 1500;

function report(line) {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
}

let files;
test.beforeAll(({}, testInfo) => {
  testInfo.setTimeout(120000);
  const dir = fs.mkdtempSync(`${require('os').tmpdir()}/large-xer-`);
  const save = (name, options) => {
    const file = `${dir}/${name}.xer`;
    fs.writeFileSync(file, toCp1252(largeProgramme({ activities: ACTIVITIES, ...options })));
    return file;
  };
  files = {
    dir,
    baseline: save('baseline'),
    updates: Array.from({ length: UPDATES }, (_, i) => save(`update-${String(i + 1).padStart(2, '0')}`, { dataDate: updateDate(i + 1) })),
  };
});
test.afterAll(() => files && fs.rmSync(files.dir, { recursive: true, force: true }));

/** Loads files through the pickers and returns the time to a drawn dashboard and the longest block of the page. */
async function timeLoad(page, baseline, updates) {
  await page.goto(PAGE_URL);
  await page.evaluate(() => {
    window.longTasks = [];
    new PerformanceObserver(list => window.longTasks.push(...list.getEntries().map(e => e.duration))).observe({ type: 'longtask' });
  });
  const start = Date.now();
  await page.setInputFiles('#fileBase', baseline);
  await page.getByText('Baseline loaded.').waitFor();
  await page.setInputFiles('#fileLive', updates);
  await page.locator('#cS svg').waitFor();
  const load = Date.now() - start;
  await page.waitForTimeout(200); // the observer reports just after each task ends
  const freeze = Math.round(await page.evaluate(() => Math.max(0, ...window.longTasks)));
  return { load, freeze };
}

let pageErrors;
test.beforeEach(({ page }) => {
  test.setTimeout(120000);
  pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
});
test.afterEach(() => expect(pageErrors).toEqual([]));

test('loads a baseline and one update of 20,000 activities, and every tab opens', async ({ page }) => {
  const { load, freeze } = await timeLoad(page, files.baseline, files.updates.slice(-1));
  const mb = (fs.statSync(files.baseline).size / 1e6).toFixed(1);
  report(`Baseline + 1 update, ${ACTIVITIES.toLocaleString('en-GB')} activities and ${mb} MB each: loaded in ${load} ms, longest freeze ${freeze} ms`);
  expect(load).toBeLessThan(LOAD_BUDGET_MS);
  expect(freeze).toBeLessThan(FREEZE_BUDGET_MS);
  await expect(page.locator('#foot')).toContainText('20,000 activities');

  for (const [tab, marker] of [['behind', 'Where the variance sits'], ['drill', '20,000 of 20,000'], ['ms', 'Milestone slip trend']]) {
    await page.locator(`#tabs [data-tab=${tab}]`).click();
    await expect(page.locator(`#tab-${tab}`)).toContainText(marker);
  }
});

test('stays responsive while twelve updates of 20,000 activities load together', async ({ page }) => {
  const { load, freeze } = await timeLoad(page, files.baseline, files.updates);
  report(`Baseline + ${UPDATES} updates, ${ACTIVITIES.toLocaleString('en-GB')} activities each: loaded in ${load} ms, longest freeze ${freeze} ms`);
  expect(load).toBeLessThan(LOAD_BUDGET_MS * 3);
  expect(freeze).toBeLessThan(FREEZE_BUDGET_MS);
  await expect(page.locator('.chips')).toContainText('12 updates in trend');
});
