/* Members of the public: receipts, the trace of one payment, schemes, the record check and grievances. */
(function () {
  'use strict';

  var P = window.PRAMAANIK;
  var app = P.app;
  var store = P.store;
  var fmt = P.fmt;
  var merkle = P.merkle;
  var esc = fmt.esc;
  var params = new URLSearchParams(window.location.search);

  function $(id) { return document.getElementById(id); }

  function matches(view, text) {
    var q = text.toLowerCase();
    return view.payments.filter(function (p) {
      var scheme = view.scheme(p.schemeId);
      return [p.id, p.payee, p.purpose, scheme.name, scheme.area].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }

  function payList(view, rows, marks) {
    return '<ul class="pay-list">' + rows.map(function (p) {
      return '<li><a href="/citizen/trace?id=' + p.id + '" data-trace-link><span class="name">' + esc(p.payee) + '</span>' + app.amount(p, marks) +
        '<span class="meta">' + esc(view.scheme(p.schemeId).name) + ', ' + fmt.date(p.at) + '</span>' + app.state(p) + '</a></li>';
    }).join('') + '</ul>';
  }

  /* ---------- receipts ---------- */

  var query = '';

  function home(view, marks) {
    var held = view.payments.filter(function (p) { return p.state === 'held'; });
    var found = query ? matches(view, query) : view.payments;
    $('held').innerHTML = query ? '' : '<h2>On hold now</h2><div class="gap-top">' +
      (held.length ? payList(view, held, marks) : '<p class="small muted">No payment is on hold.</p>') + '</div>';
    $('listTitle').textContent = query ? fmt.plural(found.length, 'match', 'matches') : 'All payments';
    $('list').innerHTML = found.length ? payList(view, found, query ? null : marks) : '<p class="empty">No payment matches “' + esc(query) + '”.</p>';
  }

  /* ---------- trace ---------- */

  var tracedOnce = false;

  function trace(view, marks) {
    var id = (params.get('id') || '').trim();
    var p = view.payment(id.toUpperCase());
    var out = $('result');
    if (!id) {
      out.innerHTML = '<h2>Try one of these</h2><div class="gap-top">' + payList(view, ['PMT-1001', 'PMT-2006', 'PMT-1101'].map(view.payment)) + '</div>';
      return;
    }
    if (!p) {
      var found = matches(view, id);
      out.innerHTML = found.length
        ? '<h2>' + fmt.plural(found.length, 'match', 'matches') + ' for “' + esc(id) + '”</h2><div class="gap-top">' + payList(view, found) + '</div>'
        : '<p class="empty">No payment matching “' + esc(id) + '” is in this ledger. Payments added in another browser are not visible here.</p>';
      return;
    }
    var scheme = view.scheme(p.schemeId);
    var fresh = !tracedOnce || marks.fresh[p.id] || marks.freed[p.id];
    tracedOnce = true;
    var about = view.grievances.filter(function (g) { return g.paymentId === p.id; });
    var figure = '<span class="receipt-amt">' + fmt.rupees(p.amount) + '</span>';
    if (p.state === 'held') figure = '<span class="clamp is-held' + (fresh ? ' is-fresh' : '') + '">' + figure + '</span>';
    else if (marks.freed[p.id]) figure = '<span class="clamp is-freed">' + figure + '</span>';

    out.innerHTML = '<article class="receipt"><header class="receipt-head"><p class="small muted">' + esc(scheme.name) + ', ' + esc(scheme.area) + '</p>' +
      figure + '<p>to <strong>' + esc(p.payee) + '</strong> (' + esc(p.kind.toLowerCase()) + ')</p><p class="small muted">' + esc(p.purpose) + '</p>' +
      '<div class="spread"><span class="mono small">' + p.id + '</span>' + app.stamp(p, fresh) + '</div></header>' +
      '<h2 class="sr-only">What happened</h2>' + app.thread(app.history(view, p)) + '</article>' +
      '<div class="row section-top"><a class="btn" href="/citizen/verify?id=' + p.id + '">Check this record</a>' +
      '<a class="btn" href="/citizen/grievances?payment=' + p.id + '">Report a problem</a></div>' +
      (about.length ? '<h2 class="section-top">Grievances about this payment</h2>' + about.map(function (g) {
        return '<article class="grievance gap-top"><div class="spread"><h3>' + esc(g.title) + '</h3>' + app.grievanceState(g.status) + '</div><p class="small muted">' + esc(g.name) + ', ' + fmt.when(g.at) + '</p><p>' + esc(g.body) + '</p></article>';
      }).join('') : '');
    document.title = p.id + ' · PRAMAANIK';
  }

  /* ---------- schemes ---------- */

  function schemes(view) {
    $('schemes').innerHTML = view.schemes.map(function (s) {
      var width = function (n) { return (100 * n / s.sanction).toFixed(3) + '%'; };
      var cell = function (name, n) { return '<div><dt>' + name + '</dt><dd>' + fmt.short(n) + '</dd></div>'; };
      var latest = s.entries.slice(-3).reverse().map(function (e) { return e.payment; });
      return '<section class="scheme-card"><div class="spread"><h2>' + esc(s.name) + '</h2><strong class="amt">' + fmt.short(s.sanction) + '</strong></div>' +
        '<p class="small muted">' + esc(s.area) + ', ' + esc(s.department) + '</p>' +
        '<div class="bar" aria-hidden="true"><i class="paid" style="width:' + width(s.paid) + '"></i><i class="held" style="width:' + width(s.held) + '"></i><i class="pending" style="width:' + width(s.pending) + '"></i></div>' +
        '<dl class="split">' + cell('Paid', s.paid) + cell('On hold', s.held) + cell('Not yet paid', s.pending) + cell('Unspent', s.balance) + '</dl>' +
        '<h3 class="gap-top">Latest payments</h3><div class="gap-top">' + payList(view, latest) + '</div></section>';
    }).join('');
  }

  /* ---------- record check ---------- */

  var checkId = (params.get('id') || 'PMT-1001').toUpperCase();
  var trial = null;
  var checkRun = 0;

  function check(view) {
    var mine = ++checkRun;
    var p = view.payment(checkId);
    var out = $('proof');
    if (!p) { out.innerHTML = '<p class="empty">No payment with that ID is in this ledger.</p>'; return; }
    var batch = view.batches.filter(function (b) { return b.paymentIds.indexOf(p.id) !== -1; })[0];
    if (!batch) {
      out.innerHTML = '<p class="empty">' + p.id + ' was added in this browser after the last batch was sealed. It is waiting for the next one.</p>';
      return;
    }
    var index = batch.paymentIds.indexOf(p.id);
    var shown = trial === null ? p : Object.assign({}, p, { amount: trial });
    var sealedRecords = batch.paymentIds.map(function (id) { return merkle.record(view.payment(id)); });
    merkle.tree(sealedRecords).then(function (levels) {
      var steps = merkle.path(levels, index);
      var root = levels[levels.length - 1][0];
      var record = merkle.record(shown);
      return merkle.hash(record).then(function (leaf) {
        return merkle.climb(leaf, steps).then(function (got) {
          if (mine !== checkRun) return;
          var same = got === root;
          out.innerHTML = '<div class="verdict' + (same ? '' : ' is-broken') + '"><span>' +
            (same ? p.id + ' is in batch ' + batch.id + ', unchanged.' : 'This record does not match batch ' + batch.id + '.') + '</span></div>' +
            app.thread([
              { mark: 'done', what: 'The record', detail: record.split('|').join(' · ') },
              { mark: 'done', what: 'Its hash', detail: leaf }
            ].concat(steps.map(function (s, i) {
              return { mark: 'done', what: 'Joined with its ' + (s.side === 'left' ? 'left' : 'right') + ' neighbour, level ' + (i + 1), detail: s.hash };
            })).concat([{ mark: same ? 'done' : 'stop', what: same ? 'Reaches the sealed root' : 'Ends somewhere else', detail: got }]));
          var thread = out.querySelector('.thread');
          thread.classList.add('gap-top', 'hashline');
        });
      });
    }).catch(function () {
      out.innerHTML = '<p class="empty">This browser can only compute hashes on a secure address (https or localhost).</p>';
    });
  }

  function verify(view) {
    var select = $('pick');
    select.innerHTML = view.payments.map(function (p) {
      return '<option value="' + p.id + '"' + (p.id === checkId ? ' selected' : '') + '>' + p.id + ', ' + esc(p.payee) + '</option>';
    }).join('');
    var p = view.payment(checkId);
    $('trial').value = trial !== null ? trial : (p ? p.amount : '');
    check(view);
  }

  /* ---------- grievances ---------- */

  var newest = null;

  function grievances(view) {
    var select = $('about');
    var chosen = select.options.length ? select.value : (params.get('payment') || '').toUpperCase();
    select.innerHTML = '<option value="">No particular payment</option>' + view.payments.map(function (p) {
      return '<option value="' + p.id + '">' + p.id + ', ' + esc(p.payee) + '</option>';
    }).join('');
    select.value = view.payment(chosen) ? chosen : '';

    var list = view.grievances.slice().sort(function (a, b) { return b.at - a.at; });
    $('list').innerHTML = list.map(function (g) {
      var p = g.paymentId && view.payment(g.paymentId);
      return '<article class="grievance' + (g.id === newest ? ' is-new' : '') + '"><div class="spread"><h3>' + esc(g.title) + '</h3>' + app.grievanceState(g.status) + '</div>' +
        '<p class="small muted">' + esc(g.name) + ', ' + fmt.when(g.at) + (p ? '. About <a href="/citizen/trace?id=' + p.id + '">' + p.id + '</a>' : '') + '</p>' +
        '<p>' + esc(g.body) + '</p>' +
        g.replies.map(function (r) { return '<p class="reply"><strong>' + esc(r.by) + ', ' + fmt.when(r.at) + '.</strong> ' + esc(r.text) + '</p>'; }).join('') + '</article>';
    }).join('');
    newest = null;
  }

  /* ---------- start ---------- */

  var pages = { home: home, trace: trace, schemes: schemes, verify: verify, grievances: grievances };
  if (!app.start(pages[app.page])) return;

  if (app.page === 'home') {
    $('q').addEventListener('input', function () { query = $('q').value.trim(); home(store.view()); });
    $('search').addEventListener('submit', function (e) { e.preventDefault(); });
  }

  if (app.page === 'trace') $('q').value = params.get('id') || '';

  if (app.page === 'verify') {
    $('pick').addEventListener('change', function () {
      checkId = $('pick').value;
      trial = null;
      window.history.replaceState(null, '', '?id=' + checkId);
      verify(store.view());
    });
    $('trial').addEventListener('input', function () {
      var p = store.view().payment(checkId);
      var n = Number($('trial').value.replace(/[,\s₹]/g, ''));
      trial = Number.isFinite(n) && p && n !== p.amount ? n : null;
      check(store.view());
    });
  }

  if (app.page === 'grievances') {
    var form = $('raise');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      var result = store.addGrievance({ paymentId: f.paymentId.value, name: f.who.value, title: f.title.value, body: f.body.value });
      var error = form.querySelector('.form-error');
      if (!result.ok) { error.textContent = result.error; return; }
      error.textContent = '';
      newest = result.grievance.id;
      f.title.value = '';
      f.body.value = '';
      grievances(store.view());
      app.toast('Grievance ' + result.grievance.id + ' recorded in this browser.');
    });
  }
})();
