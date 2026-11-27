/**
 * @file attendanceTracker.js
 * Attendance tracking engine, 14/16 sessions manager, UAS eligibility calculator.
 */

import { appState, saveToStorage } from '../state/store.js';
import { STORAGE_KEYS } from '../config/constants.js';
import { showToast, escapeHTML } from '../ui/toast.js';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics.js';
import { openBottomSheet, openConfirmDialog } from '../ui/bottomSheets.js';
import { renderKrsCards } from './krsPlanner.js';
import { getCourseEclassStatus, ECLASS_URLS } from './eclassClient.js';
import { fetchRealAttendanceStatus } from './eclassRealClient.js';

/**
 * Initialize default attendance structure for a course if not present
 * @param {object} course 
 * @returns {object}
 */
export function ensureCourseAttendance(course) {
  if (!course.attendance || typeof course.attendance !== 'object') {
    course.attendance = {
      totalSessions: 14,
      sessions: {},
      realEclassHistory: []
    };
  }
  if (!course.attendance.totalSessions) {
    course.attendance.totalSessions = 14;
  }
  if (!course.attendance.sessions || typeof course.attendance.sessions !== 'object') {
    course.attendance.sessions = {};
  }
  if (!course.attendance.realEclassHistory) {
    course.attendance.realEclassHistory = [];
  }

  return course.attendance;
}

/**
 * Calculates detailed statistics for course attendance
 * @param {object} course 
 * @returns {object}
 */
export function calculateAttendanceStats(course) {
  const att = ensureCourseAttendance(course);
  const totalTarget = att.totalSessions || 14;
  const sessions = att.sessions || {};

  let hadir = 0;
  let izin = 0;
  let sakit = 0;
  let alpa = 0;
  let totalBerjalan = 0;

  for (let i = 1; i <= totalTarget; i++) {
    const status = sessions[i];
    if (status === 'H') {
      hadir++;
      totalBerjalan++;
    } else if (status === 'I') {
      izin++;
      totalBerjalan++;
    } else if (status === 'S') {
      sakit++;
      totalBerjalan++;
    } else if (status === 'A') {
      alpa++;
      totalBerjalan++;
    }
  }

  // Calculate percentage
  // If no sessions filled yet, percentage is 100% (or 0% if total target)
  const percentage = totalBerjalan > 0 ? (hadir / totalBerjalan) * 100 : 100;
  const totalTidakHadir = izin + sakit + alpa;

  // Max allowed absent to maintain 75% across totalTarget sessions
  // e.g. 14 sessions: 75% of 14 = 10.5 (min 11 Hadir) -> Max 3 Tidak Hadir
  // 16 sessions: 75% of 16 = 12 (min 12 Hadir) -> Max 4 Tidak Hadir
  const maxAllowedAbsent = totalTarget === 16 ? 4 : 3;
  const remainingQuota = Math.max(0, maxAllowedAbsent - totalTidakHadir);

  // UAS eligibility
  // If percentage < 75% on elapsed sessions OR total absent > max allowed
  const isEligible = totalTidakHadir <= maxAllowedAbsent && percentage >= 75;

  let statusBadge = {
    label: '🟢 SYARAT UAS AMAN',
    class: 'bg-brand-green text-black font-black',
    detail: `Sisa jatah bolos: ${remainingQuota}x lagi`
  };

  if (!isEligible) {
    statusBadge = {
      label: '🔴 ⚠️ RAWAN UAS (< 75%)',
      class: 'bg-brand-red text-white font-black animate-pulse',
      detail: `Melebihi batas absen (${totalTidakHadir}/${maxAllowedAbsent}x)`
    };
  } else if (remainingQuota === 1) {
    statusBadge = {
      label: '🟡 ⚠️ WASPADA JATAH MENIPIS',
      class: 'bg-brand-yellow text-black font-black',
      detail: `Sisa jatah bolos tinggal 1x lagi!`
    };
  }

  return {
    totalTarget,
    totalBerjalan,
    hadir,
    izin,
    sakit,
    alpa,
    totalTidakHadir,
    percentage: percentage.toFixed(1),
    maxAllowedAbsent,
    remainingQuota,
    isEligible,
    statusBadge
  };
}

let activeAttendanceCourseId = null;

