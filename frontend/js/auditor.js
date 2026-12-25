/* Audit officer: the docket, one case file at a time, the holds register and the record check. */
(function () {
  'use strict';

  var P = window.PRAMAANIK;
  var app = P.app;
  var store = P.store;
  var fmt = P.fmt;
  var merkle = P.merkle;
  var esc = fmt.esc;
  var BY = P.routes.ROLES.auditor.who;

  function $(id) { return document.getElementById(id); }

  function sum(rows) { return rows.reduce(function (t, p) { return t + p.amount; }, 0); }

  function names(view, ids) {
    return ids.map(function (id) {
      var p = view.payment(id);
      return '<a href="/citizen/trace?id=' + id + '" data-trace-link>' + esc(p.payee) + '</a>';
    }).join(', ');
  }

  /* ---------- docket ---------- */

  function docket(view) {
    var active = view.holds.filter(function (h) { return h.active; });
    var held = view.payments.filter(function (p) { return p.state === 'held'; });
    $('holdLine').innerHTML = active.length
      ? fmt.plural(held.length, 'payment') + ' on hold, <strong class="amt">' + fmt.rupees(sum(held)) + '</strong>. <a href="/auditor/frozen">Open the holds register</a>'
      : 'Nothing is on hold. <a href="/auditor/frozen">Open the holds register</a>';
    $('docket').innerHTML = view.cases.map(function (c) {
      return '<li><a id="case-' + c.id + '" href="/auditor/flags?case=' + c.id + '"><span class="id">' + c.id + '</span>' +
        '<div><h2>' + esc(c.title) + '</h2><p class="small muted">' + esc(view.scheme(c.schemeId).name) + ', ' + fmt.plural(c.payments.length, 'payment') + ', raised ' + fmt.when(c.raisedAt) + '</p></div>' +
        '<span class="amt">' + fmt.short(c.amount) + '</span>' + app.caseState(c.status) + '</a></li>';
    }).join('');
  }

  /* ---------- case file ---------- */

  var wanted = new URLSearchParams(window.location.search).get('case');

  function checkWord(value) {
    return value === false ? app.mark('held', 'Failed') : app.mark('paid', 'Passed');
  }

  function caseFile(view, marks) {
    var c = view.cases.filter(function (x) { return x.id === wanted; })[0] || view.cases[0];
    var open = c.payments.filter(app.holdable);

    $('switch').innerHTML = view.cases.map(function (x) {
      return '<a href="/auditor/flags?case=' + x.id + '"' + (x.id === c.id ? ' aria-current="true"' : '') + '>' + x.id + '</a>';
    }).join('');

    var exhibitA = c.payments.length > 1
      ? app.slips(view, c.payments, marks, false)
      : '<table class="grid"><thead><tr><th scope="col">Paid to</th><th scope="col">Purpose</th><th scope="col">Status</th><th scope="col" class="num">Amount</th></tr></thead><tbody>' +
        c.payments.map(function (p) {
          return '<tr' + (p.state === 'held' ? ' class="is-held"' : '') + '><td class="lead">' + names(view, [p.id]) + '</td><td data-label="Purpose">' + esc(p.purpose) + '</td>' +
            '<td data-label="Status">' + app.state(p) + '</td><td data-label="Amount" class="num">' + app.amount(p, marks) + '</td></tr>';
        }).join('') + '</tbody></table>';

    var exhibitB = '<table class="grid"><thead><tr><th scope="col">Payee</th><th scope="col">Payment</th><th scope="col">Tax record</th><th scope="col">Bank account</th><th scope="col">Location</th></tr></thead><tbody>' +
      c.payments.map(function (p) {
        return '<tr><td class="lead">' + names(view, [p.id]) + '</td><td data-label="Payment"><span class="mono">' + p.id + '</span></td>' +
          '<td data-label="Tax record">' + checkWord(p.checks.tax) + '</td><td data-label="Bank account">' + checkWord(p.checks.account) + '</td>' +
          '<td data-label="Location">' + checkWord(p.checks.location) + '</td></tr>';
      }).join('') + '</tbody></table>';

    var holds = c.activeHolds.map(function (h) {
      var fresh = h.paymentIds.some(function (id) { return marks.fresh[id]; });
      return '<div class="gap-top"><div class="spread"><p><strong>' + h.id + '</strong> by ' + esc(h.by) + ', ' + fmt.when(h.at) + '</p><span class="stamp' + (fresh ? ' is-fresh' : '') + '">ON HOLD</span></div>' +
        '<p class="margin-note gap-top">' + esc(h.reason) + '</p><p class="small muted gap-top">Review due ' + fmt.date(h.reviewBy) + (h.extended ? ' after ' + fmt.plural(h.extended, 'extension') : '') + '.</p>' +
        '<div class="row gap-top"><button type="button" class="btn btn-primary" id="release-' + h.id + '" data-action="release" data-id="' + h.id + '">Release ' + h.id + '</button>' +
        '<button type="button" class="btn" id="extend-' + h.id + '" data-action="extend" data-id="' + h.id + '">Extend review by 7 days</button></div></div>';
    }).join('');

    var action = holds;
    if (open.length) {
      action += '<div class="gap-top"><button type="button" class="btn btn-danger" id="place" data-action="place" data-id="' + c.id + '">Hold ' + fmt.plural(open.length, 'payment') + '</button></div>';
    }
    if (!action) action = '<p>Every payment in this case has been paid. There is nothing left to hold.</p>';

    var events = [{ at: c.raisedAt, text: 'Flagged: ' + c.title }];
    c.holds.forEach(function (h) {
      events.push({ at: h.at, text: h.id + ' placed by ' + h.by + ' on ' + fmt.plural(h.paymentIds.length, 'payment') });
      if (h.releasedAt) events.push({ at: h.releasedAt, text: h.id + ' released by ' + h.releasedBy });
    });
    c.payments.forEach(function (p) { if (p.signed) events.push({ at: p.signed.at, text: p.id + ' signed by ' + p.signed.by }); });
    events.sort(function (a, b) { return a.at - b.at; });

    $('file').innerHTML = '<div class="file-cover"><div class="spread"><p class="exhibit-label">Case file ' + c.id + '</p>' + app.caseState(c.status) + '</div>' +
      '<h1>' + esc(c.title) + '</h1><dl class="facts">' +
      '<div><dt>Scheme</dt><dd>' + esc(view.scheme(c.schemeId).name) + '</dd></div>' +
      '<div><dt>Amount</dt><dd class="amt">' + fmt.short(c.amount) + '</dd></div>' +
      '<div><dt>Raised</dt><dd>' + fmt.when(c.raisedAt) + '</dd></div>' +
      '<div><dt>Sample risk score</dt><dd>' + c.score + ' of 100</dd></div></dl></div>' +
      '<div class="file-body">' +
      '<section><h2>What was noticed</h2><p class="margin-note gap-top">' + esc(c.noticed) + '</p><p class="small muted gap-top">Rule: ' + esc(c.rule) + ' The score is a fixed sample value; no model is running here.</p></section>' +
      '<section><p class="exhibit-label">Exhibit A</p><h2>The payments</h2><div class="gap-top">' + exhibitA + '</div></section>' +
      '<section><p class="exhibit-label">Exhibit B</p><h2>Payee checks</h2><div class="gap-top">' + exhibitB + '</div></section>' +
      '<section><h2>Hold</h2>' + action + '</section>' +
      '<section><h2>History</h2><ol class="history gap-top">' + events.map(function (e) {
        return '<li><span class="muted">' + fmt.when(e.at) + '</span><span>' + esc(e.text) + '</span></li>';
      }).join('') + '</ol></section></div>';
    document.title = c.id + ' ' + c.title + ' · PRAMAANIK';
  }

  app.on('place', function (el) {
    var c = store.view().cases.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    app.holdSheet(c.paymentIds, BY, c.id);
  });
  app.on('release', function (el) {
    var id = el.getAttribute('data-id');
    var result = store.releaseHold(id, BY);
    app.toast(result.ok ? id + ' released.' : result.error);
  });
  app.on('extend', function (el) {
    var id = el.getAttribute('data-id');
    var result = store.extendHold(id);
    app.toast(result.ok ? 'Review for ' + id + ' moved 7 days on.' : result.error);
  });

  /* ---------- holds register ---------- */

  function holdsPage(view, marks) {
    var active = view.holds.filter(function (h) { return h.active; });
    var released = view.holds.filter(function (h) { return !h.active; });

    $('active').innerHTML = !active.length
      ? '<p class="empty">Nothing is on hold. Holds are placed from a case file or from the treasury register.</p>'
      : '<table class="grid"><caption class="sr-only">Active holds</caption><thead><tr><th scope="col">Hold</th><th scope="col">Payees</th><th scope="col">Review due</th><th scope="col" class="num">Amount</th><th scope="col"><span class="sr-only">Release</span></th></tr></thead><tbody>' +
        active.map(function (h) {
          var fresh = h.paymentIds.some(function (id) { return marks.fresh[id]; });
          return '<tr><td class="lead"><strong class="mono">' + h.id + '</strong><span class="sub">' + esc(h.by) + ', ' + fmt.when(h.at) + '</span></td>' +
            '<td class="lead">' + names(view, h.paymentIds) + '<span class="sub">' + esc(h.reason) + '</span></td>' +
            '<td data-label="Review due">' + fmt.date(h.reviewBy) + '</td>' +
            '<td data-label="Amount" class="num"><span class="clamp is-held' + (fresh ? ' is-fresh' : '') + '"><span class="amt">' + fmt.rupees(h.amount) + '</span></span></td>' +
            '<td class="num"><button type="button" class="btn" id="release-' + h.id + '" data-action="release" data-id="' + h.id + '">Release ' + h.id + '</button></td></tr>';
        }).join('') +
        '</tbody><tfoot><tr><td class="lead" colspan="3">' + fmt.plural(active.length, 'active hold') + '</td><td data-label="Total" class="num"><span class="amt">' +
        fmt.rupees(active.reduce(function (t, h) { return t + h.amount; }, 0)) + '</span></td><td></td></tr></tfoot></table>';

    $('released').innerHTML = !released.length
      ? '<p class="small muted">No hold has been released yet.</p>'
      : '<table class="grid"><caption class="sr-only">Released holds</caption><thead><tr><th scope="col">Hold</th><th scope="col">Payees</th><th scope="col">Released</th><th scope="col" class="num">Amount</th></tr></thead><tbody>' +
        released.map(function (h) {
          var freed = h.paymentIds.some(function (id) { return marks.freed[id]; });
          var figure = '<span class="amt">' + fmt.rupees(h.amount) + '</span>';
          return '<tr><td class="lead"><strong class="mono">' + h.id + '</strong></td><td class="lead">' + names(view, h.paymentIds) + '</td>' +
            '<td data-label="Released">' + fmt.when(h.releasedAt) + ' by ' + esc(h.releasedBy) + '</td>' +
            '<td data-label="Amount" class="num">' + (freed ? '<span class="clamp is-freed">' + figure + '</span>' : figure) + '</td></tr>';
        }).join('') + '</tbody></table>';
  }

  /* ---------- record check: change a figure and watch the root break ---------- */

  var batchId = 'B-01';
  var edits = {};
  var lastBroken = {};
  var run = 0;

  function batchRecords(view, batch, useEdits) {
    return batch.paymentIds.map(function (id) {
      var p = view.payment(id);
      if (useEdits && edits[id] !== undefined) p = Object.assign({}, p, { amount: edits[id] });
      return merkle.record(p);
    });
  }

  function paintTree(view) {
    var batch = view.batches.filter(function (b) { return b.id === batchId; })[0];
    var mine = ++run;
    Promise.all([merkle.tree(batchRecords(view, batch, false)), merkle.tree(batchRecords(view, batch, true))]).then(function (both) {
      if (mine !== run) return;
      var sealed = both[0];
      var now = both[1];
      var cols = ['Records', 'Pairs', 'Fours', 'Root'];
      var html = cols.map(function (name, i) { return '<span class="col-name" style="grid-column:' + (i + 1) + '">' + name + '</span>'; }).join('');
      var broken = {};
      now.forEach(function (level, depth) {
        var span = Math.pow(2, depth);
        level.forEach(function (hash, i) {
          var key = batch.id + ':' + depth + ':' + i;
          var bad = hash !== sealed[depth][i];
          if (bad) broken[key] = true;
          var cls = bad ? ' is-broken' + (lastBroken[key] ? '' : ' is-cracking') : (lastBroken[key] ? ' is-healed' : '');
          var label = depth === 0 ? '<b>' + batch.paymentIds[i] + '</b><span class="full">' + hash.slice(0, 8) + '</span>' : '<b>' + hash.slice(0, 6) + '</b>';
          html += '<div class="cell' + cls + '" style="grid-column:' + (depth + 1) + ';grid-row:' + (i * span + 2) + ' / span ' + span + '">' + label +
            (bad ? '<span class="sr-only">, does not match</span>' : '') + '</div>';
        });
      });
      lastBroken = broken;
      $('tree').innerHTML = html;

      var sealedRoot = sealed[sealed.length - 1][0];
      var nowRoot = now[now.length - 1][0];
      var same = sealedRoot === nowRoot;
      var verdict = $('verdict');
      verdict.className = 'verdict' + (same ? '' : ' is-broken');
      $('verdictText').textContent = same ? 'Root matches the sealed batch.' : 'Root does not match the sealed batch.';
      $('restore').hidden = same;
      $('roots').innerHTML = '<p>Sealed root<br><span class="hashline">' + sealedRoot + '</span></p><p class="gap-top">Root now<br><span class="hashline">' + nowRoot + '</span></p>';
    }).catch(function () {
      $('verdictText').textContent = 'This browser can only compute hashes on a secure address (https or localhost).';
    });
  }

  function proofs(view) {
    var batch = view.batches.filter(function (b) { return b.id === batchId; })[0];
    $('batchChips').innerHTML = view.batches.map(function (b) {
      return '<button type="button" id="chip-' + b.id + '" data-action="batch" data-id="' + b.id + '" aria-pressed="' + (b.id === batchId) + '">' + b.id + '</button>';
    }).join('');
    $('records').innerHTML = batch.paymentIds.map(function (id) {
      var p = view.payment(id);
      var value = edits[id] !== undefined ? edits[id] : p.amount;
      return '<li><label for="amt-' + id + '"><span class="mono small">' + id + '</span><br><span class="small">' + esc(p.payee) + '</span></label>' +
        '<input class="input" id="amt-' + id + '" data-id="' + id + '" inputmode="numeric" autocomplete="off" value="' + value + '" aria-label="Amount of ' + id + '"></li>';
    }).join('');
    paintTree(view);
  }

  app.on('batch', function (el) {
    batchId = el.getAttribute('data-id');
    edits = {};
    lastBroken = {};
    proofs(store.view());
    $('chip-' + batchId).focus();
  });

  app.on('tamper', function () {
    var view = store.view();
    var id = view.batches.filter(function (b) { return b.id === batchId; })[0].paymentIds[0];
    var current = edits[id] !== undefined ? edits[id] : view.payment(id).amount;
    edits[id] = current + 1000;
    proofs(view);
  });

  app.on('restore', function () {
    edits = {};
    proofs(store.view());
    $('tamper').focus();
  });

  /* ---------- start ---------- */

  var pages = { docket: docket, 'case': caseFile, holds: holdsPage, proofs: proofs };
  if (app.start(pages[app.page]) && app.page === 'proofs') {
    $('records').addEventListener('input', function (e) {
      var id = e.target.getAttribute('data-id');
      if (!id) return;
      var view = store.view();
      var n = Number(e.target.value.replace(/[,\s₹]/g, ''));
      if (Number.isFinite(n) && n !== view.payment(id).amount) edits[id] = n;
      else delete edits[id];
      paintTree(view);
    });
  }
})();
