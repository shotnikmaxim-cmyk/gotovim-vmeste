const { z } = require('zod');

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(8).max(72);
const registerSchema = z.object({ name: z.string().trim().min(2).max(80), email, password });
const loginSchema = z.object({ email, password: z.string().min(1).max(72) });
const workshopFields = {
  title: z.string().trim().min(4).max(120),
  description: z.string().trim().min(20).max(2000),
  cuisine: z.string().trim().min(2).max(50),
  city: z.string().trim().min(2).max(80),
  venue: z.string().trim().min(3).max(180),
  startsAt: z.coerce.date().refine((date) => date > new Date(), 'Дата должна быть в будущем'),
  durationMins: z.coerce.number().int().min(30).max(600),
  price: z.coerce.number().int().min(0).max(1000000),
  capacity: z.coerce.number().int().min(1).max(100),
  coverColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
};
const createWorkshopSchema = z.object(workshopFields);
const updateWorkshopSchema = z.object(Object.fromEntries(Object.entries(workshopFields).map(([key, value]) => [key, value.optional()]))).refine((data) => Object.keys(data).length > 0, 'Укажите хотя бы одно поле');
const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
  cuisine: z.string().trim().optional(),
  city: z.string().trim().optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['soonest', 'price-asc', 'price-desc']).default('soonest'),
});

module.exports = { registerSchema, loginSchema, createWorkshopSchema, updateWorkshopSchema, listQuerySchema };
