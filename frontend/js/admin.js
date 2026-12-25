/* Treasury officer: the sanction ledger, the register, flags, schemes, record roots and grievances. */
(function () {
  'use strict';

  var P = window.PRAMAANIK;
  var app = P.app;
  var store = P.store;
  var fmt = P.fmt;
  var esc = fmt.esc;
  var BY = P.routes.ROLES.admin.who;

  function $(id) { return document.getElementById(id); }

  function openButton(p) {
    return '<button type="button" class="open-row" id="open-' + p.id + '" data-action="open" data-id="' + p.id + '">' + esc(p.payee) + '</button>';
  }

  /* ---------- one payment, in the side drawer ---------- */

  function checkWords(p) {
    if (p.checks.account === null) return 'Not run on payments added in this demo';
    var word = function (ok) { return ok ? 'passed' : 'failed'; };
    return 'Tax record ' + word(p.checks.tax) + ', bank account ' + word(p.checks.account) + ', location ' + word(p.checks.location);
  }

  app.on('open', function (el) {
    var view = store.view();
    var p = view.payment(el.getAttribute('data-id'));
    var line = function (name, value) { return '<div><dt>' + name + '</dt><dd>' + value + '</dd></div>'; };
    var buttons = '';
    if (p.base === 'awaiting' && p.state !== 'held') buttons += '<button type="button" class="btn btn-primary" data-do="sign">Sign as second officer</button>';
    if (app.holdable(p)) buttons += '<button type="button" class="btn btn-danger" data-do="hold">Place a hold</button>';
    var note = p.state === 'held' ? '<p class="margin-note gap-top">Held by ' + esc(p.hold.by) + ': ' + esc(p.hold.reason) + ' Only an audit officer can release it.</p>'
      : (p.base === 'awaiting' ? '<p class="small muted gap-top">In a working system the second signature has to come from someone other than whoever raised the payment.</p>' : '');

    app.sheet(p.payee, '<dl class="lines">' +
      line('Amount', app.amount(p)) + line('Status', app.state(p)) + line('Payment', '<span class="mono">' + p.id + '</span>') +
      line('Scheme', esc(view.scheme(p.schemeId).name)) + line('Purpose', esc(p.purpose)) + line('Raised', fmt.when(p.at)) +
      line('Checks', checkWords(p)) + (p.caseId ? line('Flag', p.caseId) : '') + '</dl>' +
      '<div class="row">' + buttons + '<a class="text-link" href="/citizen/trace?id=' + p.id + '">Open the public trace</a></div>' + note,
    function (dialog, close) {
      var sign = dialog.querySelector('[data-do="sign"]');
      var hold = dialog.querySelector('[data-do="hold"]');
      if (sign) sign.addEventListener('click', function () {
        close();
        var result = store.sign(p.id, BY);
        app.toast(result.ok ? 'Signed. ' + p.id + ' is now paid.' : result.error);
      });
      if (hold) hold.addEventListener('click', function () {
        close();
        app.holdSheet([p.id], BY, p.caseId);
      });
    });
  });

  /* ---------- ledger ---------- */

  function figures(t) {
    var cell = function (name, n) { return '<div><dt>' + name + '</dt><dd>' + fmt.short(n) + '</dd></div>'; };
    return cell('Sanctioned', t.sanction) + cell('Paid', t.paid) + cell('On hold', t.held) + cell('Not yet paid', t.pending) + cell('Unspent', t.balance);
  }

  function book(scheme, marks) {
    var rows = scheme.entries.map(function (e) {
      var p = e.payment;
      return '<tr' + (p.state === 'held' ? ' class="is-held"' : '') + '>' +
        '<td class="lead">' + openButton(p) + '<span class="sub">' + esc(p.purpose) + '</span></td>' +
        '<td data-label="Raised">' + fmt.date(p.at) + '</td>' +
        '<td data-label="Status">' + app.state(p) + '</td>' +
        '<td data-label="Amount" class="num">' + app.amount(p, marks) + '</td>' +
        '<td data-label="Balance" class="num"><span class="amt">' + fmt.rupees(e.balance) + '</span></td></tr>';
    }).join('');
    return '<section class="book" aria-labelledby="book-' + scheme.id + '"><div class="book-head"><div><h2 id="book-' + scheme.id + '">' + esc(scheme.name) + '</h2>' +
      '<p>' + esc(scheme.area) + ', ' + esc(scheme.department) + '</p></div>' +
      '<p>Sanctioned <strong class="amt">' + fmt.rupees(scheme.sanction) + '</strong> on ' + fmt.date(scheme.sanctionedAt) + '</p></div>' +
      '<table class="grid"><thead><tr><th scope="col">Paid to</th><th scope="col">Raised</th><th scope="col">Status</th><th scope="col" class="num">Amount</th><th scope="col" class="num">Balance</th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td class="lead" colspan="4">Left of the sanction</td><td data-label="Balance" class="num"><span class="amt">' + fmt.rupees(scheme.balance) + '</span></td></tr></tfoot></table></section>';
  }

  function ledger(view, marks) {
    $('figures').innerHTML = figures(view.totals);
    $('books').innerHTML = view.schemes.map(function (s) { return book(s, marks); }).join('');
  }

  /* ---------- register ---------- */

  var params = new URLSearchParams(window.location.search);
  var filter = { status: 'all', scheme: params.get('scheme') || '', text: '' };
  var redrawRegister = function () {};

  function register(view, marks) {
    var scheme = view.scheme(filter.scheme);
    var q = filter.text.toLowerCase();
    var rows = view.payments.filter(function (p) {
      if (scheme && p.schemeId !== scheme.id) return false;
      if (filter.status !== 'all' && p.state !== filter.status) return false;
      return !q || [p.id, p.payee, p.purpose, view.scheme(p.schemeId).name].join(' ').toLowerCase().indexOf(q) !== -1;
    });
    var total = rows.reduce(function (t, p) { return t + p.amount; }, 0);
    $('schemeFilter').innerHTML = scheme ? '<span>Showing ' + esc(scheme.name) + ' only.</span> <button type="button" class="open-row" data-action="all-schemes">Show all schemes</button>' : '';
    $('register').innerHTML = !rows.length
      ? '<div class="empty"><p>No payment matches.</p><button type="button" class="btn gap-top" data-action="clear">Clear filters</button></div>'
      : '<table class="grid"><caption class="sr-only">Payments, newest first</caption><thead><tr><th scope="col">Paid to</th><th scope="col">Scheme</th><th scope="col">Raised</th><th scope="col">Status</th><th scope="col" class="num">Amount</th></tr></thead><tbody>' +
        rows.map(function (p) {
          return '<tr' + (p.state === 'held' ? ' class="is-held"' : '') + '><td class="lead">' + openButton(p) + '<span class="sub">' + esc(p.purpose) + '</span></td>' +
            '<td data-label="Scheme">' + esc(view.scheme(p.schemeId).name) + '</td><td data-label="Raised">' + fmt.date(p.at) + '</td>' +
            '<td data-label="Status">' + app.state(p) + '</td><td data-label="Amount" class="num">' + app.amount(p, marks) + '</td></tr>';
        }).join('') +
        '</tbody><tfoot><tr><td class="lead" colspan="4">' + fmt.plural(rows.length, 'payment') + ' shown</td><td data-label="Total" class="num"><span class="amt">' + fmt.rupees(total) + '</span></td></tr></tfoot></table>';
  }

  function setFilter(status) {
    filter.status = status;
    document.querySelectorAll('[data-action="status"]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-status') === status));
    });
  }

  app.on('status', function (el) { setFilter(el.getAttribute('data-status')); redrawRegister(); });
  app.on('clear', function () { setFilter('all'); filter.text = ''; filter.scheme = ''; $('q').value = ''; redrawRegister(); $('q').focus(); });
  app.on('all-schemes', function () {
    filter.scheme = '';
    window.history.replaceState(null, '', window.location.pathname);
    redrawRegister();
  });

  app.on('new-payment', function () {
    var view = store.view();
    app.sheet('New payment', '<form novalidate>' +
      '<label class="field"><span>Scheme</span><select class="input" name="schemeId">' + view.schemes.map(function (s) {
        return '<option value="' + s.id + '">' + esc(s.name) + ' (' + fmt.short(s.balance) + ' left)</option>';
      }).join('') + '</select></label>' +
      '<label class="field"><span>Paid to</span><input class="input" name="payee" maxlength="60" autocomplete="off"></label>' +
      '<label class="field"><span>Amount in rupees</span><input class="input mono" name="amount" inputmode="numeric" autocomplete="off"></label>' +
      '<label class="field"><span>Purpose</span><input class="input" name="purpose" maxlength="100" autocomplete="off"></label>' +
      '<p class="small muted">Above ' + fmt.short(view.line) + ' the payment waits for a second signature. Nothing is sent to a bank.</p>' +
      '<p class="form-error" role="alert"></p><button type="submit" class="btn btn-primary">Add payment</button></form>', function (dialog, close) {
      var form = dialog.querySelector('form');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var result = store.addPayment({
          schemeId: form.elements.schemeId.value,
          amount: Number(form.elements.amount.value.replace(/[,\s₹]/g, '')),
          payee: form.elements.payee.value,
          purpose: form.elements.purpose.value
        });
        if (!result.ok) { form.querySelector('.form-error').textContent = result.error; return; }
        close();
        app.toast(result.payment.id + (result.payment.status === 'awaiting' ? ' added. It needs a second signature.' : ' added and marked paid.'));
      });
    });
  });

  /* ---------- flags ---------- */

  function flags(view, marks) {
    $('cases').innerHTML = view.cases.map(function (c) {
      var open = c.payments.filter(app.holdable);
      var buttons = '';
      if (open.length) buttons += '<button type="button" class="btn btn-danger" id="hold-' + c.id + '" data-action="hold-case" data-id="' + c.id + '">Hold ' + fmt.plural(open.length, 'payment') + '</button>';
      return '<section class="book" aria-labelledby="h-' + c.id + '"><div class="book-head"><div><h2 id="h-' + c.id + '">' + esc(c.title) + '</h2>' +
        '<p><span class="mono">' + c.id + '</span>, ' + esc(view.scheme(c.schemeId).name) + ', sample risk score ' + c.score + ' of 100</p></div>' + app.caseState(c.status) + '</div>' +
        '<p class="gap-top">' + esc(c.noticed) + '</p>' +
        '<table class="grid gap-top"><thead><tr><th scope="col">Paid to</th><th scope="col">Status</th><th scope="col" class="num">Amount</th></tr></thead><tbody>' +
        c.payments.map(function (p) {
          return '<tr' + (p.state === 'held' ? ' class="is-held"' : '') + '><td class="lead">' + openButton(p) + '<span class="sub">' + esc(p.purpose) + '</span></td>' +
            '<td data-label="Status">' + app.state(p) + '</td><td data-label="Amount" class="num">' + app.amount(p, marks) + '</td></tr>';
        }).join('') + '</tbody></table>' + (buttons ? '<div class="row gap-top">' + buttons + '</div>' : '') + '</section>';
    }).join('');
  }

  app.on('hold-case', function (el) {
    var c = store.view().cases.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    app.holdSheet(c.paymentIds, BY, c.id);
  });

  /* ---------- schemes ---------- */

  function schemes(view) {
    $('schemes').innerHTML = view.schemes.map(function (s) {
      var width = function (n) { return (100 * n / s.sanction).toFixed(3) + '%'; };
      var cell = function (name, n) { return '<div><dt>' + name + '</dt><dd>' + fmt.short(n) + '</dd></div>'; };
      return '<section class="scheme-card"><div class="spread"><h2>' + esc(s.name) + '</h2><strong class="amt">' + fmt.short(s.sanction) + '</strong></div>' +
        '<p class="small muted">' + esc(s.area) + ', ' + esc(s.department) + '. Sanctioned ' + fmt.date(s.sanctionedAt) + '.</p>' +
        '<div class="bar" aria-hidden="true"><i class="paid" style="width:' + width(s.paid) + '"></i><i class="held" style="width:' + width(s.held) + '"></i><i class="pending" style="width:' + width(s.pending) + '"></i></div>' +
        '<dl class="split">' + cell('Paid', s.paid) + cell('On hold', s.held) + cell('Not yet paid', s.pending) + cell('Unspent', s.balance) + '</dl>' +
        '<a class="text-link" href="/admin/disbursements?scheme=' + s.id + '">See its ' + fmt.plural(s.entries.length, 'payment') + '</a></section>';
    }).join('');
  }

  /* ---------- record roots ---------- */

  function anchors(view) {
    Promise.all(view.batches.map(function (b) {
      return P.merkle.tree(b.paymentIds.map(function (id) { return P.merkle.record(view.payment(id)); }));
    })).then(function (trees) {
      $('batches').innerHTML = '<table class="grid"><thead><tr><th scope="col">Batch</th><th scope="col">Records</th><th scope="col">Root (SHA-256)</th></tr></thead><tbody>' +
        view.batches.map(function (b, i) {
          var levels = trees[i];
          return '<tr><td class="lead"><strong class="mono">' + b.id + '</strong></td>' +
            '<td data-label="Records"><span class="mono">' + b.paymentIds[0] + ' to ' + b.paymentIds[b.paymentIds.length - 1] + '</span></td>' +
            '<td class="lead"><span class="hashline">' + levels[levels.length - 1][0] + '</span></td></tr>';
        }).join('') + '</tbody></table>';
      var added = view.payments.filter(function (p) { return p.added; }).length;
      $('pending').textContent = added ? fmt.plural(added, 'payment') + ' added in this browser will go into the next batch.' : '';
    }).catch(function () {
      $('batches').innerHTML = '<p class="empty">This browser can only compute hashes on a secure address (https or localhost).</p>';
    });
  }

  /* ---------- grievances ---------- */

  function grievances(view) {
    $('grievances').innerHTML = view.grievances.map(function (g) {
      var p = g.paymentId && view.payment(g.paymentId);
      return '<article class="grievance"><div class="spread"><h2>' + esc(g.title) + '</h2>' + app.grievanceState(g.status) + '</div>' +
        '<p class="small muted">' + esc(g.name) + ', ' + fmt.when(g.at) + (p ? '. About <a href="/citizen/trace?id=' + p.id + '">' + p.id + ' to ' + esc(p.payee) + '</a>' : '') + '</p>' +
        '<p class="gap-top">' + esc(g.body) + '</p>' +
        g.replies.map(function (r) { return '<p class="reply"><strong>' + esc(r.by) + ', ' + fmt.when(r.at) + '.</strong> ' + esc(r.text) + '</p>'; }).join('') +
        '<form class="gap-top" data-reply="' + g.id + '" novalidate><label class="field"><span>Reply to ' + esc(g.name) + '</span>' +
        '<textarea class="input" id="reply-' + g.id + '" maxlength="500"></textarea></label><p class="form-error" role="alert"></p>' +
        '<button type="submit" class="btn" id="send-' + g.id + '">Send reply</button></form></article>';
    }).join('');
  }

  document.addEventListener('submit', function (e) {
    var form = e.target.closest('[data-reply]');
    if (!form) return;
    e.preventDefault();
    var box = form.querySelector('textarea');
    var text = box.value;
    box.value = '';
    var result = store.reply(form.getAttribute('data-reply'), BY, text);
    if (result.ok) app.toast('Reply added.');
    else { box.value = text; form.querySelector('.form-error').textContent = result.error; box.focus(); }
  });

  /* ---------- start ---------- */

  var pages = { ledger: ledger, register: register, flags: flags, schemes: schemes, anchors: anchors, grievances: grievances };
  if (app.start(pages[app.page]) && app.page === 'register') {
    redrawRegister = function () { register(store.view()); };
    $('q').addEventListener('input', function () { filter.text = $('q').value.trim(); redrawRegister(); });
  }
})();
