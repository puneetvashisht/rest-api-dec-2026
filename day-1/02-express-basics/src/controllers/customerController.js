function createCustomerController() {
    const customers = [
                { id: 1, name: 'John Doe' },
                { id: 2, name: 'Jane Smith' }
            ]
    return {
         
        list: (req, res) => {
            // For demonstration, returning a static list of customers
           
            res.status(200).json(customers);
        },

        create: (req, res) => {
            const { name } = req.body;
            if (!name) {
                return res.status(400).json({ error: 'Name is required' });
            }
            const newCustomer = { id: customers.length + 1, name };
            customers.push(newCustomer);
            res.status(201).json(newCustomer);
        }

        //fetch customer by id
        // create: (req, res) => {
        //     // Logic to create a new customer would go here
        //     res.status(201).json({ message: 'Customer created' });
        // }
    };
}

module.exports = { createCustomerController };