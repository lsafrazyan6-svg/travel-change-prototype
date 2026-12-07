const storageKey = 'travel-change.feedback.v1';
const nameOf = value => String(value || '').replace(/\s+/g, ' ').trim().slice(0, 100);
const clamp = value => Math.max(0, Math.min(1, value));
const marked = '[data-action], [data-field], a[href], button, summary, input, select, textarea';
const visibleTarget = 'h1, h2, h3, p, label, img[alt], .budget-star, .budget-ticket, .tile, .flight-card, .hotel-card, .hotel-map, .stepper';

function feedbackButton(label, action, classes = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'feedback-button ' + classes;
  button.dataset.feedbackAction = action;
  button.textContent = label;
  return button;
}

function descriptor(element) {
  const label = element.getAttribute('aria-label') ||
    (element.labels ? Array.from(element.labels).map(label => label.textContent).join(' ') : '') ||
    element.getAttribute('alt') || element.querySelector('h1,h2,h3')?.textContent ||
    element.textContent || element.getAttribute('placeholder');
  return nameOf(label) || 'Область экрана';
}

function anchorKey(element) {
  if (element.id) return 'id:' + element.id;
  for (const attribute of ['data-action', 'data-field', 'href', 'aria-label']) {
    if (element.hasAttribute(attribute)) {
      return attribute + ':' + element.getAttribute(attribute) + ':' + (element.dataset.value || '');
    }
  }
  if (element.matches('h1,h2,h3,p,label,img[alt]')) {
    return element.tagName + ':' + descriptor(element);
  }
  return '';
}

function pathTo(root, element) {
  const path = [];
  while (element && element !== root) {
    const parent = element.parentElement;
    if (!parent) return [];
    path.unshift(Array.from(parent.children).indexOf(element));
    element = parent;
  }
  return path;
}

function anchorCandidates(scope) {
  return Array.from(scope.querySelectorAll(marked + ', ' + visibleTarget))
    .filter(element => !element.closest('[data-feedback-ui]'));
}

function anchorFor(scope, element, x, y) {
  const rect = element.getBoundingClientRect();
  const key = element === scope ? '' : anchorKey(element);
  return {
    key,
    index: key ? anchorCandidates(scope).filter(candidate => anchorKey(candidate) === key).indexOf(element) : 0,
    path: pathTo(scope, element),
    x: rect.width ? clamp((x - rect.left) / rect.width) : .5,
    y: rect.height ? clamp((y - rect.top) / rect.height) : .5
  };
}

function findAnchor(scope, anchor) {
  if (anchor.key) {
    return anchorCandidates(scope).filter(element => anchorKey(element) === anchor.key)[anchor.index] || null;
  }
  return anchor.path.reduce((node, index) => node?.children[index], scope) || null;
}

function loadNotes() {
  try {
    const record = JSON.parse(localStorage.getItem(storageKey) || '{}');
    const notes = Array.isArray(record.notes) ? record.notes.filter(note =>
      Number.isSafeInteger(note.number) && typeof note.key === 'string' &&
      typeof note.note === 'string' && note.anchor && Array.isArray(note.anchor.path)
    ) : [];
    const next = Math.max(1, Number(record.next) || 1, ...notes.map(note => note.number + 1));
    return { notes, next, persistent: true };
  } catch {
    return { notes: [], next: 1, persistent: false };
  }
}

