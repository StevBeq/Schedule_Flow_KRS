/**
 * @file krsSimulation.js
 * Multi-Semester KRS Simulation engine with multi-class/parallel options support,
 * independent semester tabs, clash detection, matrix grid, cards view,
 * 1-click option switcher, single-click clear per semester, and comprehensive PDF/Print Report generator.
 */

import { DAYS_OF_WEEK, AVAILABLE_SEMESTERS, STORAGE_KEYS } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { timeToMinutes } from './clashDetector.js';
import { escapeHTML, showToast } from '../ui/toast.js';

/**
 * Returns session display label (Session name only, e.g. "Sesi 1", "Sesi 4 (Malam)")
 * @param {object} course
 * @returns {string}
 */
export function getSessionLabel(course) {
  if (course.sessionId) {
    const sess = appState.sessions.find((s) => s.id === course.sessionId);
    if (sess) return sess.name;
  }
  if (course.isCustomTime) {
    return `Jam Kustom (${course.startTime} - ${course.endTime})`;
  }
  return 'Sesi Standar';
}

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
 * Detailed clash pairs analysis for reporting (Detects clashes for both Active choices and Backup options)
 * @param {number} semester
 * @returns {{ clashPairs: Array<object>, activeClashPairs: Array<object>, backupClashPairs: Array<object>, clashCourseIds: Set<string>, activeClashesCount: number }}
 */
export function getSimulationClashDetails(semester) {
  const allSemCourses = appState.simulations.filter(
    (c) => Number(c.semester) === Number(semester)
  );
  const activeCourses = allSemCourses.filter((c) => c.isActive !== false);
  const backupCourses = allSemCourses.filter((c) => c.isActive === false);

  const activeClashPairs = [];
  const backupClashPairs = [];
  const clashCourseIds = new Set();

  // 1. Active vs Active Clashes (Direct schedule conflict)
  const activeLen = activeCourses.length;
  for (let i = 0; i < activeLen; i++) {
    for (let j = i + 1; j < activeLen; j++) {
      const c1 = activeCourses[i];
      const c2 = activeCourses[j];

      if (c1.day === c2.day) {
        const startA = timeToMinutes(c1.startTime);
        const endA = timeToMinutes(c1.endTime);
        const startB = timeToMinutes(c2.startTime);
        const endB = timeToMinutes(c2.endTime);

        if (startA < endB && endA > startB) {
          clashCourseIds.add(c1.id);
          clashCourseIds.add(c2.id);

          activeClashPairs.push({
            type: 'UTAMA',
            day: c1.day,
            course1: c1,
            course2: c2,
            session1: getSessionLabel(c1),
            session2: getSessionLabel(c2)
          });
        }
      }
    }
  }

  // 2. Backup Option vs Active Courses Clashes
  backupCourses.forEach((bCourse) => {
    activeCourses.forEach((aCourse) => {
      // Don't flag clash against sibling option of the EXACT SAME course name
      if (bCourse.name.trim().toLowerCase() === aCourse.name.trim().toLowerCase()) return;

      if (bCourse.day === aCourse.day) {
        const startA = timeToMinutes(bCourse.startTime);
        const endA = timeToMinutes(bCourse.endTime);
        const startB = timeToMinutes(aCourse.startTime);
        const endB = timeToMinutes(aCourse.endTime);

        if (startA < endB && endA > startB) {
          clashCourseIds.add(bCourse.id);

          backupClashPairs.push({
            type: 'CADANGAN',
            day: bCourse.day,
            course1: bCourse,
            course2: aCourse,
            session1: getSessionLabel(bCourse),
            session2: getSessionLabel(aCourse)
          });
        }
      }
    });
  });

  const clashPairs = [...activeClashPairs, ...backupClashPairs];
  const activeClashesCount = activeClashPairs.length;

  return { clashPairs, activeClashPairs, backupClashPairs, clashCourseIds, activeClashesCount };
}



/**
 * Main render coordinator for Simulation View
 */
