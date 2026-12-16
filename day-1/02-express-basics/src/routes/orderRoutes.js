const express = require('express');
const { requireJsonContentType } = require('../middlewares/requestLogger');

function createOrderRouter(orderController) {
  const router = express.Router();

  router.get('/', orderController.list);
  router.post('/', requireJsonContentType, orderController.create);

  router.get('/:orderId', orderController.getById);
  router.put('/:orderId', requireJsonContentType, orderController.replace);
  router.patch('/:orderId', requireJsonContentType, orderController.patch);
  router.delete('/:orderId', orderController.remove);

  // Nested sub-resource route (Slide 11)
  router.put('/:orderId/items/:itemId', requireJsonContentType, orderController.updateItem);

  return router;
}

module.exports = { createOrderRouter };
