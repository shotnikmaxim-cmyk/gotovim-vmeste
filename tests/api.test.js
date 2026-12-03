const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const prisma = require('../src/config/db');

const future = (days = 2) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
const workshopBody = (overrides = {}) => ({
  title: 'Паста с нуля: идеальное тесто',
  description: 'Научимся готовить эластичное тесто, раскатывать пасту и соединять её с ароматным соусом.',
  cuisine: 'Итальянская кухня',
  city: 'Москва',
  venue: 'Студия «Тесто», ул. Лесная, 7',
  startsAt: future().toISOString(),
  durationMins: 150,
  price: 3400,
  capacity: 8,
  ...overrides,
});

async function createUser(role = 'PARTICIPANT', email = `${role.toLowerCase()}@example.test`) {
  const user = await prisma.user.create({ data: { name: 'Тестовый пользователь', email, passwordHash: await bcrypt.hash('password123', 4), role } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
  return { user, token: login.body.data.accessToken };
}

async function createWorkshop(organizerId, overrides = {}) {
  return prisma.workshop.create({ data: { ...workshopBody(overrides), organizerId } });
}

describe('Auth', () => {
  test('registers a participant and returns access/refresh tokens', async () => {
    const response = await request(app).post('/api/auth/register').send({ name: 'Анна Смирнова', email: 'ANNA@example.test', password: 'secret123' });
    expect(response.status).toBe(201);
    expect(response.body.data.user.role).toBe('PARTICIPANT');
    expect(response.body.data.user.email).toBe('anna@example.test');
    expect(response.body.data.accessToken).toBeTruthy();
    expect(response.body.data.refreshToken).toBeTruthy();
  });

  test('validates registration input', async () => {
    const response = await request(app).post('/api/auth/register').send({ name: 'A', email: 'bad', password: '123' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('logs in and rejects a wrong password', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Анна Смирнова', email: 'anna@example.test', password: 'secret123' });
    const ok = await request(app).post('/api/auth/login').send({ email: 'anna@example.test', password: 'secret123' });
    const rejected = await request(app).post('/api/auth/login').send({ email: 'anna@example.test', password: 'wrong-password' });
    expect(ok.status).toBe(200);
    expect(rejected.status).toBe(401);
  });

  test('refreshes and revokes refresh sessions', async () => {
    const login = await request(app).post('/api/auth/register').send({ name: 'Анна Смирнова', email: 'anna@example.test', password: 'secret123' });
    const oldRefresh = login.body.data.refreshToken;
    const refreshed = await request(app).post('/api/auth/refresh').send({ refreshToken: oldRefresh });
    const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken: oldRefresh });
    expect(refreshed.status).toBe(200);
    expect(reuse.status).toBe(401);
  });
});

describe('Workshops', () => {
  test('requires an organizer role to create a workshop', async () => {
    const participant = await createUser();
    const noAuth = await request(app).post('/api/workshops').send(workshopBody());
    const forbidden = await request(app).post('/api/workshops').set('Authorization', `Bearer ${participant.token}`).send(workshopBody());
    expect(noAuth.status).toBe(401);
    expect(forbidden.status).toBe(403);
  });

  test('supports organizer create, update and delete', async () => {
    const organizer = await createUser('ORGANIZER');
    const created = await request(app).post('/api/workshops').set('Authorization', `Bearer ${organizer.token}`).send(workshopBody());
    const updated = await request(app).patch(`/api/workshops/${created.body.data.id}`).set('Authorization', `Bearer ${organizer.token}`).send({ price: 3900 });
    const deleted = await request(app).delete(`/api/workshops/${created.body.data.id}`).set('Authorization', `Bearer ${organizer.token}`);
    expect(created.status).toBe(201);
    expect(updated.body.data.price).toBe(3900);
    expect(deleted.status).toBe(200);
  });

  test('checks workshop ownership on updates', async () => {
    const owner = await createUser('ORGANIZER', 'owner@example.test');
    const other = await createUser('ORGANIZER', 'other@example.test');
    const workshop = await createWorkshop(owner.user.id);
    const response = await request(app).patch(`/api/workshops/${workshop.id}`).set('Authorization', `Bearer ${other.token}`).send({ price: 1 });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('NOT_OWNER');
  });

  test('filters and paginates the workshop list', async () => {
    const { user } = await createUser('ORGANIZER');
    await createWorkshop(user.id, { title: 'Итальянская паста: домашний формат' });
    await createWorkshop(user.id, { title: 'Хлеб на закваске', cuisine: 'Выпечка' });
    const response = await request(app).get('/api/workshops?cuisine=Итальянская&page=1&limit=1');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.meta.page).toBe(1);
  });
});

describe('Bookings', () => {
  test('books a workshop and prevents duplicate active bookings', async () => {
    const organizer = await createUser('ORGANIZER');
    const participant = await createUser('PARTICIPANT', 'guest@example.test');
    const workshop = await createWorkshop(organizer.user.id);
    const created = await request(app).post('/api/bookings').set('Authorization', `Bearer ${participant.token}`).send({ workshopId: workshop.id });
    const duplicate = await request(app).post('/api/bookings').set('Authorization', `Bearer ${participant.token}`).send({ workshopId: workshop.id });
    expect(created.status).toBe(201);
    expect(duplicate.status).toBe(409);
  });

  test('lets a participant cancel a booking and keeps it in their list', async () => {
    const organizer = await createUser('ORGANIZER');
    const participant = await createUser('PARTICIPANT', 'guest@example.test');
    const workshop = await createWorkshop(organizer.user.id);
    const booked = await request(app).post('/api/bookings').set('Authorization', `Bearer ${participant.token}`).send({ workshopId: workshop.id });
    const cancelled = await request(app).patch(`/api/bookings/${booked.body.data.id}`).set('Authorization', `Bearer ${participant.token}`).send({ status: 'CANCELLED' });
    const listed = await request(app).get('/api/bookings').set('Authorization', `Bearer ${participant.token}`);
    expect(cancelled.body.data.status).toBe('CANCELLED');
    expect(listed.body.data).toHaveLength(1);
  });

  test('prevents a participant from reading another participant booking', async () => {
    const organizer = await createUser('ORGANIZER');
    const owner = await createUser('PARTICIPANT', 'owner@example.test');
    const stranger = await createUser('PARTICIPANT', 'stranger@example.test');
    const workshop = await createWorkshop(organizer.user.id);
    const booking = await request(app).post('/api/bookings').set('Authorization', `Bearer ${owner.token}`).send({ workshopId: workshop.id });
    const response = await request(app).get(`/api/bookings/${booking.body.data.id}`).set('Authorization', `Bearer ${stranger.token}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('NOT_OWNER');
  });
});
