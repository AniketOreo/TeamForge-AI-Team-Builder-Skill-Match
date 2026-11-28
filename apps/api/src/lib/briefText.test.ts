import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanPdfText, goalFromText, skillsIn } from './briefText.js';

const catalog = [{ name: 'React' }, { name: 'Node.js' }, { name: 'PostgreSQL' }, { name: 'Go' }, { name: 'Figma' }];

test('cleanPdfText collapses spaces and drops blank lines', () => {
  assert.equal(cleanPdfText('  Backend   Engineer \n\n\n  Node.js  '), 'Backend Engineer\nNode.js');
});

test('skillsIn matches whole skill names only', () => {
  // "Go" must not match inside "Google" or "good"
  assert.deepEqual(skillsIn('Google wants good React and node.js people', catalog), ['React', 'Node.js']);
});

test('goalFromText builds a request from the title and skills', () => {
  const jd = 'Backend Engineer - Fintech\nWe use Node.js, PostgreSQL and React.\nHackathon runs on weekends.';
  assert.equal(goalFromText(jd, catalog), 'Team for: Backend Engineer - Fintech. Need skills: React, Node.js, PostgreSQL. Free on weekends.');
});

test('goalFromText falls back to the text when no known skill is found', () => {
  assert.match(goalFromText('Marine biology field study\nNeed divers', catalog), /^Team for: Marine biology field study\. /);
});
