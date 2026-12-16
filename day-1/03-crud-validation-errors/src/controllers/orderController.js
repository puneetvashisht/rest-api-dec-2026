const { asyncHandler } = require('../middlewares/asyncHandler');

function createOrderController(orderService) {
  return {
    list: asyncHandler(async (req, res) => {
      const { items, meta } = await orderService.listOrders(req.query);
      res.status(200).json({ status: 'success', data: items, meta });
    }),

    getById: asyncHandler(async (req, res) => {
      const order = await orderService.getOrderById(req.params.orderId);
      res.status(200).json({ status: 'success', data: order });
    }),

    create: asyncHandler(async (req, res) => {
      const order = await orderService.createOrder(req.body);
      res
        .status(201)
        .location(`${req.baseUrl}/${order.id}`)
        .json({ status: 'success', data: order });
    }),

    replace: asyncHandler(async (req, res) => {
      await orderService.replaceOrder(req.params.orderId, req.body);
      res.sendStatus(204);
    }),

    patch: asyncHandler(async (req, res) => {
      const order = await orderService.patchOrder(req.params.orderId, req.body);
      res.status(200).json({ status: 'success', data: order });
    }),

    updateItem: asyncHandler(async (req, res) => {
      await orderService.updateOrderItem(req.params.orderId, req.params.itemId, req.body);
      res.sendStatus(204);
    }),

    remove: asyncHandler(async (req, res) => {
      await orderService.deleteOrder(req.params.orderId);
      res.sendStatus(204);
    })
  };
}

module.exports = { createOrderController };
