import mongoose from 'mongoose';
import softDeletePlugin from '../utils/softDelete.plugin.js';

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      maxlength: 100,
      trim: true,
    },
    description: {
      type: String,
      maxlength: 500,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

categorySchema.plugin(softDeletePlugin);

const Category = mongoose.model('Category', categorySchema);

export default Category;
