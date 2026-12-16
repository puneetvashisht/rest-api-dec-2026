const express = require('express');
const { validate, requireJsonContentType } = require('../middlewares/validate');
const {
  orderIdParamsSchema,
  orderItemParamsSchema,
  listOrdersQuerySchema,
  createOrderBodySchema,
  replaceOrderBodySchema,
  patchOrderBodySchema,
  updateItemBodySchema
} = require('../schemas/orderSchemas');

function createOrderRouter(controller) {
  const router = express.Router();

  router.get('/', validate({ query: listOrdersQuerySchema }), controller.list);
  router.post(
    '/',
    requireJsonContentType,
    validate({ body: createOrderBodySchema }),
    controller.create
  );

  router.get('/:orderId', validate({ params: orderIdParamsSchema }), controller.getById);
  router.put(
    '/:orderId',
    requireJsonContentType,
    validate({ params: orderIdParamsSchema, body: replaceOrderBodySchema }),
    controller.replace
  );
  router.patch(
    '/:orderId',
    requireJsonContentType,
    validate({ params: orderIdParamsSchema, body: patchOrderBodySchema }),
    controller.patch
  );
  router.delete('/:orderId', validate({ params: orderIdParamsSchema }), controller.remove);

  router.put(
    '/:orderId/items/:itemId',
    requireJsonContentType,
    validate({ params: orderItemParamsSchema, body: updateItemBodySchema }),
    controller.updateItem
  );

  return router;
}

module.exports = { createOrderRouter };
