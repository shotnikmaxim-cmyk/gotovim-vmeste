const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const prisma = require('./config/db');
const redis = require('./config/redis');
const config = require('./config');
const swagger = require('./config/swagger');
const authRoutes = require('./routes/auth');
const workshopRoutes = require('./routes/workshops');
const bookingRoutes = require('./routes/bookings');
const errorHandler = require('./middleware/errorHandler');
const { ok } = require('./utils/response');

const app = express();
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: config.clientOrigin.split(',').map((item) => item.trim()), credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', async (req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const redisStatus = await redis.ping();
    return ok(res, { status: 'ok', database: 'ok', redis: redisStatus.toLowerCase() === 'pong' ? 'ok' : 'error' });
  } catch (error) {
    return res.status(503).json({ success: false, error: { code: 'SERVICE_UNAVAILABLE', message: 'База данных или Redis недоступны' } });
  }
});

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swagger, { customSiteTitle: 'Готовим вместе · API' }));
app.get('/api/openapi.json', (req, res) => res.json(swagger));
app.use('/api/auth', authRoutes);
app.use('/api/workshops', workshopRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api', (req, res) => res.status(404).json({ success: false, error: { code: 'ROUTE_NOT_FOUND', message: 'Маршрут API не найден' } }));
app.use(errorHandler);

module.exports = app;
