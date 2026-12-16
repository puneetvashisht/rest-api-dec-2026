const { NotFoundError, ConflictError } = require('../errors/AppError');

function seedOrders() {
  return [
    {
      id: 123,
      customerName: 'Aarav Mehta',
      status: 'PENDING',
      payment: null,
      items: [
        { itemId: 'abc', name: 'Mechanical Keyboard', quantity: 2, unitPrice: 120 }
      ]
    },
    {
      id: 124,
      customerName: 'Priya Nair',
      status: 'PENDING',
      payment: null,
      items: [
        { itemId: 'xyz', name: 'USB-C Dock', quantity: 1, unitPrice: 85 }
      ]
    }
  ];
}

function toOrderDto(entity, fxEnrichment = null) {
  const totalUsd = entity.items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);

  const dto = {
    id: entity.id,
    customerName: entity.customerName,
    status: entity.status,
    totalAmount: totalUsd,
    currency: 'USD',
    items: entity.items,
    payment: entity.payment
  };

  if (fxEnrichment) {
    dto.displayPricing = fxEnrichment;
  }
  return dto;
}

class OrderIntegrationService {
  constructor({ fxClient, paymentClient, silent = false }) {
    this.orders = seedOrders();
    this.nextId = 125;
    this.fxClient = fxClient;
    this.paymentClient = paymentClient;
    this.silent = silent;
  }

  async createOrder({ customerName, items }) {
    const order = {
      id: this.nextId++,
      customerName,
      status: 'PENDING',
      payment: null,
      items
    };
    this.orders.push(order);
    return toOrderDto(order);
  }

  /**
   * Practical Enterprise Pattern: Non-critical enrichment with graceful fallback.
   * If FX API is slow or unavailable, return order in USD with fxFallback: true.
   */
  async getOrderWithCurrency(orderId, { currency, simulateDelayMs, simulateError } = {}) {
    const order = this.orders.find((o) => o.id === Number(orderId));
    if (!order) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }

    const targetCurrency = currency ? currency.toUpperCase() : 'USD';
    if (targetCurrency === 'USD') {
      return toOrderDto(order);
    }

    const baseDto = toOrderDto(order);
    try {
      const quote = await this.fxClient.getExchangeRate({
        base: 'USD',
        target: targetCurrency,
        simulateDelayMs,
        simulateError
      });

      return toOrderDto(order, {
        currency: quote.target,
        convertedTotal: Number((baseDto.totalAmount * quote.rate).toFixed(2)),
        exchangeRate: quote.rate,
        provider: quote.provider,
        fxFallback: false
      });
    } catch (err) {
      if (!this.silent) {
        console.warn(`[FX FALLBACK] Falling back to USD for order ${orderId}: ${err.message}`);
      }
      return toOrderDto(order, {
        currency: 'USD',
        convertedTotal: baseDto.totalAmount,
        exchangeRate: 1,
        fxFallback: true,
        fallbackReason: err.message
      });
    }
  }

  /**
   * Practical Enterprise Pattern: Critical synchronous integration (fail-fast + retries + idempotency).
   */
  async checkoutOrder(orderId, { paymentMethodToken, idempotencyKey, requestId, simulateMode }) {
    const order = this.orders.find((o) => o.id === Number(orderId));
    if (!order) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }
    if (order.status === 'PAID') {
      throw new ConflictError(`Order ${orderId} is already paid`);
    }

    const totalUsd = order.items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);

    const paymentResult = await this.paymentClient.chargeOrder({
      orderId: order.id,
      amountUsd: totalUsd,
      paymentMethodToken,
      idempotencyKey: idempotencyKey || `order-${order.id}-checkout`,
      requestId,
      simulateMode
    });

    order.status = 'PAID';
    order.payment = paymentResult;
    return toOrderDto(order);
  }
}

module.exports = { OrderIntegrationService };
