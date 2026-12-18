const { defineConfig } = require('cypress');

module.exports = defineConfig({
  reporter: 'junit',
  reporterOptions: {
    mochaFile: '../results/cypress/junit/results-[hash].xml',
    toConsole: true,
  },
  screenshotsFolder: '../results/cypress/screenshots',
  screenshotOnRunFailure: true,
  video: false,
  e2e: {
    baseUrl: process.env.QA_BASE_URL || 'http://localhost:5173',
    env: { apiUrl: process.env.QA_API_URL || 'http://127.0.0.1:5000' },
    specPattern: 'e2e/**/*.cy.js',
    supportFile: false,
  },
});
