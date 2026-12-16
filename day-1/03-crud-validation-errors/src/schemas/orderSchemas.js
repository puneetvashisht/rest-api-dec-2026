const { z } = require('zod');

const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

const orderIdParamsSchema = z.object({
  orderId: z.coerce.number().int().positive('orderId must be a positive integer')
});

const orderItemParamsSchema = z.object({
  orderId: z.coerce.number().int().positive('orderId must be a positive integer'),
  itemId: z.string().min(1, 'itemId is required')
});

const listOrdersQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10)
});

const orderItemSchema = z.object({
  itemId: z.string().min(1),
  name: z.string().min(2),
  quantity: z.number().int().min(1).max(100),
  unitPrice: z.number().positive()
});

const createOrderBodySchema = z.object({
  customerName: z.string().trim().min(2, 'customerName must be at least 2 characters'),
  customerEmail: z.string().email('Valid customerEmail is required').optional(),
  items: z.array(orderItemSchema).min(1, 'Order must contain at least one item')
});

const replaceOrderBodySchema = z.object({
  customerName: z.string().trim().min(2),
  customerEmail: z.string().email().optional(),
  status: z.enum(ORDER_STATUSES),
  items: z.array(orderItemSchema).min(1)
});

const patchOrderBodySchema = z
  .object({
    customerName: z.string().trim().min(2).optional(),
    customerEmail: z.string().email().optional(),
    status: z.enum(ORDER_STATUSES).optional(),
    items: z.array(orderItemSchema).min(1).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field is required'
  });

const updateItemBodySchema = z.object({
  name: z.string().min(2).optional(),
  quantity: z.number().int().min(1).max(100),
  unitPrice: z.number().positive()
});

module.exports = {
  ORDER_STATUSES,
  orderIdParamsSchema,
  orderItemParamsSchema,
  listOrdersQuerySchema,
  createOrderBodySchema,
  replaceOrderBodySchema,
  patchOrderBodySchema,
  updateItemBodySchema
};
