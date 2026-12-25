/*
 * One ledger shared by all three portals. The sample in seed.js never changes;
 * what people do is kept as a short list of events in localStorage, and every
 * screen is worked out again from the two.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./seed.js'));
  else {
    root.PRAMAANIK = root.PRAMAANIK || {};
    root.PRAMAANIK.createStore = factory(root.PRAMAANIK.seed);
    root.PRAMAANIK.store = root.PRAMAANIK.createStore(safeStorage(root), function () { return Date.now(); });
  }
  function safeStorage(win) {
    try {
      var s = win.localStorage;
      s.setItem('pramaanik-probe', '1');
      s.removeItem('pramaanik-probe');
      return s;
    } catch (e) {
      return null;
    }
  }
})(typeof self !== 'undefined' ? self : this, function (seed) {
  'use strict';

  var KEY = 'pramaanik-ledger-v1';
  var REVIEW_DAYS = 7;
  var DAY = 86400000;

  function sum(list) {
    return list.reduce(function (t, p) { return t + p.amount; }, 0);
  }

  /* Pure: sample data plus events gives everything the screens show. */
  function derive(data, events) {
    var payments = data.payments.map(function (p) { return Object.assign({}, p, { added: false }); });
    var holds = data.holds.map(function (h) { return Object.assign({ extended: 0, releasedAt: null }, h); });
    var grievances = data.grievances.map(function (g) { return Object.assign({}, g, { replies: g.replies.slice() }); });
    var signatures = {};

    events.forEach(function (e) {
      if (e.type === 'payment') payments.push(Object.assign({ added: true }, e.payment));
      else if (e.type === 'hold') holds.push({ id: e.id, caseId: e.caseId || null, paymentIds: e.paymentIds, by: e.by, at: e.at, reason: e.reason, extended: 0, releasedAt: null });
      else if (e.type === 'release') {
        holds.forEach(function (h) {
          if (h.id === e.holdId && !h.releasedAt) { h.releasedAt = e.at; h.releasedBy = e.by; }
        });
      } else if (e.type === 'extend') {
        holds.forEach(function (h) { if (h.id === e.holdId) h.extended += 1; });
      } else if (e.type === 'sign') signatures[e.paymentId] = { by: e.by, at: e.at };
      else if (e.type === 'grievance') grievances.unshift(e.grievance);
      else if (e.type === 'reply') {
        grievances = grievances.map(function (g) {
          if (g.id !== e.grievanceId) return g;
          return Object.assign({}, g, { status: 'Under review', replies: g.replies.concat([{ by: e.by, at: e.at, text: e.text }]) });
        });
      }
    });

    holds.forEach(function (h) {
      h.active = !h.releasedAt;
      h.reviewBy = h.at + REVIEW_DAYS * DAY * (1 + h.extended);
      h.amount = sum(payments.filter(function (p) { return h.paymentIds.indexOf(p.id) !== -1; }));
    });

    var caseOf = {};
    data.cases.forEach(function (c) { c.paymentIds.forEach(function (id) { caseOf[id] = c.id; }); });

    payments.forEach(function (p) {
      p.caseId = caseOf[p.id] || null;
      p.signed = signatures[p.id] || null;
      p.base = p.status === 'awaiting' && p.signed ? 'paid' : p.status;
      p.hold = holds.filter(function (h) { return h.active && h.paymentIds.indexOf(p.id) !== -1; })[0] || null;
      if (p.hold) p.state = 'held';
      else if (p.base === 'queued' && p.caseId) p.state = 'flagged';
      else p.state = p.base;
    });

    var byId = {};
    payments.forEach(function (p) { byId[p.id] = p; });

    var cases = data.cases.map(function (c) {
      var rows = c.paymentIds.map(function (id) { return byId[id]; });
      var mine = holds.filter(function (h) { return h.paymentIds.some(function (id) { return c.paymentIds.indexOf(id) !== -1; }); });
      var active = mine.filter(function (h) { return h.active; });
      var status = 'Open';
      if (rows.every(function (p) { return p.state === 'held'; })) status = 'Held';
      else if (rows.some(function (p) { return p.state === 'held'; })) status = 'Partly held';
      else if (rows.every(function (p) { return p.state === 'paid'; })) status = 'Paid out';
      else if (mine.length) status = 'Released';
      return Object.assign({}, c, { payments: rows, amount: sum(rows), holds: mine, activeHolds: active, status: status });
    });

    var schemes = data.schemes.map(function (s) {
      var rows = payments.filter(function (p) { return p.schemeId === s.id; })
        .sort(function (a, b) { return a.at - b.at; });
      var balance = s.sanction;
      var entries = rows.map(function (p) { balance -= p.amount; return { payment: p, balance: balance }; });
      var paid = sum(rows.filter(function (p) { return p.state === 'paid'; }));
      var held = sum(rows.filter(function (p) { return p.state === 'held'; }));
      var pending = sum(rows) - paid - held;
      return Object.assign({}, s, { entries: entries, paid: paid, held: held, pending: pending, balance: s.sanction - sum(rows) });
    });

    var totals = schemes.reduce(function (t, s) {
      t.sanction += s.sanction; t.paid += s.paid; t.held += s.held; t.pending += s.pending; t.balance += s.balance;
      return t;
    }, { sanction: 0, paid: 0, held: 0, pending: 0, balance: 0 });

    return {
      line: data.line,
      payments: payments.slice().sort(function (a, b) { return b.at - a.at; }),
      schemes: schemes,
      cases: cases,
      holds: holds,
      grievances: grievances,
      batches: data.batches,
      totals: totals,
      payment: function (id) { return byId[id] || null; },
      scheme: function (id) { return schemes.filter(function (s) { return s.id === id; })[0] || null; }
    };
  }

  return function createStore(storage, clock) {
    var memory = null;
    var listeners = [];
    var persistent = !!storage;

    function fresh() { return { v: 1, openedAt: clock(), events: [] }; }

    function read() {
      if (!persistent) return memory || (memory = fresh());
      try {
        var raw = JSON.parse(storage.getItem(KEY));
        if (raw && raw.v === 1 && Array.isArray(raw.events) && typeof raw.openedAt === 'number') return raw;
      } catch (e) { /* unreadable: start again */ }
      var state = fresh();
      write(state);
      return state;
    }

    function write(state) {
      memory = state;
      if (!persistent) return;
      try { storage.setItem(KEY, JSON.stringify(state)); }
      catch (e) { persistent = false; }
    }

    function emit() { listeners.forEach(function (fn) { fn(); }); }

    function view() {
      var state = read();
      return derive(seed(state.openedAt), state.events);
    }

    function push(event) {
      var state = read();
      state.events.push(event);
      write(state);
      emit();
    }

    function nextId(prefix, list, start) {
      var max = list.reduce(function (m, item) {
        var n = parseInt(String(item.id).replace(/\D/g, ''), 10);
        return n > m ? n : m;
      }, start);
      return prefix + (max + 1);
    }

    function fail(message) { return { ok: false, error: message }; }

    return {
      key: KEY,
      view: view,
      get persistent() { return persistent; },
      subscribe: function (fn) { listeners.push(fn); },
      changedElsewhere: emit,
      reset: function () { write(fresh()); emit(); },

      placeHold: function (paymentIds, by, reason, caseId) {
        var v = view();
        var open = paymentIds.filter(function (id) {
          var p = v.payment(id);
          return p && p.state !== 'held' && p.base !== 'paid';
        });
        if (!open.length) return fail('Nothing here can be held. It is already held or already paid.');
        var id = 'HOLD-' + String(v.holds.length + 1).padStart(2, '0');
        push({ type: 'hold', id: id, caseId: caseId || null, paymentIds: open, by: by, at: clock(), reason: reason });
        return { ok: true, id: id, count: open.length };
      },

      releaseHold: function (holdId, by) {
        var hold = view().holds.filter(function (h) { return h.id === holdId; })[0];
        if (!hold || !hold.active) return fail('That hold is already released.');
        push({ type: 'release', holdId: holdId, by: by, at: clock() });
        return { ok: true };
      },

      extendHold: function (holdId) {
        var hold = view().holds.filter(function (h) { return h.id === holdId; })[0];
        if (!hold || !hold.active) return fail('That hold is already released.');
        push({ type: 'extend', holdId: holdId, at: clock() });
        return { ok: true };
      },

      sign: function (paymentId, by) {
        var p = view().payment(paymentId);
        if (!p || p.base !== 'awaiting') return fail('This payment is not waiting for a signature.');
        if (p.state === 'held') return fail('This payment is on hold. It has to be released before it can be signed.');
        push({ type: 'sign', paymentId: paymentId, by: by, at: clock() });
        return { ok: true };
      },

      addPayment: function (input) {
        var v = view();
        var scheme = v.scheme(input.schemeId);
        var amount = Number(input.amount);
        var payee = String(input.payee || '').trim();
        var purpose = String(input.purpose || '').trim();
        if (!scheme) return fail('Choose a scheme.');
        if (!payee) return fail('Enter who is being paid.');
        if (!purpose) return fail('Enter what the payment is for.');
        if (!Number.isInteger(amount) || amount <= 0) return fail('Enter a whole number of rupees above zero.');
        if (amount > scheme.balance) return fail('That is more than the sanction has left for this scheme.');
        var payment = {
          id: nextId('PMT-', v.payments, 9000), schemeId: scheme.id, amount: amount,
          payee: payee.slice(0, 60), kind: 'Payee', purpose: purpose.slice(0, 100), at: clock(),
          status: amount > v.line ? 'awaiting' : 'paid',
          checks: { tax: null, account: null, location: null }
        };
        push({ type: 'payment', payment: payment });
        return { ok: true, payment: payment };
      },

      reply: function (grievanceId, by, text) {
        var body = String(text || '').trim();
        if (!view().grievances.some(function (g) { return g.id === grievanceId; })) return fail('That grievance is not in the ledger.');
        if (body.length < 2) return fail('Write a reply first.');
        push({ type: 'reply', grievanceId: grievanceId, by: by, at: clock(), text: body.slice(0, 500) });
        return { ok: true };
      },

      addGrievance: function (input) {
        var v = view();
        var title = String(input.title || '').trim();
        var body = String(input.body || '').trim();
        var name = String(input.name || '').trim() || 'A citizen';
        if (!title) return fail('Enter a short title.');
        if (body.length < 10) return fail('Describe what happened in at least 10 characters.');
        var paymentId = input.paymentId && v.payment(input.paymentId) ? input.paymentId : null;
        var grievance = {
          id: 'GRV-' + String(v.grievances.length + 1).padStart(3, '0'), paymentId: paymentId,
          name: name.slice(0, 60), title: title.slice(0, 80), body: body.slice(0, 500),
          status: 'Open', at: clock(), replies: []
        };
        push({ type: 'grievance', grievance: grievance });
        return { ok: true, grievance: grievance };
      }
    };
  };
});