/**
 * Open the attendance sheet for a specific course
 * @param {string} courseId 
 */
export async function openAttendanceModal(courseId) {
  hapticLight();
  activeAttendanceCourseId = courseId;
  const course = appState.courses.find((c) => c.id === courseId);
  if (!course) return;

  renderAttendanceSheet(course);
  openBottomSheet('sheet-attendance');

  // Asynchronously fetch live attendance status & history from E-Class if course has code
  if (course.code) {
    try {
      const liveRes = await fetchRealAttendanceStatus(course.code);
      if (liveRes && liveRes.historyRecords && liveRes.historyRecords.length > 0) {
        course.attendance.realEclassHistory = liveRes.historyRecords;
        // Sync sessions from real E-Class history
        liveRes.historyRecords.forEach((rec) => {
          if (rec.session) {
            course.attendance.sessions[rec.session] = rec.status.includes('H') ? 'H' : 'I';
          }
        });
        saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
        renderAttendanceSheet(course);
      }
    } catch (e) {
      console.warn('Could not fetch live attendance:', e);
    }
  }
}

/**
 * Render the attendance bottom sheet content
 * @param {object} course 
 */
export function renderAttendanceSheet(course) {
  const stats = calculateAttendanceStats(course);
  const att = ensureCourseAttendance(course);
  const eclassStatus = getCourseEclassStatus(course);

  // Update sheet headers
  const elTitle = document.getElementById('sheet-attendance-course-name');
  const elMeta = document.getElementById('sheet-attendance-meta');
  const elStatusBadge = document.getElementById('sheet-attendance-status-badge');
  const elPct = document.getElementById('sheet-attendance-percentage');
  const elHadirCount = document.getElementById('sheet-attendance-hadir-count');
  const elQuotaDetail = document.getElementById('sheet-attendance-quota-detail');
  const elTotalSelector = document.getElementById('sheet-attendance-total-sessions');

  if (elTitle) elTitle.textContent = `${course.code ? `[${course.code}] ` : ''}${course.name}`;
  if (elMeta) {
    elMeta.textContent = `${course.day}, ${course.startTime} - ${course.endTime} WIB • ${course.sks} SKS ${course.room ? `• 📍 Ruang ${course.room}` : ''}`;
  }

  if (elStatusBadge) {
    elStatusBadge.textContent = stats.statusBadge.label;
    elStatusBadge.className = `sticker-badge px-2.5 py-1 rounded-lg text-xs ${stats.statusBadge.class}`;
  }

  if (elPct) elPct.textContent = `${stats.percentage}%`;
  if (elHadirCount) elHadirCount.textContent = `${stats.hadir}/${stats.totalTarget} Sesi Hadir`;
  if (elQuotaDetail) elQuotaDetail.textContent = stats.statusBadge.detail;
  if (elTotalSelector) elTotalSelector.value = stats.totalTarget;

  // Render E-Class Live Status Box
  const eclassBox = document.getElementById('sheet-attendance-eclass-box');
  if (eclassBox) {
    let boxContent = '';
    if (eclassStatus.isActionable) {
      boxContent = `
        <div class="neo-card bg-brand-green/20 border-2 border-black p-3 rounded-xl flex items-center justify-between gap-2 shadow-neo-xs">
          <div class="min-w-0">
            <span class="sticker-badge bg-brand-green text-black text-[9px] px-2 py-0.5 rounded font-black animate-pulse">
              ⚡ SESI PRESENSI AKTIF
            </span>
            <p class="text-xs font-black text-black mt-1">Dosen sedang membuka sesi presensi sekarang!</p>
          </div>
          <button 
            onclick="window.performOneClickAttendance('${course.id}')" 
            class="neo-btn px-3 py-2 rounded-xl bg-brand-green text-black text-xs font-black shrink-0 flex items-center gap-1 shadow-neo">
            <i data-lucide="zap" class="w-4 h-4"></i>
            <span>Hadir Sekarang</span>
          </button>
        </div>
      `;
    } else if (eclassStatus.state === 'ANNOUNCEMENT') {
      boxContent = `
        <div class="neo-card bg-brand-orange/20 border-2 border-black p-3 rounded-xl flex items-center justify-between gap-2 shadow-neo-xs">
          <div class="min-w-0">
            <span class="sticker-badge bg-brand-orange text-black text-[9px] px-2 py-0.5 rounded font-black">
              📢 PENGUMUMAN DOSEN
            </span>
            <p class="text-xs font-bold text-zinc-900 mt-1">${escapeHTML(eclassStatus.message)}</p>
          </div>
          <button 
            onclick="window.openAnnouncementModal('${eclassStatus.announcementId || '30683'}')" 
            class="neo-btn px-2.5 py-1.5 rounded-xl bg-brand-yellow text-black text-xs font-black shrink-0 shadow-neo-xs">
            Baca Surat
          </button>
        </div>
      `;
    } else {
      boxContent = `
        <div class="p-2.5 rounded-xl bg-zinc-100 border border-black/10 flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <span class="text-[10px] font-bold text-zinc-500 block">Status E-Class:</span>
            <span class="font-bold text-zinc-700 block truncate">${escapeHTML(eclassStatus.message)}</span>
          </div>
          <a 
            href="${ECLASS_URLS.PRESENSI_BASE}${course.code || ''}" 
            target="_blank" 
            class="neo-btn px-2 py-1 rounded-lg bg-white text-[10px] font-black shrink-0 shadow-neo-xs">
            Web E-Class 🌐
          </a>
        </div>
      `;
    }
    eclassBox.innerHTML = boxContent;
  }

  // Render Real E-Class History Table if available
  const historyContainer = document.getElementById('sheet-attendance-eclass-history');
  if (historyContainer) {
    if (att.realEclassHistory && att.realEclassHistory.length > 0) {
      let rows = att.realEclassHistory.map((h) => `
        <tr class="border-b border-black/10 text-[11px]">
          <td class="py-1 px-2 font-bold">${h.no}</td>
          <td class="py-1 px-2 font-mono">${h.date}</td>
          <td class="py-1 px-2 text-center font-bold">P-${h.session}</td>
          <td class="py-1 px-2 text-right"><span class="sticker-badge bg-brand-green px-1.5 py-0.5 rounded text-[9px] font-black">${h.status}</span></td>
        </tr>
      `).join('');

      historyContainer.innerHTML = `
        <div class="mt-2 space-y-1.5">
          <span class="text-[10px] font-black uppercase text-zinc-500 tracking-wider">Data Presensi E-Class Terverifikasi:</span>
          <div class="rounded-xl border-2 border-black overflow-hidden bg-white shadow-neo-xs">
            <table class="w-full text-left border-collapse">
              <thead class="bg-zinc-100 text-[10px] font-black uppercase border-b-2 border-black">
                <tr>
                  <th class="py-1 px-2">No</th>
                  <th class="py-1 px-2">Tanggal</th>
                  <th class="py-1 px-2 text-center">Pertemuan</th>
                  <th class="py-1 px-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                ${rows}
              </tbody>
            </table>
          </div>
        </div>
      `;
      historyContainer.classList.remove('hidden');
    } else {
      historyContainer.innerHTML = '';
      historyContainer.classList.add('hidden');
    }
  }

  // Render Session Boxes Grid
  const gridContainer = document.getElementById('attendance-sessions-grid');
  if (!gridContainer) return;

  let gridHtml = '';
  for (let i = 1; i <= stats.totalTarget; i++) {
    const status = att.sessions[i] || 'none';

    let btnBg = 'bg-zinc-100 text-zinc-600 border-2 border-black/30';
    let statusText = 'Belum';
    let icon = '⚪';

    if (status === 'H') {
      btnBg = 'bg-brand-green text-black border-2 border-black shadow-neo-sm font-black';
      statusText = 'Hadir';
      icon = '✅';
    } else if (status === 'I') {
      btnBg = 'bg-brand-blue text-black border-2 border-black shadow-neo-sm font-black';
      statusText = 'Izin';
      icon = '📄';
    } else if (status === 'S') {
      btnBg = 'bg-brand-yellow text-black border-2 border-black shadow-neo-sm font-black';
      statusText = 'Sakit';
      icon = '🏥';
    } else if (status === 'A') {
      btnBg = 'bg-brand-red text-white border-2 border-black shadow-neo-sm font-black';
      statusText = 'Alpa';
      icon = '❌';
    }

    gridHtml += `
      <button 
        type="button"
        onclick="window.toggleSessionStatus('${course.id}', ${i})"
        class="neo-btn p-2 rounded-xl flex flex-col items-center justify-between min-h-[60px] ${btnBg} transition-all">
        <span class="text-[10px] font-bold opacity-80">P-${i}</span>
        <span class="text-sm">${icon}</span>
        <span class="text-[9px] font-black uppercase tracking-tight">${statusText}</span>
      </button>
    `;
  }

  gridContainer.innerHTML = gridHtml;
  if (window.lucide) window.lucide.createIcons();
}

