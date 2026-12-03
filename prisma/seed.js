require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('../src/config/db');

const daysFromNow = (days, hour = 18) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
};

async function main() {
  const email = process.env.SEED_ORGANIZER_EMAIL;
  const password = process.env.SEED_ORGANIZER_PASSWORD;
  if (!email || !password) throw new Error('SEED_ORGANIZER_EMAIL and SEED_ORGANIZER_PASSWORD must be set in .env');
  const organizer = await prisma.user.upsert({
    where: { email },
    update: { role: 'ORGANIZER' },
    create: { name: 'Шеф Лена', email, passwordHash: await bcrypt.hash(password, 12), role: 'ORGANIZER' },
  });
  const workshops = [
    { title: 'Паста с нуля: идеальное тесто', cuisine: 'Итальянская кухня', venue: 'Студия «Тесто», ул. Лесная, 7', days: 2, hour: 18, price: 3400, capacity: 10, durationMins: 150, coverColor: '#f26a3d', description: 'Замесим эластичное тесто, раскатаем тальятелле и приготовим соус, ради которого захочется собрать всех за одним столом.' },
    { title: 'Тарт татен и секреты карамели', cuisine: 'Французская кухня', venue: 'Кулинарная школа «Жар», ул. Мясницкая, 12', days: 4, hour: 12, price: 2900, capacity: 8, durationMins: 120, coverColor: '#e85636', description: 'Разберёмся с хрустящим тестом и янтарной карамелью, а в конце достанем из формы тёплый яблочный тарт.' },
    { title: 'Домашние гёдза и острый соус', cuisine: 'Японская кухня', venue: 'Кухня на Патриарших, Большой Козихинский, 18', days: 5, hour: 17, price: 3600, capacity: 12, durationMins: 150, coverColor: '#e93c37', description: 'Научимся тонко раскатывать тесто, лепить аккуратные гёдза и жарить их так, чтобы снизу появилась золотая корочка.' },
    { title: 'Хачапури по-аджарски', cuisine: 'Грузинская кухня', venue: 'Дом теста, ул. Сретенка, 20', days: 7, hour: 13, price: 3200, capacity: 10, durationMins: 135, coverColor: '#ed8e32', description: 'Приготовим лодочки с тянущимся сыром, разберёмся с дрожжевым тестом и научимся красиво подавать горячий хачапури.' },
    { title: 'Хлеб на закваске: первый буханец', cuisine: 'Выпечка', venue: 'Пекарня «Крошка», ул. Покровка, 31', days: 9, hour: 11, price: 4100, capacity: 8, durationMins: 210, coverColor: '#d34c33', description: 'Познакомимся с закваской, научимся складывать тесто и сформуем хлеб с хрустящей коркой, который испечём вместе.' },
    { title: 'Карри, специи и тёплый наан', cuisine: 'Индийская кухня', venue: 'Мастерская вкуса, ул. Земляной Вал, 9', days: 11, hour: 18, price: 3500, capacity: 10, durationMins: 160, coverColor: '#c8482c', description: 'Поговорим о специях, приготовим сливочное карри и испечём наан прямо на горячей сковороде.' },
  ];
  for (const item of workshops) {
    const { days, hour, ...data } = item;
    const workshop = await prisma.workshop.findFirst({ where: { title: item.title, organizerId: organizer.id } });
    const values = { ...data, city: 'Москва', startsAt: daysFromNow(days, hour), organizerId: organizer.id };
    if (workshop) await prisma.workshop.update({ where: { id: workshop.id }, data: values });
    else await prisma.workshop.create({ data: values });
  }
  console.log(`Добавлен организатор ${email} и ${workshops.length} мастер-классов`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
