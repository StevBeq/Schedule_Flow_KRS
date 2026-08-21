/**
 * @file app.js
 * ScheduleFlow application entry point and lifecycle bootstrap.
 */

import { DEFAULT_SESSIONS } from './config/constants.js';
import { appState, loadStorageData, saveToStorage, STORAGE_KEYS } from './state/store.js';
import { updateTopMetrics, renderMatrixTimetable, renderCoursesCards } from './modules/krsPlanner.js';
import {
  renderSimulationView,
  switchSimulationSemester,
  toggleSimulationViewMode,
  clearCurrentSemesterCourses,
  applySimulationToKrs,
  deleteSimulationCourse,
  activateSimulationCourse,
  openSimulationPrintPreview,
  triggerSimulationPrint,
  setCurrentStudentSemester,
  scrollSemesterTabs
} from './modules/krsSimulation.js';
import { initGradeDistributionChart, updateGradeDistributionChart, getGradeBadgeClass } from './modules/transcript.js';
import { GRADE_POINTS } from './config/constants.js';
import { deleteMasterSession } from './modules/sessionConfig.js';
import { downloadBackupJSON, parseAndRestoreJSON } from './modules/dataBackup.js';
import { showToast, escapeHTML } from './ui/toast.js';
import { animateTabEnter } from './ui/animations.js';
import {
  openModal,
  closeModal,
  openAddCourseModal,
  openEditCourseModal,
  handleCourseSubmit,
  openAddHistoryModal,
  openEditHistoryModal,
  handleHistorySubmit,
  openAddSessionModal,
  openEditSessionModal,
  handleSessionFormSubmit,
  toggleCustomTimeFields,
  onSessionDropdownChange,
  openSemesterMigrationModal,
  handleSemesterMigrationSubmit,
  openAddSimulationCourseModal,
  openAddSimulationOptionModal,
  openEditSimulationCourseModal,
  handleSimulationCourseSubmit,
  toggleCustomSimulationTimeFields,
  onSimulationSessionDropdownChange
} from './ui/modals.js';

/**
 * Full UI Rendering Pipeline
 */
