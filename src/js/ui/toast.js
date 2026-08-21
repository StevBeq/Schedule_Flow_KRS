/**
 * @file toast.js
 * Toast notification hub with Neo-Brutalism styling and GSAP animations.
 */

/**
 * Escapes unsafe characters from string to prevent XSS.
 * @param {string} str
 * @returns {string}
 */
export function escapeHTML(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Shows a toast message with Neo-Brutalist styling.
 * @param {string} message - Content message
 * @param {'success'|'error'|'info'} type - Toast type
 * @param {number} [duration=3000] - Duration in ms
 */
export function showToast(message, type = 'success', duration = 3000) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');

  let bgClass = 'bg-brand-green text-black';
  let iconName = 'check-circle';

  if (type === 'error') {
    bgClass = 'bg-brand-red text-white';
    iconName = 'alert-circle';
  } else if (type === 'info') {
    bgClass = 'bg-brand-yellow text-black';
    iconName = 'info';
  }

  toast.className = `pointer-events-auto neo-card ${bgClass} px-4 py-3 rounded-xl flex items-center gap-3 text-xs font-black shadow-neo`;
  toast.innerHTML = `
    <i data-lucide="${iconName}" class="w-4 h-4 shrink-0"></i>
    <span>${escapeHTML(message)}</span>
  `;

  container.appendChild(toast);

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
   
  // GSAP Entrance
  if (window.gsap) {
    window.gsap.from(toast, { x: 50, opacity: 0, duration: 0.2, ease: 'back.out(1.7)' });
  }

  setTimeout(() => {
    if (window.gsap) {
      window.gsap.to(toast, {
        x: 50,
        opacity: 0,
        duration: 0.2,
        onComplete: () => toast.remove()
      });
    } else {
      toast.remove();
    }
  }, duration);
}