/**
 * Toggle session status on tap: none -> H -> I -> S -> A -> none
 * @param {string} courseId 
 * @param {number} sessionNum 
 */
export function toggleSessionStatus(courseId, sessionNum) {
  hapticLight();
  const course = appState.courses.find((c) => c.id === courseId);
  if (!course) return;

  const att = ensureCourseAttendance(course);
  const current = att.sessions[sessionNum] || 'none';

  const sequence = {
    'none': 'H',
    'H': 'I',
    'I': 'S',
    'S': 'A',
    'A': 'none'
  };

  att.sessions[sessionNum] = sequence[current];
  saveToStorage(STORAGE_KEYS.COURSES, appState.courses);

  renderAttendanceSheet(course);
  renderKrsCards();
}

/**
 * Set total sessions (14 or 16)
 * @param {number} total 
 */
export function setCourseTotalSessions(total) {
  if (!activeAttendanceCourseId) return;
  hapticSelection();
  const course = appState.courses.find((c) => c.id === activeAttendanceCourseId);
  if (!course) return;

  const att = ensureCourseAttendance(course);
  att.totalSessions = Number(total) || 14;
  saveToStorage(STORAGE_KEYS.COURSES, appState.courses);

  renderAttendanceSheet(course);
  renderKrsCards();
}

