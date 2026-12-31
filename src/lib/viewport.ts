/** Campos que abren el teclado del teléfono. */
const TYPING =
  'textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="file"]):not([type="range"]):not([type="hidden"])';

export function isTypingField(el: EventTarget | null): el is HTMLElement {
  return el instanceof HTMLElement && el.matches(TYPING);
}

export function isTouchScreen() {
  return window.matchMedia("(pointer: coarse)").matches;
}

/**
 * Deja un elemento a la vista dentro de su modal moviendo solo el contenido del modal.
 * `scrollIntoView` también arrastra la página de atrás en iPhone.
 * Devuelve false si el elemento no está en un modal.
 */
export function revealInModal(el: Element, margin = 16) {
  const box = el.closest<HTMLElement>("[data-modal]");
  if (!box) return false;
  const area = box.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  const actions = box.querySelector<HTMLElement>("[data-modal-actions]");
  const covered = actions && !actions.contains(el) ? actions.offsetHeight : 0;
  const top = area.top + margin;
  const bottom = area.bottom - covered - margin;
  let delta = 0;
  if (rect.bottom > bottom) delta = Math.min(rect.bottom - bottom, rect.top - top);
  else if (rect.top < top) delta = rect.top - top;
  if (Math.abs(delta) > 1) box.scrollBy({ top: delta, behavior: "smooth" });
  return true;
}
