/**
 * @file modals.js
 * Modal dialog handlers, form input validation, and user interaction controller.
 */

import { GRADE_POINTS, AVAILABLE_SEMESTERS } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { STORAGE_KEYS } from '../config/constants.js';
import { isValidTimeRange } from '../modules/clashDetector.js';
import { saveMasterSession } from '../modules/sessionConfig.js';
import { showToast, escapeHTML } from './toast.js';
import { animateModalIn } from './animations.js';

export function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  const card = modal.querySelector('.neo-card');
  if (card) animateModalIn(card);
  if (window.lucide) window.lucide.createIcons();
}

export function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

export function toggleCustomTimeFields(isCustom) {
  const sessionWrap = document.getElementById('session-select-wrapper');
  const customWrap = document.getElementById('custom-time-wrapper');
  if (!sessionWrap || !customWrap) return;

  if (isCustom) {
    sessionWrap.classList.add('hidden');
    customWrap.classList.remove('hidden');
    customWrap.classList.add('grid');
  } else {
    sessionWrap.classList.remove('hidden');
    customWrap.classList.add('hidden');
    customWrap.classList.remove('grid');
  }
}

export function onSessionDropdownChange(sessionId) {
  if (!sessionId) return;
  const sess = appState.sessions.find((s) => s.id === sessionId);
  if (sess) {
    const startInput = document.getElementById('course-start-time');
    const endInput = document.getElementById('course-end-time');
    if (startInput) startInput.value = sess.start;
    if (endInput) endInput.value = sess.end;
  }
}

export function openAddCourseModal() {
  const form = document.getElementById('form-course');
  if (form) form.reset();
  const idInput = document.getElementById('course-id');
  if (idInput) idInput.value = '';
  const roomInput = document.getElementById('course-room');
  if (roomInput) roomInput.value = '';
  const title = document.getElementById('modal-course-title');
  if (title) title.innerText = 'Tambah Mata Kuliah';
  toggleCustomTimeFields(false);
  openModal('modal-course');
}

export function openEditCourseModal(id) {
  const course = appState.courses.find((c) => c.id === id);
  if (!course) return;

  document.getElementById('course-id').value = course.id;
  document.getElementById('course-name').value = course.name;
  document.getElementById('course-sks').value = course.sks;
  document.getElementById('course-day').value = course.day;
  document.getElementById('course-lecturer').value = course.lecturer || '';
  const roomInput = document.getElementById('course-room');
  if (roomInput) roomInput.value = course.room || '';
  document.getElementById('toggle-custom-time').checked = course.isCustomTime;
  document.getElementById('course-session-id').value = course.sessionId || '';
  document.getElementById('course-start-time').value = course.startTime;
  document.getElementById('course-end-time').value = course.endTime;

  const title = document.getElementById('modal-course-title');
  if (title) title.innerText = 'Edit Mata Kuliah';
  toggleCustomTimeFields(course.isCustomTime);
  openModal('modal-course');
}

