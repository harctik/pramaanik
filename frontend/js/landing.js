/* The front door: choose a role, and watch one sample payment and the split-payment case. */
(function () {
  'use strict';

  var P = window.PRAMAANIK;
  var app = P.app;
  var store = P.store;
  var fmt = P.fmt;
  var routes = P.routes;

  var wanted = routes.parseRedirect(new URLSearchParams(window.location.search).get('redirect'));
  if (wanted && wanted.isPublic) {
    window.location.replace(wanted.url);
    return;
  }

  var buttons = document.querySelectorAll('[data-role]');
  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      var role = button.getAttribute('data-role');
      app.enter(role);
      window.location.assign(wanted && wanted.role === role ? wanted.url : routes.ROLES[role].home);
    });
  });

  if (wanted) {
    var resume = document.getElementById('resume');
    resume.textContent = 'The page you asked for is in the ' + routes.ROLES[wanted.role].label + ' portal. Enter to continue to it.';
    resume.hidden = false;
    var target = document.querySelector('[data-role="' + wanted.role + '"]');
    target.classList.add('is-wanted');
    target.focus({ preventScroll: true });
  }

  function draw() {
    var view = store.view();
    var p = view.payment('PMT-2006');
    var amount = '<span class="amt">' + fmt.rupees(p.amount) + '</span>';
    if (p.state === 'held') amount = '<span class="clamp is-held is-fresh">' + amount + '</span>';
    document.getElementById('sample').innerHTML = '<div class="spread"><p class="amt-big">' + amount + '</p>' + app.stamp(p, true) + '</div>' +
      app.thread(app.history(view, p));

    var rows = ['PMT-1101', 'PMT-1102', 'PMT-1103', 'PMT-1104', 'PMT-1105'].map(view.payment);
    document.getElementById('split').innerHTML = app.slips(view, rows, { fresh: {}, freed: {} }, true);
  }

  draw();

  /* The slips wait, out of sight, until they are scrolled to. */
  var slips = document.querySelector('#split .slips');
  if ('IntersectionObserver' in window && !app.reduce.matches) {
    slips.classList.add('is-waiting');
    var seen = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      slips.classList.remove('is-waiting');
      seen.disconnect();
    }, { threshold: 0.2 });
    seen.observe(slips);
  }

  window.addEventListener('pageshow', function (e) {
    if (e.persisted) draw();
  });
})();
