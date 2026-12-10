import { installPickers } from './trip-pickers.js';
import { animateMascot } from './mascot.js';
import { formatTripDate, installTripCalendar, tripCalendarField } from './trip-calendar.js';
import { captureFlightLayout, playFlightLayout } from './flight-motion.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const notice = document.querySelector('#notification');
const assets = './assets/';
const price = amount => new Intl.NumberFormat('ru-RU').format(amount) + ' ₽';
const escape = text => String(text ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const picture = (file, alt = '', classes = '') => `<img src="${assets}${file}" alt="${escape(alt)}" class="${classes}">`;
const eventTitle = 'Стратегическая встреча с командой разработки';
const savedPurpose = 'Провести рабочую встречу с командой проекта в московском офисе компании. Обсудить текущий статус проекта, результаты выполненных задач и вопросы, требующие совместного решения. Согласовать план работ и сроки запуска следующего этапа, распределить задачи между участниками и определить ответственных. По итогам встречи зафиксировать принятые решения и договорённости.';
const purposes = ['Деловая встреча', 'Конференция', 'Обучение', 'Другая цель'];
const travelClasses = ['Эконом', 'Комфорт', 'Бизнес', 'Первый'];
const outbound = [
  { id:'s7-single', airline:'S7 Airlines', logo:'s7.svg', out:'18:45', in:'20:20', duration:'1ч в пути', price:7216, tag:'Самый быстрый', color:'blue' },
  { id:'aero-single', airline:'Аэрофлот', logo:'aeroflot.png', out:'20:45', in:'22:15', duration:'1ч 30м в пути', price:6300, tag:'Самый дешевый', color:'green' },
  { id:'pobeda-single', airline:'Победа', logo:'pobeda.png', out:'07:30', in:'09:10', duration:'1ч 40м в пути', price:4500 }
];
const recommendedOut = { ...outbound[0], id:'s7-set', duration:'1ч 40м в пути', price:18000 };
const recommendedBack = { id:'aero-set', airline:'Аэрофлот', logo:'aeroflot.png', out:'20:50', in:'22:20', duration:'1ч 35м в пути', price:13075, back:true };
const approvedBack = { ...recommendedBack, id:'pobeda-set', airline:'Победа', logo:'pobeda.png', duration:'1ч 40м в пути' };
const priceyFlight = { id:'premium', airline:'Победа', logo:'pobeda.png', out:'20:50', in:'22:10', duration:'1ч 20м в пути', price:30000 };
const returnFlights = [
  { ...recommendedBack, id:'aero-return', out:'18:30', in:'20:10', duration:'1ч 40м в пути', price:18000, tag:'Самый быстрый', color:'blue' },
  { ...recommendedBack, id:'aero-return-late', price:13075, tag:'Самый дешевый', color:'green' },
  approvedBack
];
const flights = new Map([...outbound,recommendedOut,recommendedBack,approvedBack,priceyFlight,...returnFlights].map(flight => [flight.id, flight]));
const hotels = [
  { id:'apartment', title:'Апартаменты Чак-чак хаус', rating:'9,6', reviews:'12 оценок', type:'Квартира', near:'в 5 минутах от офиса Т-Банк', address:'Ул Тихомирнова, д 1, Казань, Россия', cost:7637, photo:'hotel-apartment.png' },
  { id:'bulgar', title:'Отель булгар', rating:'9,0', reviews:'1 515 оценок', type:'Отель', near:'3 км от центра', address:'Казань', cost:7500, photo:'hotel-bulgar.png' },
  { id:'kroll', title:'Кроллидром', rating:'9,0', reviews:'359 оценок', type:'Отель', near:'1000 м от центра', address:'Улица Щапова, д. 1, Казань, Россия', cost:1923, photo:'hotel-kroll.png' },
  { id:'cosmos', title:'Cosmos Казань Отель', rating:'9,0', reviews:'142 оценки', type:'Отель', near:'1000 м от центра', address:'Казань', cost:22680, photo:'hotel-cosmos.png' }
];
const help = [
  ['Что такое суточные?', 'Суточные покрывают повседневные расходы во время командировки.'],
  ['О доплатах в командировках в выходные дни', 'Если поездка выпадает на выходные, уточните порядок оплаты у руководителя или в бухгалтерии.'],
  ['Что такое авансовый отчет?', 'После командировки в отчёте указывают расходы и прикладывают чеки.']
];
const createDraft = () => ({
  city:'Казань', dates:'21 дек, пн – 23 дек, ср', purpose:purposes[0], note:'', via:'', complex:false,
  dateRangeStart:'2026-12-21', dateRangeEnd:'2026-12-23',
  out:null, back:null, hotel:null, service:'Комфорт', sort:'Лучшее', hotelMax:'Цена', direct:false
});
let draft = createDraft();
let application = {
  ...createDraft(), note:savedPurpose, out:recommendedOut.id, back:approvedBack.id,
  hotel:'kroll', status:'approved'
};
let editing = false;
let editBase = null;
let replaceDirection = null;
let flightLeg = 'out';
const chosenFlightLegs = new Set();
let compare = false;
let hotelPreview = 0;
let postBudgetRoute = 'review';
let budgetReplacement = recommendedOut.id;
let hadBudgetChange = false;
let disposeMascot = null;
let noticeTimer = null;
let focusAfterNavigation = null;
let forceBudgetAfterHotel = false;
const knownRoutes = new Set(['home','start','flights','hotel','review','request','edit']);

function route() {
  const value = location.hash.slice(1);
  return knownRoutes.has(value) ? value : 'home';
}

function go(destination) {
  if (destination === route()) {
    render();
    return;
  }
  focusAfterNavigation = destination;
  location.hash = destination;
}

function iconButton(closeAction = 'close-dialog') {
  return `<button type="button" class="budget-close" data-action="${closeAction}" aria-label="Закрыть">${picture('close.svg')}</button>`;
}

function button(label, action, classes = '', value = '') {
  return `<button type="button" class="btn ${classes}" data-action="${action}"${value ? ` data-value="${escape(value)}"` : ''}>${escape(label)}</button>`;
}

function back(destination) {
  return `<a class="back" href="#${destination}" aria-label="Назад">${picture('back-arrow.svg')}</a>`;
}

function stepper(step) {
  const labels = ['Направление','Рейсы','Отель','Финальные детали'];
  return `<div class="stepper">
    ${picture(step===4?'stepper-4-blend.png':`stepper-${step}.svg`)}
    <ol class="visually-hidden" aria-label="Шаги заявки">
      ${labels.map((label, i) => `<li${i+1===step?' aria-current="step"':''}>${label}</li>`).join('')}
    </ol>
  </div>`;
}

function status(kind = application.status) {
  const entries = {
    approved:['Согласовано','status-todo.svg'],
    review:['На рассмотрении','in-review.svg'],
    pending:['На повторном согласовании','status-progress.svg'],
    editing:['Включен режим редактирования','edit-paused.svg']
  };
  const [label, image] = entries[kind];
  return `<div class="status ${kind}">${picture(image)}<span class="status-label">${label}</span></div>`;
}

function home() {
  return `<div class="home-grid" data-figma="444:12499">
    <div class="stack home-primary">
      <section class="tile create-tile">
        ${picture('home-star.png')}
        <h1>Заявка<br>на командировку</h1>
        ${button('Создать','new','primary')}
      </section>
      <button type="button" class="tile home-status" data-action="view-request">
        ${status(application.status === 'approved' ? 'review' : application.status)}
        <span>Конференция (2 дня)</span><span class="muted">Казань · 23 дек</span>
      </button>
      <section class="tile help">
        <div class="inline-title"><h2>Помощь</h2>${button('Все','help-all','ghost pill')}</div>
        <div class="help-list">${help.map(([question],i) => `<button type="button" class="btn" data-action="help" data-value="${i}"><span>${i===1?'О доплатах в командировках<br>в выходные дни':escape(question)}</span>${picture('chevron.svg')}</button>`).join('')}</div>
      </section>
    </div>
    <div class="stack home-secondary">
      <section class="tile tile-head home-section-title"><h2>Командировки</h2><a href="#request">Все</a></section>
      <button type="button" class="tile trip-summary" data-action="view-request">
        <div class="calendar-icon"><small>Дек</small><strong>21</strong><small>Пн</small></div>
        <div class="trip-summary-copy"><p>Собрание дизайн-лидов разных департаментов Т-Банка, Казань</p><p class="muted"><strong>Участники:</strong> Вы, Ветлугин Иван,<br>Бондарчук Ольга, Елизавета Роднина</p></div>
      </button>
      <section class="tile tile-head home-section-title"><h2>Поручения и приглашения в командировки</h2><a href="#request">Все</a></section>
      <button type="button" class="invite" data-action="view-request">
        ${picture('moscow.png')}
        <span class="invite-title">Стратегическая встреча<br>с командой разработки</span>
        <div class="invite-details"><strong>Москва,<br>21 дек – 23 дек</strong><p>Ветлугин Иван Сергеевич</p></div>
      </button>
    </div>
  </div>`;
}

function directionForm(value = draft) {
  return `<div class="form-area">
    <section class="form-section">
      <h2>Направление</h2>
      <div class="field-row">
        <div class="picker input-box"><label for="city">Куда</label><input id="city" name="city" data-field="city" value="${escape(value.city)}" autocomplete="off" aria-controls="city-list" aria-expanded="false" required>
          <div id="city-list" class="picker-list" hidden>${[['Казань','KZN'],['Москва','MOW'],['Санкт-Петербург','LED']].map(([city,code])=>`<button type="button" data-choice="${city}" aria-pressed="${city===value.city}"><span>${city}<small>Россия</small></span><small>${code}</small></button>`).join('')}</div></div>
        ${tripCalendarField(value, escape)}
      </div>
      ${value.complex ? '<div class="input-box" style="margin-top:12px"><label for="via">Через город</label><input id="via" name="via" data-field="via" value="' + escape(value.via) + '"></div>' : ''}
      <button type="button" class="route-link" data-action="complex" aria-expanded="${value.complex}">${picture('route-accent.svg')}Сложный маршрут</button>
    </section>
    <section class="form-section">
      <h2>О командировке <small aria-hidden="true">*</small></h2>
      <label for="purpose" class="field-label">Цель поездки</label>
      <div class="picker purpose-picker"><button type="button" class="select-box" id="purpose" data-field="purpose" value="${escape(value.purpose)}" aria-expanded="false" aria-controls="purpose-list">${escape(value.purpose)} <span aria-hidden="true">⌄</span></button>
      <div id="purpose-list" class="picker-list" hidden>${purposes.map(purpose=>`<button type="button" data-choice="${purpose}" aria-pressed="${purpose===value.purpose}">${purpose}</button>`).join('')}</div></div>
      <div class="form-note-wrap"><textarea class="form-note" id="note" name="note" data-field="note" aria-label="Задачи командировки" placeholder="Расскажите подробнее какие именно задачи, на каком объекте или мероприятии вы планируете решать.&#10;Это войдет в основу вашей служебной записки.">${escape(value.note)}</textarea><span aria-hidden="true">*</span></div>
    </section>
  </div>`;
}

function start() {
  return `<div data-figma="444:10756">
    ${back('home')}${stepper(1)}
    <h1 class="flow-title">Новая заявка на командировку</h1>
    <form id="trip-form">
      ${directionForm()}
      <div class="right-actions form-cta"><button class="btn primary large" type="submit">К выбору рейсов</button></div>
    </form>
  </div>`;
}

function flightDetails() {
  return `<details class="flight-details"><summary>Подробнее ${picture('chevron.svg')}</summary><p class="muted small">Прямой рейс. Ручная кладь включена.</p></details>`;
}

function flightCard(flight, { compact = false, action = '', label = 'Выбрать', includeTag = false } = {}) {
  if (!flight) return '';
  const destination = flight.back ? 'Обратно в Москву' : 'В ' + (draft.city || 'Казань');
  const trip = route() === 'request' ? application : draft;
  const travelDate = formatTripDate(flight.back ? trip.dateRangeEnd : trip.dateRangeStart) || (flight.back ? '23 дек' : '21 дек');
  const target = (action === 'replace-flight' || action === 'revise-flight') ? (flight.back ? 'back' : 'out') : flight.id;
  return `<article class="flight-card${action?' with-action':''}">
    ${includeTag&&flight.tag?`<span class="tag top ${flight.color}">${flight.tag}</span>`:''}
    <div>
      <div class="flight-airline">${picture(flight.logo)}<span>${flight.airline}</span></div>
      ${compact ? '' : `<p class="flight-route">${escape(destination)}<span aria-hidden="true">•</span>${escape(travelDate)}</p>`}
      <div class="clock-row">
        <div><strong>${flight.out}</strong><p class="airport">LED</p></div><span class="clock-line"></span><div><strong>${flight.in}</strong><p class="airport">VKO</p></div>
      </div>
    </div>
    <div class="flight-info"><span class="small">${flight.duration}</span><span class="muted">Прямой</span>${flightDetails()}</div>
    <div class="flight-price"><span class="flight-fare">${price(flight.price)}</span><div class="flight-baggage">${picture('baggage.svg')}${picture('baggage-none.svg')}</div></div>
    ${action ? button(label,action,'',target) : ''}
  </article>`;
}

function manualFlights() {
  const returning = flightLeg === 'back';
  const outboundChoices = [...outbound];
  if (draft.service === 'Бизнес') outboundChoices.unshift(priceyFlight);
  const ordered = options => draft.sort === 'Сначала дешевле' ? [...options].sort((a,b)=>a.price-b.price) : options;
  const panel = (leg, choices) => {
    const inbound = leg === 'back';
    const active = leg === flightLeg;
    const city = draft.city || 'Казань';
    const label = inbound ? `${city} – Москва` : `Москва – ${city}`;
    const selectedDate = formatTripDate(inbound ? draft.dateRangeEnd : draft.dateRangeStart, { weekday:true });
    return `<div data-flight-panel="${leg}" data-active="${active}" data-flight-clip="${!active && !inbound ? 73.2 : 0}">
      <div ${active ? '' : 'inert aria-hidden="true"'}>
        <h3 class="manual-flight-heading" tabindex="-1">${picture('plane.svg')}${escape(label)}</h3>
        <p class="small">${escape(selectedDate || (inbound ? '23 дек, ср' : '21 дек, пн'))}</p>
        <div class="manual-flight-list">${ordered(choices).map(flight=>`<div class="tile">${flightCard(flight,{compact:true,action:'choose-flight',includeTag:true})}</div>`).join('')}</div>
      </div>
    </div>`;
  };
  return `<section>
    <h2>Подобрать свои рейсы</h2>
    <div class="section-row">
      <div><p class="flight-class-label">Класс обслуживания</p>
        <div class="chips" aria-label="Класс обслуживания">${travelClasses.map(value=>`<button type="button" class="chip ${draft.service===value?'active':''}" aria-pressed="${draft.service===value}" data-action="flight-class" data-value="${value}">${value}</button>`).join('')}</div>
      </div>
      <div class="filters">${filterControl('flight-filters')}${sortControl('flight-sort',draft.sort)}</div>
    </div>
    <div class="flight-columns ${editing ? 'single-leg' : 'flight-route-deck'} ${returning||editing?'return-step':''}">
      ${!editing || !returning ? panel('out',outboundChoices) : ''}
      ${!editing || returning ? panel('back',returnFlights) : ''}
      ${returning && !editing ? '<button type="button" class="flight-route-preview" data-action="return-outbound" aria-label="Вернуться к выбору рейса в Казань"></button>' : ''}
    </div>
  </section>`;
}

function sortControl(field, value) {
  return `<select class="filter-select" aria-label="Сортировка" data-field="${field}"><option${value==='Лучшее'?' selected':''}>Лучшее</option><option${value==='Сначала дешевле'?' selected':''}>Сначала дешевле</option></select>`;
}

function filterControl(action) {
  return `<button type="button" class="btn filter-trigger" data-action="${action}">${picture('filter.svg')}Фильтры</button>`;
}

function flightsPage() {
  const selected = !editing && chosenFlightLegs.has('out') && chosenFlightLegs.has('back');
  const outboundFlight = selected ? flights.get(draft.out) : recommendedOut;
  const inboundFlight = selected ? flights.get(draft.back) : recommendedBack;
  return `<div data-figma="${selected?'444:13207':'444:10991'}">
    ${back(editing?'edit':'start')}${stepper(2)}
    <h1 class="flow-title">Можно выбрать готовый набор<br>рейсов или подобрать свои</h1>
    ${selected?`<p class="manual-selected">${picture('flight-selected-check.svg')}Рейсы, которые вы выбрали</p>`:''}
    <section class="tile flights-recommended ${selected?'is-selected':''}" aria-label="${selected?'Выбранные рейсы':'Готовый набор'}">
      ${selected?'':'<span class="tag top">Готовый набор</span>'}
      ${flightCard(outboundFlight,selected?{action:'revise-flight',label:'Заменить'}:{})}
      ${flightCard(inboundFlight,selected?{action:'revise-flight',label:'Заменить'}:{})}
      <div class="right-actions">
        ${selected?button('Передумал, хочу готовый набор','reset-flight-set','pill')+button('К выбору отеля','flights-next','primary pill'):button(editing?'Выбрать этот рейс':'Выбрать готовый набор','flight-set','primary pill')}
      </div>
    </section>
    ${manualFlights()}
  </div>`;
}

function hotelCard(hotel, recommended = false) {
  const photo = hotel.id === 'apartment' && hotelPreview ? 'hotel-bedroom.png' : hotel.photo;
  const contents = `${picture(photo,hotel.title,'hotel-photo')}
    ${recommended ? `<span class="tag top">Лучший вариант</span><button type="button" class="photo-next" data-action="hotel-photo" aria-label="Следующая фотография">${picture('chevron.svg')}</button>` : ''}
    <div class="hotel-body">
      <p>${hotel.title}</p>
      <p class="hotel-meta muted"><span class="rating">${hotel.rating}</span>${hotel.reviews} · ${hotel.type}</p>
      <p class="muted">Казань · ${hotel.near}</p>
      <div class="hotel-price"><strong>${price(hotel.cost)}</strong>${recommended ? button('Выбрать этот вариант','choose-hotel','primary pill',hotel.id) : ''}</div>
    </div>`;
  return recommended ? `<article class="hotel-card recommended">${contents}</article>` : `<button type="button" class="hotel-card" data-action="choose-hotel" data-value="${hotel.id}">${contents}</button>`;
}

function hotelsPage() {
  const locations = {
    suvar: ['Ближайшие отели к ИТ-хабу Т-Банка в БЦ «Suvar Plaza»', ['apartment','bulgar','kroll','cosmos']],
    firstHub: ['Рядом с первым ИТ-хабом Т-Банка', ['bulgar','apartment','kroll','cosmos']],
    kazanOffice: ['Рядом с офисом Т-Банка на Гладилова, 54', ['cosmos','kroll','apartment','bulgar']],
    center: ['Ближе к центру', ['kroll','cosmos']],
    station: ['Ближе к вокзалу Казань-Пассажирская', ['kroll','cosmos','apartment']],
    airport: ['Удобнее добраться до аэропорта', ['cosmos','bulgar','apartment']]
  };
  const location = draft.hotelLocation || 'suvar';
  const [locationLabel, ranking] = locations[location];
  const min = draft.hotelMin ?? 1031;
  const max = draft.hotelMaxAmount ?? 336168;
  let choices = ranking.map(id => hotels.find(hotel => hotel.id === id)).filter(hotel =>
    (location !== 'suvar' || hotel.id !== 'apartment') && hotel.cost * 2 >= min && hotel.cost * 2 <= max);
  if (draft.hotelSort === 'Сначала дешевле') choices.sort((a,b)=>a.cost-b.cost);
  const hasRecommendation = location === 'suvar' && hotels[0].cost * 2 >= min && hotels[0].cost * 2 <= max;
  const priceLabel = draft.hotelMin !== undefined ? `${price(min)} – ${price(max)}` : 'Цена';
  return `<div data-figma="444:11415">
    ${back(editing?'edit':'flights')}${stepper(3)}
    <div class="hotel-title-space">
      <h1 class="flow-title" style="margin-bottom:0">${hasRecommendation?'Подобрали для вас<br>ближайший отель к офису':'Подберите отель<br>для командировки'}</h1>
      <div class="hotel-optout">${button('Не бронировать отель','skip-hotel')}<span class="hotel-ask" aria-hidden="true">${picture('hotel-star.png')}<span class="hotel-question">Точно не хотите?</span></span></div>
    </div>
    ${hasRecommendation ? `<div class="hotel-top">
      ${hotelCard(hotels[0],true)}
      <button type="button" class="hotel-map" data-action="map">${picture('hotel-map.png')}${picture('map-route.svg','','map-route')}${picture('hotel-pin.svg','','map-hotel-pin')}<span class="map-office" aria-hidden="true"><span class="brand-mark">${picture('avatar.png')}</span></span><span class="map-expand">${picture('map-expand.svg')}</span><span class="map-label">${picture('location.svg')}На карте</span></button>
    </div>` : ''}
    <section class="hotel-alternatives${hasRecommendation?'':' without-recommendation'}">
      <h2>${hasRecommendation?'Другие варианты':'Варианты отелей'}</h2>
      <div class="section-row">
        <details class="hotel-price-filter">
          <summary class="filter-select">${priceLabel}</summary>
          <form class="hotel-price-menu" id="hotel-price-form">
            <h3>Цена за 2 ночи</h3>
            <div class="hotel-range-fields">
              <label>От<input type="text" name="min" inputmode="numeric" value="${price(min)}" required></label>
              <label>До<input type="text" name="max" inputmode="numeric" value="${price(max)}" required></label>
            </div>
            <p class="hotel-range-error" role="status"></p>
            <button type="submit" class="btn primary">Применить</button>
          </form>
        </details>
        <div class="filters">${filterControl('hotel-filters')}${sortControl('hotel-sort',draft.hotelSort || 'Лучшее')}</div>
      </div>
      <details class="hotel-locator">
        <summary class="btn ghost">${locationLabel} ${picture('chevron.svg')}</summary>
        <div class="hotel-location-menu">
          ${Object.entries(locations).map(([id,[label]]) => `<button type="button" data-action="hotel-location" data-value="${id}" aria-pressed="${id===location}">${label}</button>`).join('')}
        </div>
      </details>
      ${choices.length ? '' : '<p class="muted hotel-empty">По этим параметрам ничего не нашлось. Попробуйте изменить цену или расположение.</p>'}
      <div class="hotel-options">${choices.map(hotel=>hotelCard(hotel)).join('')}</div>
    </section>
  </div>`;
}

function hotelSummary(id, editingHotel = false, approval = false) {
  const hotel = hotels.find(item=>item.id===id);
  if (!hotel && !editingHotel && !approval) return `<section class="tile no-hotel hotel-review-offer">
    ${picture('hotel-star.png')}
    <div><h2>Без отеля</h2><p class="muted">Планы изменились? Можно ещё выбрать отель для поездки.</p></div>
    <a class="btn primary" href="#hotel">К выбору отеля</a>
  </section>`;
  if (!hotel) return `<div class="tile no-hotel inline-title"><span>Без отеля</span>${editingHotel?button('Выбрать отель','replace-hotel'):''}</div>`;
  const pictures = hotel.id === 'apartment' ? [hotel.photo,'hotel-bedroom.png'] : [hotel.photo];
  return `<section class="tile summary-hotel">
    ${approval ? `<div class="overview-title muted">${picture('hotel-key.svg')}Отель</div>` : ''}
    <div class="inline-title">
      <div class="hotel-summary-title"><strong>${hotel.title}</strong><span class="rating">${hotel.rating}</span></div>
      ${editingHotel ? button('Заменить','replace-hotel','wide') : ''}
    </div>
    <p class="muted hotel-caption">${hotel.address}</p>
    <p>${approval?`${price(hotel.cost)} за ночь`:`${price(hotel.cost*2)} / 2 ночи`}</p>
    <div class="hotel-summary-bottom">
      <div><strong>Стандарт</strong><p>Отложенная оплата　　Питание не включено</p>${approval?'<p class="small">Бесплатная отмена до 11 дек</p>':''}</div>
      <div class="room-photos">${pictures.map(file=>picture(file,hotel.title)).join('')}</div>
    </div>
    ${approval?`<div class="right-actions">${button('Скачать ваучер','document','primary pill','voucher')}</div>`:''}
  </section>`;
}

function documentSection() {
  return `<section>
    <h2>Отправляется вместе с заявкой</h2>
    <p class="muted document-copy">Сформированы на основе ваших ответов и будут отправлены на рассмотрение</p>
    <button class="document-card" type="button" data-action="document" data-value="memo"><span>PDF<br><small class="muted">0.7 MB</small></span><span>Служебная<br>записка</span></button>
  </section>`;
}

function review() {
  const out = flights.get(draft.out) || recommendedOut;
  const inbound = flights.get(draft.back) || approvedBack;
  const selectedHotel = hotels.find(hotel=>hotel.id===draft.hotel);
  const total = out.price + inbound.price + (selectedHotel ? selectedHotel.cost * 2 : 0);
  return `<div class="review-screen" data-figma="448:22688">
    ${back('hotel')}${stepper(4)}
    <h1 class="flow-title">Финальные детали</h1>
    ${hadBudgetChange?`<p class="review-label">${picture('approved.svg')}Уложились в лимит</p>`:''}
    <div class="stack">
      <div class="tile flight-group">${flightCard(out)}${flightCard(inbound)}</div>
      ${hotelSummary(draft.hotel)}
    </div>
    <div class="review-foot">
      ${documentSection()}
      <div class="review-total"><span>Итого:</span><strong>${price(total)}</strong>${button('Отправить на рассмотрение','submit-request','primary large')}</div>
    </div>
  </div>`;
}

function eventCard(value = application, withPerson = false) {
  const startDate = formatTripDate(value.dateRangeStart || '2026-12-21');
  const endDate = formatTripDate(value.dateRangeEnd || '2026-12-23');
  const length = Math.max(1, Math.round((Date.parse(value.dateRangeEnd || '2026-12-23') - Date.parse(value.dateRangeStart || '2026-12-21')) / 86400000) + 1);
  const day = new Intl.PluralRules('ru').select(length);
  const duration = `${length} ${day==='one'?'день':day==='few'?'дня':'дней'}`;
  return `<section class="tile event-card">
    <h2>${eventTitle}</h2>
    <div class="event-people muted">${withPerson?picture('event-person.svg'):''}<p><span>Участники:</span> Ветлугин Иван,<br>Бондарчук Ольга, Елизавета Роднина</p></div>
    <div class="event-timeline">
      <div class="event-endpoint"><p>${escape(startDate)}</p><p class="muted">Москва</p></div>
      <span class="line" aria-hidden="true"></span>
      <div class="event-duration muted"><span>${duration}</span>${picture('event-bag.svg')}</div>
      <span class="line" aria-hidden="true"></span>
      <div class="event-endpoint"><p>${escape(endDate)}</p><p class="muted">Санкт-Петербург</p></div>
    </div>
  </section>`;
}

function requestPage() {
  const out = flights.get(application.out) || recommendedOut;
  const inbound = flights.get(application.back) || approvedBack;
  return `<div class="request-screen" data-figma="${application.status==='pending'?'448:23086':'444:12004'}">
    ${back('home')}
    <div class="request-header">
      <div><h1>Заявка № 102202</h1>${status()}</div>
      ${button('Изменить командировку','edit-request')}
    </div>
    <div class="stack">
      ${eventCard(application, true)}
      <section class="tile flight-group request-flight-group">
        <h2 class="overview-title">${picture('plane.svg')}Авиарейсы</h2>
        ${flightCard(out)}${flightCard(inbound)}
        <div class="right-actions">${button('Скачать билеты','document','primary pill','tickets')}</div>
      </section>
      ${hotelSummary(application.hotel,false,true)}
    </div>
    <div class="review-foot">${documentSection()}</div>
    <section class="instructions">
      <div class="instructions-grid">
        <div class="instructions-copy">
          <h2>Что нужно делать после командировки?</h2>
          <p class="muted">В течение 3-х рабочих дней после командировки нужно:</p>
          <ol>
            <li>Создать авансовый отчет, в котором будут описаны ваши траты (нужно прикрепить чеки). Все дополнительные траты свыше аванса будут возмещены компанией.</li>
            <li>Составить служебную записку<br>об итогах командировки и достигнутых целях.</li>
            <li>Отправить документы<br>через форму в бухгалтерию.</li>
            <li>Все это можно сделать в специальной форме, которая будет доступна после окончания командировки.</li>
          </ol>
        </div>
        <button class="btn" type="button" disabled>К форме</button>
      </div>
      <h2 class="guide-title">${picture('guide.svg')}Памятка</h2>
      <div class="policy-grid">
        <div class="tile"><h3>Командировка<br>в выходные</h3><p class="muted">Если ваша командировка выпадает<br>на выходные, она оплачивается<br>в двойном размере (или в одинарном размере + отгул по выбору работника).</p></div>
        <div class="tile"><h3>Внезапная отмена<br>поездки</h3><p class="muted">Если командировку отменили<br>не по вине сотрудника, компания сама берет на себя штрафы за возврат билетов и отмену брони отеля.</p></div>
        <div class="tile"><h3>Если у вас остались вопросы</h3><p class="muted">Обращайтесь к тревел-координаторам, руководителям или в бухгалтерию.</p></div>
      </div>
    </section>
  </div>`;
}

function editPage() {
  const value = compare ? editBase : draft;
  const out = flights.get(value.out) || recommendedOut;
  const inbound = flights.get(value.back) || approvedBack;
  return `<div class="edit-screen" data-figma="444:12272">
    <div class="request-header">
      <div><h1>Заявка № 102202</h1>${status('editing')}</div>
      ${button('Отменить редактирование','cancel-edit','large')}
    </div>
    ${eventCard(value)}
    <section class="edit-section">${directionForm(value)}</section>
    <div class="stack edit-summary" id="edit-options">
      <div class="tile flight-group">${flightCard(out,{action:'replace-flight',label:'Заменить'})}${flightCard(inbound,{action:'replace-flight',label:'Заменить'})}</div>
      ${hotelSummary(value.hotel,true)}
    </div>
    <div class="right-actions edit-compare"><button type="button" class="btn pill compare-button" data-action="compare">${picture('compare-hand.svg')}Удерживайте для сравнения</button></div>
    <div class="right-actions" style="margin-top:10px">${button('Отправить на согласование','confirm-edit','primary large')}</div>
  </div>`;
}

function budgetTicket(flight, old) {
  const times = `${flight.out} – ${flight.in}`;
  const date = new Date(`${draft.dateRangeStart || '2026-12-21'}T00:00:00Z`);
  const travelDate = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(date);
  const destination = escape(draft.city || 'Казань');
  return `<div class="budget-ticket ${old?'old':''}">
    ${picture(flight.logo, flight.airline)}
    <div><p>${old?`<s>${times}</s>`:times}</p><p class="muted">Москва – ${destination}</p></div>
    <div class="budget-date"><p>${old?`<s>${travelDate}</s>`:travelDate}</p><p class="muted">прямой</p></div>
  </div>`;
}

function openDialog(html,className = '') {
  if (dialog.open) dialog.close();
  disposeMascot?.();
  disposeMascot = null;
  dialog.className = className;
  dialog.innerHTML = html;
  dialog.showModal();
}

function messageDialog(title, body, actions = button('Закрыть','close-dialog')) {
  openDialog(`<div class="dialog-copy"><h2 id="dialog-title">${escape(title)}</h2><p class="muted">${escape(body)}</p></div><div class="dialog-actions">${actions}</div>`);
}

function openBudget(to, oldFlight = priceyFlight, replacement = recommendedOut) {
  postBudgetRoute = to;
  budgetReplacement = replacement.id;
  openDialog(`${iconButton()}<div class="budget-head">
    <div class="budget-star"><canvas aria-hidden="true"></canvas></div>
    <div><h2 id="dialog-title">Бюджет превышен на 12 000 ₽</h2><p class="muted">Можно выбрать другой билет<br>в Казань и продолжить оформление</p></div></div>
    <div class="budget-body">${budgetTicket(oldFlight,true)}${budgetTicket(replacement,false)}
      <div class="right-actions">${button('Заменить билет и продолжить','apply-budget','primary pill')}</div>
    </div>`, 'budget-dialog');
  const cta = dialog.querySelector('[data-action="apply-budget"]');
  disposeMascot = animateMascot(dialog.querySelector('canvas'), cta);
}

function handleHotel(id) {
  draft.hotel = id;
  const destination = editing ? 'edit' : 'review';
  if (forceBudgetAfterHotel) {
    openBudget(destination, flights.get(draft.out), flights.get('pobeda-single'));
  } else if (draft.out === priceyFlight.id) {
    openBudget(destination);
  } else {
    go(destination);
  }
}

function notify(message) {
  clearTimeout(noticeTimer);
  notice.innerHTML = `<span aria-hidden="true">✓</span>${escape(message)}`;
  notice.hidden = false;
  noticeTimer = setTimeout(()=>{ notice.hidden = true; },3600);
}

function render(options = {}) {
  const view = route();
  const top = window.scrollY;
  const views = { home, start, flights:flightsPage, hotel:hotelsPage, review, request:requestPage, edit:editPage };
  app.innerHTML = views[view]();
  if (options.keepScroll) window.scrollTo(0,top);
  else window.scrollTo(0,0);
  if (focusAfterNavigation === view) {
    const heading = app.querySelector('h1');
    heading?.setAttribute('tabindex','-1');
    heading?.focus({preventScroll:true});
    focusAfterNavigation = null;
  }
}

function redraw() { render({keepScroll:true}); }

function changeFlightLeg(leg) {
  const previous = captureFlightLayout(app);
  flightLeg = leg;
  redraw();
  playFlightLayout(app, previous);
  app.querySelector('[data-active="true"] .manual-flight-heading')?.focus({preventScroll:true});
}

function newRequest() {
  editing = false;
  draft = createDraft();
  flightLeg = 'out';
  chosenFlightLegs.clear();
  forceBudgetAfterHotel = false;
  replaceDirection = null;
  hadBudgetChange = false;
  hotelPreview = 0;
  go('start');
}

function showDocument(kind) {
  const title = kind==='tickets'?'Авиабилеты':kind==='voucher'?'Ваучер отеля':'Служебная записка';
  const text = kind==='memo'
    ? (route()==='review'?draft.note:application.note) || `Цель поездки: ${draft.purpose}. Направление: ${draft.city}.`
    : kind==='tickets'
      ? [flights.get(application.out),flights.get(application.back)].filter(Boolean).map(flight=>`${flight.airline}: ${flight.out} – ${flight.in}`).join(' · ')
      : (hotels.find(hotel=>hotel.id===application.hotel)?.address || 'Отель не бронировался');
  messageDialog(title,text);
}

function updateApplication(isEdit) {
  application = { ...draft, status:isEdit?'pending':'review' };
  editing = false;
  compare = false;
  if (dialog.open) dialog.close();
  go('request');
  notify(isEdit?'Ваши изменения по заявке успешно отправлены':'Заявка отправлена на рассмотрение');
  if (isEdit) {
    const sent = application;
    setTimeout(()=>{
      if (application !== sent || editing) return;
      application.status = 'approved';
      if (route()==='request' || route()==='home') redraw();
    },9500);
  }
}

const actions = {
  new: newRequest,
  'view-request': ()=>go('request'),
  complex: ()=>{ draft.complex = !draft.complex; redraw(); },
  'flight-class': value=>{
    if (value === 'Первый') return;
    draft.service = value;
    redraw();
  },
  'flight-set': ()=>{
    if (editing) {
      draft[replaceDirection] = replaceDirection==='back'?recommendedBack.id:recommendedOut.id;
      go('edit');
      return;
    }
    draft.out = recommendedOut.id;
    draft.back = recommendedBack.id;
    chosenFlightLegs.clear();
    flightLeg = 'out';
    forceBudgetAfterHotel = true;
    go('hotel');
  },
  'choose-flight': value=>{
    if (editing) {
      draft[replaceDirection] = value;
      if (value === priceyFlight.id) openBudget('edit');
      else go('edit');
    } else {
      forceBudgetAfterHotel = false;
      draft[flightLeg] = value;
      chosenFlightLegs.add(flightLeg);
      if (flightLeg === 'out' && !chosenFlightLegs.has('back')) changeFlightLeg('back');
      else if (flightLeg === 'back') changeFlightLeg('out');
      else redraw();
    }
  },
  'flights-next': ()=>go('hotel'),
  'reset-flight-set': ()=>{
    chosenFlightLegs.clear();
    draft.out = null;
    draft.back = null;
    flightLeg = 'out';
    forceBudgetAfterHotel = false;
    render();
  },
  'return-outbound': ()=>changeFlightLeg('out'),
  'revise-flight': direction=>{
    changeFlightLeg(direction);
    app.querySelector('[data-active="true"] .manual-flight-heading')?.scrollIntoView({
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth', block:'start'
    });
  },
  'flight-filters': ()=>messageDialog('Фильтры','Показаны только прямые рейсы.',button('Готово','close-dialog','primary')),
  'hotel-filters': ()=>{
    const filter = app.querySelector('.hotel-price-filter');
    filter.open = true;
    filter.querySelector('input').focus();
  },
  'hotel-location': location=>{
    draft.hotelLocation = location;
    redraw();
    app.querySelector('.hotel-locator summary')?.focus({preventScroll:true});
  },
  'hotel-photo': ()=>{ hotelPreview = (hotelPreview+1)%2; redraw(); },
  'choose-hotel': handleHotel,
  'skip-hotel': ()=>openDialog(`<div class="dialog-copy"><h2 id="dialog-title">Точно не нужно?</h2><p class="muted">Вы сможете выбрать отель до отправки заявки.</p></div><div class="dialog-actions">${button('Выбрать отель','close-dialog','primary')}${button('Продолжить без отеля','skip-confirm','ghost')}</div>`, 'hotel-skip-dialog'),
  'skip-confirm': ()=>{ dialog.close(); handleHotel(null); },
  map: ()=>openDialog(`<div class="tile-head"><h2 id="dialog-title">На карте</h2>${button('Закрыть','close-dialog')}</div>${picture('hotel-map.png','Карта отелей рядом с офисом','dialog-map-photo')}`,'dialog-large'),
  'apply-budget': ()=>{
    draft.out = budgetReplacement;
    forceBudgetAfterHotel = false;
    hadBudgetChange = true;
    dialog.close();
    go(postBudgetRoute);
  },
  'submit-request': ()=>updateApplication(false),
  'edit-request': ()=>{
    editBase = { ...application };
    draft = { ...application };
    editing = true;
    compare = false;
    hadBudgetChange = false;
    forceBudgetAfterHotel = false;
    go('edit');
  },
  'cancel-edit': ()=>{ editing = false; compare = false; go('request'); },
  'replace-flight': direction=>{ editing = true; replaceDirection = direction; flightLeg = direction; go('flights'); },
  'replace-hotel': ()=>{ editing = true; go('hotel'); },
  'confirm-edit': ()=>messageDialog('Вы уверены, что хотите внести изменения в заявку?','Изменения потребуют повторного согласования',button('Нет','close-dialog','primary large')+button('Да','submit-edit','ghost large')),
  'submit-edit': ()=>updateApplication(true),
  'close-dialog': ()=>dialog.close(),
  document: showDocument,
  help: index=>messageDialog(...help[Number(index)]),
  'help-all': ()=>openDialog(`<h2 id="dialog-title">Помощь</h2><div class="help-list">${help.map(([q],i)=>button(q,'help','',String(i))).join('')}</div>`)
};

document.addEventListener('click', event => {
  const element = event.target.closest('[data-action]');
  if (!element) return;
  actions[element.dataset.action]?.(element.dataset.value);
});

app.addEventListener('submit', event => {
  if (event.target.id === 'hotel-price-form') {
    event.preventDefault();
    const fields = new FormData(event.target);
    const amount = value => {
      const digits = String(value).replace(/[\s₽]/g, '');
      return /^\d{1,9}$/.test(digits) ? Number(digits) : NaN;
    };
    const min = amount(fields.get('min'));
    const max = amount(fields.get('max'));
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      event.target.querySelector('.hotel-range-error').textContent = 'Укажите две суммы. Цена «от» не может быть больше цены «до».';
      return;
    }
    draft.hotelMin = min;
    draft.hotelMaxAmount = max;
    redraw();
    app.querySelector('.hotel-price-filter summary')?.focus({preventScroll:true});
    return;
  }
  if (event.target.id !== 'trip-form') return;
  event.preventDefault();
  flightLeg = 'out';
  go('flights');
});

