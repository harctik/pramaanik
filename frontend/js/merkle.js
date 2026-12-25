/*
 * SHA-256 Merkle tree over the sample records. The roots are worked out in the
 * browser; nothing is written to or read from a chain.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('crypto').webcrypto);
  else {
    root.PRAMAANIK = root.PRAMAANIK || {};
    root.PRAMAANIK.merkle = factory(root.crypto);
  }
})(typeof self !== 'undefined' ? self : this, function (crypto) {
  'use strict';

  /* The fields a sealed record covers. Holds and signatures are later events and are not part of it. */
  function record(p) {
    return [p.id, p.schemeId, p.amount, p.payee, p.purpose, new Date(p.at).toISOString()].join('|');
  }

  function hash(text) {
    var bytes = new TextEncoder().encode(text);
    return crypto.subtle.digest('SHA-256', bytes).then(function (buffer) {
      return Array.prototype.map.call(new Uint8Array(buffer), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
    });
  }

  /* levels[0] are the leaves, the last level holds the root. An odd node is paired with itself. */
  function tree(records) {
    function up(levels) {
      var last = levels[levels.length - 1];
      if (last.length === 1) return Promise.resolve(levels);
      var next = [];
      for (var i = 0; i < last.length; i += 2) next.push(hash(last[i] + last[i + 1 < last.length ? i + 1 : i]));
      return Promise.all(next).then(function (row) { levels.push(row); return up(levels); });
    }
    return Promise.all(records.map(hash)).then(function (leaves) { return up([leaves]); });
  }

  /* The sibling hashes needed to get from one leaf to the root. */
  function path(levels, index) {
    var steps = [];
    for (var depth = 0; depth < levels.length - 1; depth++) {
      var row = levels[depth];
      var pair = index % 2 ? index - 1 : Math.min(index + 1, row.length - 1);
      steps.push({ hash: row[pair], side: index % 2 ? 'left' : 'right' });
      index = Math.floor(index / 2);
    }
    return steps;
  }

  function climb(leaf, steps) {
    return steps.reduce(function (chain, step) {
      return chain.then(function (current) {
        return hash(step.side === 'left' ? step.hash + current : current + step.hash);
      });
    }, Promise.resolve(leaf));
  }

  return { record: record, hash: hash, tree: tree, path: path, climb: climb };
});
