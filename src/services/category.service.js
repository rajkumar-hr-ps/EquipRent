import { Category } from '../models/Category.js';
import { BadRequestError, NotFoundError } from '../utils/AppError.js';

export async function createCategory(data) {
  if (!data.name) {
    throw new BadRequestError('name is required');
  }

  const category = await Category.create({ name: data.name, description: data.description });
  return category;
}

export async function listCategories() {
  const categories = await Category.findActive();
  return categories;
}

export async function getCategoryById(categoryId) {
  const category = await Category.findOneActive({ _id: categoryId });
  if (!category) {
    throw new NotFoundError('Category not found');
  }
  return category;
}
