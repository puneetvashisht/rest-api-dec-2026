/**
 * Mirrors the exact Cognigy flow sequence from the training plan:
 * 1. HTTP Request node -> Look up customer by email
 * 2. Code node -> Prepare case payload (set priority from customer tier)
 * 3. HTTP Request node -> Create support case
 * 4. Error handling -> Branch cleanly on 404 / 400 / timeout
 */
async function lookupCustomerAndCreateCase({
  baseUrl,
  email,
  subject,
  description,
  timeoutMs = 2000
}) {
  // Step 1: Lookup customer
  const lookupRes = await fetch(`${baseUrl}/customers?email=${encodeURIComponent(email)}`, {
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!lookupRes.ok) {
    throw new Error(`Customer lookup failed with HTTP ${lookupRes.status}`);
  }
  const { data: matches } = await lookupRes.json();
  if (!matches || matches.length === 0) {
    return { ok: false, reason: 'CUSTOMER_NOT_FOUND', fallbackMessage: 'No CRM profile found for that email.' };
  }

  // Step 2: Prepare payload (Cognigy Code node equivalent)
  const customer = matches[0];
  const payload = {
    customerId: customer.id,
    subject,
    description,
    priority: customer.tier === 'ENTERPRISE' ? 'HIGH' : 'MEDIUM'
  };

  // Step 3: Create support case
  const createRes = await fetch(`${baseUrl}/cases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!createRes.ok) {
    const errJson = await createRes.json().catch(() => ({}));
    return {
      ok: false,
      status: createRes.status,
      reason: errJson.error?.code || 'CASE_CREATE_FAILED',
      fallbackMessage: 'Unable to open a CRM case right now; transferring to an agent.'
    };
  }

  const created = await createRes.json();
  return { ok: true, customer, createdCase: created.data };
}

module.exports = { lookupCustomerAndCreateCase };
