import Redis from 'ioredis';
import config from './env.js';

const redis = new Redis({
  host: config.redisHost,
  port: config.redisPort,
  maxRetriesPerRequest: null,
});

redis.on('connect', () => {
  console.log('Redis connected');
});

redis.on('error', (err) => {
  console.error(`Redis error: ${err.message}`);
});

export default redis;
