import * as equipmentService from '../services/equipment.service.js';
import { BadRequestError } from '../utils/AppError.js';

export const listEquipment = async (req, res) => {
  const { category_id, status, page, limit } = req.query;
  const result = await equipmentService.listEquipment({ category_id, status, page, limit });
  res.json(result);
};

export const createEquipment = async (req, res) => {
  const equipment = await equipmentService.createEquipment(req.body);
  res.status(201).json(equipment);
};

export const getEquipmentById = async (req, res) => {
  const equipment = await equipmentService.getEquipmentById(req.params.id);
  res.status(200).json(equipment);
};

export const checkAvailability = async (req, res) => {
  const { start_date, end_date } = req.query;
  if (!start_date || !end_date) {
    throw new BadRequestError('start_date and end_date are required');
  }

  const result = await equipmentService.checkAvailability(
    req.params.id, start_date, end_date
  );
  res.status(200).json(result);
};
