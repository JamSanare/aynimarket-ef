'use strict';
module.exports = {
  default: {
    paths: ['tests/bdd/features/**/*.feature'],
    require: ['tests/bdd/steps/**/*.js'],
    tags: 'not @e2e',
    format: ['progress', 'html:reports/cucumber.html', 'json:reports/cucumber.json'],
    formatOptions: { snippetInterface: 'async-await' },
  },
};
