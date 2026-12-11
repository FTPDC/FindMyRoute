import { h } from '../../lib/dom.js';
import { toast } from '../../ui.js';

// Функція копіювання тексту при кліку
export const makeCopyable = (text) => {
  if (!text) return '—';
  return h('span', { 
    class: 'copyable',
    title: 'Натисніть, щоб скопіювати',
    onclick: () => {
      navigator.clipboard.writeText(text).then(() => {
        toast('Скопійовано!', 'success');
      }).catch(() => {
        toast('Помилка копіювання', 'error');
      });
    }
  }, text);
};

// Хелпер для створення бейджів
export const badge = (text, color = 'blue') => h('span', { class: `tm-badge ${color}` }, text);

// Хелпер для групування масиву об'єктів за певним ключем
export const groupBy = (array, key) => {
  return array.reduce((result, item) => {
    const groupKey = item[key];
    if (!result[groupKey]) result[groupKey] = [];
    result[groupKey].push(item);
    return result;
  }, {});
};
