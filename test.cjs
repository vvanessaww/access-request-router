// Run: node --test test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const SEED = require('./seed.js');
const { route, categorize } = require('./router.js');
const { fieldsFor } = require('./fields.js');
const M = require('./model.js');

const EXPECTED_DEPT = {
  'AR-006': 'Security', 'AR-020': 'Security', // prod / admin
  'AR-016': 'Finance', // financial-system admin
  'AR-017': 'Finance', // usage-based
  'AR-015': 'Finance', // org-wide
};

const AWS_REQUEST = {
  requester_name: 'Alex Rivera', department: 'Engineering', role: 'DevOps Engineer',
  manager: 'James Whitfield', software: 'AWS Admin Console - Production',
  justification: 'Debug P1 incident', priority: 'Urgent', needed_by: '2025-01-07',
  details: { environment: 'Production', access_level: 'Read-write', duration: '7 days', preapproval: 'Yes' },
};

test('routes all 20 dataset rows to the expected department with a reason', () => {
  for (const r of SEED) {
    const res = route(r.software_requested, r.license_type);
    assert.equal(res.department, EXPECTED_DEPT[r.request_id] || 'IT', r.request_id);
    assert.ok(res.reason.length > 20, `${r.request_id} has a reason`);
  }
});

test('routing is deterministic and lists consulted parties', () => {
  assert.deepEqual(route('Stripe Dashboard Admin', 'Role-based'), route('Stripe Dashboard Admin', 'Role-based'));
  assert.deepEqual(route('Stripe Dashboard Admin', 'Role-based').consult, ['Security']);
  assert.deepEqual(route('Snyk Business', 'Org-wide').consult, ['Engineering leadership']);
  assert.deepEqual(route('Figma Professional', 'Per-seat').consult, []);
});

test('AC1: AWS prod requires environment, duration and pre-approval', () => {
  assert.equal(categorize('AWS Admin Console - Production', 'Role-based'), 'prod-admin');
  const required = fieldsFor('prod-admin').filter((f) => f.required).map((f) => f.id);
  for (const id of ['environment', 'duration', 'preapproval']) assert.ok(required.includes(id), id);
});

test('AC1: submission is blocked when key fields are missing', () => {
  const input = { ...AWS_REQUEST, details: { environment: 'Production' } };
  const res = M.createRequest(input, { id: 'REQ-1', now: '2025-01-06T11:02:00Z' });
  assert.equal(res.ok, false);
  assert.ok(res.missing.includes('Access duration'));
  assert.ok(res.missing.includes('Pre-approval obtained?'));
});

test('AC2: complete AWS request routes to Security and the decision is logged', () => {
  const created = M.createRequest(AWS_REQUEST, { id: 'REQ-1', now: '2025-01-06T11:02:00Z' });
  assert.equal(created.ok, true);
  const req = created.request;
  assert.equal(req.routed_to, 'Security');
  assert.equal(req.status, 'Pending');

  const decided = M.decide(req, { decision: 'Approved', note: '', by: 'Security', at: '2025-01-06T12:00:00Z' });
  assert.equal(decided.ok, true);
  assert.equal(decided.request.status, 'Approved');
  assert.equal(decided.request.decided_by, 'Security');
  assert.equal(decided.request.decided_at, '2025-01-06T12:00:00Z');
  assert.equal(req.status, 'Pending', 'original is not mutated');

  const csv = M.toCsv([decided.request]);
  assert.match(csv.split('\n')[0], /status,decided_by,decided_at,decision_note/);
  assert.match(csv, /Approved,Security,2025-01-06T12:00:00Z/);
});

test('rejection requires a note; decided requests cannot be re-decided', () => {
  const req = M.createRequest(AWS_REQUEST, { id: 'REQ-1', now: 'x' }).request;
  assert.equal(M.decide(req, { decision: 'Rejected', note: ' ', by: 'Security', at: 'y' }).ok, false);
  const done = M.decide(req, { decision: 'Rejected', note: 'Use break-glass role', by: 'Security', at: 'y' }).request;
  assert.equal(M.decide(done, { decision: 'Approved', note: '', by: 'Security', at: 'z' }).ok, false);
});

test('seed rows load with missing-info flags instead of being blocked', () => {
  const r = M.fromSeed(SEED.find((s) => s.request_id === 'AR-006'));
  assert.equal(r.routed_to, 'Security');
  assert.ok(r.missing.includes('Needed by'));
  assert.ok(r.missing.includes('Access duration'));
});

test('reassign moves the request and counts toward routing accuracy', () => {
  const reqs = SEED.map(M.fromSeed);
  const moved = M.reassign(reqs[0], 'Security', 't');
  assert.equal(moved.routed_to, 'Security');
  assert.equal(moved.reassigned_from, 'IT');
  assert.equal(reqs[0].routed_to, 'IT', 'original is not mutated');
  const m = M.metrics([moved, ...reqs.slice(1)]);
  assert.equal(m.submitted, 20);
  assert.equal(m.routedCorrectPct, 95);
  assert.equal(m.completePct, 0);
});

test('CSV escapes quotes/commas and neutralises formula injection', () => {
  const r = { ...M.fromSeed(SEED[0]), justification: '=HYPERLINK("x"), hi' };
  const line = M.toCsv([r]).split('\n')[1];
  assert.match(line, /"'=HYPERLINK\(""x""\), hi"/);
});
