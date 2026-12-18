/**
 * Demonstrates n8n's core execution data model:
 * Every node receives and returns an array of items shaped as [{ json: { ... } }].
 */
function runSimulatedPipeline() {
  // Node 1: Seed Order Items (Code node output)
  const items = [
    { json: { orderId: 123, customerName: 'Aarav Mehta', totalAmount: 240 } },
    { json: { orderId: 124, customerName: 'Priya Nair', totalAmount: 85 } }
  ];

  // Node 2: IF Node ($json.totalAmount >= 200) splits items into True / False branches
  const trueBranch = [];
  const falseBranch = [];
  for (const item of items) {
    if (item.json.totalAmount >= 200) {
      trueBranch.push(item);
    } else {
      falseBranch.push(item);
    }
  }

  // Node 3: Set Nodes enrich each branch using n8n expressions
  const vipOutput = trueBranch.map((item) => ({
    json: {
      ...item.json,
      handlingTier: 'VIP_PRIORITY',
      summary: `Order #${item.json.orderId} ($${item.json.totalAmount}) routed to VIP queue`
    }
  }));

  const standardOutput = falseBranch.map((item) => ({
    json: {
      ...item.json,
      handlingTier: 'STANDARD',
      summary: `Order #${item.json.orderId} ($${item.json.totalAmount}) routed to Standard queue`
    }
  }));

  return { vipOutput, standardOutput };
}

if (require.main === module) {
  const result = runSimulatedPipeline();
  console.log('Simulated n8n IF + Set execution:');
  console.log(JSON.stringify(result, null, 2));
}

module.exports = { runSimulatedPipeline };
