// Firefox can leave a focused control behind fixed navigation despite scroll-padding.
export function revealFocus(event: FocusEvent) {
 const control = event.target;
 if (!(control instanceof HTMLElement) || !control.matches(':focus-visible') || control.closest('nav')) return;
 const nav = control.closest('main')?.querySelector('nav');
 if (!nav) return;
 const { top, bottom } = control.getBoundingClientRect();
 const limit = nav.getBoundingClientRect().top;
 const margin = 6;
 if (bottom > limit - margin || top < margin) {
  control.scrollIntoView({ block: 'center', behavior: 'instant' });
 }
}

export function containFocus(node: HTMLElement, cancel: () => void, dragging: () => boolean) {
 const opener = document.activeElement;
 const controls = () => Array.from(node.querySelectorAll<HTMLElement>('input:enabled,button:enabled'));
 function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') {
   event.preventDefault();
   cancel();
   return;
  }
  if (event.key !== 'Tab') return;
  const list = controls();
  const index = list.indexOf(document.activeElement as HTMLElement);
  if (index < 0 || index === (event.shiftKey ? 0 : list.length - 1)) {
   event.preventDefault();
   list[event.shiftKey ? list.length - 1 : 0]?.focus();
  }
 }
 node.addEventListener('keydown', onKey);
 queueMicrotask(() => {
  if (node.isConnected && !dragging()) controls()[0]?.focus({ preventScroll: true });
 });
 return {
  destroy() {
   node.removeEventListener('keydown', onKey);
   if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  }
 };
}
