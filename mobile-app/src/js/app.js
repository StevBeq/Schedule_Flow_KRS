/**
 * @file app.js
 * ScheduleFlow Mobile application bootstrap, global handlers, and lifecycle.
 */

import { appState, loadStorageData, saveToStorage } from './state/store.js';
import { STORAGE_KEYS } from './config/constants.js';
import { updateTopMetrics, renderKrsCards, renderDaySelector, selectDayFilter, deleteCourse } from './modules/krsPlanner.js';
import {
  renderSimulationView,
  switchSimulationSemester,
  activateSimulationCourse,
  deleteSimulationCourse,
  applySimulationToKrs,
  clearCurrentSemesterCourses
} from './modules/krsSimulation.js';
import { calculateAcademicStats, initGradeDistributionChart, updateGradeDistributionChart, getGradeBadgeClass } from './modules/transcript.js';
import { deleteMasterSession, resetToDefaultSessions } from './modules/sessionConfig.js';
import { downloadBackupJSON, parseAndRestoreJSON } from './modules/dataBackup.js';
import { showToast, escapeHTML } from './ui/toast.js';
import { switchTab } from './ui/bottomNav.js';
import {
  openBottomSheet,
  closeBottomSheet,
  openAddCourseModal,
  openEditCourseModal,
  toggleCourseCustomTime,
  handleCourseSubmit,
  openAddSimulationCourseModal,
  openAddSimulationOptionModal,
  openEditSimulationCourseModal,
  toggleSimCustomTime,
  handleSimCourseSubmit,
  openAddHistoryModal,
  openEditHistoryModal,
  handleHistorySubmit,
  openAddSessionModal,
  openEditSessionModal,
  handleSessionSubmit,
  handleBackupFileInput,
  openConfirmDialog,
  closeAllBottomSheets
} from './ui/bottomSheets.js';
import {
  openAttendanceModal,
  toggleSessionStatus,
  setCourseTotalSessions,
  setAllAttendanceHadir,
  resetCourseAttendance
} from './modules/attendanceTracker.js';
import {
  saveEclassCredentials,
  clearEclassCredentials,
  syncKrsFromEclass,
  performOneClickAttendance,
  renderOngoingCourseBanner,
  openAgendaModal,
  renderAgendaSheet,
  openAnnouncementModal,
  renderAnnouncementSheet,
  renderAnnouncementsTab,
  markAnnouncementAsRead,
  updateUnreadAnnouncementBadge
} from './modules/eclassClient.js';
import {
  syncKrsFromRealEclass,
  loginToEclass,
  openEclassLoginWebView,
  closeEclassLoginWebView,
  renderAccountTab
} from './modules/eclassRealClient.js';
import { renderAttendanceTab } from './modules/attendanceTracker.js';
import { hapticLight, hapticMedium, hapticWarning } from './utils/haptics.js';

/**
 * Authentication Gate Controller
 */
export function checkAuthGateState() {
  const auth = localStorage.getItem(STORAGE_KEYS.ECLASS_AUTH);
  const gateEl = document.getElementById('app-auth-gate-view');
  const appEl = document.getElementById('app-authenticated-view');
  const headerUser = document.getElementById('header-user-display');
  const headerSub = document.getElementById('header-user-sub');

  let parsed = null;
  if (auth) {
    try {
      parsed = JSON.parse(auth);
    } catch {}
  }

  if (parsed && parsed.isValidated) {
    if (gateEl) gateEl.classList.add('hidden');
    if (appEl) appEl.classList.remove('hidden');

    if (headerUser) headerUser.textContent = parsed.studentName || `MAHASISWA (${parsed.nim})`;
    if (headerSub) headerSub.textContent = `NIM ${parsed.nim} • E-CLASS UKDW`;

    updateTopMetrics();
    renderDaySelector();
    renderKrsCards();
    renderOngoingCourseBanner();
    renderAgendaSheet();
    updateUnreadAnnouncementBadge();
  } else {
    if (gateEl) gateEl.classList.remove('hidden');
    if (appEl) appEl.classList.add('hidden');
  }

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

// Global Auth Gate Handlers
window.handleGateLogin = async () => {
  const elNim = document.getElementById('gate-input-nim');
  const elPass = document.getElementById('gate-input-password');
  const elErr = document.getElementById('gate-error-message');
  const btnSubmit = document.getElementById('gate-btn-submit');

  const nim = elNim ? elNim.value.trim() : '';
  const pass = elPass ? elPass.value.trim() : '';

  if (elErr) {
    elErr.classList.add('hidden');
    elErr.textContent = '';
  }

  if (!nim || !pass) {
    if (elErr) {
      elErr.textContent = 'NIM dan Password E-Class wajib diisi!';
      elErr.classList.remove('hidden');
    }
    showToast('NIM dan Password E-Class wajib diisi!', 'warning');
    return;
  }

  if (!/^\d{8}$/.test(nim)) {
    if (elErr) {
      elErr.textContent = 'NIM harus 8 digit angka UKDW (Contoh: 72260806)';
      elErr.classList.remove('hidden');
    }
    showToast('NIM harus 8 digit angka UKDW', 'error');
    return;
  }

  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = '<span>Memverifikasi Akun E-Class...</span>';
  }

  try {
    const res = await loginToEclass(nim, pass);
    if (res && res.success) {
      checkAuthGateState();
    } else {
      if (elErr) {
        elErr.textContent = 'Gagal Login: NIM atau Password salah pada server E-Class.';
        elErr.classList.remove('hidden');
      }
    }
  } catch (err) {
    if (elErr) {
      elErr.textContent = 'Gagal terhubung ke server E-Class. Periksa koneksi internet.';
      elErr.classList.remove('hidden');
    }
  } finally {
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = '<i data-lucide="shield-check" class="w-4 h-4"></i><span>Verifikasi &amp; Simpan Kredensial</span>';
      if (window.lucide) window.lucide.createIcons();
    }
  }
};

