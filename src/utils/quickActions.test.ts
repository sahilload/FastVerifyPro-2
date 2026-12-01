import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyReport } from '../data/bankTemplates';
import {
  countActiveQuickActions,
  isQuickActionActive,
  toggleQuickAction,
} from './quickActions';

test('toggleQuickAction toggles Residence Address Match on and off cleanly', () => {
  const initial = createEmptyReport();
  assert.equal(isQuickActionActive(initial, 'residence_address_match'), false);

  const enabled = toggleQuickAction(initial, 'residence_address_match');
  assert.equal(enabled.residence.addressTallied, 'Yes');
  assert.equal(isQuickActionActive(enabled, 'residence_address_match'), true);

  const disabled = toggleQuickAction(enabled, 'residence_address_match');
  assert.equal(disabled.residence.addressTallied, '');
  assert.equal(isQuickActionActive(disabled, 'residence_address_match'), false);
});

test('toggleQuickAction toggles Neighbourhood Verification Positive for both neighbours', () => {
  const initial = createEmptyReport();
  const enabled = toggleQuickAction(initial, 'neighbourhood_positive');

  assert.equal(enabled.residence.neighbour1Confirmation, 'Confirmed');
  assert.equal(enabled.residence.neighbour2Confirmation, 'Confirmed');
  assert.equal(isQuickActionActive(enabled, 'neighbourhood_positive'), true);

  const disabled = toggleQuickAction(enabled, 'neighbourhood_positive');
  assert.equal(disabled.residence.neighbour1Confirmation, '');
  assert.equal(disabled.residence.neighbour2Confirmation, '');
  assert.equal(isQuickActionActive(disabled, 'neighbourhood_positive'), false);
});

test('toggleQuickAction toggles All Statuses Positive across Residence, Business, and Bank/ITR', () => {
  const initial = createEmptyReport();
  const enabled = toggleQuickAction(initial, 'all_positive');

  assert.equal(enabled.residence.status, 'POSITIVE');
  assert.equal(enabled.business.supervisorStatus, 'POSITIVE');
  assert.equal(enabled.bankItr.overallStatus, 'POSITIVE');
  assert.equal(isQuickActionActive(enabled, 'all_positive'), true);

  const disabled = toggleQuickAction(enabled, 'all_positive');
  assert.equal(disabled.residence.status, '');
  assert.equal(disabled.business.supervisorStatus, '');
  assert.equal(disabled.bankItr.overallStatus, '');
});

test('countActiveQuickActions accurately reflects combined active flags', () => {
  let report = createEmptyReport();
  assert.equal(countActiveQuickActions(report), 0);

  report = toggleQuickAction(report, 'residence_address_match');
  report = toggleQuickAction(report, 'neighbourhood_positive');
  report = toggleQuickAction(report, 'nameplate_seen');
  report = toggleQuickAction(report, 'statement_tallied');
  assert.equal(countActiveQuickActions(report), 4);
});
