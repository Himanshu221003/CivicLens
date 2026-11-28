const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      unique: true,
      trim: true
    },
    department: {
      type: String,
      required: [true, 'Department name is required'],
      trim: true
    },
    icon: {
      type: String,
      default: 'fa-circle-exclamation'
    },
    description: {
      type: String,
      trim: true,
      default: ''
    },
    defaultSlaDays: {
      type: Number,
      default: 5,
      min: 1,
      max: 60
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('Category', categorySchema);