window.handleGateLogout = () => {
  openConfirmDialog({
    title: 'Keluar dari Akun E-Class?',
    message: 'Jadwal, pengumuman, dan sesi Anda akan dikunci kembali sampai Anda masuk kembali.',
    confirmText: 'Ya, Keluar',
    confirmBg: 'bg-brand-red text-white',
    onConfirm: () => {
      localStorage.removeItem(STORAGE_KEYS.ECLASS_AUTH);
      appState.courses = [];
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
      hapticLight();
      showToast('Anda telah keluar dari Akun E-Class.', 'info');
      checkAuthGateState();
    }
  });
};

window.toggleGatePasswordVisibility = () => {
  const inp = document.getElementById('gate-input-password');
  if (inp) {
    inp.type = inp.type === 'password' ? 'text' : 'password';
  }
};

// Expose functions globally to window for onclick handlers
window.switchTab = switchTab;
window.selectDayFilter = selectDayFilter;
window.deleteCourse = deleteCourse;

// Tab Renderers
window.renderAnnouncementsTab = renderAnnouncementsTab;
window.renderAttendanceTab = renderAttendanceTab;
window.renderAccountTab = renderAccountTab;
window.markAnnouncementAsRead = markAnnouncementAsRead;

// Attendance Tracker
window.openAttendanceModal = openAttendanceModal;
window.toggleSessionStatus = toggleSessionStatus;
window.setCourseTotalSessions = setCourseTotalSessions;
window.setAllAttendanceHadir = setAllAttendanceHadir;
window.resetCourseAttendance = resetCourseAttendance;

// UKDW Academic Agenda & Announcements
window.openAgendaModal = openAgendaModal;
window.openAnnouncementModal = openAnnouncementModal;
window.renderAnnouncementSheet = renderAnnouncementSheet;

// E-CLASS UKDW Integration & WebView
window.syncKrsFromRealEclass = syncKrsFromRealEclass;
window.syncKrsFromEclass = syncKrsFromEclass;
window.clearEclassCredentials = clearEclassCredentials;
window.performOneClickAttendance = performOneClickAttendance;
window.openEclassLoginWebView = openEclassLoginWebView;
window.closeEclassLoginWebView = closeEclassLoginWebView;

// Modals
window.openBottomSheet = openBottomSheet;
window.closeBottomSheet = closeBottomSheet;
window.closeAllBottomSheets = closeAllBottomSheets;
window.openConfirmDialog = openConfirmDialog;
window.openAddCourseModal = openAddCourseModal;
window.openEditCourseModal = openEditCourseModal;
window.toggleCourseCustomTime = toggleCourseCustomTime;
window.handleCourseSubmit = handleCourseSubmit;

window.openAddSimulationCourseModal = openAddSimulationCourseModal;
window.openAddSimulationOptionModal = openAddSimulationOptionModal;
window.openEditSimulationCourseModal = openEditSimulationCourseModal;
window.toggleSimCustomTime = toggleSimCustomTime;
window.handleSimCourseSubmit = handleSimCourseSubmit;

