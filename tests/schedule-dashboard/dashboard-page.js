const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// Pull request 4 moves the page to docs/index.html, so use that copy once it is there.
const root = path.join(__dirname, '..', '..');
const published = path.join(root, 'docs', 'index.html');
const PAGE_URL = pathToFileURL(fs.existsSync(published) ? published : path.join(root, 'schedule-dashboard.html')).href;

const upload = (name, content) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });

/** Opens the page and loads the files through the same pickers a person uses. */
async function openDashboard(page, { baseline, lives }) {
  await page.goto(PAGE_URL);
  if (baseline) {
    await page.setInputFiles('#fileBase', upload('baseline.xer', baseline));
    await page.getByText('Baseline loaded.').waitFor();
  }
  await page.setInputFiles('#fileLive', lives.map((content, i) => upload(`live-${i + 1}.xer`, content)));
  await page.locator('#dash').waitFor({ state: 'visible' });
}

/** One of the headline cards on the Overview tab, by its title. */
const card = (page, title) => page.locator('.kpi').filter({ has: page.locator('.t span', { hasText: new RegExp(`^${title}$`) }) });

/** The value shown beside a label in a card. */
const valueOf = (scope, label) => scope.getByText(label, { exact: true }).locator('xpath=following-sibling::*[1]');

const openTab = (page, name) => page.locator('#tabs').getByRole('button', { name }).click();

module.exports = { PAGE_URL, openDashboard, card, valueOf, openTab };