export function handleCourseSubmit(e, onComplete) {
  e.preventDefault();
  const id = document.getElementById('course-id').value;
  const name = document.getElementById('course-name').value.trim();
  const sksInput = document.getElementById('course-sks').value;
  const sks = sksInput === '' || isNaN(Number(sksInput)) ? 0 : Math.max(0, Number(sksInput));
  const day = document.getElementById('course-day').value;
  const lecturer = document.getElementById('course-lecturer').value.trim();
  const room = (document.getElementById('course-room')?.value || '').trim();
  const isCustomTime = document.getElementById('toggle-custom-time').checked;
  let sessionId = document.getElementById('course-session-id').value;
  let startTime = document.getElementById('course-start-time').value;
  let endTime = document.getElementById('course-end-time').value;

  if (!isCustomTime && sessionId) {
    const sess = appState.sessions.find((s) => s.id === sessionId);
    if (sess) {
      startTime = sess.start;
      endTime = sess.end;
    }
  }

  if (!startTime || !endTime) {
    showToast('Waktu kuliah wajib diisi dengan benar!', 'error');
    return;
  }

  if (!isValidTimeRange(startTime, endTime)) {
    showToast('Jam selesai kuliah harus lebih akhir dari jam mulai!', 'error');
    return;
  }

  if (id) {
    const idx = appState.courses.findIndex((c) => c.id === id);
    if (idx !== -1) {
      appState.courses[idx] = {
        id,
        name,
        sks,
        day,
        lecturer,
        room,
        isCustomTime,
        sessionId: isCustomTime ? '' : sessionId,
        startTime,
        endTime
      };
      showToast('Mata kuliah berhasil diperbarui!');
    }
  } else {
    const newCourse = {
      id: `crs-${Date.now()}`,
      name,
      sks,
      day,
      lecturer,
      room,
      isCustomTime,
      sessionId: isCustomTime ? '' : sessionId,
      startTime,
      endTime
    };
    appState.courses.push(newCourse);
    showToast('Mata kuliah berhasil ditambahkan ke jadwal!');
  }

  saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
  closeModal('modal-course');
  if (typeof onComplete === 'function') onComplete();
}

export function openAddHistoryModal() {
  const form = document.getElementById('form-history');
  if (form) form.reset();
  const idInput = document.getElementById('history-id');
  if (idInput) idInput.value = '';
  const title = document.getElementById('modal-history-title');
  if (title) title.innerText = 'Input Nilai Matkul';
  openModal('modal-history');
}

export function openEditHistoryModal(id) {
  const item = appState.history.find((h) => h.id === id);
  if (!item) return;

  document.getElementById('history-id').value = item.id;
  document.getElementById('history-name').value = item.name;
  document.getElementById('history-sks').value = item.sks;
  document.getElementById('history-grade').value = item.grade;

  const title = document.getElementById('modal-history-title');
  if (title) title.innerText = 'Edit Nilai Matkul';
  openModal('modal-history');
}

export function handleHistorySubmit(e, onComplete) {
  e.preventDefault();
  const id = document.getElementById('history-id').value;
  const name = document.getElementById('history-name').value.trim();
  const sksInput = document.getElementById('history-sks').value;
  const sks = sksInput === '' || isNaN(Number(sksInput)) ? 0 : Math.max(0, Number(sksInput));
  const grade = document.getElementById('history-grade').value;
  const point = GRADE_POINTS[grade] ?? 4.0;

  if (!name) {
    showToast('Nama mata kuliah riwayat wajib diisi!', 'error');
    return;
  }

  if (id) {
    const idx = appState.history.findIndex((h) => h.id === id);
    if (idx !== -1) {
      appState.history[idx] = { id, name, sks, grade, point };
      showToast('Data riwayat nilai diperbarui!');
    }
  } else {
    const newHist = { id: `his-${Date.now()}`, name, sks, grade, point };
    appState.history.push(newHist);
    showToast('Nilai mata kuliah ditambahkan ke transkrip!');
  }

  saveToStorage(STORAGE_KEYS.HISTORY, appState.history);
  closeModal('modal-history');
  if (typeof onComplete === 'function') onComplete();
}

export function openAddSessionModal() {
  const form = document.getElementById('form-session');
  if (form) form.reset();
  const idInput = document.getElementById('session-id');
  if (idInput) idInput.value = '';
  const title = document.getElementById('modal-session-title');
  if (title) title.innerText = 'Tambah Sesi Baru';
  openModal('modal-session');
}

export function openEditSessionModal(id) {
  const sess = appState.sessions.find((s) => s.id === id);
  if (!sess) return;

  document.getElementById('session-id').value = sess.id;
  document.getElementById('session-name').value = sess.name;
  document.getElementById('session-start').value = sess.start;
  document.getElementById('session-end').value = sess.end;

  const title = document.getElementById('modal-session-title');
  if (title) title.innerText = 'Edit Jam Sesi';
  openModal('modal-session');
}

