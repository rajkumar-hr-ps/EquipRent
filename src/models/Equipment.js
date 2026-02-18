import mongoose from 'mongoose';
import { softDeletePlugin } from '../utils/softDelete.plugin.js';

export const EQUIPMENT_CONDITION = {
  NEW: 'new',
  GOOD: 'good',
  FAIR: 'fair',
};
export const EQUIPMENT_CONDITIONS = Object.values(EQUIPMENT_CONDITION);

const equipmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      maxlength: 200,
      trim: true,
    },
    category_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    daily_rate: {
      type: Number,
      required: true,
      min: 0,
    },
    weekly_rate: {
      type: Number,
      required: true,
      min: 0,
    },
    total_quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    condition: {
      type: String,
      required: true,
      enum: EQUIPMENT_CONDITIONS,
    },
    year: {
      type: Number,
      required: true,
    },
    manufacturer: {
      type: String,
      required: true,
      maxlength: 100,
    },
    model_number: {
      type: String,
      required: true,
      maxlength: 50,
    },
    location: {
      type: String,
      required: true,
      maxlength: 200,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

equipmentSchema.index({ category_id: 1 });

equipmentSchema.plugin(softDeletePlugin);

export const Equipment = mongoose.model('Equipment', equipmentSchema);