window.openAddHistoryModal = openAddHistoryModal;
window.openEditHistoryModal = openEditHistoryModal;
window.handleHistorySubmit = handleHistorySubmit;
window.deleteHistory = deleteHistory;

window.openAddSessionModal = openAddSessionModal;
window.openEditSessionModal = openEditSessionModal;
window.handleSessionSubmit = handleSessionSubmit;
window.deleteMasterSession = (id) => {
  deleteMasterSession(id, () => renderMasterSessions());
};
window.resetToDefaultSessions = () => {
  resetToDefaultSessions(() => renderMasterSessions());
};

window.downloadBackupJSON = downloadBackupJSON;
window.handleBackupFileInput = handleBackupFileInput;

let isTranscriptExpanded = false;

export function toggleTranscriptViewMore() {
  hapticLight();
  isTranscriptExpanded = !isTranscriptExpanded;
  renderTranscriptList();
}
window.toggleTranscriptViewMore = toggleTranscriptViewMore;

/**
 * Render Transcript List in Transcript tab
 */
export function renderTranscriptList() {
  const stats = calculateAcademicStats(appState.history);

  const elGpa = document.getElementById('stat-gpa');
  const elHonor = document.getElementById('stat-gpa-honor');
  const elSks = document.getElementById('stat-passed-sks');
  const elPoints = document.getElementById('stat-quality-points');

  if (elGpa) elGpa.textContent = stats.gpa;
  if (elHonor) {
    elHonor.textContent = stats.honorTitle;
    elHonor.className = stats.honorBadgeClass;
  }
  if (elSks) elSks.textContent = `${stats.totalSks} SKS`;
  if (elPoints) elPoints.textContent = stats.totalPoints;

  const container = document.getElementById('transcript-list-container');
  if (!container) return;

  if (appState.history.length === 0) {
    container.innerHTML = `
      <div class="neo-card p-6 rounded-2xl bg-white text-center flex flex-col items-center justify-center gap-2">
        <span class="text-2xl">🎓</span>
        <h4 class="font-heading font-black text-sm">Belum Ada Riwayat Nilai</h4>
        <p class="text-xs text-zinc-500">Tambahkan nilai mata kuliah yang telah diselesaikan untuk kalkulasi IPK.</p>
        <button onclick="window.openAddHistoryModal()" class="neo-btn px-3.5 py-2 rounded-xl bg-brand-yellow text-xs font-black flex items-center gap-1.5 mt-2">
          <i data-lucide="plus" class="w-4 h-4"></i>
          <span>Input Nilai Pertama</span>
        </button>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const defaultLimit = 4;
  const shouldLimit = !isTranscriptExpanded && appState.history.length > defaultLimit;
  const visibleItems = shouldLimit ? appState.history.slice(0, defaultLimit) : appState.history;

  let html = '<div class="flex flex-col gap-2.5">';
  visibleItems.forEach((h) => {
    const badgeClass = getGradeBadgeClass(h.grade);
    html += `
      <div class="neo-card bg-white p-3.5 rounded-2xl flex items-center justify-between gap-2 shadow-neo-sm">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl ${badgeClass} flex flex-col items-center justify-center shrink-0">
            <span class="text-xs font-black leading-none">${h.grade}</span>
            <span class="text-[8px] font-bold">${(h.point || 4).toFixed(1)}</span>
          </div>
          <div class="min-w-0">
            <h4 class="font-heading font-black text-xs sm:text-sm text-black truncate">${escapeHTML(h.name)}</h4>
            <span class="text-[11px] font-bold text-zinc-500">${h.sks} SKS</span>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <button 
            onclick="window.openEditHistoryModal('${h.id}')" 
            class="neo-btn p-1.5 rounded-lg bg-zinc-100 text-zinc-700" 
            title="Edit">
            <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
          </button>
          <button 
            onclick="window.deleteHistory('${h.id}')" 
            class="neo-btn p-1.5 rounded-lg bg-zinc-100 text-zinc-700 hover:bg-rose-100 hover:text-brand-red" 
            title="Hapus">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    `;
  });

  if (appState.history.length > defaultLimit) {
    if (shouldLimit) {
      const remaining = appState.history.length - defaultLimit;
      html += `
        <button 
          onclick="window.toggleTranscriptViewMore()" 
          class="neo-btn w-full py-2.5 rounded-xl bg-zinc-100 text-xs font-black flex items-center justify-center gap-1.5 shadow-neo-sm hover:bg-brand-yellow transition-colors mt-1">
          <span>Lihat Lebih Banyak (+${remaining} Matkul)</span>
          <i data-lucide="chevron-down" class="w-4 h-4"></i>
        </button>
      `;
    } else {
      html += `
        <button 
          onclick="window.toggleTranscriptViewMore()" 
          class="neo-btn w-full py-2 rounded-xl bg-zinc-100 text-xs font-bold flex items-center justify-center gap-1.5 text-zinc-600 shadow-neo-sm mt-1">
          <span>Sembunyikan Sebagian</span>
          <i data-lucide="chevron-up" class="w-4 h-4"></i>
        </button>
      `;
    }
  }

  html += '</div>';

  container.innerHTML = html;
  if (window.lucide) window.lucide.createIcons();
}

/**
 * Delete a transcript history item with confirmation
 * @param {string} id 
 */
export function deleteHistory(id) {
  const idx = appState.history.findIndex((h) => h.id === id);
  if (idx === -1) return;

  const deleted = appState.history[idx];

  openConfirmDialog({
    title: `Hapus Nilai "${deleted.name}"?`,
    message: `Riwayat nilai matkul ${deleted.name} (${deleted.sks} SKS, Nilai ${deleted.grade}) akan dihapus dari transkrip IPK.`,
    confirmText: 'Ya, Hapus',
    confirmBg: 'bg-brand-red text-white',
    onConfirm: () => {
      appState.history.splice(idx, 1);
      saveToStorage(STORAGE_KEYS.HISTORY, appState.history);

      showToast(`Nilai "${deleted.name}" dihapus.`, 'info');
      renderTranscriptList();
      updateGradeDistributionChart(appState.history);
    }
  });
}

/**
 * Render Master Sessions in Sessions tab
 */
export function renderMasterSessions() {
  const container = document.getElementById('sessions-list-container');
  if (!container) return;

  let html = '<div class="flex flex-col gap-2.5">';
  appState.sessions.forEach((s) => {
    html += `
      <div class="neo-card bg-white p-3.5 rounded-2xl flex items-center justify-between gap-2 shadow-neo-sm">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-brand-yellow neo-border flex items-center justify-center font-black text-xs">
            ⏰
          </div>
          <div>
            <h4 class="font-heading font-black text-xs sm:text-sm text-black">${escapeHTML(s.name)}</h4>
            <span class="text-[11px] font-extrabold text-zinc-600">${s.start} - ${s.end}</span>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <button 
            onclick="window.openEditSessionModal('${s.id}')" 
            class="neo-btn p-1.5 rounded-lg bg-zinc-100 text-zinc-700" 
            title="Edit Sesi">
            <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
          </button>
          <button 
            onclick="window.deleteMasterSession('${s.id}')" 
            class="neo-btn p-1.5 rounded-lg bg-zinc-100 text-zinc-700 hover:bg-rose-100 hover:text-brand-red" 
            title="Hapus Sesi">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    `;
  });
  html += '</div>';

  container.innerHTML = html;
  if (window.lucide) window.lucide.createIcons();
}

/**
 * Initialize application on DOM ready
 */
document.addEventListener('DOMContentLoaded', () => {
  loadStorageData();

  // Enforce Authentication Gate
  checkAuthGateState();

  // If user is authenticated, sync real courses quietly in background
  const auth = localStorage.getItem(STORAGE_KEYS.ECLASS_AUTH);
  if (auth) {
    try {
      const parsedAuth = JSON.parse(auth);
      if (parsedAuth && parsedAuth.isValidated) {
        syncKrsFromRealEclass(false);
      }
    } catch {}
  }

  // Check active course every 60s
  setInterval(renderOngoingCourseBanner, 60000);

  // Init chart
  const canvasEl = document.getElementById('chart-grade-distribution');
  if (canvasEl) {
    initGradeDistributionChart(canvasEl);
    updateGradeDistributionChart(appState.history);
  }

  // Bind forms
  const formCourse = document.getElementById('form-course');
  if (formCourse) formCourse.addEventListener('submit', handleCourseSubmit);

  const formSimCourse = document.getElementById('form-sim-course');
  if (formSimCourse) formSimCourse.addEventListener('submit', handleSimCourseSubmit);

  const formHistory = document.getElementById('form-history');
  if (formHistory) formHistory.addEventListener('submit', handleHistorySubmit);

  const formSession = document.getElementById('form-session');
  if (formSession) formSession.addEventListener('submit', handleSessionSubmit);

  // Set default tab
  switchTab('krs');

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
});
