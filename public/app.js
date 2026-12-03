const API = '/api';
const state = {
  session: JSON.parse(localStorage.getItem('gotovim-session') || 'null'),
  page: 1,
  pages: 1,
  lastFocus: null,
};

const grid = document.querySelector('#workshopGrid');
const form = document.querySelector('#filterForm');
const modalBackdrop = document.querySelector('#modalBackdrop');
const modalContent = document.querySelector('#modalContent');
const toast = document.querySelector('#toast');

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

async function request(path, options = {}, retried = false) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.session?.accessToken) headers.Authorization = `Bearer ${state.session.accessToken}`;
  let response = await fetch(`${API}${path}`, { ...options, headers });
  if (response.status === 401 && state.session?.refreshToken && !retried && !path.includes('/auth/')) {
    try {
      const refreshed = await fetch(`${API}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: state.session.refreshToken }) });
      const body = await refreshed.json();
      if (refreshed.ok) {
        state.session = body.data;
        localStorage.setItem('gotovim-session', JSON.stringify(state.session));
        return request(path, options, true);
      }
    } catch { /* The original response below reports the failure. */ }
    clearSession();
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error?.message || 'Не удалось выполнить запрос');
    error.status = response.status;
    error.code = body.error?.code;
    throw error;
  }
  return body;
}

function saveSession(data) {
  state.session = data;
  localStorage.setItem('gotovim-session', JSON.stringify(data));
  syncHeader();
}

function clearSession() {
  state.session = null;
  localStorage.removeItem('gotovim-session');
  syncHeader();
}

function syncHeader() {
  const user = state.session?.user;
  document.querySelector('#accountLabel').textContent = user ? user.name.split(' ')[0] : 'Войти';
  document.querySelector('#myBookings').hidden = !user;
  document.querySelector('#createWorkshop').hidden = user?.role !== 'ORGANIZER';
}

let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function showModal(content) {
  state.lastFocus = document.activeElement;
  modalContent.innerHTML = content;
  modalBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';
  modalBackdrop.querySelector('.modal-close').focus();
}

function closeModal() {
  modalBackdrop.hidden = true;
  document.body.style.overflow = '';
  state.lastFocus?.focus?.();
}

function fmtDate(value, options = { day: 'numeric', month: 'long', weekday: 'short' }) {
  return new Intl.DateTimeFormat('ru-RU', options).format(new Date(value));
}

function workshopCountLabel(count) {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} встреч`;
  if (mod10 === 1) return `${count} встреча`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} встречи`;
  return `${count} встреч`;
}

const workshopPhotos = [
  { pattern: /паст|тальятелле|итальян/i, image: '/images/workshop-pasta.jpg' },
  { pattern: /тарт|карамел|яблок|француз/i, image: '/images/workshop-tatin.jpg' },
  { pattern: /г[её]дза|gyoza|япон/i, image: '/images/workshop-gyoza.jpg' },
  { pattern: /хачапури|грузин/i, image: '/images/workshop-khachapuri.jpg' },
  { pattern: /хлеб|закваск|выпечк|бухан/i, image: '/images/workshop-sourdough.jpg' },
  { pattern: /карри|наан|спец|индий/i, image: '/images/workshop-curry.jpg' },
];

function workshopImage(item, index) {
  const description = `${item.title} ${item.cuisine} ${item.description}`;
  const match = workshopPhotos.find((photo) => photo.pattern.test(description));
  return match?.image || workshopPhotos[index % workshopPhotos.length].image;
}

function renderCard(item, index) {
  const ownWorkshop = state.session?.user?.role === 'ORGANIZER' && item.organizerId === state.session.user.id;
  const date = fmtDate(item.startsAt, { day: 'numeric', month: 'short' });
  const time = fmtDate(item.startsAt, { hour: '2-digit', minute: '2-digit' });
  const seats = item.remaining === 1 ? 'осталось 1 место' : `осталось ${item.remaining} мест`;
  return `<article class="workshop-card">
    <div class="workshop-art"><img class="workshop-photo" src="${workshopImage(item, index)}" alt="" loading="lazy" decoding="async" /><span class="art-tag">${escapeHtml(item.cuisine)}</span><span class="art-time">${escapeHtml(time)}</span></div>
    <div class="card-body"><div class="card-kicker">${escapeHtml(item.city)} · ${item.durationMins} минут</div>
      <h3 class="card-title">${escapeHtml(item.title)}</h3>
      <div class="card-meta"><div class="meta-row"><span class="meta-icon" aria-hidden="true">◷</span><span>${escapeHtml(date)}, ${escapeHtml(time)}</span></div><div class="meta-row"><span class="meta-icon" aria-hidden="true">⌖</span><span>${escapeHtml(item.venue)}</span></div><div class="meta-row"><span class="meta-icon" aria-hidden="true">✳</span><span>${item.remaining > 0 ? seats : 'места закончились'}</span></div></div>
      <div class="card-bottom"><div class="card-price">${new Intl.NumberFormat('ru-RU').format(item.price)} ₽ <small>/ чел.</small></div>
      ${ownWorkshop ? `<div class="organizer-actions"><button class="edit-button" data-edit="${escapeHtml(item.id)}">Изменить</button><button class="delete-button" data-delete="${escapeHtml(item.id)}">Удалить</button></div>` : `<button class="book-button" data-book="${escapeHtml(item.id)}" ${item.remaining < 1 ? 'disabled' : ''}>${item.remaining > 0 ? 'Записаться' : 'Нет мест'}</button>`}</div>
    </div>
  </article>`;
}

async function loadWorkshops() {
  const params = new URLSearchParams(new FormData(form));
  params.set('page', state.page);
  params.set('limit', 9);
  grid.innerHTML = '<div class="empty-state"><h3>Накрываем стол…</h3><p>Собираем ближайшие встречи.</p></div>';
  try {
    const result = await request(`/workshops?${params}`);
    grid.innerHTML = result.data.length ? result.data.map(renderCard).join('') : '<div class="empty-state"><h3>Пока ничего не нашлось</h3><p>Попробуй другую кухню или сбрось фильтры.</p></div>';
    document.querySelector('#resultCount').textContent = result.meta.total === 0 ? 'Ни одной встречи не найдено' : `${workshopCountLabel(result.meta.total)} в расписании`;
    state.pages = result.meta.pages || 1;
    const pagination = document.querySelector('#pagination');
    pagination.hidden = state.pages <= 1;
    document.querySelector('#pageLabel').textContent = `${state.page} / ${state.pages}`;
    document.querySelector('#prevPage').disabled = state.page <= 1;
    document.querySelector('#nextPage').disabled = state.page >= state.pages;
  } catch (error) {
    grid.innerHTML = `<div class="empty-state"><h3>Не удалось загрузить расписание</h3><p>${escapeHtml(error.message)}. Проверь, что сервер запущен.</p></div>`;
    document.querySelector('#resultCount').textContent = 'Ошибка загрузки';
  }
}

function authModal(mode = 'login', errorMessage = '') {
  const isRegister = mode === 'register';
  showModal(`<div class="eyebrow"><span class="eyebrow-spark">✳</span> ${isRegister ? 'Добро пожаловать к столу' : 'Рады снова видеть'}</div>
    <h2 id="modalTitle">${isRegister ? 'Создадим аккаунт.' : 'С возвращением.'}</h2><p class="modal-intro">${isRegister ? 'Запишись на занятие — и скоро будем готовить вместе.' : 'Войди, чтобы управлять записями и выбирать встречи.'}</p>
    <div class="auth-tabs"><button class="auth-tab ${!isRegister ? 'active' : ''}" data-auth-mode="login">Войти</button><button class="auth-tab ${isRegister ? 'active' : ''}" data-auth-mode="register">Регистрация</button></div>
    <form class="form-stack" id="authForm">${isRegister ? '<label>Как тебя зовут<input name="name" autocomplete="name" minlength="2" maxlength="80" required /></label>' : ''}
      <label>Email<input name="email" type="email" autocomplete="email" required /></label><label>Пароль<input name="password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" minlength="${isRegister ? '8' : '1'}" required /></label>
      ${errorMessage ? `<div class="form-error" role="alert">${escapeHtml(errorMessage)}</div>` : ''}<button class="button button-primary" type="submit">${isRegister ? 'Создать аккаунт' : 'Войти'} <span>↘</span></button>
      <p class="form-help">Для доступа к роли организатора используйте учётную запись из настроек проекта.</p>
    </form>`);
  modalContent.querySelectorAll('[data-auth-mode]').forEach((button) => button.addEventListener('click', () => authModal(button.dataset.authMode)));
  modalContent.querySelector('#authForm').addEventListener('submit', submitAuth);
}

async function submitAuth(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const mode = data.name ? 'register' : 'login';
  const submit = event.currentTarget.querySelector('button[type="submit"]');
  submit.disabled = true;
  submit.textContent = 'Подождите…';
  try {
    const result = await request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(data) });
    saveSession(result.data);
    closeModal();
    showToast(`Привет, ${result.data.user.name.split(' ')[0]}!`);
    await loadWorkshops();
  } catch (error) {
    authModal(mode, error.message);
  }
}

function accountModal() {
  if (!state.session?.user) return authModal();
  const user = state.session.user;
  showModal(`<div class="eyebrow"><span class="eyebrow-spark">✳</span> Твой аккаунт</div><h2 id="modalTitle">Привет, ${escapeHtml(user.name.split(' ')[0])}.</h2><p class="modal-intro">${escapeHtml(user.email)}<br />${user.role === 'ORGANIZER' ? 'Организатор мастер-классов' : 'Участник встреч'}</p><button class="button button-primary" id="logoutButton" type="button">Выйти из аккаунта</button>`);
  modalContent.querySelector('#logoutButton').addEventListener('click', async () => {
    try { await request('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: state.session?.refreshToken }) }); } catch { /* Local sign-out still works if the API is offline. */ }
    clearSession(); closeModal(); await loadWorkshops(); showToast('Ты вышел из аккаунта');
  });
}

async function showBookings() {
  try {
    const response = await request('/bookings');
    const rows = response.data.map((booking) => `<article class="booking-row"><h3>${escapeHtml(booking.workshop.title)}</h3><p>${escapeHtml(fmtDate(booking.workshop.startsAt))} · ${escapeHtml(booking.workshop.venue)}</p><p>Статус: ${booking.status === 'CONFIRMED' ? 'место забронировано' : 'запись отменена'}</p>${booking.status === 'CONFIRMED' && booking.userId === state.session.user.id ? `<button data-cancel-booking="${escapeHtml(booking.id)}">Отменить запись</button>` : ''}</article>`).join('');
    showModal(`<div class="eyebrow"><span class="eyebrow-spark">✳</span> Личный столик</div><h2 id="modalTitle">Твои записи.</h2><p class="modal-intro">Все встречи, на которые ты записан.</p><div class="booking-list">${rows || '<div class="empty-state"><h3>Здесь пока пусто</h3><p>Самое время выбрать мастер-класс в расписании.</p></div>'}</div>`);
    modalContent.querySelectorAll('[data-cancel-booking]').forEach((button) => button.addEventListener('click', async () => {
      try { await request(`/bookings/${button.dataset.cancelBooking}`, { method: 'PATCH', body: JSON.stringify({ status: 'CANCELLED' }) }); showToast('Запись отменена'); await showBookings(); await loadWorkshops(); }
      catch (error) { showToast(error.message); }
    }));
  } catch (error) { showToast(error.message); }
}

function workshopForm(item) {
  const editing = Boolean(item);
  const localStart = item ? new Date(new Date(item.startsAt).getTime() - new Date(item.startsAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
  showModal(`<div class="eyebrow"><span class="eyebrow-spark">✳</span> ${editing ? 'Правим меню' : 'Новая встреча'}</div><h2 id="modalTitle">${editing ? 'Обновить мастер-класс.' : 'Пригласи за стол.'}</h2><p class="modal-intro">Расскажи, что будем готовить, и добавь детали встречи.</p>
    <form class="form-stack" id="workshopForm">
      <label>Название<input name="title" minlength="4" maxlength="120" required value="${escapeHtml(item?.title || '')}" /></label>
      <label>Описание<textarea name="description" minlength="20" maxlength="2000" required>${escapeHtml(item?.description || '')}</textarea></label>
      <label>Кухня<input name="cuisine" required value="${escapeHtml(item?.cuisine || '')}" placeholder="Например, Итальянская кухня" /></label>
      <label>Город<input name="city" required value="${escapeHtml(item?.city || 'Москва')}" /></label>
      <label>Место встречи<input name="venue" required value="${escapeHtml(item?.venue || '')}" /></label>
      <label>Дата и время<input name="startsAt" type="datetime-local" required value="${escapeHtml(localStart)}" /></label>
      <label>Длительность, минут<input name="durationMins" type="number" min="30" max="600" required value="${item?.durationMins || 120}" /></label>
      <label>Цена за участника, ₽<input name="price" type="number" min="0" max="1000000" required value="${item?.price || 3000}" /></label>
      <label>Количество мест<input name="capacity" type="number" min="1" max="100" required value="${item?.capacity || 10}" /></label>
      <label>Цвет иллюстрации<input name="coverColor" type="color" value="${escapeHtml(item?.coverColor || '#e85636')}" /></label>
      <div id="workshopError"></div><button class="button button-primary" type="submit">${editing ? 'Сохранить изменения' : 'Опубликовать встречу'} <span>↘</span></button>
    </form>`);
  modalContent.querySelector('#workshopForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true;
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    payload.startsAt = new Date(payload.startsAt).toISOString();
    for (const field of ['durationMins', 'price', 'capacity']) payload[field] = Number(payload[field]);
    try {
      await request(editing ? `/workshops/${item.id}` : '/workshops', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      closeModal(); showToast(editing ? 'Мастер-класс обновлён' : 'Встреча опубликована'); await loadWorkshops();
    } catch (error) {
      modalContent.querySelector('#workshopError').innerHTML = `<div class="form-error" role="alert">${escapeHtml(error.message)}</div>`; button.disabled = false;
    }
  });
}

async function handleGridClick(event) {
  const bookButton = event.target.closest('[data-book]');
  if (bookButton) {
    if (!state.session?.accessToken) { authModal('login'); showToast('Войди или зарегистрируйся, чтобы забронировать место'); return; }
    bookButton.disabled = true;
    try { await request('/bookings', { method: 'POST', body: JSON.stringify({ workshopId: bookButton.dataset.book }) }); showToast('Место твоё! Увидимся на кухне.'); await loadWorkshops(); }
    catch (error) { showToast(error.message); bookButton.disabled = false; }
    return;
  }
  const editButton = event.target.closest('[data-edit]');
  if (editButton) {
    try { const result = await request(`/workshops/${editButton.dataset.edit}`); workshopForm(result.data); }
    catch (error) { showToast(error.message); }
    return;
  }
  const deleteButton = event.target.closest('[data-delete]');
  if (deleteButton) {
    if (!window.confirm('Удалить этот мастер-класс? Записи участников тоже удалятся.')) return;
    try { await request(`/workshops/${deleteButton.dataset.delete}`, { method: 'DELETE' }); showToast('Мастер-класс удалён'); await loadWorkshops(); }
    catch (error) { showToast(error.message); }
  }
}

form.addEventListener('submit', (event) => { event.preventDefault(); state.page = 1; loadWorkshops(); });
document.querySelector('#clearFilters').addEventListener('click', () => { form.reset(); form.elements.city.value = ''; state.page = 1; loadWorkshops(); });
document.querySelector('#prevPage').addEventListener('click', () => { if (state.page > 1) { state.page--; loadWorkshops(); document.querySelector('#catalog').scrollIntoView(); } });
document.querySelector('#nextPage').addEventListener('click', () => { if (state.page < state.pages) { state.page++; loadWorkshops(); document.querySelector('#catalog').scrollIntoView(); } });
document.querySelector('#accountButton').addEventListener('click', accountModal);
document.querySelector('#myBookings').addEventListener('click', showBookings);
document.querySelector('#createWorkshop').addEventListener('click', () => workshopForm());
grid.addEventListener('click', handleGridClick);
document.querySelector('#modalClose').addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (event) => { if (event.target === modalBackdrop) closeModal(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !modalBackdrop.hidden) closeModal(); });

syncHeader();
loadWorkshops();
