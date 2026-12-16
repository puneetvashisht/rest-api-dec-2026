/**
 * Internal entities store private/persistence fields (e.g., internalMarginPct, warehouseCode)
 * that should NOT be exposed directly to API consumers.
 */
function createInitialEntities() {
  return [
    {
      id: 123,
      customerName: 'Aarav Mehta',
      status: 'CONFIRMED',
      warehouseCode: 'BLR-WH-02',
      internalMarginPct: 22,
      createdEpochMs: Date.parse('2026-12-09T09:00:00.000Z'),
      items: [
        { itemId: 'abc', name: 'Mechanical Keyboard', quantity: 2, unitPrice: 120 }
      ]
    },
    {
      id: 124,
      customerName: 'Priya Nair',
      status: 'PENDING',
      warehouseCode: 'MUM-WH-01',
      internalMarginPct: 18,
      createdEpochMs: Date.parse('2026-12-09T09:30:00.000Z'),
      items: [
        { itemId: 'xyz', name: 'USB-C Dock', quantity: 1, unitPrice: 85 }
      ]
    }
  ];
}

/**
 * Data Transformation (DTO Mapper):
 * Strips internal storage fields and computes derived fields for clean JSON output.
 */
function toOrderDto(entity) {
  const totalAmount = entity.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );
  const itemCount = entity.items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    id: entity.id,
    customerName: entity.customerName,
    status: entity.status,
    itemCount,
    totalAmount,
    currency: 'USD',
    items: entity.items.map((item) => ({
      itemId: item.itemId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.quantity * item.unitPrice
    })),
    createdAt: new Date(entity.createdEpochMs).toISOString(),
    _links: {
      self: `/api/v1/orders/${entity.id}`
    }
  };
}

class OrderService {
  constructor() {
    this.orders = createInitialEntities();
    this.nextId = 125;
  }

  listOrders({ status, limit } = {}) {
    let result = this.orders;
    if (status) {
      result = result.filter((o) => o.status.toUpperCase() === status.toUpperCase());
    }
    if (limit) {
      result = result.slice(0, Number(limit));
    }
    return result.map(toOrderDto);
  }

  getOrderById(orderId) {
    const entity = this.orders.find((o) => o.id === Number(orderId));
    return entity ? toOrderDto(entity) : null;
  }

  createOrder({ customerName, status, items }) {
    const entity = {
      id: this.nextId++,
      customerName,
      status: status || 'PENDING',
      warehouseCode: 'BLR-WH-01',
      internalMarginPct: 20,
      createdEpochMs: Date.now(),
      items
    };
    this.orders.push(entity);
    return toOrderDto(entity);
  }

  replaceOrder(orderId, { customerName, status, items }) {
    const index = this.orders.findIndex((o) => o.id === Number(orderId));
    if (index === -1) return null;

    const current = this.orders[index];
    this.orders[index] = {
      ...current,
      customerName,
      status,
      items
    };
    return toOrderDto(this.orders[index]);
  }

  patchOrder(orderId, patch) {
    const index = this.orders.findIndex((o) => o.id === Number(orderId));
    if (index === -1) return null;

    const current = this.orders[index];
    this.orders[index] = {
      ...current,
      ...(patch.customerName !== undefined ? { customerName: patch.customerName } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.items !== undefined ? { items: patch.items } : {})
    };
    return toOrderDto(this.orders[index]);
  }

  updateOrderItem(orderId, itemId, itemPayload, notify = false) {
    const order = this.orders.find((o) => o.id === Number(orderId));
    if (!order) return { found: 'order_missing' };

    const itemIndex = order.items.findIndex((i) => i.itemId === itemId);
    if (itemIndex === -1) return { found: 'item_missing' };

    order.items[itemIndex] = {
      ...order.items[itemIndex],
      ...itemPayload,
      itemId
    };

    return {
      found: 'ok',
      notified: notify,
      order: toOrderDto(order)
    };
  }

  deleteOrder(orderId) {
    const index = this.orders.findIndex((o) => o.id === Number(orderId));
    if (index === -1) return false;
    this.orders.splice(index, 1);
    return true;
  }
}

module.exports = { OrderService, toOrderDto };
