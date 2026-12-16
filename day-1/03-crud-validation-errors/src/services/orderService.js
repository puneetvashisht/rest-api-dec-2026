const { NotFoundError, ConflictError } = require('../errors/AppError');

function toOrderDto(entity) {
  const totalAmount = entity.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );
  const itemCount = entity.items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    id: entity.id,
    customerName: entity.customerName,
    customerEmail: entity.customerEmail,
    status: entity.status,
    itemCount,
    totalAmount,
    currency: 'USD',
    items: entity.items.map((i) => ({
      ...i,
      lineTotal: i.quantity * i.unitPrice
    })),
    createdAt: new Date(entity.createdEpochMs).toISOString(),
    _links: {
      self: `/api/v1/orders/${entity.id}`
    }
  };
}

class OrderService {
  constructor(orderRepository) {
    this.repo = orderRepository;
  }

  async listOrders({ status, page = 1, limit = 10 }) {
    const all = await this.repo.findAll({ status });
    const total = all.length;
    const offset = (page - 1) * limit;
    const paged = all.slice(offset, offset + limit).map(toOrderDto);

    return {
      items: paged,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    };
  }

  async getOrderById(orderId) {
    const order = await this.repo.findById(orderId);
    if (!order) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }
    return toOrderDto(order);
  }

  async createOrder(payload) {
    const created = await this.repo.create(payload);
    return toOrderDto(created);
  }

  async replaceOrder(orderId, payload) {
    const existing = await this.repo.findById(orderId);
    if (!existing) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }
    if (existing.status === 'SHIPPED' || existing.status === 'DELIVERED') {
      throw new ConflictError(`Cannot replace order ${orderId} once it is ${existing.status}`);
    }
    const updated = await this.repo.update(orderId, payload);
    return toOrderDto(updated);
  }

  async patchOrder(orderId, patch) {
    const existing = await this.repo.findById(orderId);
    if (!existing) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }
    if (existing.status === 'DELIVERED' && patch.status === 'CANCELLED') {
      throw new ConflictError(`Cannot cancel order ${orderId} after delivery`);
    }
    const updated = await this.repo.update(orderId, patch);
    return toOrderDto(updated);
  }

  async updateOrderItem(orderId, itemId, itemPayload) {
    const existing = await this.repo.findById(orderId);
    if (!existing) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }
    if (existing.status === 'SHIPPED' || existing.status === 'DELIVERED') {
      throw new ConflictError(`Cannot modify items on ${existing.status} order ${orderId}`);
    }
    const itemIdx = existing.items.findIndex((i) => i.itemId === itemId);
    if (itemIdx === -1) {
      throw new NotFoundError(`Item ${itemId} not found in order ${orderId}`);
    }
    const updatedItems = [...existing.items];
    updatedItems[itemIdx] = { ...updatedItems[itemIdx], ...itemPayload, itemId };
    const updated = await this.repo.update(orderId, { items: updatedItems });
    return toOrderDto(updated);
  }

  async deleteOrder(orderId) {
    const existing = await this.repo.findById(orderId);
    if (!existing) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }
    if (existing.status === 'SHIPPED' || existing.status === 'DELIVERED') {
      throw new ConflictError(`Cannot delete order ${orderId} because status is ${existing.status}`);
    }
    await this.repo.delete(orderId);
  }
}

module.exports = { OrderService, toOrderDto };
