/**
 * In-memory asynchronous event queue (simulates BullMQ / SQS / RabbitMQ)
 * so the webhook endpoint can return 200 OK immediately (Slide 29).
 */
class EventQueue {
  constructor(handler, { silent = false } = {}) {
    this.handler = handler;
    this.silent = silent;
    this.deliveries = [];
    this.processedEventIds = new Set();
  }

  hasProcessed(eventId) {
    return this.processedEventIds.has(eventId);
  }

  recordDelivery(entry) {
    this.deliveries.unshift({
      ...entry,
      recordedAt: new Date().toISOString()
    });
  }

  enqueue(event) {
    this.processedEventIds.add(event.id);
    this.recordDelivery({
      eventId: event.id,
      type: event.type,
      status: 'QUEUED'
    });

    // Process asynchronously outside the HTTP request lifecycle
    setImmediate(async () => {
      try {
        await this.handler(event);
        this.recordDelivery({
          eventId: event.id,
          type: event.type,
          status: 'PROCESSED'
        });
        if (!this.silent) {
          console.log(`[EVENT QUEUE] Processed ${event.type} (${event.id})`);
        }
      } catch (err) {
        this.recordDelivery({
          eventId: event.id,
          type: event.type,
          status: 'FAILED',
          error: err.message
        });
        if (!this.silent) {
          console.error(`[EVENT QUEUE] Failed ${event.id}:`, err.message);
        }
      }
    });
  }
}

module.exports = { EventQueue };
