const express = require('express');
const { OrderService } = require('../services/orderService');
const { createOrderController } = require('../controllers/orderController');
const { createOrderRouter } = require('./orderRoutes');
const { createCustomerRouter } = require('./customerRoutes'); // Assuming you have a customerRoutes.js
const { createCustomerController } = require('../controllers/customerController'); // Assuming you have a customerRoutes.js

function createApiRouter() {
  const router = express.Router();
  const orderService = new OrderService();
  const orderController = createOrderController(orderService);
  const customerController = createCustomerController(); // Assuming you have a customerController and createCustomerController

  router.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', service: 'orders-api-v1', uptimeSeconds: Math.floor(process.uptime()) });
  });

  router.use('/orders', createOrderRouter(orderController));
  router.use('/customers', createCustomerRouter(customerController)); // Assuming you have a customerController and createCustomerRouter
  return router;
}

module.exports = { createApiRouter };
