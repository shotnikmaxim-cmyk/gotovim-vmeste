const express = require('express');
const prisma = require('../config/db');
const { authenticate, allowRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createWorkshopSchema, updateWorkshopSchema, listQuerySchema } = require('../schemas');
const { AppError, asyncHandler } = require('../utils/errors');
const { ok } = require('../utils/response');

const router = express.Router();
const includeSummary = { organizer: { select: { id: true, name: true } }, _count: { select: { bookings: { where: { status: 'CONFIRMED' } } } } };
const serialize = (workshop) => {
  const { _count, ...rest } = workshop;
  return { ...rest, booked: _count?.bookings || 0, remaining: Math.max(0, workshop.capacity - (_count?.bookings || 0)) };
};

router.get('/', validate(listQuerySchema, 'query'), asyncHandler(async (req, res) => {
  const { page, limit, cuisine, city, dateFrom, dateTo, search, sort } = req.validatedQuery;
  const where = { startsAt: { gte: dateFrom || new Date(), ...(dateTo ? { lte: dateTo } : {}) } };
  if (cuisine) where.cuisine = { contains: cuisine, mode: 'insensitive' };
  if (city) where.city = { contains: city, mode: 'insensitive' };
  if (search) where.OR = [{ title: { contains: search, mode: 'insensitive' } }, { description: { contains: search, mode: 'insensitive' } }, { cuisine: { contains: search, mode: 'insensitive' } }];
  const orderBy = sort === 'price-asc' ? { price: 'asc' } : sort === 'price-desc' ? { price: 'desc' } : { startsAt: 'asc' };
  const [items, total] = await prisma.$transaction([
    prisma.workshop.findMany({ where, include: includeSummary, orderBy, skip: (page - 1) * limit, take: limit }),
    prisma.workshop.count({ where }),
  ]);
  return ok(res, items.map(serialize), 200, { page, limit, total, pages: Math.ceil(total / limit) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const workshop = await prisma.workshop.findUnique({ where: { id: req.params.id }, include: includeSummary });
  if (!workshop) throw new AppError(404, 'WORKSHOP_NOT_FOUND', 'Мастер-класс не найден');
  return ok(res, serialize(workshop));
}));

router.post('/', authenticate, allowRoles('ORGANIZER'), validate(createWorkshopSchema), asyncHandler(async (req, res) => {
  const workshop = await prisma.workshop.create({ data: { ...req.body, organizerId: req.user.sub }, include: includeSummary });
  return ok(res, serialize(workshop), 201);
}));

router.patch('/:id', authenticate, allowRoles('ORGANIZER'), validate(updateWorkshopSchema), asyncHandler(async (req, res) => {
  const found = await prisma.workshop.findUnique({ where: { id: req.params.id } });
  if (!found) throw new AppError(404, 'WORKSHOP_NOT_FOUND', 'Мастер-класс не найден');
  if (found.organizerId !== req.user.sub) throw new AppError(403, 'NOT_OWNER', 'Редактировать мастер-класс может только его организатор');
  if (req.body.capacity !== undefined) {
    const confirmed = await prisma.booking.count({ where: { workshopId: found.id, status: 'CONFIRMED' } });
    if (req.body.capacity < confirmed) throw new AppError(409, 'CAPACITY_TOO_LOW', 'Нельзя установить мест меньше, чем уже подтверждено записей');
  }
  const workshop = await prisma.workshop.update({ where: { id: req.params.id }, data: req.body, include: includeSummary });
  return ok(res, serialize(workshop));
}));

router.delete('/:id', authenticate, allowRoles('ORGANIZER'), asyncHandler(async (req, res) => {
  const found = await prisma.workshop.findUnique({ where: { id: req.params.id } });
  if (!found) throw new AppError(404, 'WORKSHOP_NOT_FOUND', 'Мастер-класс не найден');
  if (found.organizerId !== req.user.sub) throw new AppError(403, 'NOT_OWNER', 'Удалить мастер-класс может только его организатор');
  await prisma.workshop.delete({ where: { id: req.params.id } });
  return ok(res, { id: found.id, message: 'Мастер-класс удалён' });
}));

module.exports = router;
