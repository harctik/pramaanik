/*
 * The sample ledger. Every name, place and amount is invented for this demo.
 * Dates are offsets from the moment the ledger is first opened in a browser,
 * so the sample never goes stale and never disagrees with itself.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.PRAMAANIK = root.PRAMAANIK || {};
    root.PRAMAANIK.seed = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HOUR = 3600000;
  var DAY = 24 * HOUR;

  /* Payments above this need a second officer in the demo. It is a demo setting; the contract's own threshold (Rs 5 crore) is separate. */
  var SECOND_SIGNATURE_LINE = 5000000;

  return function seed(anchor) {
    var ago = function (ms) { return anchor - ms; };

    var schemes = [
      { id: 'rwg', name: 'Rural Works Guarantee', area: 'Sunehra block', department: 'Department of Rural Works', sanction: 32000000, sanctionedAt: ago(62 * DAY) },
      { id: 'fis', name: 'Farm Income Support', area: 'Arvapur district', department: 'Department of Agriculture', sanction: 16000, sanctionedAt: ago(40 * DAY) },
      { id: 'dhc', name: 'District Health Cover', area: 'Kalindpur district', department: 'Department of Health', sanction: 7500000, sanctionedAt: ago(51 * DAY) },
      { id: 'rhg', name: 'Rural Housing Grant', area: 'Devli panchayat', department: 'Department of Housing', sanction: 480000, sanctionedAt: ago(75 * DAY) }
    ];

    /* status: paid | queued (not yet released) | awaiting (needs a second officer) */
    function pay(id, schemeId, amount, payee, kind, purpose, at, status, checks) {
      return {
        id: id, schemeId: schemeId, amount: amount, payee: payee, kind: kind, purpose: purpose,
        at: at, status: status,
        checks: checks || { tax: true, account: true, location: true }
      };
    }

    var payments = [
      pay('PMT-1001', 'rwg', 3192, 'Sunita Devi', 'Worker', 'Wages, 14 days of canal desilting', ago(9 * DAY + 4 * HOUR), 'paid'),
      pay('PMT-1002', 'rwg', 2964, 'Ramesh Paswan', 'Worker', 'Wages, 13 days of canal desilting', ago(9 * DAY + 3 * HOUR), 'paid'),
      pay('PMT-1003', 'rwg', 3420, 'Meera Kumari', 'Worker', 'Wages, 15 days of canal desilting', ago(9 * DAY + 2 * HOUR), 'paid'),
      pay('PMT-1004', 'rwg', 1860000, 'Kalind Culverts', 'Vendor', 'Culvert repair on the school road', ago(12 * DAY), 'paid'),
      pay('PMT-1101', 'rwg', 4980000, 'Meridian Aggregates', 'Vendor', 'Road material, lot 1', ago(20 * HOUR), 'queued'),
      pay('PMT-1102', 'rwg', 4980000, 'Sunehra Infra Works', 'Vendor', 'Road material, lot 2', ago(19 * HOUR), 'queued'),
      pay('PMT-1103', 'rwg', 4980000, 'Northgate Supplies', 'Vendor', 'Road material, lot 3', ago(18 * HOUR), 'queued'),
      pay('PMT-1104', 'rwg', 4980000, 'Meridian Aggregates', 'Vendor', 'Road material, lot 4', ago(17 * HOUR), 'queued'),
      pay('PMT-1105', 'rwg', 4980000, 'Sunehra Infra Works', 'Vendor', 'Road material, lot 5', ago(16 * HOUR), 'queued'),

      pay('PMT-2001', 'fis', 2000, 'Balram Yadav', 'Farmer', 'Instalment 2', ago(6 * DAY + 5 * HOUR), 'paid'),
      pay('PMT-2002', 'fis', 2000, 'Kamla Bai', 'Farmer', 'Instalment 2', ago(6 * DAY + 4 * HOUR), 'paid'),
      pay('PMT-2003', 'fis', 2000, 'Devendra Singh', 'Farmer', 'Instalment 2', ago(6 * DAY + 3 * HOUR), 'paid'),
      pay('PMT-2004', 'fis', 2000, 'Phoolmati', 'Farmer', 'Instalment 2', ago(6 * DAY + 2 * HOUR), 'paid'),
      pay('PMT-2005', 'fis', 2000, 'Nathu Ram', 'Farmer', 'Instalment 2', ago(6 * DAY + HOUR), 'paid'),
      pay('PMT-2006', 'fis', 2000, 'Harish Lal', 'Farmer', 'Instalment 2', ago(5 * DAY + 6 * HOUR), 'queued', { tax: true, account: false, location: true }),

      pay('PMT-3001', 'dhc', 170000, 'Asha Charitable Hospital', 'Hospital', 'Heart surgery claim', ago(8 * DAY), 'paid'),
      pay('PMT-3002', 'dhc', 15000, 'Kalindpur Community Clinic', 'Hospital', 'Maternity claim', ago(7 * DAY), 'paid'),
      pay('PMT-3003', 'dhc', 9000, 'Devpura Nursing Home', 'Hospital', 'Dialysis claim', ago(4 * DAY), 'paid'),
      pay('PMT-3004', 'dhc', 5500000, 'Kalindpur Health Society', 'Health society', 'Quarterly pool release', ago(2 * DAY), 'awaiting'),

      pay('PMT-4001', 'rhg', 40000, 'Lakshmi Sahu', 'Household', 'House grant, instalment 1', ago(30 * DAY), 'paid'),
      pay('PMT-4002', 'rhg', 60000, 'Bhola Naik', 'Household', 'House grant, instalment 2', ago(22 * DAY), 'paid'),
      pay('PMT-4003', 'rhg', 40000, 'Savitri Behera', 'Household', 'House grant, instalment 1', ago(15 * DAY), 'paid'),
      pay('PMT-4004', 'rhg', 20000, 'Gopal Das', 'Household', 'House grant, instalment 3', ago(5 * DAY), 'paid')
    ];

    var cases = [
      {
        id: 'FLAG-001', title: 'Split contract pattern', schemeId: 'rwg',
        paymentIds: ['PMT-1101', 'PMT-1102', 'PMT-1103', 'PMT-1104', 'PMT-1105'],
        score: 85, raisedAt: ago(15 * HOUR),
        noticed: 'Five payments of ₹49.80 L to three vendors that share one registered address, raised within five hours. Each sits just under the ₹50 L line above which a second officer must sign.',
        rule: 'Amounts clustered just under the second-signature line, raised close together, to linked payees.'
      },
      {
        id: 'FLAG-002', title: 'Payee record mismatch', schemeId: 'fis',
        paymentIds: ['PMT-2006'],
        score: 98, raisedAt: ago(5 * DAY),
        noticed: 'The sample civil register marks this account holder as deceased, and the bank account check on the payment failed.',
        rule: 'Payee marked deceased in the register, or a failed bank account check.'
      },
      {
        id: 'FLAG-003', title: 'Second signature needed', schemeId: 'dhc',
        paymentIds: ['PMT-3004'],
        score: 54, raisedAt: ago(2 * DAY - HOUR),
        noticed: 'A release of ₹55.00 L is above the ₹50 L line, so it waits until a second officer signs.',
        rule: 'Any payment above the second-signature line.'
      }
    ];

    var holds = [
      {
        id: 'HOLD-01', caseId: 'FLAG-002', paymentIds: ['PMT-2006'], by: 'Audit officer',
        at: ago(5 * DAY - 4 * HOUR), reason: 'Account holder marked deceased in the sample register.'
      }
    ];

    var grievances = [
      {
        id: 'GRV-001', paymentId: 'PMT-4004', name: 'Gopal Das', title: 'Third instalment not in my passbook',
        body: 'The ledger shows the third instalment as paid, but my passbook has no entry for it.',
        status: 'Open', at: ago(3 * DAY), replies: []
      },
      {
        id: 'GRV-002', paymentId: 'PMT-1001', name: 'Sunita Devi', title: 'Wages arrived late',
        body: 'The canal work finished more than two weeks before the wages were released.',
        status: 'Under review', at: ago(8 * DAY),
        replies: [{ by: 'Treasury officer', at: ago(6 * DAY), text: 'The muster roll has been requested from the block office.' }]
      },
      {
        id: 'GRV-003', paymentId: 'PMT-1004', name: 'A resident of Sunehra', title: 'Culvert already cracking',
        body: 'The repaired culvert on the school road has cracks along one side. Please send someone to check it.',
        status: 'Open', at: ago(2 * DAY + 5 * HOUR), replies: []
      }
    ];

    /* Records are sealed in fixed batches of eight for the inclusion check. */
    var batches = [
      { id: 'B-01', paymentIds: ['PMT-1001', 'PMT-1002', 'PMT-1003', 'PMT-1101', 'PMT-1102', 'PMT-1103', 'PMT-1104', 'PMT-1105'] },
      { id: 'B-02', paymentIds: ['PMT-1004', 'PMT-2001', 'PMT-2002', 'PMT-2003', 'PMT-2004', 'PMT-2005', 'PMT-2006', 'PMT-3001'] },
      { id: 'B-03', paymentIds: ['PMT-3002', 'PMT-3003', 'PMT-3004', 'PMT-4001', 'PMT-4002', 'PMT-4003', 'PMT-4004'] }
    ];

    return {
      line: SECOND_SIGNATURE_LINE,
      schemes: schemes,
      payments: payments,
      cases: cases,
      holds: holds,
      grievances: grievances,
      batches: batches
    };
  };
});