export function handleSessionFormSubmit(e, onComplete) {
  e.preventDefault();
  const id = document.getElementById('session-id').value;
  const name = document.getElementById('session-name').value;
  const start = document.getElementById('session-start').value;
  const end = document.getElementById('session-end').value;

  const result = saveMasterSession({ id, name, start, end });
  if (!result.success) {
    showToast(result.message, 'error');
    return;
  }

  showToast(result.message, 'success');
  closeModal('modal-session');
  if (typeof onComplete === 'function') onComplete();
}

/**
 * Open Semester Migration Modal
 */
export function openSemesterMigrationModal() {
  if (appState.courses.length === 0) {
    showToast('Tidak ada mata kuliah di jadwal KRS saat ini untuk dipindahkan.', 'info');
    return;
  }

  const container = document.getElementById('migration-courses-list');
  if (!container) return;

  container.innerHTML = '';
  appState.courses.forEach((course, idx) => {
    const row = document.createElement('div');
    row.className = 'p-3 bg-brand-bg rounded-xl neo-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-neo-sm';

    let optionsHtml = '';
    Object.keys(GRADE_POINTS).forEach((grade) => {
      const point = GRADE_POINTS[grade].toFixed(2);
      optionsHtml += `<option value="${grade}">${grade} (Bobot ${point})</option>`;
    });
 
    row.innerHTML = `
      <div class="flex items-center gap-3">
        <span class="w-7 h-7 rounded-lg bg-black text-white font-extrabold text-xs flex items-center justify-center shrink-0">
          ${idx + 1}
        </span>
        <div>
          <h4 class="font-bold text-sm text-black leading-snug">${escapeHTML(course.name)}</h4>
          <p class="text-xs text-zinc-600 font-semibold">${course.sks} SKS • ${escapeHTML(course.day)} (${escapeHTML(course.startTime)}-${escapeHTML(course.endTime)})</p>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <label class="text-xs font-black uppercase text-zinc-700">Nilai:</label>
        <select data-course-id="${course.id}" class="migration-grade-select p-2 bg-brand-yellow neo-border rounded-xl font-extrabold text-xs focus:outline-hidden">
          ${optionsHtml}
        </select>
      </div>
    `;

    container.appendChild(row);
  });

  const countBadge = document.getElementById('migration-course-count');
  if (countBadge) {
    countBadge.innerText = `${appState.courses.length} Mata Kuliah Terpilih`;
  }

  openModal('modal-migration');
}

/**
 * Handle Semester Migration Form Submit
 */
export function handleSemesterMigrationSubmit(e, onComplete) {
  e.preventDefault();
  const gradeSelects = document.querySelectorAll('.migration-grade-select');
  if (gradeSelects.length === 0) return;

  const clearKrs = document.getElementById('migration-clear-krs').checked;
  let migratedCount = 0;

  gradeSelects.forEach((sel) => {
    const courseId = sel.dataset.courseId;
    const grade = sel.value;
    const point = GRADE_POINTS[grade] ?? 4.0;
    const course = appState.courses.find((c) => c.id === courseId);

    if (course) {
      migratedCount++;
      appState.history.push({
        id: `his-${Date.now()}-${migratedCount}`,
        name: course.name,
        sks: course.sks,
        grade: grade,
        point: point
      });
    }
  });

  if (clearKrs) {
    appState.courses = [];
    saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
  }

  saveToStorage(STORAGE_KEYS.HISTORY, appState.history);
  closeModal('modal-migration');

  if (typeof onComplete === 'function') onComplete();
  showToast(`🎉 Berhasil memindahkan ${migratedCount} mata kuliah ke transkrip nilai!`, 'success');
}

/* ==========================================================
   SIMULATION COURSE MODAL HANDLERS
   ========================================================== */