export function installAnnotations({ prototypeDialog, getContext }) {
  const data = loadNotes();
  const toolbar = document.createElement('aside');
  toolbar.className = 'feedback-toolbar';
  toolbar.dataset.feedbackUi = '';
  toolbar.setAttribute('aria-label', 'Правки к прототипу');
  const toggle = feedbackButton('Оставить правку', 'toggle', 'feedback-primary');
  toggle.setAttribute('aria-pressed', 'false');
  const list = feedbackButton('Правки', 'list');
  const hint = document.createElement('p');
  hint.className = 'feedback-hint';
  hint.hidden = true;
  hint.textContent = 'Выберите элемент на экране';
  toolbar.append(toggle, list, hint);
  const pins = document.createElement('div');
  pins.className = 'feedback-pins';
  pins.dataset.feedbackUi = '';
  pins.setAttribute('aria-label','Метки правок на экране');
  const editor = document.createElement('dialog');
  editor.className = 'feedback-editor';
  editor.dataset.feedbackUi = '';
  editor.setAttribute('aria-labelledby','feedback-title');
  const live = document.createElement('div');
  live.className = 'feedback-live';
  live.setAttribute('role','status');
  live.dataset.feedbackUi = '';
  document.body.append(toolbar, pins, editor, live);
  let active = false;
  let pending = null;
  let frame;
  let toastTimer;

  function report(message) {
    clearTimeout(toastTimer);
    live.textContent = message;
    live.classList.add('has-message');
    toastTimer = setTimeout(() => {
      live.classList.remove('has-message');
      live.textContent = '';
    }, 3100);
  }

  function updateCount() {
    list.textContent = 'Правки (' + data.notes.length + ')';
  }

  function saveNotes() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({next:data.next, notes:data.notes}));
      data.persistent = true;
    } catch {
      data.persistent = false;
    }
    updateCount();
    refreshPins();
  }

  function refreshPins() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      pins.replaceChildren();
      if (!active || editor.open) return;
      const context = getContext();
      for (const note of data.notes.filter(item => item.key === context.key)) {
        const target = findAnchor(context.root, note.anchor);
        if (!target) continue;
        const rect = target.getBoundingClientRect();
        const x = rect.left + rect.width * note.anchor.x;
        const y = rect.top + rect.height * note.anchor.y;
        if (!rect.width || !rect.height || x < 0 || x > innerWidth || y < 0 || y > innerHeight) continue;
        const pin = feedbackButton(String(note.number), 'open-pin', 'feedback-pin');
        pin.dataset.number = String(note.number);
        pin.style.left = x + 'px';
        pin.style.top = y + 'px';
        pin.setAttribute('aria-label', 'Правка ' + note.number + ': ' + note.target);
        pins.append(pin);
      }
    });
  }

  function sync() {
    const host = prototypeDialog.open ? prototypeDialog : document.body;
    for (const control of [toolbar, pins, live]) {
      if (control.parentElement !== host) host.append(control);
    }
    refreshPins();
  }

  function setMode(value) {
    active = value;
    toggle.textContent = value ? 'Выйти из режима правок' : 'Оставить правку';
    toggle.setAttribute('aria-pressed', String(value));
    hint.hidden = !value;
    document.body.classList.toggle('feedback-picking', value);
    refreshPins();
  }

  function present() {
    if (!editor.open) editor.showModal();
    refreshPins();
  }

  function privacyLabel() {
    return data.persistent
      ? 'Правки хранятся только в этом браузере.'
      : 'Браузер не сохранил правки. Скопируйте их до закрытия страницы.';
  }

  function showNote(note = null) {
    if (note) pending = { note };
    if (!pending) return;
    editor.innerHTML = `<div class="feedback-head">
      <h2 id="feedback-title"></h2>
      <button type="button" class="feedback-close" data-feedback-action="close" aria-label="Закрыть">×</button>
      </div>
      <p class="feedback-target"></p>
      <form id="feedback-form">
        <label for="feedback-note">Что изменить?</label>
        <textarea id="feedback-note" name="note" rows="5" maxlength="2000" required></textarea>
        <p class="feedback-privacy"></p>
        <div class="feedback-actions">
          <button type="button" class="feedback-button" data-feedback-action="close">Отмена</button>
          <button type="submit" class="feedback-button feedback-primary">Сохранить правку</button>
        </div>
      </form>`;
    const current = note || pending;
    editor.querySelector('#feedback-title').textContent = note ? 'Правка № ' + note.number : 'Новая правка';
    editor.querySelector('.feedback-target').textContent = current.screen + ' · ' + current.target;
    editor.querySelector('.feedback-privacy').textContent = privacyLabel();
    editor.querySelector('textarea').value = note?.note || '';
    if (note) {
      const remove = feedbackButton('Удалить', 'delete', 'feedback-delete');
      editor.querySelector('.feedback-actions').prepend(remove);
    }
    present();
    editor.querySelector('textarea').focus();
  }

  function showList() {
    pending = null;
    editor.innerHTML = `<div class="feedback-head">
      <h2 id="feedback-title">Правки</h2>
      <button type="button" class="feedback-close" data-feedback-action="close" aria-label="Закрыть">×</button>
      </div>
      <p class="feedback-privacy"></p>
      <ol class="feedback-list"></ol>
      <div class="feedback-actions">
        <button type="button" class="feedback-button" data-feedback-action="close">Закрыть</button>
        <button type="button" class="feedback-button feedback-primary" data-feedback-action="copy">Скопировать все</button>
      </div>`;
    editor.querySelector('.feedback-privacy').textContent = privacyLabel();
    if (!data.notes.length) {
      const empty = document.createElement('p');
      empty.className = 'feedback-empty';
      empty.textContent = 'Здесь появятся сохранённые правки.';
      editor.querySelector('.feedback-list').before(empty);
    }
    for (const note of data.notes) {
      const row = document.createElement('li');
      const entry = feedbackButton('', 'edit');
      entry.dataset.number = String(note.number);
      const label = document.createElement('strong');
      label.textContent = '№ ' + note.number + ' · ' + note.screen;
      const target = document.createElement('span');
      target.className = 'feedback-note-target';
      target.textContent = note.target;
      const content = document.createElement('p');
      content.textContent = note.note;
      entry.append(label, target, content);
      row.append(entry);
      editor.querySelector('.feedback-list').append(row);
    }
    editor.querySelector('[data-feedback-action="copy"]').disabled = !data.notes.length;
    present();
  }

  async function copyNotes() {
    const text = data.notes.map(note => {
      const {x, y} = note.anchor;
      const position = `${Math.round(x * 100)}% слева, ${Math.round(y * 100)}% сверху`;
      return `№ ${note.number} — ${note.screen} (${note.route})\nЭлемент: ${note.target} · ${position}\n${note.note}`;
    }).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      editor.close();
      report('Правки скопированы');
    } catch {
      const previous = editor.querySelector('.feedback-copy');
      previous?.remove();
      const fallback = document.createElement('textarea');
      fallback.className = 'feedback-copy';
      fallback.setAttribute('aria-label', 'Текст всех правок для копирования');
      fallback.readOnly = true;
      fallback.rows = 7;
      fallback.value = text;
      editor.querySelector('.feedback-actions').before(fallback);
      fallback.focus();
      fallback.select();
    }
  }

  document.addEventListener('click', event => {
    const control = event.target.closest('[data-feedback-action]');
    if (control) {
      const note = data.notes.find(item => item.number === Number(control.dataset.number));
      switch (control.dataset.feedbackAction) {
        case 'toggle': setMode(!active); break;
        case 'list': showList(); break;
        case 'edit':
        case 'open-pin': if (note) showNote(note); break;
        case 'copy': copyNotes(); break;
        case 'close': editor.close(); break;
        case 'delete':
          if (pending?.note) {
            data.notes = data.notes.filter(item => item.number !== pending.note.number);
            saveNotes();
            showList();
            report('Правка удалена');
          }
          break;
      }
      return;
    }
    if (!active || editor.open || event.target.closest('[data-feedback-ui]')) return;
    const context = getContext();
    const target = event.target;
    if (!context.root.contains(target)) return;
    if (target === prototypeDialog) {
      const bounds = prototypeDialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    const element = target.closest(marked) || target.closest(visibleTarget) ||
      (target instanceof HTMLElement ? target : context.root);
    const chosen = context.root.contains(element) ? element : context.root;
    const rect = chosen.getBoundingClientRect();
    const x = event.detail ? event.clientX : rect.left + rect.width / 2;
    const y = event.detail ? event.clientY : rect.top + rect.height / 2;
    pending = { key: context.key, route: context.route, screen: context.screen,
      target: descriptor(chosen), anchor: anchorFor(context.root,chosen,x,y) };
    showNote();
  }, true);

  document.addEventListener('pointerdown', event => {
    if (!active || editor.open || event.target.closest('[data-feedback-ui]')) return;
    if (getContext().root.contains(event.target)) event.stopImmediatePropagation();
  }, true);

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !active || editor.open) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setMode(false);
    toggle.focus();
  }, true);

  editor.addEventListener('submit', event => {
    if (event.target.id !== 'feedback-form' || !pending) return;
    event.preventDefault();
    const text = editor.querySelector('#feedback-note').value.trim();
    if (!text) {
      editor.querySelector('#feedback-note').focus();
      return;
    }
    const editing = Boolean(pending.note);
    if (editing) pending.note.note = text;
    else data.notes.push({...pending, number:data.next++, note:text});
    saveNotes();
    editor.close();
    report(data.persistent ? 'Правка сохранена' : privacyLabel());
  });

  editor.addEventListener('close', () => { pending = null; refreshPins(); });
  document.addEventListener('scroll', refreshPins, {capture:true, passive:true});
  window.addEventListener('resize', refreshPins);
  updateCount();
  sync();
  return {sync};
}
