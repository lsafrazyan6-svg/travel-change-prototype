const dayFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'short', timeZone: 'UTC'
});
const weekdayFormatter = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short', timeZone: 'UTC'
});
const monthFormatter = new Intl.DateTimeFormat('ru-RU', {
  month: 'long', timeZone: 'UTC'
});
const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const DAY = 86400000;
const dateFrom = value => new Date(value + 'T00:00:00Z');
const iso = date => date.toISOString().slice(0, 10);
const monthOf = date => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
const shiftMonth = (month, offset) =>
  new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + offset, 1));

export function formatTripDate(value, { weekday = false } = {}) {
  const date = dateFrom(value);
  if (!Number.isFinite(date.getTime())) return '';
  const day = dayFormatter.format(date).replace(/\.$/, '');
  return weekday ? day + ', ' + weekdayFormatter.format(date) : day;
}

export function tripCalendarField(trip, escape) {
  return `<div class="trip-date">
    <button type="button" class="input-box trip-date-field" data-date-toggle
      data-start="${escape(trip.dateRangeStart)}" data-end="${escape(trip.dateRangeEnd)}"
      aria-haspopup="dialog" aria-expanded="false" aria-controls="trip-calendar">
      <span class="trip-date-label">Когда</span>
      <span data-date-value>${escape(trip.dates)}</span>
    </button>
    <div class="trip-calendar" id="trip-calendar" role="dialog" aria-label="Даты командировки" hidden></div>
  </div>`;
}

export function installTripCalendar(app, onSelect) {
  let current;

  function close(restoreFocus = false) {
    if (!current) return;
    const { trigger, panel } = current;
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    current = null;
    if (restoreFocus) trigger.focus();
  }

  function draw() {
    const { panel, month, start, end, waiting } = current;
    const renderMonth = first => {
      const offset = (first.getUTCDay() + 6) % 7;
      const count = Math.round((shiftMonth(first, 1) - first) / DAY);
      const blanks = '<span aria-hidden="true"></span>'.repeat(offset);
      const cells = Array.from({ length: count }, (_, index) => {
        const date = new Date(first.getTime() + index * DAY);
        const key = iso(date);
        const edge = key === start || key === end;
        const between = Boolean(end && key > start && key < end);
        return `<button type="button" data-calendar-date="${key}" aria-pressed="${edge || between}"
          class="${edge ? 'range-edge ' + (start === end || !end ? '' : key === start ? 'range-start' : 'range-end') : between ? 'range-middle' : ''}"
          aria-label="${formatTripDate(key, {weekday:true})}, ${date.getUTCFullYear()}">${index + 1}</button>`;
      }).join('');
      return `<section class="trip-calendar-month"><h3>${monthFormatter.format(first)} ${first.getUTCFullYear()}</h3>
        <div class="trip-calendar-grid">${weekdays.map(day => `<span class="trip-calendar-weekday">${day}</span>`).join('')}
        ${blanks}${cells}</div></section>`;
    };
    panel.innerHTML = `<p class="visually-hidden" aria-live="polite">${waiting ? 'Выберите дату возвращения' : 'Выберите дату выезда'}</p>
      <div class="trip-calendar-controls">
        <button type="button" data-calendar-month="-1" aria-label="Предыдущий месяц">‹</button>
        <button type="button" data-calendar-month="1" aria-label="Следующий месяц">›</button>
      </div>
      <div class="trip-calendar-months">${renderMonth(month)}</div>`;
    const width = panel.offsetWidth;
    const rect = current.trigger.getBoundingClientRect();
    const left = Math.max(12, Math.min(rect.left, innerWidth - width - 12));
    panel.style.setProperty('--calendar-offset', `${left - rect.left}px`);
  }

  function focusDate(key) {
    const { panel } = current;
    const date = panel.querySelector(`[data-calendar-date="${key}"]`);
    const target = date?.getClientRects().length ? date : panel.querySelector('[data-calendar-date]');
    target?.focus({preventScroll:true});
  }

  app.addEventListener('click', event => {
    const trigger = event.target.closest('[data-date-toggle]');
    if (trigger) {
      const wasOpen = current?.trigger === trigger;
      close();
      if (wasOpen) return;
      const {start, end} = trigger.dataset;
      const panel = trigger.nextElementSibling;
      current = {trigger, panel, month:monthOf(dateFrom(start)), start, end, waiting:false};
      trigger.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      draw();
      focusDate(start);
      return;
    }
    if (!current?.panel.contains(event.target)) return;
    const navigation = event.target.closest('[data-calendar-month]');
    if (navigation) {
      const offset = Number(navigation.dataset.calendarMonth);
      current.month = shiftMonth(current.month, offset);
      draw();
      current.panel.querySelector(`[data-calendar-month="${offset}"]`).focus();
      return;
    }
    const key = event.target.closest('[data-calendar-date]')?.dataset.calendarDate;
    if (!key) return;
    if (!current.waiting) {
      current.start = key;
      current.end = '';
      current.waiting = true;
      draw();
      focusDate(key);
      return;
    }
    const [start, end] = [current.start, key].sort();
    const { trigger: field } = current;
    const label = `${formatTripDate(start, {weekday:true})} – ${formatTripDate(end, {weekday:true})}`;
    field.dataset.start = start;
    field.dataset.end = end;
    field.querySelector('[data-date-value]').textContent = label;
    close(true);
    onSelect({ dates:label, dateRangeStart:start, dateRangeEnd:end });
  });

  document.addEventListener('click', event => {
    const path = event.composedPath();
    if (current && !path.includes(current.panel) && !path.includes(current.trigger)) close();
  });
  document.addEventListener('keydown', event => {
    if (!current) return;
    if (event.key === 'Escape') {
      close(true);
      return;
    }
    const key = event.target.dataset.calendarDate;
    const offset = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7}[event.key];
    if (!key || !offset) return;
    event.preventDefault();
    const next = new Date(dateFrom(key).getTime() + offset * DAY);
    const nextKey = iso(next);
    if (!current.panel.querySelector(`[data-calendar-date="${nextKey}"]`)?.getClientRects().length) {
      current.month = monthOf(next);
      draw();
    }
    focusDate(nextKey);
  });
  window.addEventListener('resize', () => {
    if (current?.trigger.isConnected) draw();
    else close();
  });
  window.addEventListener('hashchange', () => close());
}
