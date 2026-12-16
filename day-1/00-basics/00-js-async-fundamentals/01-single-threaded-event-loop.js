/**
 * Demo 1: JavaScript is single-threaded, yet non-blocking via the Event Loop.
 * Ask the class before running: "In what order will 1, 2, 3, 4 print?"
 */
console.log('1) Sync start: Incoming API request on main thread');

setTimeout(() => {
  console.log('4) Macrotask (setTimeout 0ms): Runs only after Call Stack & Microtasks clear');
}, 0);

Promise.resolve().then(() => {
  console.log('3) Microtask (Promise.then): Runs immediately after current Call Stack empties');
});

console.log('2) Sync end: Main thread is FREE to accept the next HTTP request!');

/**
 * Why this matters for Express & Cognigy IEs:
 * NEVER run heavy synchronous loops (e.g., while(true) or sync file/crypto loops)
 * on the main thread—it freezes ALL concurrent API callers and Cognigy webhooks!
 */
