// Безпечне створення DOM: рядки завжди стають текстовими вузлами (жодного innerHTML → немає XSS).
export const $ = (sel, root = document) => root.querySelector(sel);
const PROPS = new Set(['value', 'checked', 'disabled', 'selected']);

const _origReplaceChildren = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function (...kids) {
  const flat = [];
  for (const kid of kids.flat(Infinity)) {
    if (kid != null && kid !== false) flat.push(kid);
  }
  return _origReplaceChildren.apply(this, flat);
};

export function setKids(el, ...kids) {
  el.replaceChildren(...kids);
  return el;
}

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (PROPS.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(2)) if (kid != null && kid !== false) el.append(kid);
  return el;
}
