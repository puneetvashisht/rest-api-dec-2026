const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function seedOrders() {
  return [
    {
      id: 123,
      customerName: 'Aarav Mehta',
      customerEmail: 'aarav@example.com',
      status: 'CONFIRMED',
      warehouseCode: 'BLR-WH-02',
      createdEpochMs: Date.parse('2026-12-09T09:00:00.000Z'),
      items: [
        { itemId: 'abc', name: 'Mechanical Keyboard', quantity: 2, unitPrice: 120 }
      ]
    },
    {
      id: 124,
      customerName: 'Priya Nair',
      customerEmail: 'priya@example.com',
      status: 'PENDING',
      warehouseCode: 'MUM-WH-01',
      createdEpochMs: Date.parse('2026-12-09T09:30:00.000Z'),
      items: [
        { itemId: 'xyz', name: 'USB-C Dock', quantity: 1, unitPrice: 85 }
      ]
    },
    {
      id: 125,
      customerName: 'Siddharth Verma',
      customerEmail: 'sid@example.com',
      status: 'SHIPPED',
      warehouseCode: 'DEL-WH-04',
      createdEpochMs: Date.parse('2026-12-09T08:15:00.000Z'),
      items: [
        { itemId: 'cam1', name: '4K Webcam', quantity: 1, unitPrice: 150 }
      ]
    }
  ];
}

/**
 * Async in-memory repository simulating database I/O latency.
 */
class OrderRepository {
  constructor({ ioDelayMs = 5 } = {}) {
    this.orders = seedOrders();
    this.nextId = 126;
    this.ioDelayMs = ioDelayMs;
  }

  async findAll({ status } = {}) {
    await delay(this.ioDelayMs);
    if (!status) return [...this.orders];
    return this.orders.filter((o) => o.status === status);
  }

  async findById(orderId) {
    await delay(this.ioDelayMs);
    return this.orders.find((o) => o.id === orderId) || null;
  }

  async create(data) {
    await delay(this.ioDelayMs);
    const entity = {
      id: this.nextId++,
      customerName: data.customerName,
      customerEmail: data.customerEmail || null,
      status: 'PENDING',
      warehouseCode: 'BLR-WH-01',
      createdEpochMs: Date.now(),
      items: data.items
    };
    this.orders.push(entity);
    return entity;
  }

  async update(orderId, updatedFields) {
    await delay(this.ioDelayMs);
    const idx = this.orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return null;
    this.orders[idx] = { ...this.orders[idx], ...updatedFields };
    return this.orders[idx];
  }

  async delete(orderId) {
    await delay(this.ioDelayMs);
    const idx = this.orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return false;
    this.orders.splice(idx, 1);
    return true;
  }
}

module.exports = { OrderRepository };
