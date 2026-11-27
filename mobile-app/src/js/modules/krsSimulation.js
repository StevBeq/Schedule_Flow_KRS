/**
 * @file krsSimulation.js
 * Multi-Semester KRS Simulation engine for mobile:
 * Semester selector 1-8, Parallel class options, 1-click option switch, clash calculation,
 * and 1-click apply to active KRS.
 */

import { AVAILABLE_SEMESTERS, DAYS_OF_WEEK, STORAGE_KEYS } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { timeToMinutes } from './clashDetector.js';
import { escapeHTML, showToast } from '../ui/toast.js';
import { hapticMedium, hapticSelection, hapticWarning } from '../utils/haptics.js';
import { getSessionLabel } from './krsPlanner.js';

/**
 * Calculates clashes specifically within active courses of a given semester simulation
 * @param {number} semester
 * @returns {Set<string>}
 */
export function calculateSimulationClashes(semester) {
  const clashSet = new Set();
  const semesterCourses = appState.simulations.filter(
    (c) => Number(c.semester) === Number(semester) && c.isActive !== false
  );
  const len = semesterCourses.length;

  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      const c1 = semesterCourses[i];
      const c2 = semesterCourses[j];

      if (c1.day === c2.day) {
        const startA = timeToMinutes(c1.startTime);
        const endA = timeToMinutes(c1.endTime);
        const startB = timeToMinutes(c2.startTime);
        const endB = timeToMinutes(c2.endTime);

        if (startA < endB && endA > startB) {
          clashSet.add(c1.id);
          clashSet.add(c2.id);
        }
      }
    }
  }

  return clashSet;
}

/**
 * Render Horizontal Semester Tabs
 */
export function renderSemesterPills() {
  const container = document.getElementById('simulation-semester-pills');
  if (!container) return;

  const currentSem = Number(appState.activeSimulationSemester) || 5;

  container.innerHTML = AVAILABLE_SEMESTERS.map((sem) => {
    const isSelected = sem === currentSem;
    const isStudentSem = sem === (Number(appState.currentStudentSemester) || 5);
    
    let pillClass = isSelected
      ? 'bg-brand-yellow text-black border-2 border-black shadow-neo-sm font-black'
      : 'bg-white text-zinc-700 border-2 border-black/40 font-bold';

    return `
      <button 
        onclick="window.switchSimulationSemester(${sem})" 
        class="neo-btn px-3.5 py-1.5 rounded-xl text-xs whitespace-nowrap ${pillClass} transition-all shrink-0 flex items-center gap-1.5">
        <span>Semester ${sem}</span>
        ${isStudentSem ? `<span class="w-2 h-2 rounded-full bg-brand-green border border-black" title="Semester Mahasiswa Aktif"></span>` : ''}
      </button>
    `;
  }).join('');
}

/**
 * Switch semester tab
 * @param {number} semester 
 */
export function switchSimulationSemester(semester) {
  hapticSelection();
  appState.activeSimulationSemester = Number(semester);
  renderSemesterPills();
  renderSimulationView();
}

/**
 * Render main Simulation view
 */