/**
 * Set all sessions in course to 'H' (Hadir Semua)
 */
export function setAllAttendanceHadir() {
  if (!activeAttendanceCourseId) return;
  hapticMedium();
  const course = appState.courses.find((c) => c.id === activeAttendanceCourseId);
  if (!course) return;

  const att = ensureCourseAttendance(course);
  const total = att.totalSessions || 14;

  for (let i = 1; i <= total; i++) {
    att.sessions[i] = 'H';
  }

  saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
  renderAttendanceSheet(course);
  renderKrsCards();
  showToast('Semua pertemuan ditandai Hadir (100%)', 'success');
}

/**
 * Reset all sessions in course to 'none'
 */
export function resetCourseAttendance() {
  if (!activeAttendanceCourseId) return;

  openConfirmDialog({
    title: 'Reset Seluruh Presensi Matkul Ini?',
    message: 'Seluruh riwayat presensi pertemuan 1 s/d 14/16 akan dikosongkan kembali ke status awal.',
    confirmText: 'Ya, Reset',
    confirmBg: 'bg-brand-red text-white',
    onConfirm: () => {
      const course = appState.courses.find((c) => c.id === activeAttendanceCourseId);
      if (!course) return;

      const att = ensureCourseAttendance(course);
      att.sessions = {};
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);

      renderAttendanceSheet(course);
      renderKrsCards();
      showToast('Riwayat presensi telah direset.', 'info');
    }
  });
}

/**
 * Render Full Attendance Tab 3
 */
