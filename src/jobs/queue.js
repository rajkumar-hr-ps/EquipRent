import { Queue } from 'bullmq';
import { config } from '../config/env.js';

export const connection = {
  host: config.redisHost,
  port: config.redisPort,
};

export const paymentQueue = new Queue('payment', { connection });