export function renderSimulationView() {
  renderSemesterTabs();
  updateSimulationMetrics();
  renderSimulationMatrix();
  renderSimulationCards();

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

/**
 * Changes current student semester (e.g. Sem 5)
 * @param {number|string} sem
 */
export function setCurrentStudentSemester(sem) {
  const parsed = Math.max(1, Math.min(8, parseInt(sem, 10) || 1));
  appState.currentStudentSemester = parsed;
  saveToStorage(STORAGE_KEYS.CURRENT_SEMESTER, parsed);

  // Switch simulation view to current student semester if currently viewing an earlier semester
  if (appState.activeSimulationSemester < parsed) {
    appState.activeSimulationSemester = parsed;
  }

  renderSimulationView();
  showToast(`🎓 Semester saat ini berhasil diatur ke Semester ${parsed}!`, 'success');
}

/**
 * Toggle past semesters expansion (minimized compact vs full pills)
 */
export function togglePastSemestersExpansion() {
  appState.isPastSemestersExpanded = !appState.isPastSemestersExpanded;
  renderSemesterTabs();
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

/**
 * Renders Semester Switcher Pills (Semester 1 s/d 8) with past semester minimization
 */
export function renderSemesterTabs() {
  const container = document.getElementById('simulation-semester-tabs');
  if (!container) return;

  container.innerHTML = '';
  const currentStudentSem = Number(appState.currentStudentSemester) || 5;
  const currentSimSem = Number(appState.activeSimulationSemester) || currentStudentSem;
  const isExpanded = appState.isPastSemestersExpanded || false;

  // Sync the current student semester select dropdown
  const studentSemSelect = document.getElementById('sim-current-student-sem-select');
  if (studentSemSelect) {
    studentSemSelect.value = String(currentStudentSem);
  }

  const pastSemesters = AVAILABLE_SEMESTERS.filter((s) => s < currentStudentSem);
  const currentAndFutureSemesters = AVAILABLE_SEMESTERS.filter((s) => s >= currentStudentSem);

  // Sync toggle past semesters button state
  const toggleBtn = document.getElementById('btn-toggle-past-semesters');
  const toggleIcon = document.getElementById('icon-toggle-past-sem');
  const toggleLabel = document.getElementById('label-toggle-past-sem');

  if (toggleBtn) {
    if (pastSemesters.length === 0) {
      toggleBtn.classList.add('hidden');
    } else {
      toggleBtn.classList.remove('hidden');
      if (isExpanded) {
        if (toggleLabel) toggleLabel.innerText = `Minimalkan Sem 1–${pastSemesters.length}`;
        if (toggleIcon) toggleIcon.setAttribute('data-lucide', 'minimize-2');
      } else {
        if (toggleLabel) toggleLabel.innerText = `Buka Sem 1–${pastSemesters.length} (${pastSemesters.length} Lampau)`;
        if (toggleIcon) toggleIcon.setAttribute('data-lucide', 'maximize-2');
      }
    }
  }

  // 1. Render Past Semesters (Minimized or Expanded)
  if (pastSemesters.length > 0) {
    if (!isExpanded) {
      // Minimized / Compact Group
      const pastGroup = document.createElement('div');
      pastGroup.className = 'flex items-center gap-1.5 p-1.5 bg-zinc-100 rounded-xl border-2 border-dashed border-zinc-300 shrink-0';

      const pastLabel = document.createElement('span');
      pastLabel.className = 'text-[10px] font-black text-zinc-500 uppercase px-1 flex items-center gap-1';
      pastLabel.innerHTML = `<i data-lucide="history" class="w-3 h-3 text-zinc-400"></i> <span class="hidden sm:inline">Lampau:</span>`;
      pastGroup.appendChild(pastLabel);

      pastSemesters.forEach((sem) => {
        const semCourses = appState.simulations.filter((c) => Number(c.semester) === sem);
        const activeCourses = semCourses.filter((c) => c.isActive !== false);
        const totalSks = activeCourses.reduce((acc, c) => acc + (Number(c.sks) || 0), 0);
        const isActive = (sem === currentSimSem);

        const miniBtn = document.createElement('button');
        miniBtn.type = 'button';
        miniBtn.onclick = () => switchSimulationSemester(sem);

        if (isActive) {
          miniBtn.className = 'neo-btn px-2.5 py-1 rounded-lg text-xs bg-brand-yellow font-black border-2 border-black flex items-center gap-1 shadow-neo-xs';
          miniBtn.innerHTML = `
            <span>Sem ${sem}</span>
            <span class="text-[9px] bg-black text-white px-1 py-0.2 rounded font-black">${totalSks} SKS</span>
          `;
          miniBtn.title = `Semester ${sem} (Lampau - ${totalSks} SKS)`;
        } else {
          miniBtn.className = 'px-2 py-1 rounded-lg text-xs font-bold bg-white text-zinc-700 hover:text-black hover:bg-zinc-200 border border-zinc-300 hover:border-black flex items-center gap-1 transition-all';
          miniBtn.innerHTML = `
            <span class="text-zinc-400 text-[10px]">✓</span>
            <span>${sem}</span>
            ${totalSks > 0 ? `<span class="w-1.5 h-1.5 rounded-full bg-brand-blue" title="${totalSks} SKS terdaftar"></span>` : ''}
          `;
          miniBtn.title = `Semester ${sem} (Lampau - ${totalSks} SKS) • Klik untuk membuka`;
        }

        pastGroup.appendChild(miniBtn);
      });

      container.appendChild(pastGroup);

      const divider = document.createElement('div');
      divider.className = 'h-7 w-0.5 bg-zinc-300 mx-0.5 hidden sm:block shrink-0';
      container.appendChild(divider);
    } else {
      // Expanded Past Semesters
      pastSemesters.forEach((sem) => {
        const semCourses = appState.simulations.filter((c) => Number(c.semester) === sem);
        const activeCourses = semCourses.filter((c) => c.isActive !== false);
        const totalSks = activeCourses.reduce((acc, c) => acc + (Number(c.sks) || 0), 0);
        const isActive = (sem === currentSimSem);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = () => switchSimulationSemester(sem);

        if (isActive) {
          btn.className = 'neo-btn px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm bg-brand-yellow font-black whitespace-nowrap shadow-neo flex items-center gap-1.5 border-2 border-black';
        } else {
          btn.className = 'neo-btn px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm bg-zinc-50 font-bold whitespace-nowrap flex items-center gap-1.5 border-2 border-zinc-400 hover:border-black hover:bg-zinc-100 text-zinc-700';
        }

        btn.innerHTML = `
          <span class="sticker-badge bg-zinc-300 text-zinc-800 text-[8px] px-1 py-0.2 rounded font-black">LAMPAU</span>
          <span>Sem ${sem}</span>
          <span class="sticker-badge ${isActive ? 'bg-black text-white' : 'bg-zinc-200 text-zinc-800'} px-2 py-0.5 rounded-md text-[10px]">
            ${totalSks} SKS
          </span>
        `;
        container.appendChild(btn);
      });

      const divider = document.createElement('div');
      divider.className = 'h-7 w-0.5 bg-zinc-300 mx-0.5 hidden sm:block shrink-0';
      container.appendChild(divider);
    }
  }

  // 2. Render Current & Future Semesters
  currentAndFutureSemesters.forEach((sem) => {
    const semCourses = appState.simulations.filter((c) => Number(c.semester) === sem);
    const activeCourses = semCourses.filter((c) => c.isActive !== false);
    const totalSks = activeCourses.reduce((acc, c) => acc + (Number(c.sks) || 0), 0);
    const isActive = (sem === currentSimSem);
    const isCurrentActiveSem = (sem === currentStudentSem);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.onclick = () => switchSimulationSemester(sem);

    if (isActive) {
      btn.className = 'neo-btn px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm bg-brand-yellow font-black whitespace-nowrap shadow-neo flex items-center gap-2 border-2 border-black';
    } else {
      btn.className = 'neo-btn px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm bg-white font-bold whitespace-nowrap flex items-center gap-2 border-2 border-black hover:bg-zinc-100';
    }

    let activeBadge = isCurrentActiveSem
      ? `<span class="sticker-badge bg-black text-brand-yellow px-1.5 py-0.5 rounded-md text-[9px] font-black">⭐ AKTIF</span>`
      : '';

    btn.innerHTML = `
      ${activeBadge}
      <span>Semester ${sem}</span>
      <span class="sticker-badge ${isActive ? 'bg-black text-white' : 'bg-zinc-200 text-zinc-800'} px-2 py-0.5 rounded-md text-[10px]">
        ${totalSks} SKS
      </span>
    `;

    container.appendChild(btn);
  });
}

/**
 * Updates stats for the active simulation semester
 */
export function updateSimulationMetrics() {
  const currentSem = Number(appState.activeSimulationSemester) || 1;
  const allSemCourses = appState.simulations.filter((c) => Number(c.semester) === currentSem);
  const activeCourses = allSemCourses.filter((c) => c.isActive !== false);
  const backupCourses = allSemCourses.filter((c) => c.isActive === false);
  const clashSet = calculateSimulationClashes(currentSem);

  const totalSks = activeCourses.reduce((acc, c) => acc + (Number(c.sks) || 0), 0);
  const conflictSks = activeCourses.filter((c) => clashSet.has(c.id)).reduce((acc, c) => acc + (Number(c.sks) || 0), 0);
  const validSks = Math.max(0, totalSks - conflictSks);

  const elTotal = document.getElementById('sim-stat-total-sks');
  const elValid = document.getElementById('sim-stat-valid-sks');
  const elConflict = document.getElementById('sim-stat-conflict-sks');
  const elCount = document.getElementById('sim-stat-course-count');
  const elTitle = document.getElementById('sim-active-semester-label');

  if (elTotal) elTotal.innerText = totalSks;
  if (elValid) elValid.innerText = validSks;
  if (elConflict) elConflict.innerText = conflictSks;
  if (elCount) {
    elCount.innerText = backupCourses.length > 0
      ? `${activeCourses.length} (+${backupCourses.length} opsi)`
      : `${activeCourses.length}`;
  }
  if (elTitle) elTitle.innerText = `Semester ${currentSem}`;

  const clashAlert = document.getElementById('sim-clash-alert-box');
  if (clashAlert) {
    if (clashSet.size > 0) {
      clashAlert.classList.remove('hidden');
      const desc = document.getElementById('sim-clash-alert-desc');
      if (desc) desc.innerText = `Ada ${clashSet.size} mata kuliah pilihan utama di Semester ${currentSem} yang memiliki jam bertabrakan.`;
    } else {
      clashAlert.classList.add('hidden');
    }
  }
}

/**
 * 1-Click Option Switcher:
 * Sets the selected option to active, and deactivates any other option of the same course name in this semester.
 * @param {string} courseId
 */
export function activateSimulationCourse(courseId) {
  const target = appState.simulations.find((c) => c.id === courseId);
  if (!target) return;

  const currentSem = target.semester;
  const targetNameNorm = target.name.trim().toLowerCase();

  // Deactivate sibling options of the same course
  appState.simulations.forEach((c) => {
    if (Number(c.semester) === Number(currentSem) && c.name.trim().toLowerCase() === targetNameNorm) {
      c.isActive = (c.id === courseId);
    }
  });

  saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
  renderSimulationView();
  showToast(`⚡ Beralih ke: ${target.name} (${target.classCode || 'Pilihan Baru'})!`, 'success');
}

/**
 * Renders weekly timetable matrix for simulated semester
 */
export function renderSimulationMatrix() {
  const container = document.getElementById('simulation-matrix-body');
  if (!container) return;

  container.innerHTML = '';
  const currentSem = Number(appState.activeSimulationSemester) || 1;
  const semCourses = appState.simulations.filter((c) => Number(c.semester) === currentSem);
  const clashSet = calculateSimulationClashes(currentSem);

  if (appState.sessions.length === 0) {
    container.innerHTML = `<div class="p-8 text-center text-sm font-bold text-zinc-500 bg-zinc-50 rounded-2xl neo-border">Belum ada master sesi kuliah.</div>`;
    return;
  }

  appState.sessions.forEach((sess) => {
    const row = document.createElement('div');
    row.className = 'grid grid-cols-7 gap-3 py-2.5 items-stretch';

    let rowHtml = `
      <div class="p-3 bg-brand-bg rounded-xl neo-border flex flex-col justify-center items-center text-center shadow-neo-sm">
        <span class="font-heading font-black text-sm tracking-tight">${escapeHTML(sess.name)}</span>
        <span class="text-xs font-bold text-zinc-700 mt-1 bg-white px-2 py-0.5 rounded-md neo-border">${escapeHTML(sess.start)} - ${escapeHTML(sess.end)}</span>
      </div>
    `;

    const sessStartMin = timeToMinutes(sess.start);
    const sessEndMin = timeToMinutes(sess.end);

    DAYS_OF_WEEK.forEach((day) => {
      const matchingCourses = semCourses.filter((c) => {
        if (c.day !== day) return false;
        const cStart = timeToMinutes(c.startTime);
        const cEnd = timeToMinutes(c.endTime);
        return (cStart < sessEndMin && cEnd > sessStartMin);
      });

      if (matchingCourses.length === 0) {
        rowHtml += `
          <div class="p-3 rounded-xl border-2 border-dashed border-zinc-200 min-h-[85px] flex items-center justify-center hover:bg-zinc-50 transition-colors">
            <span class="text-xs text-zinc-400 font-semibold">Kosong</span>
          </div>
        `;
      } else {
        rowHtml += `<div class="flex flex-col gap-2 min-h-[85px]">`;
        matchingCourses.forEach((c) => {
          const isSelected = c.isActive !== false;
          const isClash = isSelected && clashSet.has(c.id);

          let cardBg = 'bg-white text-black';
          let borderCls = 'neo-border';
          let badgeHtml = '';

          if (isSelected) {
            if (isClash) {
              cardBg = 'bg-brand-red text-black';
              borderCls = 'border-2 border-black ring-2 ring-red-500';
              badgeHtml = `<span class="sticker-badge bg-black text-brand-yellow text-[10px] px-1.5 py-0.5 rounded absolute -top-2.5 -right-1 rotate-2 animate-pulse">⚠️ BENTROK</span>`;
            } else {
              cardBg = 'bg-white text-black';
              badgeHtml = `<span class="sticker-badge bg-brand-yellow text-black text-[9px] px-1.5 py-0.5 rounded absolute -top-2.5 -right-1">${escapeHTML(c.classCode || 'Kelas A')}</span>`;
            }
          } else {
            // Backup Option (Inactive)
            cardBg = 'bg-zinc-50/90 text-zinc-700 hover:bg-white';
            borderCls = 'border-2 border-dashed border-zinc-400 hover:border-black';
            badgeHtml = `<span class="sticker-badge bg-zinc-300 text-zinc-800 text-[9px] px-1.5 py-0.5 rounded absolute -top-2.5 -right-1">CADANGAN: ${escapeHTML(c.classCode || 'Kelas B')}</span>`;
          }

          rowHtml += `
            <div class="${cardBg} ${borderCls} p-3 rounded-xl text-left shadow-neo-sm relative group flex flex-col justify-between transition-all">
              ${badgeHtml}
              <div>
                <div class="font-extrabold text-xs leading-snug line-clamp-2 ${isSelected ? 'text-black' : 'text-zinc-700'}">
                  ${escapeHTML(c.name)}
                </div>
                <div class="text-[11px] font-bold text-zinc-600 mt-1">
                  ${c.sks} SKS • ${escapeHTML(c.startTime)}-${escapeHTML(c.endTime)}
                </div>
                <div class="text-[10px] text-zinc-500 font-medium truncate mt-0.5">${escapeHTML(c.lecturer || 'Dosen -')}</div>
              </div>
              
              <div class="mt-2.5 pt-1.5 border-t border-black/20 flex flex-wrap items-center justify-between gap-1">
                ${!isSelected ? `
                  <button onclick="window.appHandler.activateSimulationCourse('${c.id}')" class="neo-btn px-2 py-1 bg-brand-green rounded-lg text-[10px] font-black flex items-center gap-1 shadow-neo-sm" title="Jadikan jadwal pilihan utama">
                    <i data-lucide="check-circle" class="w-3 h-3"></i>
                    <span>Pilih Ini</span>
                  </button>
                ` : `
                  <button onclick="window.appHandler.openAddSimulationOptionModal('${c.id}')" class="neo-btn px-2 py-1 bg-brand-blue rounded-lg text-[10px] font-black flex items-center gap-1 shadow-neo-sm" title="Tambah pilihan kelas paralel (Opsi B)">
                    <i data-lucide="plus" class="w-3 h-3"></i>
                    <span>+ Opsi</span>
                  </button>
                `}
                <div class="flex items-center gap-1 ml-auto">
                  <button onclick="window.appHandler.openEditSimulationCourseModal('${c.id}')" class="p-1.5 rounded-lg bg-brand-yellow neo-border text-xs hover:scale-105 transition-transform" title="Edit">
                    <i data-lucide="edit-2" class="w-3 h-3"></i>
                  </button>
                  <button onclick="window.appHandler.deleteSimulationCourse('${c.id}')" class="p-1.5 rounded-lg bg-brand-red text-white neo-border text-xs hover:scale-105 transition-transform" title="Hapus">
                    <i data-lucide="trash-2" class="w-3 h-3"></i>
                  </button>
                </div>
              </div>
            </div>
          `;
        });
        rowHtml += `</div>`;
      }
    });

    row.innerHTML = rowHtml;
    container.appendChild(row);
  });
}

/**
 * Renders course cards list for simulated semester
 */
export function renderSimulationCards() {
  const grid = document.getElementById('simulation-cards-grid');
  const emptyState = document.getElementById('simulation-empty-state');
  if (!grid || !emptyState) return;

  grid.innerHTML = '';
  const currentSem = Number(appState.activeSimulationSemester) || 1;
  const semCourses = appState.simulations.filter((c) => Number(c.semester) === currentSem);
  const clashSet = calculateSimulationClashes(currentSem);

  if (semCourses.length === 0) {
    emptyState.classList.remove('hidden');
    const emptyTitle = document.getElementById('sim-empty-sem-title');
    if (emptyTitle) emptyTitle.innerText = `Belum Ada Rencana Mata Kuliah di Semester ${currentSem}`;
    return;
  } else {
    emptyState.classList.add('hidden');
  }

  // Sort so active courses appear first, followed by backup options
  const sorted = [...semCourses].sort((a, b) => {
    if (a.name === b.name) {
      return (b.isActive !== false ? 1 : 0) - (a.isActive !== false ? 1 : 0);
    }
    return a.name.localeCompare(b.name);
  });

  sorted.forEach((course) => {
    const isSelected = course.isActive !== false;
    const isClash = isSelected && clashSet.has(course.id);
    const card = document.createElement('div');

    if (isSelected) {
      card.className = `neo-card neo-card-interactive p-5 rounded-2xl relative flex flex-col justify-between ${
        isClash ? 'bg-red-50 border-red-600 ring-2 ring-red-500' : 'bg-white'
      }`;
    } else {
      card.className =
        'neo-card p-5 rounded-2xl relative flex flex-col justify-between bg-zinc-50 border-2 border-dashed border-zinc-400 hover:border-black transition-all';
    }

    card.innerHTML = `
      <div>
        <div class="flex items-start justify-between gap-2 mb-3">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="sticker-badge bg-black text-white px-2 py-0.5 rounded-lg text-xs">
              Sem ${course.semester}
            </span>
            <span class="sticker-badge ${isSelected ? (isClash ? 'bg-brand-red text-black' : 'bg-brand-yellow') : 'bg-zinc-200 text-zinc-800'} px-2 py-0.5 rounded-lg text-xs">
              ${escapeHTML(course.day)}
            </span>
            <span class="sticker-badge ${isSelected ? 'bg-brand-green text-black' : 'bg-zinc-300 text-zinc-800'} px-2 py-0.5 rounded-lg text-xs font-black">
              ${escapeHTML(course.classCode || 'Kelas A')} ${isSelected ? '(UTAMA)' : '(CADANGAN)'}
            </span>
          </div>
          <span class="sticker-badge bg-black text-white px-2 py-0.5 rounded-lg text-xs font-black">
            ${course.sks} SKS
          </span>
        </div>

        ${isClash ? `
          <div class="mb-3 p-2 bg-brand-red rounded-xl neo-border text-xs font-black flex items-center gap-1.5 text-black">
            <i data-lucide="alert-octagon" class="w-4 h-4 shrink-0"></i>
            <span>Jadwal bentrok di semester ini!</span>
          </div>
        ` : ''}

        <h3 class="font-heading font-black text-base sm:text-lg leading-snug tracking-tight ${isSelected ? 'text-black' : 'text-zinc-700'}">
          ${escapeHTML(course.name)}
        </h3>
        
        <div class="mt-3.5 space-y-1.5 text-xs font-semibold text-zinc-700">
          <div class="flex items-center gap-2">
            <i data-lucide="clock" class="w-4 h-4 text-zinc-500 shrink-0"></i>
            <span>${escapeHTML(course.startTime)} - ${escapeHTML(course.endTime)} ${course.isCustomTime ? '(Jam Kustom)' : ''}</span>
          </div>
          <div class="flex items-center gap-2">
            <i data-lucide="user" class="w-4 h-4 text-zinc-500 shrink-0"></i>
            <span class="truncate">${escapeHTML(course.lecturer || 'Dosen Pengampu Belum Diatur')}</span>
          </div>
        </div>
      </div>

      <div class="mt-5 pt-3.5 border-t-2 border-dashed border-zinc-200 flex flex-wrap items-center justify-between gap-2">
        <div>
          ${isSelected ? `
            <button onclick="window.appHandler.openAddSimulationOptionModal('${course.id}')" class="neo-btn px-2.5 py-1.5 bg-brand-blue rounded-xl text-xs font-bold flex items-center gap-1" title="Tambah pilihan kelas alternatif">
              <i data-lucide="plus-circle" class="w-3.5 h-3.5"></i> + Opsi Kelas
            </button>
          ` : `
            <button onclick="window.appHandler.activateSimulationCourse('${course.id}')" class="neo-btn px-3 py-1.5 bg-brand-green rounded-xl text-xs font-black flex items-center gap-1.5 shadow-neo-sm">
              <i data-lucide="check-circle" class="w-3.5 h-3.5"></i> Jadikan Pilihan Utama
            </button>
          `}
        </div>

        <div class="flex items-center gap-2 ml-auto">
          <button onclick="window.appHandler.openEditSimulationCourseModal('${course.id}')" class="neo-btn px-3 py-1.5 bg-brand-yellow rounded-xl text-xs flex items-center gap-1.5">
            <i data-lucide="edit" class="w-3.5 h-3.5"></i> Edit
          </button>
          <button onclick="window.appHandler.deleteSimulationCourse('${course.id}')" class="neo-btn px-3 py-1.5 bg-brand-red text-white rounded-xl text-xs flex items-center gap-1.5">
            <i data-lucide="trash" class="w-3.5 h-3.5"></i> Hapus
          </button>
        </div>
      </div>
    `;

    grid.appendChild(card);
  });
}

/**
 * Switch active simulation semester tab
 * @param {number} semester
 */
export function switchSimulationSemester(semester) {
  appState.activeSimulationSemester = Number(semester);
  renderSimulationView();
  if (window.gsap) {
    gsap.from('#simulation-content-panel', { opacity: 0, y: 8, duration: 0.2, ease: 'power2.out' });
  }
}

/**
 * Toggle simulation view between Matrix and List
 * @param {'matrix'|'list'} mode
 */
export function toggleSimulationViewMode(mode) {
  appState.simulationViewMode = mode;
  const matrix = document.getElementById('sim-matrix-container');
  const list = document.getElementById('sim-list-container');
  const btnMatrix = document.getElementById('sim-btn-view-matrix');
  const btnList = document.getElementById('sim-btn-view-list');

  if (mode === 'matrix') {
    if (matrix) matrix.classList.remove('hidden');
    if (list) list.classList.add('hidden');
    if (btnMatrix) btnMatrix.className = 'px-3.5 py-1.5 text-xs font-extrabold rounded-lg bg-brand-yellow neo-border';
    if (btnList) btnList.className = 'px-3.5 py-1.5 text-xs font-bold rounded-lg hover:bg-zinc-200 transition-colors';
  } else {
    if (matrix) matrix.classList.add('hidden');
    if (list) list.classList.remove('hidden');
    if (btnList) btnList.className = 'px-3.5 py-1.5 text-xs font-extrabold rounded-lg bg-brand-yellow neo-border';
    if (btnMatrix) btnMatrix.className = 'px-3.5 py-1.5 text-xs font-bold rounded-lg hover:bg-zinc-200 transition-colors';
  }

  if (window.lucide) window.lucide.createIcons();
}

/**
 * Clear all courses in the active semester simulation
 */
export function clearCurrentSemesterCourses() {
  const currentSem = Number(appState.activeSimulationSemester) || 1;
  const count = appState.simulations.filter((c) => Number(c.semester) === currentSem).length;

  if (count === 0) {
    showToast(`Semester ${currentSem} sudah dalam keadaan kosong.`, 'info');
    return;
  }

  if (confirm(`Apakah Anda yakin ingin MENGHAPUS SEMUA (${count}) mata kuliah di SEMESTER ${currentSem}?\n\nSemester lainnya tidak akan terpengaruh.`)) {
    appState.simulations = appState.simulations.filter((c) => Number(c.semester) !== currentSem);
    saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
    renderSimulationView();
    showToast(`🧹 Seluruh mata kuliah di Semester ${currentSem} berhasil dibersihkan!`, 'info');
  }
}

/**
 * Apply this simulated semester's ACTIVE courses as the active KRS schedule
 */
export function applySimulationToKrs() {
  const currentSem = Number(appState.activeSimulationSemester) || 1;
  const semCourses = appState.simulations.filter(
    (c) => Number(c.semester) === currentSem && c.isActive !== false
  );

  if (semCourses.length === 0) {
    showToast(`Tidak ada mata kuliah aktif di Semester ${currentSem} untuk disalin.`, 'error');
    return;
  }

  if (confirm(`Terapkan ${semCourses.length} mata kuliah pilihan utama dari Semester ${currentSem} ke Jadwal KRS Utama?\n\nPerhatian: Jadwal KRS aktif sebelumnya akan digantikan oleh jadwal simulasi semester ini.`)) {
    appState.courses = semCourses.map((c, i) => ({
      id: `crs-${Date.now()}-${i}`,
      name: c.classCode ? `${c.name} (${c.classCode})` : c.name,
      sks: typeof c.sks === 'number' ? c.sks : (Number(c.sks) >= 0 ? Number(c.sks) : 0),
      day: c.day,
      lecturer: c.lecturer,
      isCustomTime: c.isCustomTime,
      sessionId: c.sessionId,
      startTime: c.startTime,
      endTime: c.endTime
    }));

    saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
    showToast(`✅ Berhasil menyalin rencana Semester ${currentSem} ke Jadwal KRS Utama!`, 'success');
  }
}

/**
 * Delete a single simulation course
 * @param {string} id
 */
export function deleteSimulationCourse(id) {
  if (confirm('Hapus mata kuliah ini dari simulasi?')) {
    appState.simulations = appState.simulations.filter((c) => c.id !== id);
    saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
    renderSimulationView();
    showToast('Mata kuliah simulasi dihapus.', 'info');
  }
}

/* ==========================================================
   PDF & PRINT REPORT GENERATOR (MULTI-SEMESTER & LANDSCAPE A4)
   ========================================================== */

/**
 * Toggles a semester in the multi-select export list
 * @param {number} sem - Semester number to toggle
 */
export function toggleExportSemester(sem) {
  sem = Number(sem);
  if (!appState.exportSemesters) {
    appState.exportSemesters = [Number(appState.activeSimulationSemester) || 1];
  }

  if (appState.exportSemesters.includes(sem)) {
    appState.exportSemesters = appState.exportSemesters.filter((s) => s !== sem);
  } else {
    appState.exportSemesters.push(sem);
    appState.exportSemesters.sort((a, b) => a - b);
  }

  renderSimulationPrintDocument();
}

/**
 * Quick selector presets for export semesters
 * @param {'current' | 'with-courses' | 'all' | 'clear'} mode
 */
export function setExportSemestersQuick(mode) {
  if (!appState.exportSemesters) {
    appState.exportSemesters = [];
  }

  if (mode === 'current') {
    appState.exportSemesters = [Number(appState.activeSimulationSemester) || 1];
  } else if (mode === 'with-courses') {
    const withCourses = [...new Set(appState.simulations.map((c) => Number(c.semester)))].sort((a, b) => a - b);
    appState.exportSemesters = withCourses.length > 0 ? withCourses : [Number(appState.activeSimulationSemester) || 1];
  } else if (mode === 'all') {
    appState.exportSemesters = [1, 2, 3, 4, 5, 6, 7, 8];
  } else if (mode === 'clear') {
    appState.exportSemesters = [];
  }

  renderSimulationPrintDocument();
}

/**
 * Opens Print Preview Modal & Initializes Multi-Semester Selection
 */
export function openSimulationPrintPreview() {
  const currentSem = Number(appState.activeSimulationSemester) || 1;
  
  // Default to active semester if not set
  if (!appState.exportSemesters || appState.exportSemesters.length === 0) {
    appState.exportSemesters = [currentSem];
  }

  renderSimulationPrintDocument();

  // Open the print preview modal
  const modal = document.getElementById('modal-sim-print');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.gsap) {
      gsap.from(modal.querySelector('.neo-card'), { scale: 0.95, y: 15, duration: 0.2, ease: 'back.out(1.7)' });
    }
  }
}

