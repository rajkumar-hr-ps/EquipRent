import * as categoryService from '../services/category.service.js';

export const createCategory = async (req, res) => {
  const category = await categoryService.createCategory(req.body);
  res.status(201).json(category);
};

export const listCategories = async (req, res) => {
  const categories = await categoryService.listCategories();
  res.status(200).json(categories);
};

export const getCategoryById = async (req, res) => {
  const category = await categoryService.getCategoryById(req.params.id);
  res.status(200).json(category);
};