export function toggleCustomSimulationTimeFields(isCustom) {
  const sessionWrap = document.getElementById('sim-session-select-wrapper');
  const customWrap = document.getElementById('sim-custom-time-wrapper');
  if (!sessionWrap || !customWrap) return;

  if (isCustom) {
    sessionWrap.classList.add('hidden');
    customWrap.classList.remove('hidden');
    customWrap.classList.add('grid');
  } else {
    sessionWrap.classList.remove('hidden');
    customWrap.classList.add('hidden');
    customWrap.classList.remove('grid');
  }
}

export function onSimulationSessionDropdownChange(sessionId) {
  if (!sessionId) return;
  const sess = appState.sessions.find((s) => s.id === sessionId);
  if (sess) {
    const startInput = document.getElementById('sim-course-start-time');
    const endInput = document.getElementById('sim-course-end-time');
    if (startInput) startInput.value = sess.start;
    if (endInput) endInput.value = sess.end;
  }
}

export function openAddSimulationCourseModal() {
  const form = document.getElementById('form-sim-course');
  if (form) form.reset();
  const idInput = document.getElementById('sim-course-id');
  if (idInput) idInput.value = '';
  const roomInput = document.getElementById('sim-course-room');
  if (roomInput) roomInput.value = '';

  const semSelect = document.getElementById('sim-course-semester');
  if (semSelect) {
    semSelect.value = appState.activeSimulationSemester || 1;
  }

  const classInput = document.getElementById('sim-course-class');
  if (classInput) classInput.value = 'Kelas A';

  const activeCheck = document.getElementById('sim-course-is-active');
  if (activeCheck) activeCheck.checked = true;

  const title = document.getElementById('modal-sim-course-title');
  if (title) title.innerText = 'Tambah Matkul Simulasi';
  toggleCustomSimulationTimeFields(false);
  openModal('modal-sim-course');
}

/**
 * Opens modal prefilled to quickly create a parallel class / alternative schedule option
 * @param {string} courseId
 */
export function openAddSimulationOptionModal(courseId) {
  const course = appState.simulations.find((c) => c.id === courseId);
  if (!course) return;

  const form = document.getElementById('form-sim-course');
  if (form) form.reset();

  document.getElementById('sim-course-id').value = '';
  document.getElementById('sim-course-semester').value = course.semester || 1;
  document.getElementById('sim-course-name').value = course.name;
  document.getElementById('sim-course-sks').value = course.sks;
  document.getElementById('sim-course-lecturer').value = course.lecturer || '';
  const roomInput = document.getElementById('sim-course-room');
  if (roomInput) roomInput.value = course.room || '';

  // Determine next class code label
  const siblings = appState.simulations.filter(
    (c) => Number(c.semester) === Number(course.semester) && c.name.trim().toLowerCase() === course.name.trim().toLowerCase()
  );
  const nextLetter = String.fromCharCode(65 + siblings.length); // A, B, C, D...
  const classInput = document.getElementById('sim-course-class');
  if (classInput) classInput.value = `Kelas ${nextLetter}`;

  const activeCheck = document.getElementById('sim-course-is-active');
  if (activeCheck) activeCheck.checked = false; // Backup option by default

  const title = document.getElementById('modal-sim-course-title');
  if (title) title.innerText = `Tambah Opsi Kelas Baru: ${course.name}`;
  toggleCustomSimulationTimeFields(false);
  openModal('modal-sim-course');
}

