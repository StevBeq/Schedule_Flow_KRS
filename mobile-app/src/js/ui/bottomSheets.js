/**
 * @file bottomSheets.js
 * Mobile Bottom Sheet Drawers manager with thumb-friendly inputs, spring animation, and validation.
 */

import { appState, saveToStorage } from '../state/store.js';
import { STORAGE_KEYS, GRADE_POINTS } from '../config/constants.js';
import { isValidTimeRange } from '../modules/clashDetector.js';
import { showToast } from './toast.js';
import { hapticMedium, hapticLight, hapticWarning } from '../utils/haptics.js';
import { animateBottomSheetOpen, animateBottomSheetClose } from './animations.js';
import { updateTopMetrics, renderKrsCards } from '../modules/krsPlanner.js';
import { renderSimulationView } from '../modules/krsSimulation.js';
import { renderTranscriptList, renderMasterSessions } from '../app.js';
import { parseAndRestoreJSON, downloadBackupJSON } from '../modules/dataBackup.js';

let sheetStack = [];

/**
 * Open any bottom sheet by ID
 * @param {string} sheetId 
 */
export function openBottomSheet(sheetId) {
  hapticLight();
  const overlay = document.getElementById('sheet-overlay');
  const sheet = document.getElementById(sheetId);
  if (!overlay || !sheet) return;

  if (!sheetStack.includes(sheetId)) {
    sheetStack.push(sheetId);
  }

  overlay.classList.remove('hidden');
  sheet.classList.remove('hidden');

  const content = sheet.querySelector('.sheet-content');
  if (content) {
    animateBottomSheetOpen(content);
  }

  if (window.lucide) window.lucide.createIcons();
}

/**
 * Close active bottom sheet or specific sheet by ID
 * @param {string|null} specificSheetId 
 */
export function closeBottomSheet(specificSheetId = null) {
  const overlay = document.getElementById('sheet-overlay');
  const sheetIdToClose = specificSheetId || (sheetStack.length > 0 ? sheetStack.pop() : null);

  if (specificSheetId) {
    sheetStack = sheetStack.filter((id) => id !== specificSheetId);
  }

  if (!sheetIdToClose) {
    closeAllBottomSheets();
    return;
  }

  const sheet = document.getElementById(sheetIdToClose);
  if (!sheet) {
    if (sheetStack.length === 0) closeAllBottomSheets();
    return;
  }

  const content = sheet.querySelector('.sheet-content');
  animateBottomSheetClose(content, () => {
    sheet.classList.add('hidden');
    if (sheetStack.length === 0) {
      if (overlay) overlay.classList.add('hidden');
      document.querySelectorAll('.bottom-sheet').forEach((s) => s.classList.add('hidden'));
    }
  });
}

/**
 * Force close all open bottom sheets & overlay
 */
export function closeAllBottomSheets() {
  const overlay = document.getElementById('sheet-overlay');
  if (overlay) overlay.classList.add('hidden');
  sheetStack = [];
  document.querySelectorAll('.bottom-sheet').forEach((s) => s.classList.add('hidden'));
}

// ----------------------------------------------------
// 1. COURSE FORM (JADWAL KRS AKTIF)
// ----------------------------------------------------

export function openAddCourseModal() {
  const form = document.getElementById('form-course');
  if (form) form.reset();

  const title = document.getElementById('sheet-course-title');
  if (title) title.textContent = 'Tambah Jadwal Kuliah';

  const idInput = document.getElementById('course-id');
  if (idInput) idInput.value = '';

  populateSessionDropdown('course-session');
  toggleCourseCustomTime(false);

  openBottomSheet('sheet-course');
}

