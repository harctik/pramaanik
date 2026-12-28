/*
 * Loaded in <head> so it is in place before the first page reveal.
 * A page transition that the browser skips (viewport resized, opt-in off,
 * navigation interrupted) rejects its promises; that is not an error to report.
 */
(function () {
  'use strict';
  function quiet(vt) {
    if (!vt) return;
    ['ready', 'finished', 'updateCallbackDone'].forEach(function (k) {
      if (vt[k] && vt[k].catch) vt[k].catch(function () {});
    });
  }
  window.addEventListener('pagereveal', function (e) { quiet(e.viewTransition); });
  window.addEventListener('pageswap', function (e) { quiet(e.viewTransition); });
  window.PRAMAANIK_QUIET = quiet;
})();