/**
 * Renders the full multi-semester document and interactive semester chips
 */
export function renderSimulationPrintDocument() {
  const previewContainer = document.getElementById('sim-print-preview-content');
  const chipsContainer = document.getElementById('sim-print-semester-chips');
  const summaryLabel = document.getElementById('sim-print-selected-summary');
  if (!previewContainer) return;

  const selected = (appState.exportSemesters || []).sort((a, b) => a - b);

  // 1. Update interactive chips in modal toolbar
  if (chipsContainer) {
    let chipsHtml = '';
    AVAILABLE_SEMESTERS.forEach((sem) => {
      const count = appState.simulations.filter((c) => Number(c.semester) === sem).length;
      const isSelected = selected.includes(sem);
      chipsHtml += `
        <label class="flex items-center justify-between p-2 rounded-xl border-2 border-black cursor-pointer select-none transition-all ${isSelected ? 'bg-yellow-300 font-black shadow-neo-xs scale-[1.02]' : 'bg-white font-bold opacity-80 hover:opacity-100 hover:bg-zinc-50'}">
          <div class="flex items-center gap-1.5">
            <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleExportSemester(${sem})" class="accent-black w-3.5 h-3.5">
            <span class="text-xs">Sem ${sem}</span>
          </div>
          <span class="text-[10px] px-1.5 py-0.5 rounded-md ${count > 0 ? (isSelected ? 'bg-black text-white font-black' : 'bg-zinc-800 text-white font-bold') : 'bg-zinc-200 text-zinc-600 font-semibold'}">
            ${count}
          </span>
        </label>
      `;
    });
    chipsContainer.innerHTML = chipsHtml;
  }

  // Update summary badge
  if (summaryLabel) {
    summaryLabel.innerText = `${selected.length} Semester Terpilih (${selected.map(s => 'Sem ' + s).join(', ') || 'Belum ada'})`;
  }

  // 2. If no semester selected
  if (selected.length === 0) {
    previewContainer.innerHTML = `
      <div class="p-12 text-center bg-zinc-50 rounded-2xl border-2 border-dashed border-zinc-300 my-4 space-y-3">
        <div class="w-12 h-12 rounded-2xl bg-yellow-300 border-2 border-black flex items-center justify-center mx-auto shadow-neo-sm">
          <i data-lucide="layers" class="w-6 h-6 text-black"></i>
        </div>
        <h3 class="font-heading font-black text-base uppercase text-zinc-800">Tidak Ada Semester yang Dipilih</h3>
        <p class="text-xs text-zinc-600 font-semibold max-w-md mx-auto">
          Silakan centang satu atau beberapa semester pada bilah pilihan di atas untuk menampilkan dan mencetak laporan jadwal.
        </p>
        <button type="button" onclick="setExportSemestersQuick('current')" class="neo-btn px-4 py-2 bg-yellow-300 rounded-xl text-xs font-black mt-2">
          Pilih Semester Aktif
        </button>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
    return;
  }

  const dateFormatted = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const PRINT_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

  // 3. Render content per selected semester
  let fullDocHtml = '';

  selected.forEach((sem, semIdx) => {
    const semCourses = appState.simulations.filter((c) => Number(c.semester) === sem);
    const { clashPairs, activeClashPairs, backupClashPairs, clashCourseIds, activeClashesCount } = getSimulationClashDetails(sem);
    const activeCourses = semCourses.filter((c) => c.isActive !== false);
    const totalSks = activeCourses.reduce((acc, c) => acc + (Number(c.sks) || 0), 0);

    // Sort courses by name then active choice first
    const sortedCourses = [...semCourses].sort((a, b) => {
      if (a.name === b.name) {
        return (b.isActive !== false ? 1 : 0) - (a.isActive !== false ? 1 : 0);
      }
      return a.name.localeCompare(b.name);
    });

    let tableRowsHtml = '';
    sortedCourses.forEach((c, idx) => {
      const isSelected = c.isActive !== false;
      const isClash = clashCourseIds.has(c.id);
      const sessionText = getSessionLabel(c);

      tableRowsHtml += `
        <tr class="${isClash ? (isSelected ? 'bg-red-50' : 'bg-orange-50/70') : (isSelected ? 'bg-white' : 'bg-zinc-50/80')} border-b border-black text-xs">
          <td class="py-2.5 px-2.5 text-center font-bold text-zinc-500 align-middle">${idx + 1}</td>
          <td class="py-2.5 px-3 font-bold ${isClash ? (isSelected ? 'text-red-700' : 'text-orange-900 font-extrabold') : 'text-black'} align-middle">
            ${escapeHTML(c.name)}
          </td>
          <td class="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
            <span class="inline-block whitespace-nowrap px-2.5 py-0.5 rounded text-xs font-black border border-black ${isSelected ? 'bg-yellow-300 text-black' : (isClash ? 'bg-orange-200 text-orange-900 border-orange-600' : 'bg-zinc-200 text-zinc-700')}">
              ${escapeHTML(c.classCode || 'Kelas A')}
            </span>
          </td>
          <td class="py-2.5 px-2.5 text-center font-black align-middle whitespace-nowrap">${c.sks} SKS</td>
          <td class="py-2.5 px-2.5 text-center font-bold align-middle whitespace-nowrap">${escapeHTML(c.day)}</td>
          <td class="py-2.5 px-2.5 text-center font-extrabold text-zinc-900 align-middle whitespace-nowrap">${escapeHTML(sessionText)}</td>
          <td class="py-2.5 px-3 text-zinc-700 font-medium text-xs align-middle">${escapeHTML(c.lecturer || '-')}</td>
          <td class="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
            <span class="inline-block whitespace-nowrap px-2.5 py-0.5 rounded text-[11px] font-bold border ${isSelected ? 'bg-green-100 text-green-900 border-green-700' : 'bg-zinc-100 text-zinc-600 border-zinc-400'}">
              ${isSelected ? 'Pilihan Utama' : 'Opsi Cadangan'}
            </span>
          </td>
          <td class="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
            ${isClash ? `
              <span class="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded ${isSelected ? 'bg-red-600 text-white' : 'bg-orange-500 text-white'} font-black text-[11px] border ${isSelected ? 'border-red-800' : 'border-orange-700'}">
                ⚠️ Bentrok
              </span>
            ` : `
              <span class="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded bg-zinc-100 text-zinc-800 font-bold text-[11px] border border-zinc-300">
                ✅ Aman
              </span>
            `}
          </td>
        </tr>
      `;
    });

    // Clash summary box: Only display warning if active (pilihan utama) courses clash
    let clashBoxHtml = '';
    if (activeClashesCount > 0) {
      let clashListItems = '';
      activeClashPairs.forEach((pair) => {
        clashListItems += `
          <li class="p-2 rounded-lg bg-white border border-red-400 text-xs text-zinc-900 font-medium">
            <div class="font-bold text-red-700">
              • ${pair.day}: <span class="text-black font-extrabold">${escapeHTML(pair.course1.name)} (${escapeHTML(pair.course1.classCode || 'Kelas A')})</span> [${pair.session1}] bertabrakan dengan <span class="text-black font-extrabold">${escapeHTML(pair.course2.name)} (${escapeHTML(pair.course2.classCode || 'Kelas A')})</span> [${pair.session2}]
            </div>
          </li>
        `;
      });

      clashBoxHtml = `
        <div class="p-3 rounded-xl border-2 border-red-600 bg-red-50 space-y-1.5 my-3">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded bg-red-600 text-white font-black text-xs">⚠️ PERINGATAN BENTROK</span>
            <h4 class="font-heading font-black text-sm text-red-950 uppercase tracking-tight">Detail Bentrok Jadwal Semester ${sem} (${activeClashesCount} Kasus Terdeteksi)</h4>
          </div>
          <p class="text-xs text-red-900 font-medium">
            Mata kuliah pilihan utama berikut memiliki hari dan sesi yang saling bertabrakan:
          </p>
          <ul class="grid grid-cols-1 md:grid-cols-2 gap-2 mt-1">
            ${clashListItems}
          </ul>
        </div>
      `;
    } else if (semCourses.length > 0) {
      clashBoxHtml = `
        <div class="p-2.5 rounded-xl border-2 border-green-600 bg-green-50 text-green-900 flex items-center gap-2.5 my-3 text-xs font-bold">
          <span class="px-2 py-0.5 rounded bg-green-600 text-white font-black text-xs">STATUS JADWAL</span>
          <span>Seluruh mata kuliah pilihan utama pada <strong>Semester ${sem}</strong> bebas dari bentrok jadwal.</span>
        </div>
      `;
    }

    // Timetable Matrix for this semester (5 Workdays: Senin - Jumat)
    let matrixRowsHtml = '';
    appState.sessions.forEach((sess) => {
      matrixRowsHtml += `<tr class="border-b border-black text-xs"><td class="p-2.5 font-black bg-zinc-100 border-r border-black text-center align-middle whitespace-nowrap w-24">${escapeHTML(sess.name)}</td>`;

      const sessStartMin = timeToMinutes(sess.start);
      const sessEndMin = timeToMinutes(sess.end);

      PRINT_DAYS.forEach((day) => {
        const match = semCourses.filter((c) => {
          if (c.day !== day) return false;
          const cStart = timeToMinutes(c.startTime);
          const cEnd = timeToMinutes(c.endTime);
          return (cStart < sessEndMin && cEnd > sessStartMin);
        });

        if (match.length === 0) {
          matrixRowsHtml += `<td class="p-2 border-r border-black text-center text-zinc-300 text-[10px] font-medium align-middle">-</td>`;
        } else {
          let cellContent = '';
          match.forEach((c) => {
            const isSelected = c.isActive !== false;
            const isClash = clashCourseIds.has(c.id);
            cellContent += `
              <div class="p-2 rounded border border-black text-left mb-1.5 ${isClash ? (isSelected ? 'bg-red-200 text-red-900 font-bold border-red-600' : 'bg-orange-100 text-orange-950 font-bold border-dashed border-orange-500') : (isSelected ? 'bg-yellow-100 text-black font-bold' : 'bg-zinc-100 text-zinc-600')}">
                <div class="text-[11px] leading-tight font-extrabold flex items-center justify-between gap-1">
                  <span>${escapeHTML(c.name)}</span>
                  ${isClash ? `<span class="text-[9px] text-red-700 font-black shrink-0">⚠️ BENTROK</span>` : ''}
                </div>
                <div class="text-[10px] font-black text-zinc-700 mt-0.5">${escapeHTML(c.classCode || 'Kelas A')} • ${c.sks} SKS ${!isSelected ? '(Cadangan)' : ''}</div>
              </div>
            `;
          });
          matrixRowsHtml += `<td class="p-1.5 border-r border-black align-top">${cellContent}</td>`;
        }
      });

      matrixRowsHtml += `</tr>`;
    });

    // 2-Page Structure per Semester
    fullDocHtml += `
      <!-- ==========================================
           PAGE 1: REKAPITULASI RENCANA MATAKULIAH (SEMESTER ${sem})
           ========================================== -->
      <div class="semester-print-page print-page-table ${semIdx > 0 ? 'page-break-before-print pt-6' : ''}">
        <!-- ON-SCREEN PREVIEW DIVIDER FOR SEMESTER BOUNDARY -->
        ${semIdx > 0 ? `
          <div class="no-print my-6 py-2.5 px-4 bg-zinc-100 border-2 border-dashed border-zinc-400 rounded-xl text-center">
            <span class="text-xs font-black text-zinc-700 uppercase tracking-wider">
              📄 --- PEMBATAS SEMESTER: AWAL SEMESTER ${sem} (HALAMAN 1 DARI 2) --- 📄
            </span>
          </div>
        ` : ''}

        <!-- HEADER -->
        <div class="border-b-2 border-black pb-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2.5 py-0.5 rounded bg-yellow-300 border border-black font-heading font-black text-xs uppercase tracking-wide">
                Semester ${sem}
              </span>
              <span class="text-[11px] font-bold text-zinc-600">Dokumen Rencana Studi Mandiri (Hal. 1/2)</span>
            </div>
            <h2 class="font-heading font-black text-xl text-black tracking-tight uppercase">
              Laporan Rencana & Simulasi Jadwal Kuliah
            </h2>
            <p class="text-xs text-zinc-600 font-semibold mt-0.5">Rekapitulasi rencana mata kuliah, opsi kelas paralel, dan analisis bentrok jadwal.</p>
          </div>

          <div class="text-right text-xs font-semibold text-zinc-800 bg-zinc-100 p-2 rounded-lg border border-black shrink-0">
            <div><strong>Target Semester:</strong> <span class="font-black text-black">Semester ${sem}</span></div>
            <div><strong>Tanggal Cetak:</strong> ${dateFormatted}</div>
          </div>
        </div>

        <!-- META INFO BAR (4-COLUMNS WIDE) -->
        <div class="grid grid-cols-4 gap-3 my-3 p-2.5 bg-zinc-50 rounded-xl border border-black text-xs font-bold">
          <div>
            <span class="text-[10px] text-zinc-500 uppercase block">Total SKS Utama</span>
            <span class="text-base font-black text-black">${totalSks} SKS</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 uppercase block">Mata Kuliah Utama</span>
            <span class="text-base font-black text-black">${activeCourses.length} Matkul</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 uppercase block">Total Pilihan Paralel</span>
            <span class="text-base font-black text-black">${semCourses.length} Opsi</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 uppercase block">Status Kelayakan</span>
            <span class="text-xs font-black ${activeClashesCount > 0 ? 'text-red-600' : 'text-green-700'}">
              ${activeClashesCount > 0 ? `⚠️ ${activeClashesCount} Bentrok Jadwal` : (semCourses.length > 0 ? '✅ Jadwal Aman' : '-')}
            </span>
          </div>
        </div>

        ${clashBoxHtml}

        ${semCourses.length === 0 ? `
          <div class="p-8 text-center bg-zinc-50 rounded-xl border-2 border-dashed border-zinc-300 my-4 text-xs font-bold text-zinc-500">
            Belum ada mata kuliah yang didaftarkan pada simulasi Semester ${sem}.
          </div>
        ` : `
          <!-- COMPREHENSIVE COURSE & OPTIONS TABLE -->
          <div class="my-3">
            <h4 class="font-heading font-black text-xs sm:text-sm uppercase tracking-tight mb-2 text-zinc-900">
              1. Tabel Rekapitulasi Rencana Mata Kuliah & Opsi Kelas (Semester ${sem})
            </h4>
            <div class="overflow-x-auto border-2 border-black rounded-xl">
              <table class="w-full text-left border-collapse table-auto">
                <thead class="bg-yellow-300 border-b-2 border-black font-heading font-black text-xs uppercase tracking-wider text-black">
                  <tr>
                    <th class="py-2.5 px-2.5 text-center w-10">#</th>
                    <th class="py-2.5 px-3 min-w-[200px]">Mata Kuliah</th>
                    <th class="py-2.5 px-2.5 text-center whitespace-nowrap">Kelas</th>
                    <th class="py-2.5 px-2.5 text-center whitespace-nowrap">SKS</th>
                    <th class="py-2.5 px-2.5 text-center whitespace-nowrap">Hari</th>
                    <th class="py-2.5 px-2.5 text-center whitespace-nowrap">Sesi</th>
                    <th class="py-2.5 px-3 min-w-[180px]">Dosen Pengampu</th>
                    <th class="py-2.5 px-2.5 text-center whitespace-nowrap">Prioritas</th>
                    <th class="py-2.5 px-2.5 text-center whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${tableRowsHtml}
                </tbody>
              </table>
            </div>
          </div>
        `}
      </div>

      <!-- ON-SCREEN PREVIEW DIVIDER FOR PAGE 2 -->
      <div class="no-print my-6 py-2 px-4 bg-zinc-100 border-2 border-dashed border-zinc-400 rounded-xl text-center">
        <span class="text-xs font-black text-zinc-700 uppercase tracking-wider">
          📄 --- PEMBATAS HALAMAN PDF: AWAL HALAMAN 2 (MATRIKS KALENDER JADWAL SENIN - JUMAT) --- 📄
        </span>
      </div>

      <!-- ==========================================
           PAGE 2: MATRIKS KALENDER JADWAL PERKULIAHAN (SENIN - JUMAT)
           ========================================== -->
      <div class="semester-print-page print-page-matrix page-break-before-print pt-2">
        <!-- HEADER PAGE 2 -->
        <div class="border-b-2 border-black pb-2.5 mb-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2.5 py-0.5 rounded bg-blue-300 border border-black font-heading font-black text-xs uppercase tracking-wide">
                Semester ${sem}
              </span>
              <span class="text-[11px] font-bold text-zinc-600">Jadwal Kuliah Mingguan (Hal. 2/2)</span>
            </div>
            <h2 class="font-heading font-black text-lg sm:text-xl text-black tracking-tight uppercase">
              2. Matriks Kalender Jadwal Perkuliahan (Sesi vs Hari)
            </h2>
            <p class="text-xs text-zinc-600 font-semibold mt-0.5">Distribusi visual sesi perkuliahan mingguan (Senin s/d Jumat).</p>
          </div>

          <div class="flex items-center gap-2.5 text-xs font-bold bg-zinc-100 p-2 rounded-lg border border-black shrink-0">
            <span class="inline-flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded bg-yellow-300 border border-black inline-block"></span> Pilihan Utama</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded bg-zinc-200 border border-zinc-400 inline-block"></span> Opsi Cadangan</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded bg-red-500 border border-red-800 inline-block"></span> Bentrok</span>
          </div>
        </div>

        <!-- TIMETABLE MATRIX TABLE (5 WORKDAYS: SENIN - JUMAT FULL WIDTH) -->
        <div class="my-2">
          <div class="overflow-x-auto border-2 border-black rounded-xl">
            <table class="w-full text-left border-collapse table-auto">
              <thead class="bg-zinc-200 border-b-2 border-black font-heading font-black text-[11px] text-center uppercase tracking-wider">
                <tr>
                  <th class="p-2.5 w-24 border-r border-black">SESI / JAM</th>
                  <th class="p-2.5 border-r border-black bg-yellow-100 w-[18%]">SENIN</th>
                  <th class="p-2.5 border-r border-black bg-blue-100 w-[18%]">SELASA</th>
                  <th class="p-2.5 border-r border-black bg-green-100 w-[18%]">RABU</th>
                  <th class="p-2.5 border-r border-black bg-purple-100 w-[18%]">KAMIS</th>
                  <th class="p-2.5 bg-orange-100 w-[18%]">JUMAT</th>
                </tr>
              </thead>
              <tbody>
                ${matrixRowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  });

  previewContainer.innerHTML = fullDocHtml;
  if (window.lucide) lucide.createIcons();
}


/**
 * Triggers Browser Print to save directly as high-resolution Landscape PDF
 */
export function triggerSimulationPrint() {
  const selected = (appState.exportSemesters && appState.exportSemesters.length > 0)
    ? [...appState.exportSemesters].sort((a, b) => a - b)
    : [Number(appState.activeSimulationSemester) || 1];

  if (selected.length === 0) {
    showToast('Pilih minimal 1 semester untuk dicetak!', 'error');
    return;
  }

  const originalTitle = document.title;
  let titleSemText = '';
  if (selected.length === 8) {
    titleSemText = 'Semua_Semester_1-8';
  } else if (selected.length === 1) {
    titleSemText = `Semester_${selected[0]}`;
  } else {
    titleSemText = `Semester_${selected.join('_')}`;
  }

  document.title = `Laporan_Simulasi_KRS_${titleSemText}`;
  window.print();
  setTimeout(() => {
    document.title = originalTitle;
  }, 1000);
}


