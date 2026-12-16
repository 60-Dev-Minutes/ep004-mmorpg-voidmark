const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const membershipService = require('../src/services/membershipService');

test('membership entitlement tiers are defined', () => {
  assert.equal(membershipService.entitlements.FREE.characterSlots, 1);
  assert.equal(membershipService.entitlements.ENHANCED.activeQuestLimit, 5);
});

test('quest template dataset includes 50 templates', () => {
  const file = path.join(__dirname, '../db/quest_templates.json');
  const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(payload.count, 50);
  assert.equal(payload.templates.length, 50);
});
