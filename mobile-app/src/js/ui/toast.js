/**
 * @file toast.js
 * Mobile toast notification hub with Neo-Brutalist styling and auto-dismiss.
 */

import { hapticLight, hapticWarning } from '../utils/haptics.js';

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
 * Show a toast notification
 * @param {string} message 
 * @param {'success'|'error'|'info'|'warning'} type 
 */
export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  if (type === 'error' || type === 'warning') {
    hapticWarning();
  } else {
    hapticLight();
  }

  const toast = document.createElement('div');
  let bgClass = 'bg-brand-yellow text-black';
  let iconName = 'info';

  if (type === 'success') {
    bgClass = 'bg-brand-green text-black';
    iconName = 'check-circle';
  } else if (type === 'error') {
    bgClass = 'bg-brand-red text-white';
    iconName = 'alert-octagon';
  } else if (type === 'warning') {
    bgClass = 'bg-brand-orange text-black';
    iconName = 'alert-triangle';
  }

  toast.className = `neo-card ${bgClass} p-3.5 rounded-xl flex items-center gap-3 shadow-neo pointer-events-auto transform translate-y-3 opacity-0 transition-all duration-200`;
  toast.innerHTML = `
    <i data-lucide="${iconName}" class="w-5 h-5 shrink-0"></i>
    <span class="text-xs sm:text-sm font-bold flex-grow">${escapeHTML(message)}</span>
    <button class="shrink-0 p-1 opacity-70 hover:opacity-100" onclick="this.parentElement.remove()">
      <i data-lucide="x" class="w-4 h-4"></i>
    </button>
  `;

  container.appendChild(toast);

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons({ root: toast });
  }

  // Animate in
  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-3', 'opacity-0');
    toast.classList.add('translate-y-0', 'opacity-100');
  });

  // Auto dismiss after 3.5 seconds
  setTimeout(() => {
    toast.classList.remove('translate-y-0', 'opacity-100');
    toast.classList.add('-translate-y-3', 'opacity-0');
    setTimeout(() => toast.remove(), 250);
  }, 3500);
}