app.addEventListener('input', event => {
  const field = event.target.dataset.field;
  if (['city','note','via','purpose'].includes(field)) draft[field] = event.target.value;
});

installPickers(app);

installTripCalendar(app, dates => {
  Object.assign(draft, dates);
  if (route() === 'edit') {
    redraw();
    app.querySelector('[data-date-toggle]')?.focus({preventScroll:true});
  }
});

app.addEventListener('change', event => {
  const field = event.target.dataset.field;
  if (field === 'flight-sort') draft.sort = event.target.value;
  else if (field === 'hotel-sort') draft.hotelSort = event.target.value;
  else return;
  redraw();
});

function compareOptions(show) {
  if (route() !== 'edit' || !editBase) return;
  const section = app.querySelector('#edit-options');
  if (!section || compare === show) return;
  compare = show;
  const value = show ? editBase : draft;
  section.innerHTML = `<div class="tile flight-group">${flightCard(flights.get(value.out) || recommendedOut,{action:'replace-flight',label:'Заменить'})}${flightCard(flights.get(value.back) || approvedBack,{action:'replace-flight',label:'Заменить'})}</div>${hotelSummary(value.hotel,true)}`;
}

app.addEventListener('pointerdown', event=>{
  const control = event.target.closest('[data-action="compare"]');
  if (control) { control.setPointerCapture(event.pointerId); compareOptions(true); }
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) app.addEventListener(type,()=>compareOptions(false));
app.addEventListener('keydown', event=>{
  if (event.target.matches('[data-action="compare"]') && [' ','Enter'].includes(event.key)) {
    event.preventDefault();
    compareOptions(true);
  }
});
app.addEventListener('keyup', event=>{ if ([' ','Enter'].includes(event.key)) compareOptions(false); });

dialog.addEventListener('close',()=>{
  if (dialog.open) return;
  disposeMascot?.();
  disposeMascot = null;
});
dialog.addEventListener('click',event=>{ if (event.target===dialog) { const r=dialog.getBoundingClientRect(); if (event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) dialog.close(); } });
window.addEventListener('hashchange',()=>{
  if (dialog.open) dialog.close();
  if (route() !== 'request') {
    clearTimeout(noticeTimer);
    notice.hidden = true;
  }
  render();
});
if (route()==='edit') { editBase={...application}; draft={...application}; editing=true; }
render();
