// Software catalog derived from the sample dataset: software name -> license type.
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const SEED = isNode ? require('./seed.js') : root.SEED;

  const CATALOG = Object.freeze(
    SEED.map((r) => Object.freeze({ software: r.software_requested, license_type: r.license_type }))
      .sort((a, b) => a.software.localeCompare(b.software)),
  );

  const licenseTypeFor = (software) => (CATALOG.find((c) => c.software === software) || {}).license_type;

  const api = { CATALOG, licenseTypeFor };
  if (isNode) module.exports = api;
  else root.Catalog = api;
})(globalThis);
