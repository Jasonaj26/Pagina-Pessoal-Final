# Schedule dashboard tests

These load `schedule-dashboard.html` (or `docs/index.html`, once it moves there) in headless Chromium and use its file
pickers. All data is synthetic. Never add a real project file here.

```bash
cd tests/schedule-dashboard
npm ci
npx playwright install chromium
npm test
```

- `calculations.spec.js` checks progress, SPI, delay, milestones, longest path
  and file encoding against figures worked out by hand from the four activity
  programme in `small-programme.js`.
- `large-programme.spec.js` loads programmes of 20,000 activities, prints the
  load time and fails if the page freezes for more than 1.5 seconds.
