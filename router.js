// Deterministic router: (software, license type) -> department + human-readable reason.
// Rules are evaluated top to bottom; first match wins. Departments are a working
// hypothesis agreed with the PM (no policy data available yet).
(function (root) {
  const FINANCIAL_SYSTEMS = ['Stripe'];

  const RULES = [
    {
      category: 'fin-admin',
      label: 'Financial-system admin',
      matches: (sw, lt) => lt === 'Role-based' && FINANCIAL_SYSTEMS.some((s) => sw.includes(s)),
      department: 'Finance', team: 'Controller', consult: ['Security'],
      why: (sw) => `"${sw}" is role-based admin access to a financial system → Finance Controller owns the decision; Security is consulted.`,
    },
    {
      category: 'prod-admin',
      label: 'Prod / admin access',
      matches: (sw, lt) => lt === 'Role-based',
      department: 'Security', team: 'Access review', consult: ['System owner'],
      why: (sw) => `"${sw}" is role-based (privileged / production) access → Security reviews; system owner is consulted.`,
    },
    {
      category: 'usage',
      label: 'Usage-based spend',
      matches: (sw, lt) => lt === 'Usage-based',
      department: 'Finance', team: 'Budget owner', consult: [],
      why: (sw) => `"${sw}" is usage-based (open-ended spend) → Finance budget owner decides.`,
    },
    {
      category: 'org-wide',
      label: 'Org-wide rollout',
      matches: (sw, lt) => lt === 'Org-wide',
      department: 'Finance', team: 'Procurement', consult: ['Engineering leadership'],
      why: (sw) => `"${sw}" is an org-wide license → Finance / Procurement decides; Engineering leadership is consulted.`,
    },
    {
      category: 'standard',
      label: 'Standard seat / add-on',
      matches: () => true,
      department: 'IT', team: 'Standard queue', consult: [],
      why: (sw, lt) => `"${sw}" is a ${lt.toLowerCase()} license with no elevated access → IT standard queue.`,
    },
  ];

  const findRule = (software, licenseType) =>
    RULES.find((r) => r.matches(String(software || ''), String(licenseType || '')));

  function categorize(software, licenseType) {
    return findRule(software, licenseType).category;
  }

  function route(software, licenseType) {
    const rule = findRule(software, licenseType);
    const ruleNo = RULES.indexOf(rule) + 1;
    return {
      category: rule.category,
      categoryLabel: rule.label,
      department: rule.department,
      team: rule.team,
      consult: [...rule.consult],
      reason: `Rule ${ruleNo} – ${rule.why(software, licenseType || 'Per-seat')}`,
    };
  }

  const DEPARTMENTS = ['IT', 'Security', 'Finance'];
  const api = { route, categorize, DEPARTMENTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Router = api;
})(globalThis);
