import Category from '../models/Category.js';
import AppError from '../utils/AppError.js';

async function createCategory(req, res, next) {
  try {
    const { name, description } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }

    const category = await Category.create({ name, description });
    res.status(201).json(category);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ error: 'Category name already exists' });
    }
    next(err);
  }
}

async function listCategories(req, res, next) {
  try {
    const categories = await Category.findActive();
    res.status(200).json(categories);
  } catch (err) {
    next(err);
  }
}

async function getCategoryById(req, res, next) {
  try {
    const category = await Category.findOneActive({ _id: req.params.id });
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.status(200).json(category);
  } catch (err) {
    next(err);
  }
}

export default { createCategory, listCategories, getCategoryById };
