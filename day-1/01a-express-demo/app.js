const express = require('express');
const app = express()
const port = 3000
// Middleware to parse JSON bodies
app.use(express.json());

//logger middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

app.use('/api/v1/customers', require('./routes/customer'));
app.use('/api/v1/orders', require('./routes/order'));


app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})