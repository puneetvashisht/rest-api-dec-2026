const http = require('node:http');
const { URL } = require('node:url');

/**
 * In-memory order store seeded with realistic data (no server-side session state).
 */
function createInitialOrders() {
  return [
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
}

/**
 * Attaches HATEOAS hypermedia links to an order representation.
 */
function withHateoasLinks(order) {
  const links = {
    self: { href: `/api/v1/orders/${order.id}`, method: 'GET' },
    replace: { href: `/api/v1/orders/${order.id}`, method: 'PUT' },
    update: { href: `/api/v1/orders/${order.id}`, method: 'PATCH' }
  };

  if (order.status !== 'CANCELLED') {
    links.cancel = { href: `/api/v1/orders/${order.id}`, method: 'DELETE' };
  }

  return { ...order, _links: links };
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function sendText(res, statusCode, text, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    ...extraHeaders
  });
  res.end(text);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      const err = new Error('Content-Type must be application/json');
      err.statusCode = 415;
      return reject(err);
    }

    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw.trim()) {
        return resolve({});
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Malformed JSON request body');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

/**
 * Creates a raw Node.js HTTP server demonstrating REST principles without Express.
 */
function createServer({ silent = false } = {}) {
  let orders = createInitialOrders();
  let nextId = 125;

  return http.createServer(async (req, res) => {
    const startedAt = Date.now();
    const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = requestUrl.pathname;
    const method = req.method;

    res.on('finish', () => {
      if (!silent) {
        const ms = Date.now() - startedAt;
        console.log(`[RAW HTTP] ${method} ${requestUrl.pathname}${requestUrl.search} -> ${res.statusCode} (${ms}ms)`);
      }
    });

    try {
      // Collection resource: /api/v1/orders
      if (pathname === '/api/v1/orders') {
        if (method === 'GET') {
          const statusFilter = requestUrl.searchParams.get('status');
          const limitParam = requestUrl.searchParams.get('limit');

          let results = orders;
          if (statusFilter) {
            results = results.filter(
              (o) => o.status.toUpperCase() === statusFilter.toUpperCase()
            );
          }
          if (limitParam !== null) {
            const limit = Number(limitParam);
            if (!Number.isInteger(limit) || limit < 1) {
              return sendJson(res, 400, { error: 'Query parameter "limit" must be a positive integer' });
            }
            results = results.slice(0, limit);
          }

          const accept = req.headers.accept || 'application/json';
          if (accept.includes('text/plain') && !accept.includes('application/json')) {
            const summary = results
              .map((o) => `Order #${o.id} | ${o.customerName} | ${o.status}`)
              .join('\n');
            return sendText(res, 200, summary || 'No orders found');
          }

          return sendJson(res, 200, {
            count: results.length,
            orders: results.map(withHateoasLinks)
          });
        }

        if (method === 'POST') {
          const body = await readJsonBody(req);
          if (!body.customerName || !Array.isArray(body.items) || body.items.length === 0) {
            return sendJson(res, 400, {
              error: 'customerName and non-empty items array are required'
            });
          }

          const newOrder = {
            id: nextId++,
            customerName: body.customerName,
            status: body.status || 'PENDING',
            items: body.items,
            createdAt: new Date().toISOString()
          };
          orders.push(newOrder);

          return sendJson(
            res,
            201,
            { order: withHateoasLinks(newOrder) },
            { Location: `/api/v1/orders/${newOrder.id}` }
          );
        }

        return sendJson(
          res,
          405,
          { error: `Method ${method} not allowed on /api/v1/orders` },
          { Allow: 'GET, POST' }
        );
      }

      // Single resource: /api/v1/orders/:id
      const orderMatch = pathname.match(/^\/api\/v1\/orders\/(\d+)$/);
      if (orderMatch) {
        const orderId = Number(orderMatch[1]);
        const index = orders.findIndex((o) => o.id === orderId);

        if (index === -1 && ['GET', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
          return sendJson(res, 404, { error: `Order ${orderId} not found` });
        }

        if (method === 'GET') {
          return sendJson(res, 200, { order: withHateoasLinks(orders[index]) });
        }

        if (method === 'PUT') {
          const body = await readJsonBody(req);
          if (!body.customerName || !body.status || !Array.isArray(body.items)) {
            return sendJson(res, 400, {
              error: 'PUT requires full representation: customerName, status, and items'
            });
          }

          orders[index] = {
            id: orderId,
            customerName: body.customerName,
            status: body.status,
            items: body.items,
            createdAt: orders[index].createdAt
          };
          res.writeHead(204);
          return res.end();
        }

        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const current = orders[index];
          orders[index] = {
            ...current,
            ...(body.customerName !== undefined ? { customerName: body.customerName } : {}),
            ...(body.status !== undefined ? { status: body.status } : {}),
            ...(body.items !== undefined ? { items: body.items } : {})
          };
          return sendJson(res, 200, { order: withHateoasLinks(orders[index]) });
        }

        if (method === 'DELETE') {
          orders.splice(index, 1);
          res.writeHead(204);
          return res.end();
        }

        return sendJson(
          res,
          405,
          { error: `Method ${method} not allowed on /api/v1/orders/${orderId}` },
          { Allow: 'GET, PUT, PATCH, DELETE' }
        );
      }

      return sendJson(res, 404, { error: `Resource ${pathname} not found` });
    } catch (err) {
      return sendJson(res, err.statusCode || 500, { error: err.message });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3001;
  const server = createServer();
  server.listen(port, () => {
    console.log(`Step 1 (Raw HTTP REST Server) listening on http://localhost:${port}`);
    console.log('Try: curl -i http://localhost:3001/api/v1/orders');
  });
}

module.exports = { createServer };