export function renderSimulationView() {
  renderSemesterPills();

  const semester = Number(appState.activeSimulationSemester) || 5;
  const allSemCourses = appState.simulations.filter(
    (c) => Number(c.semester) === semester
  );

  const clashSet = calculateSimulationClashes(semester);

  // Compute stats
  const activeCourses = allSemCourses.filter((c) => c.isActive !== false);
  const totalSks = activeCourses.reduce((acc, c) => acc + (Number(c.sks) || 0), 0);

  const elSemTitle = document.getElementById('sim-current-sem-title');
  const elSemSks = document.getElementById('sim-stat-sks');
  const elSemClash = document.getElementById('sim-stat-clashes');

  if (elSemTitle) elSemTitle.textContent = `Semester ${semester}`;
  if (elSemSks) elSemSks.textContent = `${totalSks} SKS`;
  if (elSemClash) elSemClash.textContent = `${clashSet.size} Bentrok`;

  const container = document.getElementById('simulation-cards-list');
  if (!container) return;

  if (allSemCourses.length === 0) {
    container.innerHTML = `
      <div class="neo-card p-6 rounded-2xl bg-white text-center flex flex-col items-center justify-center gap-3">
        <div class="w-14 h-14 rounded-2xl bg-brand-blue/30 neo-border flex items-center justify-center text-2xl">
          📑
        </div>
        <h4 class="font-heading font-black text-base">Belum Ada Rencana Semester ${semester}</h4>
        <p class="text-xs text-zinc-500 max-w-xs">Tambahkan mata kuliah atau kelas paralel untuk merancang simulasi semester ini.</p>
        <button onclick="window.openAddSimulationCourseModal()" class="neo-btn px-4 py-2.5 rounded-xl bg-brand-yellow text-xs font-black flex items-center gap-2 mt-2">
          <i data-lucide="plus" class="w-4 h-4"></i>
          <span>Tambah Matkul Semester ${semester}</span>
        </button>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  // Group courses by subject name
  const grouped = {};
  allSemCourses.forEach((c) => {
    const key = c.name.trim().toLowerCase();
    if (!grouped[key]) {
      grouped[key] = {
        name: c.name.trim(),
        sks: c.sks,
        options: []
      };
    }
    grouped[key].options.push(c);
  });

  let html = '';

  Object.values(grouped).forEach((group) => {
    const activeOption = group.options.find((o) => o.isActive !== false) || group.options[0];
    const isMultiple = group.options.length > 1;

    html += `
      <div class="neo-card bg-white p-4 rounded-2xl mb-4 flex flex-col gap-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <span class="sticker-badge bg-brand-yellow px-2 py-0.5 rounded text-[10px] font-black">
                ${group.sks} SKS
              </span>
              ${isMultiple ? `
                <span class="sticker-badge bg-brand-blue text-black px-2 py-0.5 rounded text-[10px] font-black">
                  ${group.options.length} OPSI KELAS
                </span>
              ` : ''}
            </div>
            <h4 class="font-heading font-black text-sm tracking-tight mt-1 text-black">
              ${escapeHTML(group.name)}
            </h4>
          </div>

          <button 
            onclick="window.openAddSimulationOptionModal('${escapeHTML(group.name)}', ${group.sks})" 
            class="neo-btn px-2.5 py-1 rounded-lg bg-zinc-100 text-[10px] font-extrabold flex items-center gap-1 shrink-0"
            title="Tambah Kelas Paralel">
            <i data-lucide="plus" class="w-3 h-3"></i>
            <span>Opsi Baru</span>
          </button>
        </div>

        <!-- Options Container -->
        <div class="flex flex-col gap-2 pt-1 border-t border-black/10">
    `;

    group.options.forEach((opt) => {
      const isOptActive = opt.isActive !== false;
      const isClash = isOptActive && clashSet.has(opt.id);
      const sessionLabel = getSessionLabel(opt);

      const optBg = isClash
        ? 'bg-rose-50 border-2 border-brand-red'
        : (isOptActive ? 'bg-amber-50/60 border-2 border-black' : 'bg-zinc-50 border-2 border-dashed border-zinc-300 opacity-80');

      html += `
        <div class="${optBg} p-2.5 rounded-xl flex items-center justify-between gap-2 transition-all">
          <div class="flex items-center gap-2.5 flex-grow min-w-0">
            <!-- Active Radio/Check Toggle -->
            <button 
              onclick="window.activateSimulationCourse('${opt.id}')"
              class="w-6 h-6 rounded-lg neo-border flex items-center justify-center shrink-0 ${isOptActive ? 'bg-brand-yellow font-black' : 'bg-white hover:bg-zinc-100'}"
              title="${isOptActive ? 'Pilihan Utama Aktif' : 'Klik untuk Mengaktifkan Opsi ini'}">
              ${isOptActive ? '✓' : ''}
            </button>

            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-black text-black truncate">${escapeHTML(opt.classCode || 'Kelas A')}</span>
                ${isOptActive ? `
                  <span class="text-[9px] font-extrabold bg-black text-white px-1.5 py-0.2 rounded">UTAMA</span>
                ` : `
                  <span class="text-[9px] font-bold text-zinc-400">CADANGAN</span>
                `}
                ${isClash ? `<span class="text-[9px] font-black text-brand-red bg-red-100 px-1.5 py-0.2 rounded border border-brand-red">⚠️ BENTROK</span>` : ''}
              </div>

              <div class="text-[11px] font-medium text-zinc-600 truncate mt-0.5">
                📅 ${opt.day}, ${opt.startTime} - ${opt.endTime} 
                ${opt.room ? `• 📍 ${escapeHTML(opt.room)}` : ''}
                ${opt.lecturer ? `• 👨‍🏫 ${escapeHTML(opt.lecturer)}` : ''}
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div class="flex items-center gap-1 shrink-0">
            <button 
              onclick="window.openEditSimulationCourseModal('${opt.id}')" 
              class="p-1 rounded bg-white hover:bg-zinc-100 neo-border text-zinc-700" 
              title="Edit">
              <i data-lucide="edit-2" class="w-3 h-3"></i>
            </button>
            <button 
              onclick="window.deleteSimulationCourse('${opt.id}')" 
              class="p-1 rounded bg-white hover:bg-rose-100 neo-border text-zinc-700 hover:text-brand-red" 
              title="Hapus">
              <i data-lucide="trash" class="w-3 h-3"></i>
            </button>
          </div>
        </div>
      `;
    });

    html += `
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
  if (window.lucide) window.lucide.createIcons();
}

/**
 * Activate a course option (switches others in same subject & semester to inactive)
 * @param {string} courseId 
 */
export function activateSimulationCourse(courseId) {
  hapticMedium();
  const target = appState.simulations.find((c) => c.id === courseId);
  if (!target) return;

  const sameSubjectCourses = appState.simulations.filter(
    (c) => Number(c.semester) === Number(target.semester) && c.name.trim().toLowerCase() === target.name.trim().toLowerCase()
  );

  sameSubjectCourses.forEach((c) => {
    c.isActive = (c.id === courseId);
  });

  saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
  renderSimulationView();
  showToast(`Opsi "${target.classCode}" diaktifkan!`, 'success');
}

/**
 * Delete a simulation course entry
 * @param {string} courseId 
 */
export function deleteSimulationCourse(courseId) {
  const idx = appState.simulations.findIndex((c) => c.id === courseId);
  if (idx === -1) return;

  const deleted = appState.simulations[idx];

  openConfirmDialog({
    title: `Hapus Opsi "${deleted.classCode}"?`,
    message: `Mata kuliah ${deleted.name} (${deleted.classCode}) pada Semester ${deleted.semester} akan dihapus dari simulasi.`,
    confirmText: 'Ya, Hapus',
    confirmBg: 'bg-brand-red text-white',
    onConfirm: () => {
      appState.simulations.splice(idx, 1);
      saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);

      showToast(`Opsi "${deleted.name} (${deleted.classCode})" dihapus.`, 'info');
      renderSimulationView();
    }
  });
}

