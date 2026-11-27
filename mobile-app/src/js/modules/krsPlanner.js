import { DAYS_OF_WEEK, STORAGE_KEYS } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { calculateClashes } from './clashDetector.js';
import { showToast, escapeHTML } from '../ui/toast.js';
import { hapticLight, hapticWarning, hapticSelection } from '../utils/haptics.js';
import { openEditCourseModal } from '../ui/bottomSheets.js';
import { calculateAttendanceStats } from './attendanceTracker.js';
import { getCourseEclassStatus } from './eclassClient.js';

/**
 * Returns session display label
 * @param {object} course 
 * @returns {string}
 */
export function getSessionLabel(course) {
  if (course.sessionId) {
    const sess = appState.sessions.find((s) => s.id === course.sessionId);
    if (sess) return sess.name;
  }
  if (course.isCustomTime) {
    return `Kustom (${course.startTime} - ${course.endTime})`;
  }
  return 'Sesi Standar';
}

/**
 * Update top metric banner
 */
export function updateTopMetrics() {
  const courses = appState.courses || [];
  const clashSet = calculateClashes(courses);

  let totalSks = 0;
  let validSks = 0;
  let clashSks = 0;

  courses.forEach((c) => {
    const sks = Number(c.sks) || 0;
    totalSks += sks;
    if (clashSet.has(c.id)) {
      clashSks += sks;
    } else {
      validSks += sks;
    }
  });

  const elTotal = document.getElementById('stat-total-sks');
  const elValid = document.getElementById('stat-valid-sks');
  const elClash = document.getElementById('stat-clash-sks');
  const elClashCount = document.getElementById('stat-clash-count');

  if (elTotal) elTotal.textContent = totalSks;
  if (elValid) elValid.textContent = validSks;
  if (elClash) elClash.textContent = clashSks;
  if (elClashCount) elClashCount.textContent = clashSet.size;

  const clashCard = document.getElementById('metric-card-clash');
  if (clashCard) {
    if (clashSet.size > 0) {
      clashCard.classList.remove('bg-zinc-200');
      clashCard.classList.add('bg-brand-red', 'text-white', 'animate-pulse');
    } else {
      clashCard.classList.remove('bg-brand-red', 'text-white', 'animate-pulse');
      clashCard.classList.add('bg-zinc-100');
    }
  }
}

/**
 * Render Day Selector Pill Bar
 */
export function renderDaySelector() {
  const container = document.getElementById('day-selector-pills');
  if (!container) return;

  const days = ['ALL', ...DAYS_OF_WEEK];
  container.innerHTML = days.map((day) => {
    const isSelected = appState.activeDayFilter === day;
    const activeClass = isSelected
      ? 'bg-brand-yellow text-black border-2 border-black shadow-neo-sm font-black'
      : 'bg-white text-zinc-700 border-2 border-black/40 font-bold';
    
    const label = day === 'ALL' ? 'Semua Hari' : day;
    return `
      <button 
        onclick="window.selectDayFilter('${day}')" 
        class="neo-btn px-3 py-1.5 rounded-xl text-xs whitespace-nowrap ${activeClass} transition-all shrink-0">
        ${label}
      </button>
    `;
  }).join('');
}

/**
 * Filter handler
 */
export function selectDayFilter(day) {
  hapticSelection();
  appState.activeDayFilter = day;
  renderDaySelector();
  renderKrsCards();
}

/**
 * Render KRS Courses as Vertical Cards per Day
 */
