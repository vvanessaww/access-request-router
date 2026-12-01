// Form field definitions: base fields for everyone, extra fields per request category.
(function (root) {
  const BASE_FIELDS = [
    { id: 'requester_name', label: 'Your name', type: 'text', required: true },
    { id: 'department', label: 'Your department', type: 'text', required: true },
    { id: 'role', label: 'Your role', type: 'text', required: true },
    { id: 'manager', label: 'Your manager', type: 'text', required: true },
    { id: 'justification', label: 'Business justification', type: 'textarea', required: true },
    { id: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Medium', 'High', 'Urgent'], required: true },
    { id: 'needed_by', label: 'Needed by', type: 'date', required: true },
  ];

  const PROD_ADMIN = [
    { id: 'environment', label: 'Environment', type: 'select', options: ['Production', 'Staging', 'Development'], required: true },
    { id: 'access_level', label: 'Access level', type: 'select', options: ['Read-only', 'Read-write', 'Admin'], required: true },
    { id: 'duration', label: 'Access duration', type: 'select', options: ['24 hours', '7 days', '30 days', '90 days', 'Permanent'], required: true },
    { id: 'ticket_id', label: 'Incident / ticket ID', type: 'text', required: false },
    { id: 'preapproval', label: 'Pre-approval obtained?', type: 'select', options: ['Yes', 'No'], required: true },
    { id: 'preapproval_by', label: 'Pre-approved by (name, role)', type: 'text', required: false },
  ];

  const CATEGORY_FIELDS = {
    'prod-admin': PROD_ADMIN,
    'fin-admin': [
      ...PROD_ADMIN,
      { id: 'initiates_payments', label: 'Do you also initiate or approve payments in this system?', type: 'select', options: ['Yes', 'No'], required: true },
    ],
    usage: [
      { id: 'current_allocation', label: 'Current allocation', type: 'text', required: true },
      { id: 'requested_amount', label: 'Additional amount requested', type: 'text', required: true },
      { id: 'cost_center', label: 'Cost center', type: 'text', required: true },
      { id: 'budget_owner', label: 'Budget owner', type: 'text', required: true },
    ],
    'org-wide': [
      { id: 'users_affected', label: 'Teams / users affected', type: 'text', required: true },
      { id: 'cost_estimate', label: 'Estimated annual cost', type: 'text', required: true },
      { id: 'budget_owner', label: 'Budget owner', type: 'text', required: true },
      { id: 'rollout_date', label: 'Target rollout date', type: 'date', required: false },
    ],
    standard: [
      { id: 'seats', label: 'Number of seats', type: 'number', required: true },
      { id: 'request_kind', label: 'Request type', type: 'select', options: ['New license', 'Renewal', 'Upgrade / tier change'], required: true },
    ],
  };

  function fieldsFor(category) {
    return CATEGORY_FIELDS[category] || CATEGORY_FIELDS.standard;
  }

  const api = { BASE_FIELDS, fieldsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fields = api;
})(globalThis);
