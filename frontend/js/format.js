/* Rupees, dates and escaping. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.PRAMAANIK = root.PRAMAANIK || {};
    root.PRAMAANIK.fmt = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

  function rupees(n) { return (n < 0 ? '-' : '') + '₹' + whole.format(Math.abs(n)); }

  /* Lakh and crore for large sums, the full figure otherwise. */
  function short(n) {
    var a = Math.abs(n);
    var sign = n < 0 ? '-' : '';
    if (a >= 10000000) return sign + '₹' + (a / 10000000).toFixed(2) + ' Cr';
    if (a >= 100000) return sign + '₹' + (a / 100000).toFixed(2) + ' L';
    return rupees(n);
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function date(ts) { var d = new Date(ts); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function when(ts) { var d = new Date(ts); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function iso(ts) { return new Date(ts).toISOString(); }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

  return { rupees: rupees, short: short, date: date, when: when, iso: iso, esc: esc, plural: plural };
});
