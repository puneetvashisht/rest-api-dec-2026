const express = require('express');
const router = express.Router();

const orders = [
    {
      id: 123,
      customerName: 'Aarav Mehta',
      status: 'CONFIRMED',
      items: [
        { itemId: 'abc', name: 'Mechanical Keyboard', quantity: 2, unitPrice: 120 }
      ],
      createdAt: '2026-12-09T09:00:00.000Z'
    },
    {
      id: 124,
      customerName: 'Priya Nair',
      status: 'PENDING',
      items: [
        { itemId: 'xyz', name: 'USB-C Dock', quantity: 1, unitPrice: 85 }
      ],
      createdAt: '2026-12-09T09:30:00.000Z'
    }
  ];


router.get('/', (req, res) => {
  res.json(orders);
})

router.get('/:id', (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const order = orders.find(o => o.id === orderId);

  if (order) {
    res.json(order);
  } else {
    res.status(404).json({ error: 'Order not found' });
  }
})

router.post('/', (req, res) => {
  // Logic to create a new order would go here
  orders.push(req.body);
  res.status(201).json({ message: 'Order created' });
  
})
module.exports = router;