export function renderAttendanceTab() {
  const container = document.getElementById('tab-attendance-view');
  if (!container) return;

  const courses = appState.courses || [];

  if (courses.length === 0) {
    container.innerHTML = `
      <div class="space-y-3.5">
        <div>
          <h2 class="font-heading font-black text-base text-black">Presensi &amp; Kehadiran</h2>
          <span class="text-[10px] font-extrabold text-zinc-500">Pemantauan kehadiran 14 pertemuan perkuliahan</span>
        </div>
        <div class="neo-card p-8 rounded-2xl bg-white border-2 border-black text-center flex flex-col items-center justify-center gap-3 shadow-neo">
          <span class="text-3xl">📋</span>
          <h4 class="font-heading font-black text-base text-black">Belum Ada Mata Kuliah</h4>
          <p class="text-xs font-bold text-zinc-500 max-w-xs">Jadwal perkuliahan dari E-Class akan otomatis dimuat di sini beserta status presensinya.</p>
        </div>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  let totalAttended = 0;
  let totalTarget = 0;

  let coursesHtml = '';
  courses.forEach((c) => {
    const stats = calculateAttendanceStats(c);
    const eclassStatus = getCourseEclassStatus(c);
    totalAttended += stats.attended;
    totalTarget += stats.total;

    let statusPill = '';
    if (eclassStatus.status === 'ACTIVE_PRESENCE') {
      statusPill = `<span class="sticker-badge bg-brand-green text-black px-2 py-0.5 rounded text-[10px] font-black neo-border animate-pulse">⚡ TOMBOL HADIR AKTIF</span>`;
    } else if (eclassStatus.status === 'CLOSED_PRESENCE') {
      statusPill = `<span class="sticker-badge bg-zinc-200 text-zinc-600 px-2 py-0.5 rounded text-[10px] font-bold">🔒 DITUTUP</span>`;
    } else {
      statusPill = `<span class="sticker-badge bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded text-[10px] font-bold">🏖️ TIDAK ADA KELAS</span>`;
    }

    coursesHtml += `
      <div class="neo-card p-4 rounded-2xl bg-white border-2 border-black space-y-3 shadow-neo">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-black uppercase text-zinc-500">${escapeHTML(c.day || 'Senin')} • ${escapeHTML(c.startTime || '07:30')} - ${escapeHTML(c.endTime || '10:20')}</span>
            <h4 class="font-heading font-black text-sm text-black leading-snug mt-0.5">${escapeHTML(c.name)}</h4>
            <p class="text-[11px] font-extrabold text-zinc-600 mt-0.5">
              ${c.lecturer ? `<span>👨‍🏫 ${escapeHTML(c.lecturer)}</span> • ` : ''}
              <span>${c.sks} SKS</span>
            </p>
          </div>
          <div class="shrink-0 text-right">
            ${statusPill}
          </div>
        </div>

        <div class="space-y-1 bg-zinc-50 p-2.5 rounded-xl border border-black/10">
          <div class="flex items-center justify-between text-[11px] font-black">
            <span>Kehadiran Mahasiswa</span>
            <span class="${stats.isEligibleUas ? 'text-emerald-700' : 'text-rose-700'}">${stats.attended} / ${stats.total} Sesi (${stats.percentage}%)</span>
          </div>
          <div class="w-full h-2.5 bg-zinc-200 rounded-full overflow-hidden border border-black/20">
            <div class="h-full ${stats.isEligibleUas ? 'bg-brand-green' : 'bg-brand-red'} transition-all" style="width: ${Math.min(100, stats.percentage)}%"></div>
          </div>
        </div>

        <div class="flex items-center gap-2 pt-1">
          <button 
            type="button"
            onclick="window.openAttendanceModal('${c.id}')" 
            class="neo-btn flex-1 py-2 px-3 rounded-xl bg-brand-yellow text-xs font-black text-black flex items-center justify-center gap-1.5 shadow-neo-sm">
            <i data-lucide="check-square" class="w-3.5 h-3.5"></i>
            <span>Buka Lembar Presensi 14 Sesi</span>
          </button>
        </div>
      </div>
    `;
  });

  const overallPercent = totalTarget > 0 ? Math.round((totalAttended / totalTarget) * 100) : 100;

  container.innerHTML = `
    <div class="space-y-3.5">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="font-heading font-black text-base text-black">Presensi &amp; Kehadiran</h2>
          <span class="text-[10px] font-extrabold text-zinc-500">Pantau syarat minimum kehadiran 75% UAS</span>
        </div>
        <div class="text-right">
          <span class="sticker-badge ${overallPercent >= 75 ? 'bg-brand-green text-black' : 'bg-brand-red text-white'} text-[10px] px-2.5 py-1 rounded-full font-black neo-border">
            Rata-rata: ${overallPercent}%
          </span>
        </div>
      </div>

      <div class="space-y-3">
        ${coursesHtml}
      </div>
    </div>
  `;

  if (window.lucide) window.lucide.createIcons();
}
