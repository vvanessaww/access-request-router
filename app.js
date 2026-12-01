// UI wiring. All user text is rendered via textContent (no innerHTML) to avoid XSS.
(function () {
  const { Catalog, Router, Fields, Model, SEED } = globalThis;
  const STORE_KEY = 'accessRequests.v1';
  const app = document.getElementById('app');

  // ---------- state (replaced, never mutated) ----------
  let state = { view: 'requester', dept: 'Security', selectedId: null, requests: load(), flash: null };
  const setState = (patch) => { state = { ...state, ...patch }; render(); };

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (Array.isArray(saved)) return saved;
    } catch (err) {
      console.error('Could not read saved requests; reseeding.', err);
    }
    return SEED.map(Model.fromSeed);
  }

  function saveRequests(requests) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(requests));
    } catch (err) {
      console.error('Could not save requests', err);
      alert('Could not save to browser storage. Export a CSV to keep your data.');
    }
    setState({ requests });
  }

  // ---------- tiny DOM helper ----------
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
    });
    children.flat().filter((c) => c != null).forEach((c) => node.append(c instanceof Node ? c : String(c)));
    return node;
  }

  function fieldInput(f, value) {
    const common = { name: f.id, id: `f-${f.id}`, required: f.required };
    if (f.type === 'select') {
      return el('select', common, el('option', { value: '' }, '— Select —'),
        f.options.map((o) => el('option', { value: o, selected: o === value }, o)));
    }
    if (f.type === 'textarea') return el('textarea', common, value || '');
    return el('input', { ...common, type: f.type, value: value || '', min: f.type === 'number' ? 1 : null });
  }

  const fieldLabel = (f, full) =>
    el('label', { class: full || f.type === 'textarea' ? 'full' : '' }, el('span', { class: f.required ? 'req' : '' }, f.label), fieldInput(f));

  // ---------- requester view ----------
  function renderRequester() {
    const route = (sw) => Router.route(sw, Catalog.licenseTypeFor(sw));
    const dynamicBox = el('div');
    const routeBox = el('div');
    const errorBox = el('div');

    function onSoftwareChange(e) {
      dynamicBox.replaceChildren();
      routeBox.replaceChildren();
      if (!e.target.value) return;
      const r = route(e.target.value);
      routeBox.append(el('div', { class: 'route' },
        el('b', {}, `Will be routed to ${r.department} (${r.team})`), el('br'), r.reason,
        r.consult.length ? el('div', { class: 'muted' }, `Also consulted: ${r.consult.join(', ')}`) : null));
      dynamicBox.append(el('fieldset', {},
        el('legend', {}, `${r.categoryLabel}: details the approver needs`),
        el('div', { class: 'grid' }, Fields.fieldsFor(r.category).map((f) => fieldLabel(f)))));
    }

    function onSubmit(e) {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      const base = Object.fromEntries(Fields.BASE_FIELDS.map((f) => [f.id, (data[f.id] || '').trim()]));
      const category = data.software ? route(data.software).category : 'standard';
      const details = Object.fromEntries(Fields.fieldsFor(category).map((f) => [f.id, (data[f.id] || '').trim()]));
      const res = Model.createRequest({ ...base, software: data.software, details },
        { id: `REQ-${Date.now().toString(36).toUpperCase()}`, now: new Date().toISOString() });
      if (!res.ok) {
        // Show errors in place so the user's typed values are kept.
        errorBox.replaceChildren(el('p', { class: 'errors', role: 'alert' }, `Please complete: ${res.missing.join(', ')}`));
        errorBox.scrollIntoView({ block: 'center' });
        return;
      }
      saveRequests([res.request, ...state.requests]);
      setState({ flash: { type: 'success', text: `Submitted ${res.request.id} → routed to ${res.request.routed_to}.` } });
    }

    const softwareSelect = el('select', { name: 'software', id: 'f-software', required: true, onchange: onSoftwareChange },
      el('option', { value: '' }, '— Select software —'),
      Catalog.CATALOG.map((c) => el('option', { value: c.software }, `${c.software} (${c.license_type})`)));

    return el('div', { class: 'card' },
      el('h2', {}, 'Request software access'),
      el('p', { class: 'muted' }, 'Mock requester view. The form adapts to the software you pick.'),
      state.flash ? el('p', { class: state.flash.type, role: 'status' }, state.flash.text) : null,
      el('form', { onsubmit: onSubmit, novalidate: true },
        el('div', { class: 'grid' },
          el('label', { class: 'full' }, el('span', { class: 'req' }, 'Software'), softwareSelect),
          Fields.BASE_FIELDS.map((f) => fieldLabel(f))),
        routeBox, dynamicBox, errorBox,
        el('p', {}, el('button', { class: 'primary', type: 'submit' }, 'Submit request'))));
  }

  // ---------- approver view ----------
  const daysUntil = (date) => (date ? Math.ceil((new Date(date) - new Date()) / 86400000) : null);

  function queueItem(r) {
    return el('div', { class: 'queue-item', 'aria-selected': r.id === state.selectedId, tabindex: 0,
      onclick: () => setState({ selectedId: r.id }), onkeydown: (e) => e.key === 'Enter' && setState({ selectedId: r.id }) },
      el('b', {}, r.software),
      el('small', {}, `${r.id} · ${r.requester_name} · ${r.department}`),
      el('div', {}, el('span', { class: `pill ${r.priority}` }, r.priority || 'No priority'),
        el('span', { class: `pill ${r.status}` }, r.status),
        r.missing.length ? el('span', { class: 'pill missing' }, `${r.missing.length} missing`) : null));
  }

  function detailRows(r) {
    const fields = Fields.fieldsFor(r.category);
    const due = daysUntil(r.needed_by);
    const rows = [
      ['Requester', `${r.requester_name} – ${r.role}, ${r.department}`],
      ['Manager', r.manager],
      ['License type', r.license_type],
      ['Needed by', r.needed_by ? `${r.needed_by} (${due >= 0 ? `${due} days left` : `${-due} days overdue`})` : ''],
      ['Priority (requester-set)', r.priority],
      ...fields.map((f) => [f.label, r.details[f.id]]),
    ];
    return el('dl', { class: 'kv' }, rows.flatMap(([k, v]) => [
      el('dt', {}, k), el('dd', { class: v ? '' : 'missing' }, v || 'Missing – ask requester'),
    ]));
  }

  function decisionPanel(r) {
    if (r.status !== 'Pending') {
      return el('div', { class: 'actions' }, el('p', {},
        el('span', { class: `pill ${r.status}` }, r.status), ` by ${r.decided_by} at ${r.decided_at}`,
        r.decision_note ? el('div', { class: 'muted' }, `Note: ${r.decision_note}`) : null));
    }
    const note = el('textarea', { placeholder: 'Decision note (required to reject)', 'aria-label': 'Decision note' });
    const act = (decision) => {
      const res = Model.decide(r, { decision, note: note.value, by: state.dept, at: new Date().toISOString() });
      if (!res.ok) return alert(res.error);
      saveRequests(state.requests.map((x) => (x.id === r.id ? res.request : x)));
    };
    const reassignSel = el('select', { 'aria-label': 'Reassign to department' },
      el('option', { value: '' }, 'Misrouted? Reassign to…'),
      Router.DEPARTMENTS.filter((d) => d !== r.routed_to).map((d) => el('option', { value: d }, d)));
    reassignSel.addEventListener('change', () => {
      if (!reassignSel.value) return;
      saveRequests(state.requests.map((x) => (x.id === r.id ? Model.reassign(r, reassignSel.value, new Date().toISOString()) : x)));
      setState({ selectedId: null });
    });
    return el('div', { class: 'actions' }, note,
      el('button', { class: 'approve', onclick: () => act('Approved') }, 'Approve'),
      el('button', { class: 'reject', onclick: () => act('Rejected') }, 'Reject'),
      reassignSel);
  }

  function renderDetail(r) {
    if (!r) return el('div', { class: 'card muted' }, 'Select a request from the queue.');
    return el('div', { class: 'card detail' },
      el('h2', {}, `${r.software}`),
      el('div', { class: 'muted' }, `${r.id} · ${r.category_label} · submitted ${r.submitted_at}${r.source === 'dataset' ? ' · from sample dataset' : ''}`),
      el('div', { class: 'route' }, el('b', {}, `Why it's here: ${r.routed_to} (${r.routed_team})`), el('br'), r.routing_reason,
        r.consult.length ? el('div', {}, el('b', {}, 'Also consult: '), r.consult.join(', ')) : null),
      r.missing.length ? el('p', { class: 'errors' }, `Missing info: ${r.missing.join(', ')}`) : null,
      el('h3', {}, 'Justification'), el('p', {}, r.justification),
      el('h3', {}, 'Key details'), detailRows(r),
      decisionPanel(r));
  }

  function renderApprover() {
    const queue = state.requests
      .filter((r) => r.routed_to === state.dept)
      .sort((a, b) => (a.status === 'Pending' ? 0 : 1) - (b.status === 'Pending' ? 0 : 1));
    const selected = queue.find((r) => r.id === state.selectedId);
    const deptSel = el('select', { 'aria-label': 'Approver department', onchange: (e) => setState({ dept: e.target.value, selectedId: null }) },
      Router.DEPARTMENTS.map((d) => el('option', { value: d, selected: d === state.dept }, `${d} queue`)));
    return el('div', {},
      el('p', {}, el('b', {}, 'Mock approver view – signed in as: '), deptSel, ' ',
        el('button', { onclick: exportCsv }, 'Export CSV'), ' ',
        el('button', { onclick: resetDemo }, 'Reset demo data')),
      el('div', { class: 'approver' },
        el('div', { class: 'card queue' }, queue.length ? queue.map(queueItem) : el('p', { class: 'muted', style: 'padding:12px' }, 'Queue is empty.')),
        renderDetail(selected)));
  }

  // ---------- CSV + reset ----------
  function exportCsv() {
    const blob = new Blob([Model.toCsv(state.requests)], { type: 'text/csv' });
    const a = el('a', { href: URL.createObjectURL(blob), download: 'requests.csv' });
    document.body.append(a);
    a.click();
    a.remove();
  }

  function resetDemo() {
    if (!confirm('Reset to the 20 sample requests? New submissions and decisions will be lost.')) return;
    saveRequests(SEED.map(Model.fromSeed));
    setState({ selectedId: null });
  }

  // ---------- shell ----------
  function renderMetrics() {
    const m = Model.metrics(state.requests);
    document.getElementById('metrics').replaceChildren(
      el('span', {}, 'Complete: ', el('b', {}, `${m.completePct}%`), ` (${m.decided}/${m.submitted})`),
      el('span', {}, 'Routed correctly: ', el('b', {}, `${m.routedCorrectPct}%`), ` (${m.reassigned} reassigned)`),
      el('span', {}, 'Pending: ', Router.DEPARTMENTS.map((d) => `${d} ${m.byDept[d]}`).join(' · ')));
  }

  function render() {
    document.getElementById('tab-requester').setAttribute('aria-pressed', state.view === 'requester');
    document.getElementById('tab-approver').setAttribute('aria-pressed', state.view === 'approver');
    app.replaceChildren(state.view === 'requester' ? renderRequester() : renderApprover());
    renderMetrics();
  }

  document.getElementById('tab-requester').addEventListener('click', () => setState({ view: 'requester', flash: null }));
  document.getElementById('tab-approver').addEventListener('click', () => setState({ view: 'approver' }));
  render();
})();
