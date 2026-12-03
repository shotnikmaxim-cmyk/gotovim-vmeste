const express = require('express');
const prisma = require('../config/db');
const { authenticate, allowRoles } = require('../middleware/auth');
const { AppError, asyncHandler } = require('../utils/errors');
const { ok } = require('../utils/response');

const router = express.Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  const bookings = await prisma.booking.findMany({ where: req.user.role === 'ORGANIZER' ? { workshop: { organizerId: req.user.sub } } : { userId: req.user.sub }, include: { workshop: true, user: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'desc' } });
  return ok(res, bookings);
}));

router.post('/', allowRoles('PARTICIPANT'), asyncHandler(async (req, res) => {
  const { workshopId } = req.body || {};
  if (typeof workshopId !== 'string' || workshopId.length < 10) throw new AppError(400, 'VALIDATION_ERROR', 'Укажите корректный workshopId');
  const workshop = await prisma.workshop.findUnique({ where: { id: workshopId } });
  if (!workshop || workshop.startsAt <= new Date()) throw new AppError(404, 'WORKSHOP_UNAVAILABLE', 'Мастер-класс не найден или уже прошёл');
  const existing = await prisma.booking.findUnique({ where: { userId_workshopId: { userId: req.user.sub, workshopId } } });
  if (existing?.status === 'CONFIRMED') throw new AppError(409, 'ALREADY_BOOKED', 'Вы уже записаны на этот мастер-класс');
  const count = await prisma.booking.count({ where: { workshopId, status: 'CONFIRMED' } });
  if (count >= workshop.capacity) throw new AppError(409, 'WORKSHOP_FULL', 'Свободных мест больше нет');
  const booking = existing
    ? await prisma.booking.update({ where: { id: existing.id }, data: { status: 'CONFIRMED' }, include: { workshop: true } })
    : await prisma.booking.create({ data: { userId: req.user.sub, workshopId }, include: { workshop: true } });
  return ok(res, booking, 201);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { workshop: true, user: { select: { id: true, name: true, email: true } } } });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Запись не найдена');
  const owns = booking.userId === req.user.sub || (req.user.role === 'ORGANIZER' && booking.workshop.organizerId === req.user.sub);
  if (!owns) throw new AppError(403, 'NOT_OWNER', 'Эта запись принадлежит другому участнику');
  return ok(res, booking);
}));

router.patch('/:id', allowRoles('PARTICIPANT'), asyncHandler(async (req, res) => {
  const keys = Object.keys(req.body || {});
  if (keys.length !== 1 || req.body.status !== 'CANCELLED') throw new AppError(400, 'VALIDATION_ERROR', 'Можно изменить только статус записи на CANCELLED');
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { workshop: true } });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Запись не найдена');
  if (booking.userId !== req.user.sub) throw new AppError(403, 'NOT_OWNER', 'Отменить запись может только её владелец');
  const updated = await prisma.booking.update({ where: { id: booking.id }, data: { status: 'CANCELLED' }, include: { workshop: true } });
  return ok(res, updated);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { workshop: true } });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Запись не найдена');
  if (booking.userId !== req.user.sub && !(req.user.role === 'ORGANIZER' && booking.workshop.organizerId === req.user.sub)) throw new AppError(403, 'NOT_OWNER', 'Удалить запись нельзя: она вам не принадлежит');
  await prisma.booking.delete({ where: { id: booking.id } });
  return ok(res, { id: booking.id, message: 'Запись удалена' });
}));

module.exports = router;
