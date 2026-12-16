/**
 * Controllers handle HTTP request extraction (params, query, body, headers)
 * and HTTP response formatting, delegating business logic to OrderService.
 */
function createOrderController(orderService) {
  return {
    list(req, res) {
      const { status, limit } = req.query;
      const orders = orderService.listOrders({ status, limit });

      // Content negotiation example using Express req.accepts()
      if (!req.accepts('json') && req.accepts('text/plain')) {
        const text = orders.map((o) => `#${o.id} ${o.customerName} (${o.status})`).join('\n');
        return res.type('text/plain').send(text);
      }

      return res.status(200).json({ count: orders.length, orders });
    },

    getById(req, res) {
      const order = orderService.getOrderById(req.params.orderId);
      if (!order) {
        return res.status(404).json({ error: `Order ${req.params.orderId} not found` });
      }
      return res.status(200).json({ order });
    },

    create(req, res) {
      const { customerName, status, items } = req.body;
      if (!customerName || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
          error: 'customerName and non-empty items array are required'
        });
      }

      const created = orderService.createOrder({ customerName, status, items });
      return res
        .status(201)
        .location(`${req.baseUrl}/${created.id}`)
        .json({ order: created });
    },

    replace(req, res) {
      const { customerName, status, items } = req.body;
      if (!customerName || !status || !Array.isArray(items)) {
        return res.status(400).json({
          error: 'PUT requires full resource fields: customerName, status, items'
        });
      }

      const updated = orderService.replaceOrder(req.params.orderId, {
        customerName,
        status,
        items
      });
      if (!updated) {
        return res.status(404).json({ error: `Order ${req.params.orderId} not found` });
      }
      return res.sendStatus(204);
    },

    patch(req, res) {
      const updated = orderService.patchOrder(req.params.orderId, req.body);
      if (!updated) {
        return res.status(404).json({ error: `Order ${req.params.orderId} not found` });
      }
      return res.status(200).json({ order: updated });
    },

    updateItem(req, res) {
      // Slide 11 example: combining req.params, req.query, and req.body
      const { orderId, itemId } = req.params;
      const notify = req.query.notify === 'true';
      const itemPayload = req.body;

      const result = orderService.updateOrderItem(orderId, itemId, itemPayload, notify);
      if (result.found !== 'ok') {
        return res.status(404).json({ error: `Target order/item not found (${result.found})` });
      }
      if (notify) {
        res.set('X-Notification-Sent', 'true');
      }
      return res.sendStatus(204);
    },

    remove(req, res) {
      const deleted = orderService.deleteOrder(req.params.orderId);
      if (!deleted) {
        return res.status(404).json({ error: `Order ${req.params.orderId} not found` });
      }
      return res.sendStatus(204);
    }
  };
}

module.exports = { createOrderController };
