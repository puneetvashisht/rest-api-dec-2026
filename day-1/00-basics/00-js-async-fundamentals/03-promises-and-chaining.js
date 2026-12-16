/**
 * Demo 3: Promises flatten callback nesting and centralize error handling with .catch().
 */
function findCustomer(customerId) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (customerId <= 0) {
        return reject(new Error('Invalid customerId'));
      }
      return resolve({ id: customerId, name: 'Aarav Mehta', tier: 'ENTERPRISE' });
    }, 30);
  });
}

function findCasesByCustomer(customerId) {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve([{ caseId: 'CS-101', customerId, status: 'OPEN' }]);
    }, 30);
  });
}

// Sequential chaining with single .catch()
findCustomer(101)
  .then((customer) =>
    findCasesByCustomer(customer.id).then((cases) => ({ customer, cases }))
  )
  .then(({ customer, cases }) => {
    console.log('Promise chain result:', { customer: customer.name, openCases: cases.length });
  })
  .catch((err) => {
    console.error('Handled in one .catch():', err.message);
  });

// Parallel execution with Promise.all (e.g., fetching customer + SLA policy together)
Promise.all([findCustomer(101), findCasesByCustomer(101)])
  .then(([customer, cases]) => {
    console.log('Promise.all parallel result:', customer.name, '->', cases[0].caseId);
  })
  .catch((err) => console.error(err.message));
