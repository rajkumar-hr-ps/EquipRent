import mongoose from 'mongoose';
import { softDeletePlugin } from '../utils/softDelete.plugin.js';

export const MAINTENANCE_STATUS = {
  SCHEDULED: 'scheduled',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
};
export const MAINTENANCE_STATUSES = Object.values(MAINTENANCE_STATUS);

const maintenanceRecordSchema = new mongoose.Schema(
  {
    equipment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Equipment',
      required: true,
    },
    start_date: {
      type: Date,
      required: true,
    },
    end_date: {
      type: Date,
      required: true,
    },
    reason: {
      type: String,
      required: true,
      maxlength: 500,
    },
    status: {
      type: String,
      required: true,
      enum: MAINTENANCE_STATUSES,
      default: MAINTENANCE_STATUS.SCHEDULED,
    },
    units_affected: {
      type: Number,
      required: true,
      min: 1,
    },
    technician: {
      type: String,
    },
    notes: {
      type: String,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

maintenanceRecordSchema.index({ equipment_id: 1, status: 1 });
maintenanceRecordSchema.index({ equipment_id: 1, start_date: 1, end_date: 1 });

maintenanceRecordSchema.plugin(softDeletePlugin);

export const MaintenanceRecord = mongoose.model('MaintenanceRecord', maintenanceRecordSchema);