export function openEditCourseModal(courseId) {
  const course = appState.courses.find((c) => c.id === courseId);
  if (!course) return;

  const title = document.getElementById('sheet-course-title');
  if (title) title.textContent = 'Edit Jadwal Kuliah';

  document.getElementById('course-id').value = course.id;
  document.getElementById('course-name').value = course.name;
  document.getElementById('course-sks').value = course.sks;
  document.getElementById('course-day').value = course.day;
  document.getElementById('course-lecturer').value = course.lecturer || '';
  document.getElementById('course-room').value = course.room || '';

  populateSessionDropdown('course-session', course.sessionId);

  const customToggle = document.getElementById('course-custom-toggle');
  if (customToggle) customToggle.checked = Boolean(course.isCustomTime);

  toggleCourseCustomTime(Boolean(course.isCustomTime));

  document.getElementById('course-start-time').value = course.startTime || '07:00';
  document.getElementById('course-end-time').value = course.endTime || '08:40';

  openBottomSheet('sheet-course');
}

export function toggleCourseCustomTime(isCustom) {
  const customSection = document.getElementById('course-custom-time-section');
  const sessionSection = document.getElementById('course-session-section');
  const customToggle = document.getElementById('course-custom-toggle');

  if (customToggle) customToggle.checked = isCustom;

  if (isCustom) {
    if (customSection) customSection.classList.remove('hidden');
    if (sessionSection) sessionSection.classList.add('hidden');
  } else {
    if (customSection) customSection.classList.add('hidden');
    if (sessionSection) sessionSection.classList.remove('hidden');
  }
}

/**
 * Open Custom Neo-Brutalist Confirmation Dialog
 * @param {object} options
 * @param {string} options.title
 * @param {string} options.message
 * @param {string} [options.confirmText]
 * @param {string} [options.confirmBg]
 * @param {Function} options.onConfirm
 */
export function openConfirmDialog({ title, message, confirmText = 'Ya, Lanjutkan', confirmBg = 'bg-brand-red text-white', onConfirm }) {
  hapticWarning();
  const elTitle = document.getElementById('confirm-modal-title');
  const elDesc = document.getElementById('confirm-modal-desc');
  const elActionBtn = document.getElementById('confirm-modal-action-btn');

  if (elTitle) elTitle.textContent = title || 'Konfirmasi Tindakan';
  if (elDesc) elDesc.textContent = message || 'Apakah Anda yakin ingin melanjutkan tindakan ini?';
  if (elActionBtn) {
    elActionBtn.textContent = confirmText;
    elActionBtn.className = `neo-btn py-2.5 px-3 rounded-xl ${confirmBg} text-xs font-black shadow-neo`;
    elActionBtn.onclick = () => {
      closeBottomSheet('sheet-confirm');
      if (typeof onConfirm === 'function') {
        onConfirm();
      }
    };
  }

  openBottomSheet('sheet-confirm');
}

export function handleCourseSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('course-id').value;
  const name = document.getElementById('course-name').value.trim();
  const rawSks = parseInt(document.getElementById('course-sks').value, 10);
  const sks = !isNaN(rawSks) && rawSks >= 0 ? rawSks : 0;
  const day = document.getElementById('course-day').value;
  const lecturer = document.getElementById('course-lecturer').value.trim();
  const room = document.getElementById('course-room').value.trim();
  const isCustomTime = document.getElementById('course-custom-toggle').checked;

  let sessionId = '';
  let startTime = '07:00';
  let endTime = '08:40';

  if (isCustomTime) {
    startTime = document.getElementById('course-start-time').value;
    endTime = document.getElementById('course-end-time').value;

    if (!isValidTimeRange(startTime, endTime)) {
      showToast('Jam selesai harus lebih akhir daripada jam mulai!', 'warning');
      return;
    }
  } else {
    sessionId = document.getElementById('course-session').value;
    const sess = appState.sessions.find((s) => s.id === sessionId);
    if (sess) {
      startTime = sess.start;
      endTime = sess.end;
    }
  }

  if (!name) {
    showToast('Nama mata kuliah wajib diisi!', 'warning');
    return;
  }

  if (id) {
    // Edit existing
    const idx = appState.courses.findIndex((c) => c.id === id);
    if (idx !== -1) {
      appState.courses[idx] = {
        ...appState.courses[idx],
        name,
        sks,
        day,
        lecturer,
        room,
        isCustomTime,
        sessionId,
        startTime,
        endTime
      };
      showToast(`Jadwal "${name}" diperbarui!`, 'success');
    }
  } else {
    // Add new
    const newCourse = {
      id: `crs-${Date.now()}`,
      name,
      sks,
      day,
      lecturer,
      room,
      isCustomTime,
      sessionId,
      startTime,
      endTime
    };
    appState.courses.push(newCourse);
    showToast(`Mata kuliah "${name}" ditambahkan!`, 'success');
  }

  saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
  updateTopMetrics();
  renderKrsCards();
  closeBottomSheet();
}

