import Equipment from '../models/Equipment.js';
import Category from '../models/Category.js';
import AppError from '../utils/AppError.js';
import availabilityService from './availability.service.js';

async function createEquipment(data) {
  const category = await Category.findOneActive({ _id: data.category_id });
  if (!category) {
    throw new AppError('Category not found', 404);
  }

  const equipment = await Equipment.create(data);
  return equipment;
}

async function listEquipment(filters = {}) {
  const query = {};
  if (filters.category_id) query.category_id = filters.category_id;

  const equipment = await Equipment.findActive(query);
  return { results: equipment, total: equipment.length };
}

async function getEquipmentById(equipmentId) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) {
    throw new AppError('Equipment not found', 404);
  }
  return equipment;
}

async function checkAvailability(equipmentId, startDate, endDate) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) {
    throw new AppError('Equipment not found', 404);
  }

  const availableUnits = await availabilityService.getAvailableUnits(
    equipmentId, startDate, endDate
  );

  return {
    equipment_id: equipmentId,
    total_quantity: equipment.total_quantity,
    available_quantity: availableUnits,
    start_date: startDate,
    end_date: endDate,
  };
}

export default { createEquipment, listEquipment, getEquipmentById, checkAvailability };
