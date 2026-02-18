import { Worker } from 'bullmq';
import { app } from './app.js';
import { config } from './config/env.js';
import { connectDB } from './config/db.js';
import { connection } from './jobs/queue.js';
import { processPayment } from './jobs/payment.processor.js';

const start = async () => {
  await connectDB();

  const paymentWorker = new Worker('payment', processPayment, { connection });
  paymentWorker.on('completed', (job) => {
    console.log(`Payment job ${job.id} completed`);
  });
  paymentWorker.on('failed', (job, err) => {
    console.error(`Payment job ${job.id} failed: ${err.message}`);
  });

  app.listen(config.port, () => {
    console.log(
      `Server running in ${config.nodeEnv} mode on port ${config.port}`
    );
  });
};

start();