// ----------------------------------------------------
// 2. SIMULATION COURSE FORM
// ----------------------------------------------------

export function openAddSimulationCourseModal() {
  const form = document.getElementById('form-sim-course');
  if (form) form.reset();

  const title = document.getElementById('sheet-sim-course-title');
  const currentSem = Number(appState.activeSimulationSemester) || 5;
  if (title) title.textContent = `Tambah Matkul (Semester ${currentSem})`;

  document.getElementById('sim-course-id').value = '';
  document.getElementById('sim-course-sem').value = currentSem;
  document.getElementById('sim-course-code').value = 'Kelas A';

  populateSessionDropdown('sim-course-session');
  toggleSimCustomTime(false);

  openBottomSheet('sheet-sim-course');
}

export function openAddSimulationOptionModal(subjectName, sks) {
  const form = document.getElementById('form-sim-course');
  if (form) form.reset();

  const currentSem = Number(appState.activeSimulationSemester) || 5;
  const title = document.getElementById('sheet-sim-course-title');
  if (title) title.textContent = `Tambah Opsi Kelas (${subjectName})`;

  document.getElementById('sim-course-id').value = '';
  document.getElementById('sim-course-sem').value = currentSem;
  document.getElementById('sim-course-name').value = subjectName;
  document.getElementById('sim-course-sks').value = (typeof sks === 'number' && !isNaN(sks)) ? sks : 3;
  document.getElementById('sim-course-code').value = 'Kelas B';

  populateSessionDropdown('sim-course-session');
  toggleSimCustomTime(false);

  openBottomSheet('sheet-sim-course');
}

export function openEditSimulationCourseModal(simId) {
  const sim = appState.simulations.find((s) => s.id === simId);
  if (!sim) return;

  const title = document.getElementById('sheet-sim-course-title');
  if (title) title.textContent = `Edit Matkul Simulasi`;

  document.getElementById('sim-course-id').value = sim.id;
  document.getElementById('sim-course-sem').value = sim.semester;
  document.getElementById('sim-course-name').value = sim.name;
  document.getElementById('sim-course-code').value = sim.classCode || 'Kelas A';
  document.getElementById('sim-course-sks').value = typeof sim.sks === 'number' ? sim.sks : 3;
  document.getElementById('sim-course-day').value = sim.day;
  document.getElementById('sim-course-lecturer').value = sim.lecturer || '';
  document.getElementById('sim-course-room').value = sim.room || '';

  populateSessionDropdown('sim-course-session', sim.sessionId);

  const customToggle = document.getElementById('sim-custom-toggle');
  if (customToggle) customToggle.checked = Boolean(sim.isCustomTime);

  toggleSimCustomTime(Boolean(sim.isCustomTime));

  document.getElementById('sim-start-time').value = sim.startTime || '07:00';
  document.getElementById('sim-end-time').value = sim.endTime || '08:40';

  openBottomSheet('sheet-sim-course');
}

export function toggleSimCustomTime(isCustom) {
  const customSection = document.getElementById('sim-custom-time-section');
  const sessionSection = document.getElementById('sim-session-section');
  const customToggle = document.getElementById('sim-custom-toggle');

  if (customToggle) customToggle.checked = isCustom;

  if (isCustom) {
    if (customSection) customSection.classList.remove('hidden');
    if (sessionSection) sessionSection.classList.add('hidden');
  } else {
    if (customSection) customSection.classList.add('hidden');
    if (sessionSection) sessionSection.classList.remove('hidden');
  }
}

