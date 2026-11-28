const Category = require('../models/Category');
const { DEFAULT_CATEGORIES } = require('../config/constants');
const { createHttpError, asyncHandler } = require('../utils/apiError');

/**
 * Ensure default categories exist in MongoDB on demand.
 */
const ensureDefaultCategories = async () => {
  const count = await Category.countDocuments();
  if (count === 0) {
    await Category.insertMany(DEFAULT_CATEGORIES);
  }
};

/**
 * GET /api/categories
 */
const getCategories = asyncHandler(async (req, res) => {
  await ensureDefaultCategories();
  const includeInactive = req.query.includeInactive === 'true';
  const filter = includeInactive ? {} : { isActive: true };
  const categories = await Category.find(filter).sort({ name: 1 }).lean();

  res.json({
    success: true,
    categories
  });
});

/**
 * POST /api/categories (Admin)
 */
const createCategory = asyncHandler(async (req, res) => {
  const { name, department, icon, description, defaultSlaDays } = req.body;

  const existing = await Category.findOne({ name: name.trim() });
  if (existing) {
    throw createHttpError(409, 'Category with this name already exists.');
  }

  const category = await Category.create({
    name: name.trim(),
    department: department.trim(),
    icon: icon || 'fa-circle-exclamation',
    description: description || '',
    defaultSlaDays: Number(defaultSlaDays) || 5
  });

  res.status(201).json({
    success: true,
    message: 'Category created successfully.',
    category
  });
});

/**
 * PATCH /api/categories/:id (Admin)
 */
const updateCategory = asyncHandler(async (req, res) => {
  const { name, department, icon, description, defaultSlaDays, isActive } = req.body;
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw createHttpError(404, 'Category not found.');
  }

  if (name) category.name = name.trim();
  if (department) category.department = department.trim();
  if (icon) category.icon = icon.trim();
  if (typeof description === 'string') category.description = description.trim();
  if (defaultSlaDays !== undefined) category.defaultSlaDays = Number(defaultSlaDays);
  if (typeof isActive === 'boolean') category.isActive = isActive;

  await category.save();

  res.json({
    success: true,
    message: 'Category updated successfully.',
    category
  });
});

/**
 * DELETE /api/categories/:id (Admin)
 */
const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw createHttpError(404, 'Category not found.');
  }
  await category.deleteOne();

  res.json({
    success: true,
    message: 'Category deleted successfully.'
  });
});

module.exports = {
  ensureDefaultCategories,
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory
};
