const express = require('express');
const { OrderService } = require('../services/orderService');
const { createOrderController } = require('../controllers/orderController');
const { createOrderRouter } = require('./orderRoutes');

function createApiRouter() {
  const router = express.Router();
  const orderService = new OrderService();
  const orderController = createOrderController(orderService);

  router.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', service: 'orders-api-v1', uptimeSeconds: Math.floor(process.uptime()) });
  });

  router.use('/orders', createOrderRouter(orderController));

  return router;
}

module.exports = { createApiRouter };