export function handleSimCourseSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('sim-course-id').value;
  const semester = parseInt(document.getElementById('sim-course-sem').value, 10) || 5;
  const name = document.getElementById('sim-course-name').value.trim();
  const classCode = document.getElementById('sim-course-code').value.trim() || 'Kelas A';
  const rawSks = parseInt(document.getElementById('sim-course-sks').value, 10);
  const sks = !isNaN(rawSks) && rawSks >= 0 ? rawSks : 0;
  const day = document.getElementById('sim-course-day').value;
  const lecturer = document.getElementById('sim-course-lecturer').value.trim();
  const room = document.getElementById('sim-course-room').value.trim();
  const isCustomTime = document.getElementById('sim-custom-toggle').checked;

  let sessionId = '';
  let startTime = '07:00';
  let endTime = '08:40';

  if (isCustomTime) {
    startTime = document.getElementById('sim-start-time').value;
    endTime = document.getElementById('sim-end-time').value;

    if (!isValidTimeRange(startTime, endTime)) {
      showToast('Jam selesai harus lebih akhir daripada jam mulai!', 'warning');
      return;
    }
  } else {
    sessionId = document.getElementById('sim-course-session').value;
    const sess = appState.sessions.find((s) => s.id === sessionId);
    if (sess) {
      startTime = sess.start;
      endTime = sess.end;
    }
  }

  if (!name) {
    showToast('Nama mata kuliah wajib diisi!', 'warning');
    return;
  }

  if (id) {
    const idx = appState.simulations.findIndex((s) => s.id === id);
    if (idx !== -1) {
      appState.simulations[idx] = {
        ...appState.simulations[idx],
        semester,
        name,
        classCode,
        sks,
        day,
        lecturer,
        room,
        isCustomTime,
        sessionId,
        startTime,
        endTime
      };
      showToast(`Opsi "${name} (${classCode})" diperbarui!`, 'success');
    }
  } else {
    const existing = appState.simulations.filter(
      (s) => Number(s.semester) === semester && s.name.trim().toLowerCase() === name.toLowerCase()
    );
    const isFirstOption = existing.length === 0;

    const newSim = {
      id: `sim-${Date.now()}`,
      semester,
      name,
      classCode,
      isActive: isFirstOption,
      sks,
      day,
      lecturer,
      room,
      isCustomTime,
      sessionId,
      startTime,
      endTime
    };
    appState.simulations.push(newSim);
    showToast(`Matkul "${name} (${classCode})" ditambahkan!`, 'success');
  }

  saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
  renderSimulationView();
  closeBottomSheet();
}

// ----------------------------------------------------
// 3. TRANSCRIPT FORM
// ----------------------------------------------------

export function openAddHistoryModal() {
  const form = document.getElementById('form-history');
  if (form) form.reset();

  const title = document.getElementById('sheet-history-title');
  if (title) title.textContent = 'Input Nilai Transkrip';

  document.getElementById('history-id').value = '';
  document.getElementById('history-grade').value = 'A';

  openBottomSheet('sheet-history');
}

export function openEditHistoryModal(historyId) {
  const item = appState.history.find((h) => h.id === historyId);
  if (!item) return;

  const title = document.getElementById('sheet-history-title');
  if (title) title.textContent = 'Edit Nilai Transkrip';

  document.getElementById('history-id').value = item.id;
  document.getElementById('history-name').value = item.name;
  document.getElementById('history-sks').value = item.sks;
  document.getElementById('history-grade').value = item.grade;

  openBottomSheet('sheet-history');
}

