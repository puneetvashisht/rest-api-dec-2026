const express = require('express');
const { requireJsonContentType } = require('../middlewares/requestLogger');

function createCustomerRouter(customerController) {
    const router = express.Router();
    router.get('/', customerController.list);
    router.post('/', requireJsonContentType, customerController.create);
    return router;
}
module.exports = { createCustomerRouter };