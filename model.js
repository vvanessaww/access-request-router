// Pure request model: create, validate, decide, reassign, metrics, CSV. No mutation.
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const Router = isNode ? require('./router.js') : root.Router;
  const Fields = isNode ? require('./fields.js') : root.Fields;
  const Catalog = isNode ? require('./catalog.js') : root.Catalog;

  const DECISIONS = ['Approved', 'Rejected'];
  const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

  function missingFields(input, category) {
    const base = Fields.BASE_FIELDS.filter((f) => f.required && isBlank(input[f.id]));
    const extra = Fields.fieldsFor(category).filter((f) => f.required && isBlank((input.details || {})[f.id]));
    return [...base, ...extra].map((f) => f.label);
  }

  function buildRequest(rawInput, meta) {
    const input = { ...rawInput, license_type: rawInput.license_type || Catalog.licenseTypeFor(rawInput.software) || 'Per-seat' };
    const r = Router.route(input.software, input.license_type);
    return Object.freeze({
      id: meta.id,
      source: meta.source || 'form',
      submitted_at: meta.now,
      requester_name: input.requester_name || '',
      department: input.department || '',
      role: input.role || '',
      manager: input.manager || '',
      software: input.software,
      license_type: input.license_type || 'Per-seat',
      justification: input.justification || '',
      priority: input.priority || '',
      needed_by: input.needed_by || '',
      details: Object.freeze({ ...(input.details || {}) }),
      category: r.category,
      category_label: r.categoryLabel,
      routed_to: r.department,
      routed_team: r.team,
      consult: Object.freeze([...r.consult]),
      routing_reason: r.reason,
      missing: Object.freeze(missingFields(input, r.category)),
      status: 'Pending',
      decided_by: '', decided_at: '', decision_note: '',
      reassigned_from: '',
    });
  }

  function createRequest(input, meta) {
    if (isBlank(input.software)) return { ok: false, missing: ['Software'] };
    const req = buildRequest(input, meta);
    return req.missing.length ? { ok: false, missing: req.missing } : { ok: true, request: req };
  }

  // Dataset rows predate the new form, so they load with missing-info flags instead of being blocked.
  function fromSeed(row) {
    return buildRequest(
      { ...row, software: row.software_requested, details: {} },
      { id: row.request_id, now: row.timestamp, source: 'dataset' },
    );
  }

  function decide(req, { decision, note, by, at }) {
    if (req.status !== 'Pending') return { ok: false, error: 'Request has already been decided.' };
    if (!DECISIONS.includes(decision)) return { ok: false, error: 'Decision must be Approved or Rejected.' };
    if (decision === 'Rejected' && isBlank(note)) return { ok: false, error: 'A note is required to reject.' };
    return { ok: true, request: Object.freeze({ ...req, status: decision, decided_by: by, decided_at: at, decision_note: (note || '').trim() }) };
  }

  function reassign(req, department, at) {
    if (department === req.routed_to) return req;
    return Object.freeze({
      ...req,
      routed_to: department,
      routed_team: 'Reassigned',
      reassigned_from: req.reassigned_from || req.routed_to,
      routing_reason: `${req.routing_reason} | Reassigned ${req.routed_to} → ${department} at ${at}.`,
    });
  }

  const pct = (n, d) => (d === 0 ? 0 : Math.round((n / d) * 100));

  function metrics(requests) {
    const submitted = requests.length;
    const decided = requests.filter((r) => r.status !== 'Pending').length;
    const reassigned = requests.filter((r) => r.reassigned_from).length;
    const byDept = Router.DEPARTMENTS.reduce(
      (acc, d) => ({ ...acc, [d]: requests.filter((r) => r.routed_to === d && r.status === 'Pending').length }), {});
    return { submitted, decided, completePct: pct(decided, submitted), reassigned, routedCorrectPct: pct(submitted - reassigned, submitted), byDept };
  }

  const CSV_COLUMNS = ['id', 'source', 'submitted_at', 'requester_name', 'department', 'role', 'manager', 'software',
    'license_type', 'category_label', 'routed_to', 'routed_team', 'consult', 'routing_reason', 'reassigned_from',
    'priority', 'needed_by', 'justification', 'details', 'missing', 'status', 'decided_by', 'decided_at', 'decision_note'];

  function csvCell(value) {
    let s = Array.isArray(value) ? value.join('; ')
      : value && typeof value === 'object' ? Object.entries(value).map(([k, v]) => `${k}=${v}`).join('; ')
        : String(value ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function toCsv(requests) {
    const rows = requests.map((r) => CSV_COLUMNS.map((c) => csvCell(r[c])).join(','));
    return [CSV_COLUMNS.join(','), ...rows].join('\n');
  }

  const api = { createRequest, fromSeed, decide, reassign, metrics, toCsv, missingFields };
  if (isNode) module.exports = api;
  else root.Model = api;
})(globalThis);
