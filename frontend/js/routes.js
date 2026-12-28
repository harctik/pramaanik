/* Which pages exist, who may open them, and where a ?redirect= may point. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.PRAMAANIK = root.PRAMAANIK || {};
    root.PRAMAANIK.routes = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROLES = {
    admin: { label: 'Admin', who: 'Treasury officer', home: '/admin', enter: 'Enter as Admin' },
    auditor: { label: 'Auditor', who: 'Audit officer', home: '/auditor', enter: 'Enter as Auditor' },
    citizen: { label: 'Citizen', who: 'Member of the public', home: '/citizen', enter: 'Enter as Citizen' }
  };

  var PUBLIC = ['/citizen/trace', '/citizen/schemes', '/citizen/verify'];

  var PAGES = [
    '/admin', '/admin/disbursements', '/admin/flags', '/admin/schemes', '/admin/anchors', '/admin/grievances',
    '/auditor', '/auditor/flags', '/auditor/frozen', '/auditor/proofs',
    '/citizen', '/citizen/trace', '/citizen/schemes', '/citizen/verify', '/citizen/grievances'
  ];

  /*
   * Accepts only a path to a page of this site. Anything that could leave the
   * site (another origin, protocol-relative, backslashes, control characters)
   * or that is not a known page gives null.
   */
  function parseRedirect(value) {
    if (typeof value !== 'string' || value.charAt(0) !== '/' || value.charAt(1) === '/') return null;
    if (/[\\\u0000-\u001f]/.test(value)) return null;
    var cut = value.search(/[?#]/);
    var path = cut === -1 ? value : value.slice(0, cut);
    var rest = cut === -1 ? '' : value.slice(cut);
    path = path.replace(/\.html$/, '').replace(/\/index$/, '');
    if (path.length > 1) path = path.replace(/\/$/, '');
    if (PAGES.indexOf(path) === -1) return null;
    return { path: path, url: path + rest, role: path.split('/')[1], isPublic: PUBLIC.indexOf(path) !== -1 };
  }

  return { ROLES: ROLES, PAGES: PAGES, PUBLIC: PUBLIC, parseRedirect: parseRedirect };
});
