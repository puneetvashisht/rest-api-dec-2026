/**
 * Demo 4: async/await — syntactic sugar over Promises that reads top-to-bottom
 * and uses standard try/catch (the pattern used in Express & Cognigy Code nodes).
 */
function findCustomer(customerId) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (customerId <= 0) return reject(new Error(`Customer ${customerId} not found`));
      return resolve({ id: customerId, name: 'Aarav Mehta', tier: 'ENTERPRISE' });
    }, 30);
  });
}

function createSupportCase(customer, subject) {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        caseId: 'CS-202',
        customerId: customer.id,
        customerName: customer.name,
        subject,
        priority: customer.tier === 'ENTERPRISE' ? 'HIGH' : 'NORMAL'
      });
    }, 30);
  });
}

async function handleSupportRequest(customerId, subject) {
  try {
    // Sequential when step 2 depends on step 1
    const customer = await findCustomer(customerId);
    const createdCase = await createSupportCase(customer, subject);
    console.log('1) Created case via async/await:', createdCase);
    return createdCase;
  } catch (err) {
    // Mirrors Express next(err) and Cognigy HTTP Request error branching!
    console.error('2) Caught async error cleanly:', err.message);
    return null;
  }
}

async function run() {
  await handleSupportRequest(101, 'Cannot reset SSO password');
  await handleSupportRequest(-1, 'Should trigger catch block');
}

if (require.main === module) {
  run();
}

module.exports = { findCustomer, createSupportCase, handleSupportRequest };