export function handleHistorySubmit(e) {
  e.preventDefault();
  const id = document.getElementById('history-id').value;
  const name = document.getElementById('history-name').value.trim();
  const rawSks = parseInt(document.getElementById('history-sks').value, 10);
  const sks = !isNaN(rawSks) && rawSks >= 0 ? rawSks : 0;
  const grade = document.getElementById('history-grade').value;
  const point = GRADE_POINTS[grade] || 4.0;

  if (!name) {
    showToast('Nama mata kuliah wajib diisi!', 'warning');
    return;
  }

  if (id) {
    const idx = appState.history.findIndex((h) => h.id === id);
    if (idx !== -1) {
      appState.history[idx] = { id, name, sks, grade, point };
      showToast(`Nilai "${name}" diperbarui!`, 'success');
    }
  } else {
    appState.history.push({
      id: `his-${Date.now()}`,
      name,
      sks,
      grade,
      point
    });
    showToast(`Nilai "${name}" ditambahkan!`, 'success');
  }

  saveToStorage(STORAGE_KEYS.HISTORY, appState.history);
  renderTranscriptList();
  closeBottomSheet();
}

// ----------------------------------------------------
// 4. MASTER SESSION FORM
// ----------------------------------------------------

export function openAddSessionModal() {
  const form = document.getElementById('form-session');
  if (form) form.reset();

  const title = document.getElementById('sheet-session-title');
  if (title) title.textContent = 'Tambah Slot Sesi';

  document.getElementById('session-id').value = '';
  openBottomSheet('sheet-session');
}

export function openEditSessionModal(sessionId) {
  const sess = appState.sessions.find((s) => s.id === sessionId);
  if (!sess) return;

  const title = document.getElementById('sheet-session-title');
  if (title) title.textContent = 'Edit Slot Sesi';

  document.getElementById('session-id').value = sess.id;
  document.getElementById('session-name').value = sess.name;
  document.getElementById('session-start').value = sess.start;
  document.getElementById('session-end').value = sess.end;

  openBottomSheet('sheet-session');
}

export function handleSessionSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('session-id').value;
  const name = document.getElementById('session-name').value.trim();
  const start = document.getElementById('session-start').value;
  const end = document.getElementById('session-end').value;

  if (!name) {
    showToast('Nama sesi wajib diisi!', 'warning');
    return;
  }

  if (!isValidTimeRange(start, end)) {
    showToast('Jam selesai harus lebih akhir daripada jam mulai!', 'warning');
    return;
  }

  if (id) {
    const idx = appState.sessions.findIndex((s) => s.id === id);
    if (idx !== -1) {
      appState.sessions[idx] = { id, name, start, end };
      // Update planned and simulation courses that use this session
      appState.courses.forEach((c) => {
        if (c.sessionId === id && !c.isCustomTime) {
          c.startTime = start;
          c.endTime = end;
        }
      });
      appState.simulations.forEach((s) => {
        if (s.sessionId === id && !s.isCustomTime) {
          s.startTime = start;
          s.endTime = end;
        }
      });
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
      saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
      showToast(`Sesi "${name}" diperbarui!`, 'success');
    }
  } else {
    appState.sessions.push({
      id: `sess-${Date.now()}`,
      name,
      start,
      end
    });
    showToast(`Sesi "${name}" ditambahkan!`, 'success');
  }

  saveToStorage(STORAGE_KEYS.SESSIONS, appState.sessions);
  renderMasterSessions();
  closeBottomSheet();
}

// ----------------------------------------------------
// 5. BACKUP & RESTORE
// ----------------------------------------------------

export function handleBackupFileInput(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    const content = e.target.result;
    const result = parseAndRestoreJSON(content);
    if (result.success) {
      showToast(result.message, 'success');
      closeBottomSheet();
      // Trigger full UI refresh
      window.location.reload();
    } else {
      showToast(result.message, 'error');
    }
  };
  reader.onerror = () => {
    showToast('Gagal membaca file backup.', 'error');
  };
  reader.readAsText(file);
}

// Helper: Populate Session Dropdown
function populateSessionDropdown(selectId, selectedSessionId = '') {
  const select = document.getElementById(selectId);
  if (!select) return;

  select.innerHTML = appState.sessions.map((s) => {
    const isSel = s.id === selectedSessionId ? 'selected' : '';
    return `<option value="${s.id}" ${isSel}>${s.name} (${s.start} - ${s.end})</option>`;
  }).join('');
}
