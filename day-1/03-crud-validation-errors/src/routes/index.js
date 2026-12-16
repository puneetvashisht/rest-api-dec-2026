const express = require('express');
const { OrderRepository } = require('../repositories/orderRepository');
const { OrderService } = require('../services/orderService');
const { createOrderController } = require('../controllers/orderController');
const { createOrderRouter } = require('./orderRoutes');
const { asyncHandler } = require('../middlewares/asyncHandler');

function createApiRouter() {
  const router = express.Router();
  const repo = new OrderRepository();
  const service = new OrderService(repo);
  const controller = createOrderController(service);

  router.get('/health', (req, res) => {
    res.status(200).json({
      status: 'success',
      data: { service: 'orders-api-v1', healthy: true }
    });
  });

  // Intentional async failure route for demonstrating 500 error sanitization & X-Request-ID tracing
  router.get(
    '/debug/boom',
    asyncHandler(async () => {
      throw new Error('Simulated unhandled database connection drop (secret: db_pass_123)');
    })
  );

  router.use('/orders', createOrderRouter(controller));
  return router;
}

module.exports = { createApiRouter };
