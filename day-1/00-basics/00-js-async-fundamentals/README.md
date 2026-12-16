# Day 1 Step 1: JavaScript Single-Threaded & Async Fundamentals

Run these four quick demos in order before introducing Node's `http` module:

1. `npm --workspace=day-1/00-js-async-fundamentals run demo:01` — Call Stack, Microtasks (`Promise`), Macrotasks (`setTimeout`), and why blocking the single thread stalls all users.
2. `npm --workspace=day-1/00-js-async-fundamentals run demo:02` — Error-first callbacks `(err, data)` and callback nesting.
3. `npm --workspace=day-1/00-js-async-fundamentals run demo:03` — Promises, `.then/.catch`, and `Promise.all`.
4. `npm --workspace=day-1/00-js-async-fundamentals run demo:04` — `async/await` + `try/catch` (the exact pattern used in Express handlers and Cognigy Code nodes).
