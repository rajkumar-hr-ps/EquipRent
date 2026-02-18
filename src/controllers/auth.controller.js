import * as authService from '../services/auth.service.js';
import { BadRequestError } from '../utils/AppError.js';

export const register = async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    throw new BadRequestError('name, email, and password are required');
  }

  const { user, token } = await authService.register({ name, email, password });
  res.status(201).json({ user, token });
};

export const login = async (req, res) => {
  const { email, password } = req.body;
  const { user, token } = await authService.login({ email, password });
  res.status(200).json({ user, token });
};

export const getProfile = async (req, res) => {
  const user = await authService.getProfile(req.user.id);
  res.status(200).json(user);
};
