export function installPickers(app) {
  function show(picker, open) {
    const list = picker.querySelector('.picker-list');
    list.hidden = !open;
    picker.querySelector('[data-field]').setAttribute('aria-expanded', String(open));
    if (open) for (const row of list.children) row.hidden = false;
  }

  document.addEventListener('click', event => {
    const picker = event.target.closest('.picker');
    for (const other of app.querySelectorAll('.picker')) {
      if (other !== picker) show(other, false);
    }
    if (!picker || !app.contains(picker)) return;
    const field = picker.querySelector('[data-field]');
    const choice = event.target.closest('[data-choice]');
    if (!choice) {
      show(picker, field.id === 'city' || field.getAttribute('aria-expanded') === 'false');
      if (field.id === 'city') field.focus();
      return;
    }
    field.value = choice.dataset.choice;
    if (field.id === 'purpose') field.firstChild.textContent = field.value + ' ';
    field.dispatchEvent(new Event('input', {bubbles:true}));
    for (const row of picker.querySelectorAll('[data-choice]')) {
      row.setAttribute('aria-pressed', String(row === choice));
    }
    show(picker, false);
    field.focus();
  });

  app.addEventListener('input', event => {
    const field = event.target;
    if (field.id !== 'city') return;
    const picker = field.closest('.picker');
    show(picker, true);
    for (const row of picker.querySelectorAll('[data-choice]')) {
      row.hidden = !row.dataset.choice.toLowerCase().includes(field.value.trim().toLowerCase());
      row.setAttribute('aria-pressed', String(row.dataset.choice === field.value));
    }
    if (!picker.querySelector('[data-choice]:not([hidden])')) show(picker, false);
  });
  app.addEventListener('focusout', event => {
    const picker = event.target.closest('.picker');
    if (picker && !picker.contains(event.relatedTarget)) show(picker, false);
  });
  app.addEventListener('keydown', event => {
    const picker = event.target.closest('.picker');
    if (!picker) return;
    if (event.key === 'Escape') {
      show(picker, false);
      picker.querySelector('[data-field]').focus();
    }
    if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    if (picker.querySelector('.picker-list').hidden) show(picker, true);
    const rows = [...picker.querySelectorAll('[data-choice]:not([hidden])')];
    const index = rows.indexOf(document.activeElement);
    const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? rows.length - 1 : index - 1;
    rows[(next + rows.length) % rows.length]?.focus();
  });
}
