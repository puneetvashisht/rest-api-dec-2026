/**
 * Demo 2: Traditional Node.js Error-First Callbacks & "Callback Hell".
 * Simulates looking up a CRM customer -> fetching their open cases -> creating a note.
 */
function findCustomerCallback(customerId, cb) {
  setTimeout(() => {
    if (customerId <= 0) {
      return cb(new Error('Invalid customerId'));
    }
    return cb(null, { id: customerId, name: 'Aarav Mehta', tier: 'ENTERPRISE' });
  }, 30);
}

function findCasesByCustomerCallback(customerId, cb) {
  setTimeout(() => {
    return cb(null, [{ caseId: 'CS-101', customerId, status: 'OPEN' }]);
  }, 30);
}

function enrichCaseCallback(caseItem, customer, cb) {
  setTimeout(() => {
    return cb(null, { ...caseItem, customerName: customer.name, tier: customer.tier });
  }, 30);
}

// Nested pyramid makes error handling & flow control hard to read:
findCustomerCallback(101, (err, customer) => {
  if (err) return console.error('Customer lookup failed:', err.message);

  findCasesByCustomerCallback(customer.id, (caseErr, cases) => {
    if (caseErr) return console.error('Cases lookup failed:', caseErr.message);

    enrichCaseCallback(cases[0], customer, (enrichErr, enriched) => {
      if (enrichErr) return console.error('Enrich failed:', enrichErr.message);
      console.log('Callback result:', enriched);
    });
  });
});
