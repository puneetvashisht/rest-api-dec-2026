const express = require('express');
const router = express.Router();

const customers = [
    { id: 1, name: 'Aarav Mehta', email: 'abc@gm.cm' },
    { id: 2, name: 'Priya Nair', email: 'kdsgjd.@gm.cm' }
  ];
  
  router.get('/', (req, res) => {
    res.json(customers);
  });
  
  router.get('/:id', (req, res) => {
    const customerId = parseInt(req.params.id, 10);
    const customer = customers.find(c => c.id === customerId);
  
    if (customer) {
      res.json(customer);
    } else {
      res.status(404).json({ error: 'Customer not found' });
    }
  });
  
  router.post('/', (req, res) => {
    // Logic to create a new customer would go here
    customers.push(req.body);
    res.status(201).json({ message: 'Customer created' });
  });

module.exports = router;