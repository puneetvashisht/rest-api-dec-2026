const express = require('express');
const app = express()
const port = 3000
// Middleware to parse JSON bodies
app.use(express.json());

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

app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.get('/api/v1/orders', (req, res) => {
  res.json(orders);
})

app.get('/api/v1/orders/:id', (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const order = orders.find(o => o.id === orderId);

  if (order) {
    res.json(order);
  } else {
    res.status(404).json({ error: 'Order not found' });
  }
})

app.post('/api/v1/orders', (req, res) => {
  // Logic to create a new order would go here
  orders.push(req.body);
  res.status(201).json({ message: 'Order created' });
  
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})