// ─── Motion ─────────────────────────────────────────────────────────────
// Presentation only. Load last, after the page has rendered. Adds classes
// that css/motion.css animates; does nothing when reduced motion is asked for.
(function () {
  'use strict';
  if (!window.matchMedia || !('IntersectionObserver' in window)) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return;

  var root = document.documentElement;
  root.classList.add('motion');

  var observer = new IntersectionObserver(function (entries) {
    var order = 0;
    entries.forEach(function (entry) {
      if (entry.isIntersecting) show(entry.target, order++);
    });
  });

  function show(el, order) {
    if (!el.classList.contains('m-wait')) return;
    observer.unobserve(el);
    el.style.setProperty('--m-delay', Math.min(order * 60, 360) + 'ms');
    el.classList.remove('m-wait');
    el.classList.add('m-in');
    // drop the class afterwards so nothing stays clipped or transformed
    el.addEventListener('animationend', function done(e) {
      if (e.target !== el) return;
      el.classList.remove('m-in');
      el.removeEventListener('animationend', done);
    });
  }

  // Only what is on the page at load: later re-renders (filters, search,
  // buttons) appear at once.
  var targets = document.querySelectorAll(
    '.stat-card, .panel, .action-list a, .main-content > .notice, ' +
    '.trail, .section-head, .role-row, .about > div');
  Array.prototype.forEach.call(targets, function (el) {
    el.classList.add('m-wait');
    observer.observe(el);
  });

  Array.prototype.forEach.call(document.querySelectorAll('.data-table tbody tr'), function (row, i) {
    if (i >= 12) return;
    row.style.setProperty('--m-delay', (150 + i * 45) + 'ms');
    row.classList.add('m-row');
    row.addEventListener('animationend', function () { row.classList.remove('m-row'); }, { once: true });
  });

  // Keyboard focus must never land on something still waiting to appear
  document.addEventListener('focusin', function (e) {
    var el = e.target.closest && e.target.closest('.m-wait');
    if (el) show(el, 0);
  });

  function stop(e) {
    if (!e.matches) return;
    observer.disconnect();
    root.classList.remove('motion');
  }
  if (reduce.addEventListener) reduce.addEventListener('change', stop);
})();
