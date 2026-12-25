/*
 * What every page shares: the role chosen on the landing page, the header for
 * that role, re-drawing when the ledger changes, and the small pieces of markup
 * (amounts, status marks, the money thread) the portals are built from.
 */
(function () {
  'use strict';

  var P = window.PRAMAANIK;
  var store = P.store;
  var fmt = P.fmt;
  var routes = P.routes;
  var esc = fmt.esc;

  var SESSION_KEY = 'pramaanik-session';
  var SESSION_MS = 24 * 3600000;

  var body = document.body;
  var area = body.getAttribute('data-area');
  var page = body.getAttribute('data-page');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- role ---------- */

  function storage() {
    try {
      window.localStorage.getItem(SESSION_KEY);
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  function session() {
    var s = storage();
    if (!s) return null;
    try {
      var value = JSON.parse(s.getItem(SESSION_KEY));
      if (value && routes.ROLES[value.role] && Date.now() - value.at < SESSION_MS) return value;
    } catch (e) { /* not a session */ }
    return null;
  }

  function enter(role) {
    var s = storage();
    if (!s) return;
    try { s.setItem(SESSION_KEY, JSON.stringify({ role: role, at: Date.now() })); } catch (e) { /* storage full */ }
  }

  function leave() {
    var s = storage();
    if (s) s.removeItem(SESSION_KEY);
  }

  /* Choosing a role is a way round the demo, not a security boundary. */
  function guard() {
    if (!routes.ROLES[area] || !storage()) return true;
    var s = session();
    if (s && s.role === area) return true;
    window.location.replace('/?redirect=' + encodeURIComponent(window.location.pathname + window.location.search));
    return false;
  }

  /* ---------- header ---------- */

  var NAV = {
    admin: [['/admin', 'Ledger', 'ledger'], ['/admin/disbursements', 'Register', 'register'], ['/admin/flags', 'Flags', 'flags'],
      ['/admin/schemes', 'Schemes', 'schemes'], ['/admin/anchors', 'Record root', 'anchors'], ['/admin/grievances', 'Grievances', 'grievances']],
    auditor: [['/auditor', 'Docket', 'docket'], ['/auditor/flags', 'Case file', 'case'], ['/auditor/frozen', 'Holds', 'holds'],
      ['/auditor/proofs', 'Record check', 'proofs']],
    citizen: [['/citizen', 'Receipts', 'home'], ['/citizen/trace', 'Trace', 'trace'], ['/citizen/schemes', 'Schemes', 'schemes'],
      ['/citizen/verify', 'Check a record', 'verify'], ['/citizen/grievances', 'Grievances', 'grievances']]
  };

  var brand = '<a class="brand" href="/"><img src="/assets/mark.svg" alt="" width="20" height="28">PRAMAANIK</a>';

  function links(list) {
    return list.map(function (item) {
      return '<a href="' + item[0] + '"' + (item[2] === page ? ' aria-current="page"' : '') + '>' + item[1] + '</a>';
    }).join('');
  }

  var switchButton = '<button type="button" data-action="leave">Switch portal</button>';

  function renderShell() {
    var shell = document.getElementById('shell');
    if (!shell) return;
    if (area === 'admin') {
      shell.innerHTML = '<div class="rail"><div class="rail-top">' + brand +
        '<p class="rail-who"><span>Signed in as</span><strong>' + routes.ROLES.admin.who + '</strong></p></div>' +
        '<nav aria-label="Admin">' + links(NAV.admin) + '</nav>' +
        '<div class="rail-out">' + switchButton + '</div></div>';
    } else if (area === 'auditor') {
      shell.innerHTML = '<div class="office"><div class="office-top">' + brand +
        '<div class="row"><span>' + routes.ROLES.auditor.who + '</span>' + switchButton + '</div></div>' +
        '<nav class="tabs" aria-label="Auditor">' + links(NAV.auditor) + '</nav></div>';
    } else {
      var s = session();
      var citizen = s && s.role === 'citizen';
      var list = citizen ? NAV.citizen : NAV.citizen.filter(function (item) { return routes.PUBLIC.indexOf(item[0]) !== -1; });
      var right = citizen ? switchButton
        : '<a class="text-link" href="' + (s ? routes.ROLES[s.role].home : '/') + '">' + (s ? 'Back to ' + routes.ROLES[s.role].label : 'Choose a portal') + '</a>';
      shell.innerHTML = '<div class="counter"><div class="counter-top">' + brand + right + '</div>' +
        '<nav aria-label="Citizen">' + links(list) + '</nav></div>';
    }
  }

  function renderNotice() {
    var box = document.getElementById('notice');
    if (!box) return;
    if (!box.firstChild) {
      box.innerHTML = '<div class="sample"><div class="sample-in"><span>Sample data. What you do here stays in this browser.</span>' +
        '<button type="button" id="reset" data-action="reset">Reset sample</button>' +
        '<p class="warning" id="noStore" hidden>This browser is not allowing storage, so changes are lost when you leave the page.</p></div></div>';
    }
    document.getElementById('noStore').hidden = store.persistent;
  }

  /* ---------- drawing and re-drawing ---------- */

  var draw = null;
  var heldBefore = null;

  /* Re-drawing replaces markup, so keep the focus and any half-written text. */
  function capture() {
    var main = document.getElementById('main');
    var active = document.activeElement;
    var values = {};
    main.querySelectorAll('textarea[id], input[data-keep]').forEach(function (el) { values[el.id] = el.value; });
    return { focus: active && main.contains(active) ? active.id || true : null, values: values };
  }

  function restore(kept) {
    Object.keys(kept.values).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = kept.values[id];
    });
    var active = document.activeElement;
    if (!kept.focus || (active && active !== document.body)) return;
    var target = typeof kept.focus === 'string' ? document.getElementById(kept.focus) : null;
    (target || document.getElementById('main')).focus({ preventScroll: true });
  }

  function render() {
    renderNotice();
    if (!draw) return;
    var view = store.view();
    var held = {};
    view.payments.forEach(function (p) { if (p.state === 'held') held[p.id] = true; });
    var marks = { fresh: {}, freed: {} };
    if (heldBefore) {
      Object.keys(held).forEach(function (id) { if (!heldBefore[id]) marks.fresh[id] = true; });
      Object.keys(heldBefore).forEach(function (id) { if (!held[id]) marks.freed[id] = true; });
    }
    heldBefore = held;
    var kept = capture();
    draw(view, marks);
    restore(kept);
  }

  function start(fn) {
    if (!guard()) return false;
    renderShell();
    draw = fn || null;
    render();
    store.subscribe(render);
    window.addEventListener('storage', function (e) {
      if (e.key === SESSION_KEY && !guard()) return;
      if (e.key === store.key || e.key === null) store.changedElsewhere();
    });
    window.addEventListener('pageshow', function (e) {
      document.querySelectorAll('.amt, .receipt-amt').forEach(function (el) { el.style.viewTransitionName = ''; });
      if (e.persisted && guard()) { renderShell(); render(); }
    });
    return true;
  }

  /* Runs a change to the page as a view transition where the browser can. */
  function transition(change) {
    if (reduce.matches || !document.startViewTransition) { change(); return; }
    quiet(document.startViewTransition(change));
  }

  function quiet(vt) { if (window.PRAMAANIK_QUIET) window.PRAMAANIK_QUIET(vt); }

  /* ---------- actions ---------- */

  var actions = {};
  function on(name, fn) { actions[name] = fn; }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (el && actions[el.getAttribute('data-action')]) actions[el.getAttribute('data-action')](el, e);

    /* Carry the amount from a list row into the receipt on the next page. */
    var link = e.target.closest('a[data-trace-link]');
    if (link && !reduce.matches && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      var amount = link.querySelector('.amt');
      var receipt = document.querySelector('.receipt-amt');
      if (amount) {
        if (receipt) receipt.style.viewTransitionName = 'none';
        amount.style.viewTransitionName = 'traced-amount';
      }
    }
  });

  on('leave', function () {
    leave();
    window.location.assign('/');
  });

  on('reset', function () {
    sheet('Reset the sample?', '<p>Every hold, release, payment, reply and grievance you added in this browser is removed, and the sample dates start again from now.</p>' +
      '<div class="row gap-top"><button type="button" class="btn btn-primary" data-reset-yes>Reset sample</button>' +
      '<button type="button" class="btn" data-close>Keep my changes</button></div>', function (dialog, close) {
      dialog.querySelector('[data-reset-yes]').addEventListener('click', function () {
        close();
        heldBefore = null;
        store.reset();
        toast('Sample reset.');
      });
    });
  });

  /* ---------- dialog and toast ---------- */

  function sheet(title, html, setup) {
    var opener = document.activeElement;
    var openerId = opener && opener.id;
    var dialog = document.createElement('dialog');
    var closing = false;
    var finished = false;
    dialog.className = 'sheet';
    dialog.setAttribute('aria-labelledby', 'sheet-title');
    dialog.innerHTML = '<div class="sheet-in"><div class="sheet-head"><h2 id="sheet-title">' + esc(title) + '</h2>' +
      '<button type="button" class="btn" data-close>Close</button></div>' + html + '</div>';
    body.appendChild(dialog);

    function finish() {
      if (finished) return;
      finished = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      var back = (openerId && document.getElementById(openerId)) || (opener && opener.isConnected ? opener : null);
      (back || document.getElementById('main')).focus({ preventScroll: true });
    }

    function close() {
      if (closing) return;
      closing = true;
      if (reduce.matches) { finish(); return; }
      dialog.classList.add('closing');
      dialog.addEventListener('animationend', function (e) { if (e.target === dialog) finish(); });
      setTimeout(finish, 400);
    }

    dialog.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    dialog.addEventListener('close', finish);
    dialog.addEventListener('click', function (e) {
      var onBackdrop = e.target === dialog && e.clientX < dialog.getBoundingClientRect().left;
      if (onBackdrop || e.target.closest('[data-close]')) close();
    });
    dialog.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var items = Array.prototype.filter.call(dialog.querySelectorAll('a[href], button, input, select, textarea'),
        function (el) { return !el.disabled && el.offsetParent !== null; });
      if (!items.length) return;
      var first = items[0];
      var last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    dialog.showModal();
    if (setup) setup(dialog, close);
    return close;
  }

  var toasts = document.createElement('div');
  toasts.className = 'toasts';
  toasts.setAttribute('role', 'status');
  body.appendChild(toasts);

  function toast(message) {
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    toasts.appendChild(el);
    setTimeout(function () {
      el.classList.add('leaving');
      setTimeout(function () { el.remove(); }, reduce.matches ? 0 : 260);
    }, 4200);
  }

  /* ---------- markup ---------- */

  var STATES = { paid: 'Paid', held: 'On hold', flagged: 'Flagged, not paid', awaiting: 'Needs second signature', queued: 'Queued, not paid' };
  var CASE_STATES = { Open: 'flagged', Held: 'held', 'Partly held': 'held', Released: 'queued', 'Paid out': 'paid' };

  function mark(kind, label) { return '<span class="state state-' + kind + '">' + esc(label) + '</span>'; }
  function state(p) { return mark(p.state, STATES[p.state]); }
  function caseState(status) { return mark(CASE_STATES[status], status); }
  function grievanceState(status) { return mark(status === 'Open' ? 'open' : 'awaiting', status); }

  /* An amount, clamped while it is on hold; the jaws open when it is released. */
  function amount(p, marks) {
    var text = '<span class="amt">' + fmt.rupees(p.amount) + '</span>';
    if (p.state === 'held') return '<span class="clamp is-held' + (marks && marks.fresh[p.id] ? ' is-fresh' : '') + '">' + text + '</span>';
    if (marks && marks.freed[p.id]) return '<span class="clamp is-freed">' + text + '</span>';
    return text;
  }

  function stamp(p, fresh) {
    if (p.state === 'held') return '<span class="stamp' + (fresh ? ' is-fresh' : '') + '">ON HOLD</span>';
    if (p.state === 'paid') return '<span class="stamp stamp-freed' + (fresh ? ' is-fresh' : '') + '">PAID</span>';
    return '<span class="stamp stamp-wait' + (fresh ? ' is-fresh' : '') + '">NOT PAID</span>';
  }

  function holdable(p) { return p.state !== 'held' && p.base !== 'paid'; }

  /* items: { mark: done|stop|wait|next, when, what, detail } */
  function thread(items) {
    return '<ol class="thread">' + items.map(function (item, i) {
      return '<li data-mark="' + item.mark + '" style="--i:' + i + '"><span class="node" aria-hidden="true"></span><span class="bead" aria-hidden="true"></span>' +
        (item.when ? '<span class="when">' + esc(item.when) + '</span>' : '') +
        '<span class="what">' + esc(item.what) + '</span>' +
        (item.detail ? '<span class="detail">' + esc(item.detail) + '</span>' : '') + '</li>';
    }).join('') + '</ol>';
  }

  /* What has happened to one payment, in order. */
  function history(view, p) {
    var scheme = view.scheme(p.schemeId);
    var items = [
      { mark: 'done', when: fmt.date(scheme.sanctionedAt), what: 'Sanctioned', detail: fmt.short(scheme.sanction) + ' for ' + scheme.name + ', ' + scheme.area },
      { mark: 'done', when: fmt.when(p.at), what: 'Payment raised', detail: fmt.rupees(p.amount) + ' to ' + p.payee }
    ];
    var failed = [];
    if (p.checks.tax === false) failed.push('tax record');
    if (p.checks.account === false) failed.push('bank account');
    if (p.checks.location === false) failed.push('location');
    if (failed.length) items.push({ mark: 'stop', what: 'Check failed', detail: 'The ' + failed.join(' and ') + ' check did not pass.' });
    else if (p.checks.account) items.push({ mark: 'done', what: 'Checks passed', detail: 'Tax record, bank account and location.' });

    var flagged = view.cases.filter(function (c) { return c.id === p.caseId; })[0];
    if (flagged) items.push({ mark: 'wait', when: fmt.when(flagged.raisedAt), what: 'Flagged for review', detail: flagged.title + ' (' + flagged.id + ')' });

    var events = [];
    view.holds.forEach(function (h) {
      if (h.paymentIds.indexOf(p.id) === -1) return;
      events.push({ at: h.at, item: { mark: 'stop', when: fmt.when(h.at), what: 'Held by ' + h.by, detail: h.reason } });
      if (h.releasedAt) events.push({ at: h.releasedAt, item: { mark: 'done', when: fmt.when(h.releasedAt), what: 'Hold released by ' + h.releasedBy } });
    });
    if (p.signed) events.push({ at: p.signed.at, item: { mark: 'done', when: fmt.when(p.signed.at), what: 'Second signature', detail: 'Signed by ' + p.signed.by } });
    events.sort(function (a, b) { return a.at - b.at; }).forEach(function (e) { items.push(e.item); });

    if (p.state === 'paid') items.push({ mark: 'done', what: 'Paid to ' + p.payee, detail: p.purpose });
    else if (p.state === 'held') items.push({ mark: 'next', what: 'Not paid yet', detail: 'On hold. The hold is due for review on ' + fmt.date(p.hold.reviewBy) + '.' });
    else if (p.state === 'awaiting') items.push({ mark: 'next', what: 'Not paid yet', detail: 'Waiting for a second officer to sign.' });
    else items.push({ mark: 'next', what: 'Not paid yet', detail: p.state === 'flagged' ? 'Flagged and waiting for review.' : 'Queued for release.' });
    return items;
  }

  /* The payments of one case, side by side under the second-signature line. */
  function slips(view, rows, marks, dropping) {
    return '<div class="slips-figure"><p class="limit">Second officer must sign above ' + fmt.short(view.line) + '</p>' +
      '<ol class="slips' + (dropping ? ' is-dropping' : '') + '">' + rows.map(function (p, i) {
        return '<li class="slip' + (p.state === 'held' ? ' is-held' : '') + '" style="--i:' + i + '">' +
          '<span class="amt">' + fmt.short(p.amount) + '</span><span class="who">' + esc(p.payee) + '</span>' + state(p) + '</li>';
      }).join('') + '</ol>' +
      '<p class="slips-note">Together <strong class="amt">' + fmt.short(rows.reduce(function (t, p) { return t + p.amount; }, 0)) + '</strong> across ' + fmt.plural(rows.length, 'payment') + '.</p></div>';
  }

  /* Asks for a reason, then holds every payment in the list that can still be held. */
  function holdSheet(ids, by, caseId) {
    var view = store.view();
    var rows = ids.map(view.payment).filter(holdable);
    var total = rows.reduce(function (t, p) { return t + p.amount; }, 0);
    sheet('Place a hold', '<p>' + fmt.plural(rows.length, 'payment') + ', <strong class="amt">' + fmt.rupees(total) + '</strong>. Held money is not paid until an audit officer releases it.</p>' +
      '<form class="gap-top" novalidate><label class="field"><span>Reason</span><textarea class="input" id="holdReason" maxlength="300" required></textarea></label>' +
      '<p class="form-error" role="alert"></p><button type="submit" class="btn btn-danger">Place hold</button></form>', function (dialog, close) {
      var form = dialog.querySelector('form');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var reason = form.querySelector('textarea').value.trim();
        var error = form.querySelector('.form-error');
        if (reason.length < 5) { error.textContent = 'Give a reason of at least five characters.'; return; }
        close();
        var result = store.placeHold(ids, by, reason, caseId);
        toast(result.ok ? 'Hold placed on ' + fmt.plural(result.count, 'payment') + '.' : result.error);
      });
    });
  }

  P.app = {
    area: area, page: page, reduce: reduce,
    session: session, enter: enter, start: start, transition: transition,
    on: on, sheet: sheet, toast: toast,
    mark: mark, state: state, caseState: caseState, grievanceState: grievanceState,
    amount: amount, stamp: stamp, holdable: holdable, thread: thread, history: history, slips: slips, holdSheet: holdSheet
  };
})();