export function renderKrsCards() {
  const container = document.getElementById('krs-cards-list');
  if (!container) return;

  const courses = appState.courses || [];
  const clashSet = calculateClashes(courses);

  if (courses.length === 0) {
    container.innerHTML = `
      <div class="neo-card p-6 rounded-2xl bg-white text-center flex flex-col items-center justify-center gap-3">
        <div class="w-14 h-14 rounded-2xl bg-brand-yellow/30 neo-border flex items-center justify-center text-2xl">
          📚
        </div>
        <h4 class="font-heading font-black text-base">Belum Ada Rencana Matkul</h4>
        <p class="text-xs text-zinc-500 max-w-xs">Tambahkan mata kuliah untuk memulai perancangan KRS dan melihat deteksi bentrok jadwal.</p>
        <button onclick="window.openAddCourseModal()" class="neo-btn px-4 py-2.5 rounded-xl bg-brand-yellow text-xs font-black flex items-center gap-2 mt-2">
          <i data-lucide="plus" class="w-4 h-4"></i>
          <span>Tambah Matkul Pertama</span>
        </button>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const filterDay = appState.activeDayFilter;
  const daysToRender = filterDay === 'ALL' ? DAYS_OF_WEEK : [filterDay];

  let html = '';
  let totalVisibleCourses = 0;

  daysToRender.forEach((day) => {
    const dayCourses = courses.filter((c) => c.day === day);
    // Sort by startTime
    dayCourses.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));

    if (dayCourses.length > 0) {
      totalVisibleCourses += dayCourses.length;
      html += `
        <div class="day-group mb-5">
          <div class="flex items-center justify-between mb-2 px-1">
            <span class="sticker-badge bg-black text-white px-2.5 py-1 rounded-lg text-xs font-black">
              ${day.toUpperCase()}
            </span>
            <span class="text-[11px] font-extrabold text-zinc-500">
              ${dayCourses.reduce((acc, c) => acc + (Number(c.sks) || 0), 0)} SKS (${dayCourses.length} Matkul)
            </span>
          </div>
          <div class="flex flex-col gap-3">
      `;

      dayCourses.forEach((c) => {
        const isClash = clashSet.has(c.id);
        const cardBg = isClash ? 'bg-[#FFE4E6]' : 'bg-white';
        const borderStyle = isClash ? 'border-2 border-brand-red shadow-neo-red' : 'neo-card';
        const sessionName = getSessionLabel(c);
        const attStats = calculateAttendanceStats(c);
        const eclassStatus = getCourseEclassStatus(c);

        html += `
          <div class="${borderStyle} ${cardBg} p-3.5 rounded-2xl flex flex-col gap-2.5 relative">
            ${isClash ? `
              <div class="absolute top-2.5 right-2.5">
                <span class="sticker-badge bg-brand-red text-white text-[10px] px-2 py-0.5 rounded-md flex items-center gap-1 font-black">
                  ⚠️ BENTROK
                </span>
              </div>
            ` : `
              <div class="absolute top-2.5 right-2.5">
                <span class="sticker-badge ${eclassStatus.badgeBg || 'bg-brand-green text-black'} text-[10px] px-2 py-0.5 rounded-md font-black">
                  ${eclassStatus.badgeText || 'VALID'}
                </span>
              </div>
            `}

            <div class="flex items-start gap-2.5 pr-20">
              <div class="w-10 h-10 rounded-xl bg-brand-yellow neo-border flex flex-col items-center justify-center shrink-0">
                <span class="text-xs font-black leading-none">${c.sks}</span>
                <span class="text-[8px] font-bold uppercase">SKS</span>
              </div>
              <div class="min-w-0">
                <h4 class="font-heading font-black text-sm tracking-tight text-black leading-snug">
                  ${escapeHTML(c.name)}
                </h4>
                <div class="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <span class="text-[11px] font-bold text-zinc-600">
                    🕒 ${c.startTime} - ${c.endTime}
                  </span>
                  <span class="text-[10px] font-semibold text-zinc-400">•</span>
                  <span class="text-[10px] font-extrabold text-zinc-500 bg-zinc-100 px-1.5 py-0.5 rounded">
                    ${escapeHTML(sessionName)}
                  </span>
                </div>
              </div>
            </div>

            ${(c.lecturer || c.room) ? `
              <div class="pt-1.5 mt-0.5 border-t border-black/10 flex items-center justify-between text-xs text-zinc-700 flex-wrap gap-1">
                ${c.lecturer ? `<span class="text-[11px] font-extrabold text-zinc-800 flex items-center gap-1 truncate max-w-[240px]">👨‍🏫 ${escapeHTML(c.lecturer)}</span>` : '<span></span>'}
                ${c.room ? `<span class="text-[10px] font-extrabold bg-zinc-100 px-2 py-0.5 rounded-md">📍 ${escapeHTML(c.room)}</span>` : ''}
              </div>
            ` : ''}

            ${c.announcementNotice ? `
              <div onclick="window.openAnnouncementModal('${c.announcementId || '30683'}')" class="p-2.5 rounded-xl bg-amber-50 border-2 border-amber-300 flex items-center justify-between gap-2 cursor-pointer shadow-neo-xs hover:bg-amber-100 transition-colors">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="text-sm">📢</span>
                  <div class="min-w-0">
                    <span class="text-[9px] font-black text-amber-800 uppercase block tracking-wider">Pengumuman Dosen</span>
                    <span class="text-[11px] font-black text-amber-950 truncate block">${escapeHTML(c.announcementNotice)}</span>
                  </div>
                </div>
                <span class="sticker-badge bg-brand-yellow text-black text-[9px] px-2 py-0.5 rounded font-black shrink-0">
                  BACA &gt;
                </span>
              </div>
            ` : ''}

            <!-- Attendance Mini Status Pill & E-Class Direct Action -->
            <div class="flex items-center justify-between gap-1.5 pt-1.5 border-t border-black/10 flex-wrap">
              <button 
                onclick="window.openAttendanceModal('${c.id}')" 
                class="neo-btn px-2.5 py-1.5 rounded-xl ${attStats.isEligible ? 'bg-emerald-50 border-emerald-600 text-emerald-950' : 'bg-rose-50 border-brand-red text-rose-950'} text-[10px] font-black flex items-center gap-1.5">
                <i data-lucide="clipboard-check" class="w-3.5 h-3.5"></i>
                <span>Presensi: <b>${attStats.hadir}/${attStats.totalTarget}</b> (${attStats.percentage}%)</span>
                <span>${attStats.isEligible ? '• 🟢' : '• 🔴'}</span>
              </button>

              <div class="flex items-center gap-1">
                <button 
                  onclick="window.performOneClickAttendance('${c.id}')" 
                  class="neo-btn px-2 py-1.5 rounded-xl ${eclassStatus.isActionable ? 'bg-brand-green text-black animate-pulse' : (eclassStatus.state === 'ANNOUNCEMENT' ? 'bg-brand-orange text-black' : 'bg-zinc-100 text-zinc-800')} text-[10px] font-black flex items-center gap-1 shadow-neo-xs"
                  title="${escapeHTML(eclassStatus.message)}">
                  <i data-lucide="${eclassStatus.isActionable ? 'zap' : (eclassStatus.state === 'ANNOUNCEMENT' ? 'bell' : 'external-link')}" class="w-3 h-3"></i>
                  <span>${eclassStatus.isActionable ? 'Absen' : (eclassStatus.state === 'ANNOUNCEMENT' ? 'Info' : 'E-Class')}</span>
                </button>

                <button 
                  onclick="window.openEditCourseModal('${c.id}')" 
                  class="neo-btn p-1.5 rounded-xl bg-brand-blue text-[11px] font-extrabold flex items-center justify-center shadow-neo-xs"
                  title="Edit Matkul">
                  <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                </button>
                <button 
                  onclick="window.deleteCourse('${c.id}')" 
                  class="neo-btn p-1.5 rounded-xl bg-zinc-200 text-[11px] font-extrabold flex items-center justify-center hover:bg-brand-red hover:text-white transition-colors shadow-neo-xs"
                  title="Hapus Matkul">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
          </div>
        `;
      });

      html += `
          </div>
        </div>
      `;
    }
  });

  if (totalVisibleCourses === 0) {
    if (!appState.courses || appState.courses.length === 0) {
      html = `
        <div class="neo-card p-6 rounded-2xl bg-brand-yellow/20 border-2 border-black text-center flex flex-col items-center justify-center gap-3 shadow-neo">
          <div class="w-12 h-12 rounded-2xl bg-brand-yellow neo-border flex items-center justify-center text-2xl">
            🔐
          </div>
          <div>
            <h4 class="font-heading font-black text-base text-black">Akun E-Class Belum Terhubung</h4>
            <p class="text-xs font-bold text-zinc-600 max-w-xs mt-1">
              Hubungkan akun E-CLASS UKDW Anda untuk menarik jadwal kuliah, dosen pengampu, dan presensi otomatis secara real-time.
            </p>
          </div>
          <div class="flex items-center gap-2 pt-1">
            <button 
              type="button"
              onclick="window.switchTab('data')" 
              class="neo-btn py-2.5 px-4 rounded-xl bg-brand-green text-xs font-black text-black flex items-center gap-1.5 shadow-neo-sm">
              <i data-lucide="log-in" class="w-4 h-4"></i>
              <span>Buka Layar Login E-Class</span>
            </button>
            <button 
              type="button"
              onclick="window.openAddCourseModal()" 
              class="neo-btn py-2.5 px-3 rounded-xl bg-white border-2 border-black text-xs font-black text-zinc-800 flex items-center gap-1 shadow-neo-sm">
              <i data-lucide="plus" class="w-4 h-4"></i>
              <span>Manual</span>
            </button>
          </div>
        </div>
      `;
    } else {
      html = `
        <div class="neo-card p-6 rounded-2xl bg-white text-center flex flex-col items-center justify-center gap-2">
          <span class="text-2xl">🏖️</span>
          <h4 class="font-heading font-black text-sm">Tidak ada jadwal pada hari ${filterDay}</h4>
          <p class="text-xs text-zinc-500">Pilih hari lain atau tambahkan mata kuliah baru.</p>
        </div>
      `;
    }
  }

  container.innerHTML = html;
  if (window.lucide) window.lucide.createIcons();
}

import { openConfirmDialog } from '../ui/bottomSheets.js';

/**
 * Delete a planned course
 * @param {string} courseId 
 */
export function deleteCourse(courseId) {
  const idx = appState.courses.findIndex((c) => c.id === courseId);
  if (idx === -1) return;

  const deleted = appState.courses[idx];

  openConfirmDialog({
    title: `Hapus Matkul "${deleted.name}"?`,
    message: `Jadwal mata kuliah ${deleted.name} (${deleted.day}, ${deleted.startTime} - ${deleted.endTime}) akan dihapus dari rencana KRS.`,
    confirmText: 'Ya, Hapus',
    confirmBg: 'bg-brand-red text-white',
    onConfirm: () => {
      appState.courses.splice(idx, 1);
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);

      showToast(`Mata kuliah "${deleted.name}" dihapus.`, 'info');
      updateTopMetrics();
      renderKrsCards();
    }
  });
}