export function openEditSimulationCourseModal(id) {
  const course = appState.simulations.find((c) => c.id === id);
  if (!course) return;

  document.getElementById('sim-course-id').value = course.id;
  document.getElementById('sim-course-semester').value = course.semester || 1;
  document.getElementById('sim-course-name').value = course.name;
  document.getElementById('sim-course-sks').value = course.sks;
  document.getElementById('sim-course-day').value = course.day;
  document.getElementById('sim-course-lecturer').value = course.lecturer || '';
  const roomInput = document.getElementById('sim-course-room');
  if (roomInput) roomInput.value = course.room || '';

  const classInput = document.getElementById('sim-course-class');
  if (classInput) classInput.value = course.classCode || 'Kelas A';

  const activeCheck = document.getElementById('sim-course-is-active');
  if (activeCheck) activeCheck.checked = course.isActive !== false;

  document.getElementById('sim-toggle-custom-time').checked = course.isCustomTime;
  document.getElementById('sim-course-session-id').value = course.sessionId || '';
  document.getElementById('sim-course-start-time').value = course.startTime;
  document.getElementById('sim-course-end-time').value = course.endTime;

  const title = document.getElementById('modal-sim-course-title');
  if (title) title.innerText = 'Edit Matkul Simulasi';
  toggleCustomSimulationTimeFields(course.isCustomTime);
  openModal('modal-sim-course');
}

export function handleSimulationCourseSubmit(e, onComplete) {
  e.preventDefault();
  const id = document.getElementById('sim-course-id').value;
  const semester = Number(document.getElementById('sim-course-semester').value) || 1;
  const name = document.getElementById('sim-course-name').value.trim();
  const classCode = (document.getElementById('sim-course-class')?.value || 'Kelas A').trim();
  const isActive = Boolean(document.getElementById('sim-course-is-active')?.checked);
  const sksInput = document.getElementById('sim-course-sks').value;
  const sks = sksInput === '' || isNaN(Number(sksInput)) ? 0 : Math.max(0, Number(sksInput));
  const day = document.getElementById('sim-course-day').value;
  const lecturer = document.getElementById('sim-course-lecturer').value.trim();
  const room = (document.getElementById('sim-course-room')?.value || '').trim();
  const isCustomTime = document.getElementById('sim-toggle-custom-time').checked;
  let sessionId = document.getElementById('sim-course-session-id').value;
  let startTime = document.getElementById('sim-course-start-time').value;
  let endTime = document.getElementById('sim-course-end-time').value;

  if (!isCustomTime && sessionId) {
    const sess = appState.sessions.find((s) => s.id === sessionId);
    if (sess) {
      startTime = sess.start;
      endTime = sess.end;
    }
  }

  if (!startTime || !endTime) {
    showToast('Waktu kuliah simulasi wajib diisi!', 'error');
    return;
  }

  if (!isValidTimeRange(startTime, endTime)) {
    showToast('Jam selesai harus lebih akhir dari jam mulai!', 'error');
    return;
  }

  // If this item is set to active, deactivate other options of the same course in this semester
  if (isActive) {
    const nameNorm = name.toLowerCase();
    appState.simulations.forEach((c) => {
      if (Number(c.semester) === semester && c.name.trim().toLowerCase() === nameNorm && c.id !== id) {
        c.isActive = false;
      }
    });
  }

  if (id) {
    const idx = appState.simulations.findIndex((c) => c.id === id);
    if (idx !== -1) {
      appState.simulations[idx] = {
        id,
        semester,
        name,
        classCode,
        isActive,
        sks,
        day,
        lecturer,
        room,
        isCustomTime,
        sessionId: isCustomTime ? '' : sessionId,
        startTime,
        endTime
      };
      showToast(`Matkul simulasi Semester ${semester} (${classCode}) diperbarui!`);
    }
  } else {
    const newSim = {
      id: `sim-${Date.now()}`,
      semester,
      name,
      classCode,
      isActive,
      sks,
      day,
      lecturer,
      room,
      isCustomTime,
      sessionId: isCustomTime ? '' : sessionId,
      startTime,
      endTime
    };
    appState.simulations.push(newSim);
    showToast(`Matkul ${name} (${classCode}) berhasil ditambahkan ke Semester ${semester}!`);
  }

  // Ensure current view shows the target semester
  appState.activeSimulationSemester = semester;
  saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
  closeModal('modal-sim-course');
  if (typeof onComplete === 'function') onComplete();
}

