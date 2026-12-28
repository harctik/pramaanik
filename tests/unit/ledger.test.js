'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const seed = require('../../frontend/js/seed.js');
const createStore = require('../../frontend/js/store.js');

const NOW = Date.UTC(2026, 0, 15, 12);

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

const open = (storage = memoryStorage()) => createStore(storage, () => NOW);
const total = (rows) => rows.reduce((t, p) => t + p.amount, 0);

test('every payment belongs to a scheme and each scheme adds up', () => {
  const view = open().view();
  for (const p of view.payments) assert.ok(view.scheme(p.schemeId), p.id);
  for (const s of view.schemes) {
    assert.equal(s.paid + s.held + s.pending + s.balance, s.sanction, s.id);
    assert.ok(s.balance >= 0, s.id + ' is over its sanction');
    assert.equal(s.entries.at(-1).balance, s.balance);
  }
});

test('each payment is sealed in exactly one batch', () => {
  const data = seed(NOW);
  const sealed = data.batches.flatMap((b) => b.paymentIds);
  assert.equal(new Set(sealed).size, sealed.length);
  assert.deepEqual([...sealed].sort(), data.payments.map((p) => p.id).sort());
});

test('the split-payment case matches its own description', () => {
  const view = open().view();
  const rows = view.cases.find((c) => c.id === 'FLAG-001').payments;
  assert.equal(rows.length, 5);
  assert.ok(rows.every((p) => p.amount === 4980000 && p.amount < view.line));
  assert.equal(new Set(rows.map((p) => p.payee)).size, 3);
  const times = rows.map((p) => p.at);
  assert.ok(Math.max(...times) - Math.min(...times) <= 5 * 3600000);
});

test('the case that asks for a second signature is above the line', () => {
  const view = open().view();
  const [payment] = view.cases.find((c) => c.id === 'FLAG-003').payments;
  assert.equal(payment.amount, 5500000);
  assert.ok(payment.amount > view.line);
});

test('a hold placed in one portal is seen by another and survives a reload', () => {
  const storage = memoryStorage();
  const admin = open(storage);
  const placed = admin.placeHold(['PMT-1101', 'PMT-1102'], 'Treasury officer', 'Checking vendors', 'FLAG-001');
  assert.deepEqual(placed, { ok: true, id: 'HOLD-02', count: 2 });

  const later = open(storage).view();
  assert.equal(later.payment('PMT-1101').state, 'held');
  assert.equal(later.cases[0].status, 'Partly held');
  assert.equal(later.holds.filter((h) => h.active).length, 2);
});

test('releasing a hold restores the status each payment had before', () => {
  const store = open();
  const before = store.view().payments.map((p) => [p.id, p.state]);
  const ids = ['PMT-1101', 'PMT-1102', 'PMT-1103', 'PMT-1104', 'PMT-1105', 'PMT-3004'];
  const { id } = store.placeHold(ids, 'Treasury officer', 'Review');
  assert.ok(store.view().payments.filter((p) => ids.includes(p.id)).every((p) => p.state === 'held'));
  assert.deepEqual(store.releaseHold(id, 'Audit officer'), { ok: true });
  assert.deepEqual(store.view().payments.map((p) => [p.id, p.state]), before);
  assert.equal(store.releaseHold(id, 'Audit officer').ok, false);
});

test('the holds register totals equal the rows it lists', () => {
  const store = open();
  store.placeHold(['PMT-1101', 'PMT-1103'], 'Treasury officer', 'Review');
  const view = store.view();
  for (const hold of view.holds) {
    assert.equal(hold.amount, total(hold.paymentIds.map(view.payment)));
  }
  assert.equal(view.totals.held, total(view.payments.filter((p) => p.state === 'held')));
});

test('money already paid cannot be held', () => {
  assert.equal(open().placeHold(['PMT-1001'], 'Treasury officer', 'Too late').ok, false);
});

test('a payment waiting for a signature cannot be signed while held', () => {
  const store = open();
  const { id } = store.placeHold(['PMT-3004'], 'Audit officer', 'Review');
  assert.equal(store.sign('PMT-3004', 'Audit officer').ok, false);
  store.releaseHold(id, 'Audit officer');
  assert.equal(store.view().payment('PMT-3004').state, 'awaiting');
  assert.equal(store.sign('PMT-3004', 'Audit officer').ok, true);
  assert.equal(store.view().payment('PMT-3004').state, 'paid');
});

test('new payments are checked before they are recorded', () => {
  const store = open();
  const base = { schemeId: 'rwg', payee: 'Kalind Culverts', purpose: 'Drain repair' };
  for (const amount of [0, -5, 1.5, 'abc', 999999999]) {
    assert.equal(store.addPayment({ ...base, amount }).ok, false, String(amount));
  }
  assert.equal(store.addPayment({ ...base, payee: '  ', amount: 100 }).ok, false);
  assert.equal(store.addPayment({ ...base, schemeId: 'none', amount: 100 }).ok, false);

  const big = store.addPayment({ ...base, amount: 5000001 });
  assert.equal(big.payment.status, 'awaiting');
  assert.equal(big.payment.id, 'PMT-9001');

  store.reset();
  assert.equal(store.addPayment({ ...base, amount: 5000000 }).payment.status, 'paid');
});

test('grievances and replies are kept', () => {
  const storage = memoryStorage();
  const store = open(storage);
  assert.equal(store.addGrievance({ title: '', body: 'long enough text' }).ok, false);
  assert.equal(store.addGrievance({ title: 'Short', body: 'short' }).ok, false);
  const { grievance } = store.addGrievance({ title: 'No money', body: 'Nothing has reached my account.', paymentId: 'PMT-2006' });
  assert.equal(grievance.id, 'GRV-004');
  assert.equal(store.reply(grievance.id, 'Treasury officer', 'We are checking.').ok, true);
  const kept = open(storage).view().grievances[0];
  assert.equal(kept.status, 'Under review');
  assert.equal(kept.replies.length, 1);
});

test('reset returns the sample to how it started', () => {
  const store = open();
  const start = store.view().totals;
  store.placeHold(['PMT-1101'], 'Treasury officer', 'Review');
  store.reset();
  assert.deepEqual(store.view().totals, start);
});

test('unreadable or blocked storage does not break the ledger', () => {
  const broken = memoryStorage();
  broken.setItem('pramaanik-ledger-v1', '{not json');
  assert.equal(open(broken).view().payments.length, seed(NOW).payments.length);

  const full = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  const store = open(full);
  assert.equal(store.placeHold(['PMT-1101'], 'Treasury officer', 'Review').ok, true);
  assert.equal(store.view().payment('PMT-1101').state, 'held');
  assert.equal(store.persistent, false);
});