import { openConfirmDialog } from '../ui/bottomSheets.js';

/**
 * Apply current active simulation courses directly to active KRS schedule
 */
export function applySimulationToKrs() {
  const semester = Number(appState.activeSimulationSemester) || 5;
  const activeCourses = appState.simulations.filter(
    (c) => Number(c.semester) === semester && c.isActive !== false
  );

  if (activeCourses.length === 0) {
    showToast(`Tidak ada mata kuliah aktif di Semester ${semester} untuk diterapkan.`, 'warning');
    return;
  }

  openConfirmDialog({
    title: `Terapkan Semester ${semester} ke Jadwal?`,
    message: `Jadwal KRS aktif saat ini akan digantikan oleh ${activeCourses.length} mata kuliah pilihan utama dari Semester ${semester}. Tindakan ini tidak dapat dibatalkan.`,
    confirmText: 'Ya, Terapkan',
    confirmBg: 'bg-brand-green text-black',
    onConfirm: () => {
      // Convert simulation courses to planned courses with accurate SKS (including 0 SKS)
      const newPlannedCourses = activeCourses.map((s, idx) => ({
        id: `crs-${Date.now()}-${idx}`,
        name: s.classCode ? `${s.name} (${s.classCode})` : s.name,
        sks: typeof s.sks === 'number' ? s.sks : (Number(s.sks) >= 0 ? Number(s.sks) : 0),
        day: s.day || 'Senin',
        lecturer: s.lecturer || '',
        room: s.room || '',
        isCustomTime: Boolean(s.isCustomTime),
        sessionId: s.sessionId || '',
        startTime: s.startTime || '07:00',
        endTime: s.endTime || '08:40'
      }));

      appState.courses = newPlannedCourses;
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);

      showToast(`Berhasil menerapkan ${newPlannedCourses.length} matkul Semester ${semester} ke Jadwal Utama!`, 'success');
    }
  });
}

/**
 * Clear all courses in current simulation semester
 */
export function clearCurrentSemesterCourses() {
  const semester = Number(appState.activeSimulationSemester) || 5;

  openConfirmDialog({
    title: `Hapus Rencana Semester ${semester}?`,
    message: `Seluruh mata kuliah dan opsi paralel pada Semester ${semester} akan dihapus secara permanen.`,
    confirmText: 'Ya, Hapus Semua',
    confirmBg: 'bg-brand-red text-white',
    onConfirm: () => {
      appState.simulations = appState.simulations.filter(
        (c) => Number(c.semester) !== semester
      );
      saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
      renderSimulationView();
      showToast(`Seluruh rencana Semester ${semester} telah dibersihkan.`, 'info');
    }
  });
}
