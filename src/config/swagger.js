const swagger = {
  openapi: '3.0.3',
  info: { title: 'Готовим вместе API', version: '1.0.0', description: 'API площадки кулинарных мастер-классов. Access-токен передавайте в заголовке Authorization: Bearer <token>.' },
  servers: [{ url: '/api', description: 'Текущий сервер' }],
  tags: [
    { name: 'Auth', description: 'Регистрация, вход и токены' },
    { name: 'Workshops', description: 'Каталог и управление мастер-классами' },
    { name: 'Bookings', description: 'Записи участников' },
    { name: 'System', description: 'Состояние сервиса' },
  ],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      ApiError: { type: 'object', properties: { success: { type: 'boolean', example: false }, error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, details: { type: 'array', items: { type: 'object' } } } } } },
      User: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string', example: 'Анна Смирнова' }, email: { type: 'string', format: 'email' }, role: { type: 'string', enum: ['PARTICIPANT', 'ORGANIZER'] }, createdAt: { type: 'string', format: 'date-time' } } },
      Tokens: { type: 'object', properties: { accessToken: { type: 'string' }, refreshToken: { type: 'string' }, tokenType: { type: 'string', example: 'Bearer' }, expiresIn: { type: 'string', example: '15m' } } },
      WorkshopInput: { type: 'object', required: ['title', 'description', 'cuisine', 'city', 'venue', 'startsAt', 'durationMins', 'price', 'capacity'], properties: { title: { type: 'string', minLength: 4, maxLength: 120 }, description: { type: 'string', minLength: 20, maxLength: 2000 }, cuisine: { type: 'string', example: 'Итальянская кухня' }, city: { type: 'string', example: 'Москва' }, venue: { type: 'string', example: 'Студия «Тесто», ул. Лесная, 7' }, startsAt: { type: 'string', format: 'date-time' }, durationMins: { type: 'integer', minimum: 30, maximum: 600 }, price: { type: 'integer', minimum: 0 }, capacity: { type: 'integer', minimum: 1, maximum: 100 }, coverColor: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' } } },
      Workshop: { allOf: [{ $ref: '#/components/schemas/WorkshopInput' }, { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, organizerId: { type: 'string', format: 'uuid' }, booked: { type: 'integer' }, remaining: { type: 'integer' }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } }] },
      WorkshopPatch: { type: 'object', minProperties: 1, properties: { title: { type: 'string', minLength: 4, maxLength: 120 }, description: { type: 'string', minLength: 20, maxLength: 2000 }, cuisine: { type: 'string' }, city: { type: 'string' }, venue: { type: 'string' }, startsAt: { type: 'string', format: 'date-time' }, durationMins: { type: 'integer', minimum: 30, maximum: 600 }, price: { type: 'integer', minimum: 0 }, capacity: { type: 'integer', minimum: 1, maximum: 100 }, coverColor: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' } } },
      Booking: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, status: { type: 'string', enum: ['CONFIRMED', 'CANCELLED'] }, userId: { type: 'string', format: 'uuid' }, workshopId: { type: 'string', format: 'uuid' }, createdAt: { type: 'string', format: 'date-time' }, workshop: { $ref: '#/components/schemas/Workshop' } } },
      Success: { type: 'object', properties: { success: { type: 'boolean', example: true }, data: {} } },
    },
  },
  paths: {
    '/health': { get: { tags: ['System'], summary: 'Проверить API, PostgreSQL и Redis', responses: { 200: { description: 'Все компоненты доступны' }, 503: { description: 'Есть недоступный компонент' } } } },
    '/auth/register': { post: { tags: ['Auth'], summary: 'Зарегистрировать участника', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'email', 'password'], properties: { name: { type: 'string', minLength: 2 }, email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8 } } } } } }, responses: { 201: { description: 'Пользователь и пара токенов созданы' }, 400: { description: 'Ошибка валидации', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } }, 409: { description: 'Email уже занят' } } } },
    '/auth/login': { post: { tags: ['Auth'], summary: 'Войти и получить access/refresh токены', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } } } } } }, responses: { 200: { description: 'Вход выполнен' }, 401: { description: 'Неверные учётные данные' } } } },
    '/auth/refresh': { post: { tags: ['Auth'], summary: 'Обновить пару токенов', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['refreshToken'], properties: { refreshToken: { type: 'string' } } } } } }, responses: { 200: { description: 'Токены обновлены' }, 401: { description: 'Refresh-токен недействителен' } } } },
    '/auth/logout': { post: { tags: ['Auth'], summary: 'Завершить refresh-сессию', requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { refreshToken: { type: 'string' } } } } } }, responses: { 200: { description: 'Выход выполнен' } } } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Получить текущего пользователя', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Профиль пользователя' }, 401: { description: 'Нужна авторизация' } } } },
    '/workshops': {
      get: { tags: ['Workshops'], summary: 'Список мастер-классов с фильтрами и пагинацией', parameters: [{ in: 'query', name: 'page', schema: { type: 'integer', minimum: 1 } }, { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50 } }, { in: 'query', name: 'cuisine', schema: { type: 'string' } }, { in: 'query', name: 'city', schema: { type: 'string' } }, { in: 'query', name: 'dateFrom', schema: { type: 'string', format: 'date-time' } }, { in: 'query', name: 'dateTo', schema: { type: 'string', format: 'date-time' } }, { in: 'query', name: 'search', schema: { type: 'string' } }, { in: 'query', name: 'sort', schema: { type: 'string', enum: ['soonest', 'price-asc', 'price-desc'] } }], responses: { 200: { description: 'Массив мастер-классов и метаданные страницы' }, 400: { description: 'Некорректные параметры' } } },
      post: { tags: ['Workshops'], summary: 'Создать мастер-класс (организатор)', security: [{ bearerAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/WorkshopInput' } } } }, responses: { 201: { description: 'Создано' }, 401: { description: 'Нужна авторизация' }, 403: { description: 'Только для организатора' } } },
    },
    '/workshops/{id}': {
      get: { tags: ['Workshops'], summary: 'Получить мастер-класс', parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Карточка мастер-класса' }, 404: { description: 'Не найдено' } } },
      patch: { tags: ['Workshops'], summary: 'Изменить свой мастер-класс', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/WorkshopPatch' } } } }, responses: { 200: { description: 'Изменено' }, 400: { description: 'Ошибка валидации' }, 403: { description: 'Нет прав владельца' }, 404: { description: 'Мастер-класс не найден' }, 409: { description: 'Нельзя уменьшить вместимость ниже числа записей' } } },
      delete: { tags: ['Workshops'], summary: 'Удалить свой мастер-класс', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Удалено' }, 403: { description: 'Нет прав владельца' } } },
    },
    '/bookings': {
      get: { tags: ['Bookings'], summary: 'Мои записи (организатор видит записи на свои события)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Список записей' } } },
      post: { tags: ['Bookings'], summary: 'Записаться на мастер-класс', security: [{ bearerAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['workshopId'], properties: { workshopId: { type: 'string', format: 'uuid' } } } } } }, responses: { 201: { description: 'Место забронировано' }, 409: { description: 'Уже записаны или мест нет' } } },
    },
    '/bookings/{id}': {
      get: { tags: ['Bookings'], summary: 'Получить запись', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Запись с мастер-классом' }, 403: { description: 'Чужая запись' }, 404: { description: 'Не найдено' } } },
      patch: { tags: ['Bookings'], summary: 'Отменить свою запись', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['CANCELLED'] } } } } } }, responses: { 200: { description: 'Запись отменена' }, 403: { description: 'Чужая запись' } } },
      delete: { tags: ['Bookings'], summary: 'Удалить свою запись', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Запись удалена' }, 403: { description: 'Чужая запись' } } },
    },
  },
};

module.exports = swagger;
