import dotenv from 'dotenv';

dotenv.config();

const config = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/equiprent',
  redisHost: process.env.REDIS_HOST || '127.0.0.1',
  redisPort: parseInt(process.env.REDIS_PORT, 10) || 6379,
  jwtSecret: process.env.JWT_SECRET || 'equiprent-secret-key',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
};

export default config;
