import { defineConfig } from '@playwright/test';
import { SITE, cloudFront } from './visitor.mjs';

const hosts = ['www.idrak360.com', 'idrak360.com'];

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  outputDir: '../node_modules/.cache/live-tests',
  reporter: 'list',
  timeout: 30_000,
  forbidOnly: true,
  use: {
    baseURL: SITE,
    browserName: 'chromium',
    launchOptions: {
      args: cloudFront ? [`--host-resolver-rules=${hosts.map((host) => `MAP ${host} ${cloudFront}`).join(', ')}`] : [],
    },
  },
});
