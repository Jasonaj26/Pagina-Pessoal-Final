const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: '.',
  forbidOnly: !!process.env.CI,
  // One worker, so nothing else competes with the load time measurement.
  workers: 1,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    browserName: 'chromium',
    viewport: { width: 1400, height: 900 },
    // The page reads XER dates as local time, so pin the zone.
    timezoneId: 'Europe/London',
    locale: 'en-GB',
  },
});
