import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { BadRequestError, UnauthorizedError, NotFoundError } from '../utils/AppError.js';
import { config } from '../config/env.js';

export async function register({ name, email, password }) {
  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new BadRequestError('Email already registered');
  }

  const user = await User.create({ name, email, password });
  const token = generateToken(user._id);

  return { user, token };
}

export async function login({ email, password }) {
  if (!email || !password) {
    throw new BadRequestError('Email and password are required');
  }

  const user = await User.findOneActive({ email: email.toLowerCase() });
  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const token = generateToken(user._id);
  return { user, token };
}

export function generateToken(userId) {
  return jwt.sign({ id: userId }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

export async function getProfile(userId) {
  const user = await User.findOneActive({ _id: userId });
  if (!user) {
    throw new NotFoundError('User not found');
  }
  return user;
}

