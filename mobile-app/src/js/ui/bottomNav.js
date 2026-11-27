/**
 * @file bottomNav.js
 * Mobile Bottom Navigation Controller with Active Pill Animation and Tab Switcher.
 */

import { appState } from '../state/store.js';
import { hapticLight } from '../utils/haptics.js';
import { animateTabEnter } from './animations.js';
import { updateTopMetrics, renderKrsCards, renderDaySelector } from '../modules/krsPlanner.js';
import { renderAnnouncementsTab } from '../modules/eclassClient.js';
import { renderAttendanceTab } from '../modules/attendanceTracker.js';
import { renderAccountTab } from '../modules/eclassRealClient.js';

export function switchTab(tabId) {
  hapticLight();
  appState.activeTab = tabId;

  // Tabs container IDs
  const tabs = {
    'krs': document.getElementById('tab-krs-view'),
    'announcements': document.getElementById('tab-announcements-view'),
    'attendance': document.getElementById('tab-attendance-view'),
    'account': document.getElementById('tab-account-view')
  };

  // Nav Button IDs
  const navBtns = {
    'krs': document.getElementById('nav-btn-krs'),
    'announcements': document.getElementById('nav-btn-announcements'),
    'attendance': document.getElementById('nav-btn-attendance'),
    'account': document.getElementById('nav-btn-account')
  };

  // Switch tab visibility
  Object.keys(tabs).forEach((key) => {
    const tabEl = tabs[key];
    const btnEl = navBtns[key];
    if (!tabEl || !btnEl) return;

    if (key === tabId) {
      tabEl.classList.remove('hidden');
      animateTabEnter(tabEl);

      // Active button style (Neo-Brutalist Active Pill)
      btnEl.className = 'bottom-nav-item active flex flex-col items-center justify-center gap-1 py-1.5 px-3 rounded-2xl bg-brand-yellow neo-border text-black font-black transition-all shadow-neo-sm transform -translate-y-1';
    } else {
      tabEl.classList.add('hidden');
      btnEl.className = 'bottom-nav-item flex flex-col items-center justify-center gap-1 py-1.5 px-3 rounded-xl text-zinc-600 font-bold transition-all';
    }
  });

  // Re-render corresponding data
  if (tabId === 'krs') {
    updateTopMetrics();
    renderDaySelector();
    renderKrsCards();
  } else if (tabId === 'announcements') {
    renderAnnouncementsTab();
  } else if (tabId === 'attendance') {
    renderAttendanceTab();
  } else if (tabId === 'account') {
    renderAccountTab();
  }

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