export function renderAll() {
  updateTopMetrics();
  renderMatrixTimetable();
  renderCoursesCards();
  renderSimulationView();
  renderTranscriptTable();
  renderMasterSessions();
  updateGradeDistributionChart(appState.history);

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

/**
 * Update visual indicator on transcript table headers
 */
export function updateTranscriptSortHeaders() {
  const col = appState.transcriptSortColumn || 'none';
  const order = appState.transcriptSortOrder || 'asc';

  const map = {
    name: document.getElementById('sort-icon-name'),
    grade: document.getElementById('sort-icon-grade'),
    sks: document.getElementById('sort-icon-sks'),
    point: document.getElementById('sort-icon-point')
  };

  Object.keys(map).forEach((k) => {
    const el = map[k];
    if (!el) return;
    if (col === k) {
      if (k === 'name') {
        el.innerHTML = order === 'asc' ? '▲ A-Z' : '▼ Z-A';
      } else if (k === 'grade') {
        el.innerHTML = order === 'desc' ? '▼ A→E' : '▲ E→A';
      } else {
        el.innerHTML = order === 'desc' ? '▼' : '▲';
      }
      el.className = 'text-[10px] font-black text-black bg-brand-yellow px-1.5 py-0.5 rounded border border-black shadow-neo-xs';
    } else {
      el.innerHTML = '⇅';
      el.className = 'text-xs font-bold text-zinc-400 group-hover:text-black transition-colors';
    }
  });
}

/**
 * Sort transcript by column
 * @param {'name'|'grade'|'sks'|'point'|'none'} column
 */
export function sortTranscriptTable(column) {
  if (column === 'none') {
    appState.transcriptSortColumn = 'none';
    appState.transcriptSortOrder = 'asc';
  } else if (appState.transcriptSortColumn === column) {
    if (appState.transcriptSortOrder === 'asc') {
      appState.transcriptSortOrder = 'desc';
    } else {
      appState.transcriptSortColumn = 'none';
      appState.transcriptSortOrder = 'asc';
    }
  } else {
    appState.transcriptSortColumn = column;
    appState.transcriptSortOrder = (column === 'name') ? 'asc' : 'desc';
  }

  appState.transcriptPage = 1;
  renderTranscriptTable();

  // Feedback Toast
  if (appState.transcriptSortColumn === 'name') {
    showToast(`Urutkan Mata Kuliah: ${appState.transcriptSortOrder === 'asc' ? 'A → Z' : 'Z → A'}`, 'info');
  } else if (appState.transcriptSortColumn === 'grade') {
    showToast(`Urutkan Nilai: ${appState.transcriptSortOrder === 'desc' ? 'Tertinggi (A → E)' : 'Terendah (E → A)'}`, 'info');
  } else if (appState.transcriptSortColumn === 'sks') {
    showToast(`Urutkan SKS: ${appState.transcriptSortOrder === 'desc' ? 'Terbanyak → Tersedikit' : 'Tersedikit → Terbanyak'}`, 'info');
  } else if (appState.transcriptSortColumn === 'point') {
    showToast(`Urutkan Bobot Mutu: ${appState.transcriptSortOrder === 'desc' ? 'Tertinggi → Terendah' : 'Terendah → Tertinggi'}`, 'info');
  } else {
    showToast('Urutan transkrip direset ke semula.', 'info');
  }
}

/**
 * Pagination Handlers for Transcript Table
 */
export function changeTranscriptPage(newPage) {
  const totalItems = appState.history.length;
  const pageSize = appState.transcriptPageSize === 'all' ? totalItems : (Number(appState.transcriptPageSize) || 5);
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  if (newPage < 1) newPage = 1;
  if (newPage > totalPages) newPage = totalPages;

  appState.transcriptPage = newPage;
  renderTranscriptTable();
}

export function changeTranscriptPageSize(newSize) {
  appState.transcriptPageSize = newSize === 'all' ? 'all' : Number(newSize);
  appState.transcriptPage = 1;
  renderTranscriptTable();
}

/**
 * Transcript Table Renderer with Dynamic Pagination & Sorting
 */
export function renderTranscriptTable() {
  const tbody = document.getElementById('transcript-table-body');
  const emptyState = document.getElementById('transcript-empty-state');
  const countLabel = document.getElementById('transcript-count-label');
  const paginationBar = document.getElementById('transcript-pagination-bar');
  const paginationInfo = document.getElementById('transcript-pagination-info');
  const paginationBtns = document.getElementById('transcript-pagination-btns');
  const sizeSelect = document.getElementById('transcript-page-size-select');
  if (!tbody) return;

  tbody.innerHTML = '';
  const totalItems = appState.history.length;

  if (countLabel) {
    countLabel.innerText = `${totalItems} Mata Kuliah Selesai`;
  }

  if (sizeSelect) {
    sizeSelect.value = String(appState.transcriptPageSize || 5);
  }

  updateTranscriptSortHeaders();

  if (totalItems === 0) {
    if (emptyState) emptyState.classList.remove('hidden');
    if (paginationBar) paginationBar.classList.add('hidden');
    return;
  } else {
    if (emptyState) emptyState.classList.add('hidden');
    if (paginationBar) paginationBar.classList.remove('hidden');
  }

  // Clone and sort history data
  let sortedList = [...appState.history];

  if (appState.transcriptSortColumn === 'name') {
    sortedList.sort((a, b) => {
      const comp = (a.name || '').localeCompare(b.name || '', 'id', { sensitivity: 'base' });
      return appState.transcriptSortOrder === 'asc' ? comp : -comp;
    });
  } else if (appState.transcriptSortColumn === 'grade') {
    sortedList.sort((a, b) => {
      const ptA = typeof GRADE_POINTS[a.grade] === 'number' ? GRADE_POINTS[a.grade] : (Number(a.point) || 0);
      const ptB = typeof GRADE_POINTS[b.grade] === 'number' ? GRADE_POINTS[b.grade] : (Number(b.point) || 0);
      return appState.transcriptSortOrder === 'desc' ? (ptB - ptA) : (ptA - ptB);
    });
  } else if (appState.transcriptSortColumn === 'sks') {
    sortedList.sort((a, b) => {
      const sksA = Number(a.sks) || 0;
      const sksB = Number(b.sks) || 0;
      return appState.transcriptSortOrder === 'desc' ? (sksB - sksA) : (sksA - sksB);
    });
  } else if (appState.transcriptSortColumn === 'point') {
    sortedList.sort((a, b) => {
      const ptA = typeof GRADE_POINTS[a.grade] === 'number' ? GRADE_POINTS[a.grade] : (Number(a.point) || 0);
      const ptB = typeof GRADE_POINTS[b.grade] === 'number' ? GRADE_POINTS[b.grade] : (Number(b.point) || 0);
      const totA = (Number(a.sks) || 0) * ptA;
      const totB = (Number(b.sks) || 0) * ptB;
      return appState.transcriptSortOrder === 'desc' ? (totB - totA) : (totA - totB);
    });
  }

  const pageSize = appState.transcriptPageSize === 'all' ? totalItems : (Number(appState.transcriptPageSize) || 5);
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  if (!appState.transcriptPage || appState.transcriptPage < 1) {
    appState.transcriptPage = 1;
  } else if (appState.transcriptPage > totalPages) {
    appState.transcriptPage = totalPages;
  }

  const currentPage = appState.transcriptPage;
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = appState.transcriptPageSize === 'all' ? totalItems : Math.min(startIndex + pageSize, totalItems);
  const pageItems = sortedList.slice(startIndex, endIndex);

  pageItems.forEach((item, indexInPage) => {
    const globalIdx = startIndex + indexInPage;
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-brand-bg/60 transition-colors';

    const sks = Number(item.sks) || 0;
    const point = typeof GRADE_POINTS[item.grade] === 'number' ? GRADE_POINTS[item.grade] : (typeof item.point === 'number' ? item.point : 4.0);
    const totalPoint = (point * sks).toFixed(1);

    tr.innerHTML = `
      <td class="p-4 font-bold text-zinc-400 text-xs">${globalIdx + 1}</td>
      <td class="p-4 font-bold text-black text-sm">${escapeHTML(item.name)}</td>
      <td class="p-4 text-center font-extrabold text-sm">${sks} SKS</td>
      <td class="p-4 text-center">
        <span class="sticker-badge ${getGradeBadgeClass(item.grade)} px-2.5 py-1 rounded-md text-xs font-black shadow-xs">${escapeHTML(item.grade)}</span>
      </td>
      <td class="p-4 text-center font-extrabold text-zinc-800 text-sm">${totalPoint}</td>
      <td class="p-4 text-right space-x-1.5 whitespace-nowrap">
        <button onclick="window.appHandler.openEditHistoryModal('${item.id}')" class="p-2 rounded-xl bg-brand-blue neo-border hover:scale-105 inline-flex transition-transform" title="Edit Nilai">
          <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
        </button>
        <button onclick="window.appHandler.deleteHistory('${item.id}')" class="p-2 rounded-xl bg-brand-red text-white neo-border hover:scale-105 inline-flex transition-transform" title="Hapus Nilai">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  // Render pagination info & buttons
  if (paginationInfo) {
    paginationInfo.innerHTML = `Menampilkan <span class="text-black font-black">${startIndex + 1}–${endIndex}</span> dari <span class="text-black font-black">${totalItems}</span> mata kuliah`;
  }

  if (paginationBtns) {
    paginationBtns.innerHTML = '';

    // Prev Button
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = `neo-btn px-3 py-1.5 rounded-lg text-xs font-bold ${currentPage <= 1 ? 'opacity-40 cursor-not-allowed bg-zinc-100 text-zinc-400 border-zinc-300' : 'bg-white hover:bg-zinc-100 text-black'}`;
    prevBtn.innerHTML = `← Sebelumnya`;
    prevBtn.disabled = currentPage <= 1;
    prevBtn.onclick = () => changeTranscriptPage(currentPage - 1);
    paginationBtns.appendChild(prevBtn);

    // Numeric page buttons
    for (let p = 1; p <= totalPages; p++) {
      const pageBtn = document.createElement('button');
      pageBtn.type = 'button';
      const isCurrent = p === currentPage;
      pageBtn.className = `neo-btn w-8 h-8 rounded-lg text-xs flex items-center justify-center font-black ${isCurrent ? 'bg-brand-yellow text-black border-2 border-black shadow-neo-xs' : 'bg-white hover:bg-zinc-100 text-zinc-700'}`;
      pageBtn.innerText = String(p);
      pageBtn.onclick = () => changeTranscriptPage(p);
      paginationBtns.appendChild(pageBtn);
    }

    // Next Button
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = `neo-btn px-3 py-1.5 rounded-lg text-xs font-bold ${currentPage >= totalPages ? 'opacity-40 cursor-not-allowed bg-zinc-100 text-zinc-400 border-zinc-300' : 'bg-white hover:bg-zinc-100 text-black'}`;
    nextBtn.innerHTML = `Selanjutnya →`;
    nextBtn.disabled = currentPage >= totalPages;
    nextBtn.onclick = () => changeTranscriptPage(currentPage + 1);
    paginationBtns.appendChild(nextBtn);
  }

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}
}

/**
 * Master Sessions List & Select Dropdown Renderer
 */
export function renderMasterSessions() {
  const grid = document.getElementById('sessions-grid');
  const selectDropdown = document.getElementById('course-session-id');
  const simSelectDropdown = document.getElementById('sim-course-session-id');
  if (!grid) return;

  grid.innerHTML = '';
  if (selectDropdown) selectDropdown.innerHTML = '<option value="">-- Pilih Sesi Standar --</option>';
  if (simSelectDropdown) simSelectDropdown.innerHTML = '<option value="">-- Pilih Sesi Standar --</option>';

  appState.sessions.forEach((sess) => {
    // Dropdown options
    if (selectDropdown) {
      const opt = document.createElement('option');
      opt.value = sess.id;
      opt.innerText = `${sess.name} (${sess.start} - ${sess.end})`;
      selectDropdown.appendChild(opt);
    }

    if (simSelectDropdown) {
      const optSim = document.createElement('option');
      optSim.value = sess.id;
      optSim.innerText = `${sess.name} (${sess.start} - ${sess.end})`;
      simSelectDropdown.appendChild(optSim);
    }

    // Card grid item
    const card = document.createElement('div');
    card.className = 'neo-card p-5 rounded-2xl bg-white flex flex-col justify-between';
    card.innerHTML = `
      <div>
        <div class="flex items-center justify-between mb-3">
          <span class="sticker-badge bg-brand-yellow px-2.5 py-1 rounded-lg text-xs font-black">${escapeHTML(sess.name)}</span>
          <i data-lucide="clock" class="w-4 h-4 text-zinc-400"></i>
        </div>
        <h4 class="font-heading font-black text-xl sm:text-2xl text-black tracking-tight mt-1 mb-1">${escapeHTML(sess.start)} — ${escapeHTML(sess.end)}</h4>
      </div>
      <div class="flex items-center justify-end gap-2 mt-5 pt-3 border-t-2 border-dashed border-zinc-200">
        <button onclick="window.appHandler.openEditSessionModal('${sess.id}')" class="neo-btn px-3 py-1.5 bg-white rounded-xl text-xs flex items-center gap-1.5">
          <i data-lucide="edit-2" class="w-3.5 h-3.5"></i> Edit
        </button>
        <button onclick="window.appHandler.deleteSession('${sess.id}')" class="neo-btn px-3 py-1.5 bg-brand-red text-white rounded-xl text-xs flex items-center gap-1.5">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Hapus
        </button>
      </div>
    `;
    grid.appendChild(card);
  });
}

/**
 * Tab Navigation Switcher
 */
export function switchTab(tabId) {
  const krsTab = document.getElementById('tab-krs-view');
  const simTab = document.getElementById('tab-simulation-view');
  const transTab = document.getElementById('tab-transcript-view');
  const sessTab = document.getElementById('tab-sessions-view');

  const navKrs = document.getElementById('nav-krs');
  const navSim = document.getElementById('nav-simulation');
  const navTrans = document.getElementById('nav-transcript');
  const navSess = document.getElementById('nav-sessions');

  if (krsTab) krsTab.classList.add('hidden');
  if (simTab) simTab.classList.add('hidden');
  if (transTab) transTab.classList.add('hidden');
  if (sessTab) sessTab.classList.add('hidden');

  const defaultBtnClass = 'neo-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm bg-white flex items-center gap-2 font-bold whitespace-nowrap';

  if (navKrs) navKrs.className = defaultBtnClass;
  if (navSim) navSim.className = defaultBtnClass;
  if (navTrans) navTrans.className = defaultBtnClass;
  if (navSess) navSess.className = defaultBtnClass;

  if (tabId === 'krs-view' && krsTab && navKrs) {
    krsTab.classList.remove('hidden');
    navKrs.className = 'neo-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm bg-brand-yellow flex items-center gap-2 font-extrabold whitespace-nowrap shadow-neo';
  } else if (tabId === 'simulation-view' && simTab && navSim) {
    simTab.classList.remove('hidden');
    navSim.className = 'neo-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm bg-brand-blue flex items-center gap-2 font-extrabold whitespace-nowrap shadow-neo';
    renderSimulationView();
  } else if (tabId === 'transcript-view' && transTab && navTrans) {
    transTab.classList.remove('hidden');
    navTrans.className = 'neo-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm bg-brand-purple text-white flex items-center gap-2 font-extrabold whitespace-nowrap shadow-neo';
    updateGradeDistributionChart(appState.history);
  } else if (tabId === 'sessions-view' && sessTab && navSess) {
    sessTab.classList.remove('hidden');
    navSess.className = 'neo-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm bg-brand-orange text-black flex items-center gap-2 font-extrabold whitespace-nowrap shadow-neo';
  }

  animateTabEnter(`#tab-${tabId}`);
  if (window.lucide) window.lucide.createIcons();
}

/**
 * KRS View Mode Toggle (Matrix Grid vs Cards List)
 */
export function toggleKrsViewMode(mode) {
  appState.viewMode = mode;
  const matrixContainer = document.getElementById('krs-matrix-container');
  const listContainer = document.getElementById('krs-list-container');
  const btnMatrix = document.getElementById('btn-view-matrix');
  const btnList = document.getElementById('btn-view-list');

  if (mode === 'matrix') {
    if (matrixContainer) matrixContainer.classList.remove('hidden');
    if (listContainer) listContainer.classList.add('hidden');
    if (btnMatrix) btnMatrix.className = 'px-3.5 py-1.5 text-xs font-extrabold rounded-lg bg-brand-yellow neo-border';
    if (btnList) btnList.className = 'px-3.5 py-1.5 text-xs font-bold rounded-lg hover:bg-zinc-200 transition-colors';
  } else {
    if (matrixContainer) matrixContainer.classList.add('hidden');
    if (listContainer) listContainer.classList.remove('hidden');
    if (btnList) btnList.className = 'px-3.5 py-1.5 text-xs font-extrabold rounded-lg bg-brand-yellow neo-border';
    if (btnMatrix) btnMatrix.className = 'px-3.5 py-1.5 text-xs font-bold rounded-lg hover:bg-zinc-200 transition-colors';
  }

  if (window.lucide) window.lucide.createIcons();
}

/**
 * Filter Day for List View
 */
export function filterDayList(day) {
  appState.activeDayFilter = day;
  document.querySelectorAll('.day-filter-btn').forEach((btn) => {
    if (btn.dataset.day === day) {
      btn.className = 'day-filter-btn neo-btn px-3.5 py-2 rounded-xl text-xs bg-brand-yellow font-extrabold';
    } else {
      btn.className = 'day-filter-btn neo-btn px-3.5 py-2 rounded-xl text-xs bg-white font-bold';
    }
  });
  renderCoursesCards();
}

/**
 * Action Deletions with Confirmation & Cascade Safety
 */
export function deleteCourse(id) {
  if (confirm('Hapus mata kuliah ini dari jadwal?')) {
    appState.courses = appState.courses.filter((c) => c.id !== id);
    saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
    renderAll();
    showToast('Mata kuliah dihapus dari jadwal.', 'info');
  }
}

export function deleteHistory(id) {
  if (confirm('Hapus mata kuliah ini dari transkrip?')) {
    appState.history = appState.history.filter((h) => h.id !== id);
    saveToStorage(STORAGE_KEYS.HISTORY, appState.history);
    renderAll();
    showToast('Nilai dihapus dari transkrip.', 'info');
  }
}

export function deleteSession(id) {
  if (confirm('Hapus sesi ini? Jadwal yang menggunakan sesi ini akan dialihkan ke jam kustom mandiri secara aman.')) {
    const { affectedCount } = deleteMasterSession(id);
    renderAll();
    if (affectedCount > 0) {
      showToast(`Sesi dihapus. ${affectedCount} mata kuliah dialihkan ke jam kustom.`, 'info');
    } else {
      showToast('Sesi dihapus.', 'info');
    }
  }
}

export function handleImportJSONHandler() {
  const fileInput = document.getElementById('import-file-input');
  if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
    showToast('Pilih file .json cadangan terlebih dahulu!', 'error');
    return;
  }

  const file = fileInput.files[0];
  const reader = new FileReader();

  reader.onload = function(e) {
    const result = parseAndRestoreJSON(e.target.result);
    if (result.success) {
      closeModal('modal-backup');
      renderAll();
      showToast(result.message, 'success');
    } else {
      showToast(result.message, 'error');
    }
  };

  reader.readAsText(file);
}

export function mockCloudSync() {
  showToast('Sinkronisasi Cloud Berhasil Disimulasikan (Local Storage Aktif)', 'info');
}

// Global App Handlers attachment
window.appHandler = {
  switchTab,
  toggleKrsViewMode,
  filterDayList,
  openModal,
  closeModal,
  openAddCourseModal,
  openEditCourseModal,
  handleCourseSubmit: (e) => handleCourseSubmit(e, renderAll),
  deleteCourse,
  openAddHistoryModal,
  openEditHistoryModal,
  handleHistorySubmit: (e) => handleHistorySubmit(e, renderAll),
  deleteHistory,
  openAddSessionModal,
  openEditSessionModal,
  handleSessionFormSubmit: (e) => handleSessionFormSubmit(e, renderAll),
  deleteSession,
  openBackupModal: () => openModal('modal-backup'),
  exportDataJSON: downloadBackupJSON,
  handleImportJSON: handleImportJSONHandler,
  toggleCustomTimeFields,
  onSessionDropdownChange,
  openSemesterMigrationModal,
  handleSemesterMigrationSubmit: (e) => handleSemesterMigrationSubmit(e, () => {
    renderAll();
    switchTab('transcript-view');
  }),
  // Simulation handlers
  switchSimulationSemester,
  toggleSimulationViewMode,
  clearCurrentSemesterCourses,
  setCurrentStudentSemester,
  scrollSemesterTabs,
  applySimulationToKrs: () => {
    applySimulationToKrs();
    renderAll();
    switchTab('krs-view');
  },
  openAddSimulationCourseModal,
  openAddSimulationOptionModal,
  openEditSimulationCourseModal,
  handleSimulationCourseSubmit: (e) => handleSimulationCourseSubmit(e, renderAll),
  deleteSimulationCourse,
  activateSimulationCourse,
  openSimulationPrintPreview,
  triggerSimulationPrint,
  toggleCustomSimulationTimeFields,
  changeTranscriptPage,
  changeTranscriptPageSize,
  sortTranscriptTable,
  mockCloudSync
};

// Bootstrap Lifecycle
document.addEventListener('DOMContentLoaded', () => {
  loadStorageData();
  const canvas = document.getElementById('gradeChart');
  if (canvas) {
    initGradeDistributionChart(canvas);
  }
  renderAll();
});
