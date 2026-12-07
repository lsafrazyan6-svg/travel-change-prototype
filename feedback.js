import { installAnnotations } from './annotations.js';

const app = document.querySelector('#app');
const prototypeDialog = document.querySelector('#dialog');
const screenNames = {
  home: 'Командировки',
  start: 'Новая заявка',
  flights: 'Выбор рейсов',
  hotel: 'Выбор отеля',
  review: 'Проверка заявки',
  request: 'Карточка заявки',
  edit: 'Редактирование заявки'
};

function getContext() {
  const route = location.hash.slice(1) || 'home';
  const isModal = prototypeDialog.open;
  const root = isModal ? prototypeDialog : app;
  const title = root.querySelector('h1, h2')?.textContent.trim();
  const figmaNode = root.querySelector('[data-figma]')?.dataset.figma || '';
  return {
    root,
    route: '#' + route,
    key: [route, figmaNode, isModal ? title : 'screen'].join(':'),
    screen: title || screenNames[route] || 'Командировки'
  };
}

const feedback = installAnnotations({ prototypeDialog, getContext });
const observer = new MutationObserver(feedback.sync);
observer.observe(app, { childList: true });
observer.observe(prototypeDialog, { childList: true, attributes: true, attributeFilter: ['open'] });
window.addEventListener('hashchange', feedback.sync);
prototypeDialog.addEventListener('animationend', feedback.sync);
