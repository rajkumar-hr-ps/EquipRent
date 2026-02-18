import { Equipment } from '../models/Equipment.js';
import { Category } from '../models/Category.js';
import { NotFoundError } from '../utils/AppError.js';
import * as availabilityService from './availability.service.js';
import * as cacheService from './cache.service.js';

export async function createEquipment(data) {
  const category = await Category.findOneActive({ _id: data.category_id });
  if (!category) {
    throw new NotFoundError('Category not found');
  }

  const equipment = await Equipment.create(data);
  await cacheService.invalidateEquipmentCache();
  return equipment;
}

export async function listEquipment(filters = {}) {
  const cached = await cacheService.getCachedEquipment(filters);
  if (cached) return cached;

  const query = {};
  if (filters.category_id) query.category_id = filters.category_id;
  if (filters.status) query.status = filters.status;

  const equipment = await Equipment.findActive(query);
  const result = { results: equipment, total: equipment.length };

  await cacheService.cacheEquipment(filters, result);
  return result;
}

export async function getEquipmentById(equipmentId) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) {
    throw new NotFoundError('Equipment not found');
  }
  return equipment;
}

export async function checkAvailability(equipmentId, startDate, endDate) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) {
    throw new NotFoundError('Equipment not found');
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

