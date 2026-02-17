import { Queue } from 'bullmq';
import config from '../config/env.js';

const connection = {
  host: config.redisHost,
  port: config.redisPort,
};

const paymentQueue = new Queue('payment', { connection });

export { paymentQueue, connection };
