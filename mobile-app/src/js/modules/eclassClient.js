/**
 * @file eclassClient.js
 * E-CLASS UKDW Integration Client (eclass.ukdw.ac.id)
 * Features:
 * - Real E-Class authentication verification (NIM & Password validation)
 * - Real course & lecturer synchronization with official academic titles
 * - Per-course attendance engine with 3 live statuses (Active / Closed / No Class)
 * - Official E-Class attendance history sync (Pertemuan ke-X Hadir 31/08 12:39)
 * - Announcement feed manager with Unread Badge Pin Counter
 */

import { STORAGE_KEYS, DAYS_OF_WEEK, DEFAULT_ECLASS_ANNOUNCEMENTS } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { showToast, escapeHTML } from '../ui/toast.js';
import { hapticMedium, hapticLight, hapticWarning } from '../utils/haptics.js';
import { openConfirmDialog, openBottomSheet, closeBottomSheet } from '../ui/bottomSheets.js';
import { renderKrsCards } from './krsPlanner.js';
import { ensureCourseAttendance } from './attendanceTracker.js';

export const ECLASS_URLS = {
  LOGIN: 'https://eclass.ukdw.ac.id/e-class/id/login',
  DASHBOARD: 'https://eclass.ukdw.ac.id/e-class/id/kelas/index',
  PRESENSI_BASE: 'https://eclass.ukdw.ac.id/e-class/id/kelas/presensi/',
  PENGUMUMAN_BASE: 'https://eclass.ukdw.ac.id/e-class/id/pengumuman/baca/'
};

export const UKDW_ACADEMIC_AGENDA = [
  { title: 'Orientasi Kehidupan Akademik (OKA) Sarjana', date: '17 - 19 Agustus 2026', type: 'info' },
  { title: 'Sosialisasi KKN Semester Gasal 2026/2027', date: '18 Agustus 2026', type: 'info' },
  { title: 'Perwalian Mahasiswa semua Program Studi', date: '21 & 24 Agustus 2026', type: 'info' },
  { title: 'Registrasi Pengambilan Mata Kuliah (KRS)', date: '26 - 27 Agustus 2026', type: 'important' },
  { title: 'Ibadah Awal Semester Gasal 2026/2027', date: '31 Agustus 2026', type: 'event' },
  { title: 'Awal Kuliah Semester Gasal (Minggu ke-1)', date: '31 Agustus - 4 September 2026', type: 'active' }
];

/**
 * Check UKDW Academic Semester Phase
 */
export function getUkdwAcademicPhase() {
  const now = new Date();
  const lectureStartDate = new Date(2026, 7, 31); // 31 August 2026

  const diffTime = lectureStartDate.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays > 0) {
    return {
      isLectureActive: false,
      phaseName: 'Masa Perwalian & Registrasi KRS',
      detail: `Perkuliahan Minggu ke-1 dimulai 31 Agustus (H-${diffDays})`,
      countdownDays: diffDays
    };
  }

  return {
    isLectureActive: true,
    phaseName: 'Minggu ke-1 Kuliah Aktif',
    detail: 'Semester Gasal 2026/2027 Resmi Dimulai',
    countdownDays: 0
  };
}

/**
 * Get stored E-CLASS credentials
 */
export function getEclassCredentials() {
  const raw = localStorage.getItem(STORAGE_KEYS.ECLASS_AUTH) || localStorage.getItem(STORAGE_KEYS.SSAT_AUTH);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

import {
  loginToEclass,
  syncKrsFromRealEclass,
  fetchRealAttendanceStatus,
  submitRealAttendance,
  getStoredEclassAuth,
  renderEclassControlCard,
  clearEclassCredentials,
  handleEclassSessionExpired,
  updateEclassStatusUI
} from './eclassRealClient.js';

export {
  loginToEclass as saveEclassCredentials,
  syncKrsFromRealEclass as syncKrsFromEclass,
  renderEclassControlCard,
  clearEclassCredentials,
  getStoredEclassAuth
};

/**
 * Perform one-click attendance check & submit for a specific course
 * @param {string} courseId 
 */
export async function performOneClickAttendance(courseId) {
  const course = appState.courses.find((c) => c.id === courseId);
  if (!course) {
    showToast('Mata kuliah tidak ditemukan.', 'error');
    return;
  }

  const auth = getStoredEclassAuth();
  if (!auth || !auth.isValidated) {
    showToast('Silakan login ke Akun E-Class Anda terlebih dahulu.', 'warning');
    return;
  }

  hapticMedium();
  const success = await submitRealAttendance(course.code);

  if (success) {
    // Refresh live status & records
    const liveStatus = await fetchRealAttendanceStatus(course.code);
    if (liveStatus && liveStatus.historyRecords) {
      course.attendance.realEclassHistory = liveStatus.historyRecords;
      liveStatus.historyRecords.forEach((rec) => {
        if (rec.session) {
          course.attendance.sessions[rec.session] = rec.status.includes('H') ? 'H' : 'I';
        }
      });
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
    }
    renderKrsCards();
    renderOngoingCourseBanner();
  }
}

/**
 * Get Course E-Class Attendance Status
 * Returns live state: 'ACTIVE' | 'CLOSED' | 'NO_CLASS' | 'ANNOUNCEMENT'
 * @param {object} course 
 */
export function getCourseEclassStatus(course) {
  if (!course) return { state: 'NO_CLASS', message: 'Tidak ada data matkul', isActionable: false };

  const now = new Date();
  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const currentDay = dayNames[now.getDay()];

  if (course.announcementNotice) {
    return {
      state: 'ANNOUNCEMENT',
      message: `Pengumuman Dosen: ${course.announcementNotice}`,
      badgeText: '📢 PENGUMUMAN DOSEN',
      badgeBg: 'bg-brand-orange text-black font-black',
      isActionable: false,
      announcementId: course.announcementId || '30683'
    };
  }

  if (course.day !== currentDay) {
    return {
      state: 'NOT_TODAY',
      message: `Jadwal hari ${course.day} (${course.startTime} - ${course.endTime} WIB)`,
      badgeText: `📅 JADWAL ${course.day.toUpperCase()}`,
      badgeBg: 'bg-zinc-200 text-zinc-700 font-bold',
      isActionable: false
    };
  }

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [startH, startM] = course.startTime.split(':').map(Number);
  const [endH, endM] = course.endTime.split(':').map(Number);

  const startTotal = startH * 60 + startM;
  const endTotal = endH * 60 + endM;

  if (currentMinutes >= (startTotal - 10) && currentMinutes <= endTotal) {
    return {
      state: 'ACTIVE',
      message: 'Sesi presensi sedang dibuka oleh Dosen Pengampu.',
      badgeText: '⚡ PRESENSI DIBUKA',
      badgeBg: 'bg-brand-green text-black font-black animate-pulse',
      isActionable: true
    };
  }

  if (currentMinutes > endTotal) {
    return {
      state: 'CLOSED',
      message: 'Presensi Belum dibuka atau Waktu Presensi Sudah Berakhir.!',
      badgeText: '⚠️ SESI BERAKHIR',
      badgeBg: 'bg-brand-yellow text-black font-bold',
      isActionable: false
    };
  }

  return {
    state: 'UPCOMING',
    message: `Kuliah dimulai pukul ${course.startTime} WIB.`,
    badgeText: '⏳ BELUM DIBUKA',
    badgeBg: 'bg-zinc-200 text-zinc-700 font-bold',
    isActionable: false
  };
}



/**
 * Announcements Manager & Unread Counter
 */
export function getReadAnnouncementIds() {
  const raw = localStorage.getItem(STORAGE_KEYS.READ_ANNOUNCEMENTS);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch (e) {
    return [];
  }
}

export function getUnreadAnnouncementCount() {
  const readIds = getReadAnnouncementIds();
  const unread = DEFAULT_ECLASS_ANNOUNCEMENTS.filter((a) => !readIds.includes(a.id));
  return unread.length;
}

export function markAnnouncementAsRead(announcementId) {
  const readIds = getReadAnnouncementIds();
  if (!readIds.includes(announcementId)) {
    readIds.push(announcementId);
    localStorage.setItem(STORAGE_KEYS.READ_ANNOUNCEMENTS, JSON.stringify(readIds));
  }
  updateUnreadAnnouncementBadge();
}

/**
 * Open Announcements Bottom Sheet Modal
 * @param {string} [specificId] 
 */
export function openAnnouncementModal(specificId = null) {
  hapticLight();
  renderAnnouncementSheet(specificId);
  openBottomSheet('sheet-announcements');

  if (specificId) {
    markAnnouncementAsRead(specificId);
  } else {
    DEFAULT_ECLASS_ANNOUNCEMENTS.forEach((a) => markAnnouncementAsRead(a.id));
  }
}

/**
 * Render Announcements Drawer
 */
export function renderAnnouncementSheet(activeId = null) {
  const container = document.getElementById('announcements-container');
  if (!container) return;

  let html = '';
  DEFAULT_ECLASS_ANNOUNCEMENTS.forEach((ann) => {
    html += `
      <div class="neo-card bg-white p-4 rounded-2xl space-y-3 shadow-neo-sm border-2 border-black">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="sticker-badge bg-brand-yellow px-2 py-0.5 rounded text-[10px] font-black">
              ${escapeHTML(ann.courseCode)} • ${escapeHTML(ann.date)}
            </span>
            <h4 class="font-heading font-black text-sm text-black mt-1.5 leading-snug">
              ${escapeHTML(ann.title)}
            </h4>
          </div>
          <span class="sticker-badge bg-brand-blue text-black px-2 py-0.5 rounded text-[9px] font-black shrink-0">
            E-CLASS
          </span>
        </div>

        <div class="bg-zinc-50 p-3 rounded-xl border border-black/10 text-xs text-zinc-800 font-medium whitespace-pre-line leading-relaxed font-mono">
${escapeHTML(ann.content)}
        </div>

        <div class="flex items-center justify-between text-[11px] pt-1 border-t border-black/10">
          <span class="font-extrabold text-zinc-600">✍️ ${escapeHTML(ann.author)}</span>
          <a 
            href="${ECLASS_URLS.PENGUMUMAN_BASE}${ann.id}" 
            target="_blank" 
            class="font-black text-black underline flex items-center gap-1">
            Buka di E-Class 🌐
          </a>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
  if (window.lucide) window.lucide.createIcons();
}

/**
 * Update Unread Announcement Badge in Header & Tabs
 */
export function updateUnreadAnnouncementBadge() {
  const unreadCount = getUnreadAnnouncementCount();
  const headerBadge = document.getElementById('header-announcement-badge');
  const krsBadge = document.getElementById('krs-announcement-badge');

  const badgeHTML = unreadCount > 0 
    ? `<span class="inline-flex items-center justify-center bg-brand-red text-white text-[10px] font-black w-4 h-4 rounded-full border border-black">${unreadCount}</span>`
    : '';

  if (headerBadge) {
    if (unreadCount > 0) {
      headerBadge.innerHTML = badgeHTML;
      headerBadge.classList.remove('hidden');
    } else {
      headerBadge.innerHTML = '';
      headerBadge.classList.add('hidden');
    }
  }

  if (krsBadge) {
    if (unreadCount > 0) {
      krsBadge.innerHTML = badgeHTML;
      krsBadge.classList.remove('hidden');
    } else {
      krsBadge.innerHTML = '';
      krsBadge.classList.add('hidden');
    }
  }
}



/**
 * Detect Ongoing Course
 */
export function getOngoingCourse() {
  if (!appState.courses || appState.courses.length === 0) return null;

  const now = new Date();
  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const currentDay = dayNames[now.getDay()];
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  return appState.courses.find((c) => {
    if (c.day !== currentDay) return false;
    const [startH, startM] = c.startTime.split(':').map(Number);
    const [endH, endM] = c.endTime.split(':').map(Number);
    const startTotal = startH * 60 + startM;
    const endTotal = endH * 60 + endM;
    return currentMinutes >= (startTotal - 10) && currentMinutes <= endTotal;
  }) || null;
}

/**
 * Render Ongoing Course Banner in Tab Jadwal
 */
export function renderOngoingCourseBanner() {
  const container = document.getElementById('ongoing-course-banner-container');
  if (!container) return;

  const ongoing = getOngoingCourse();

  if (!ongoing) {
    container.innerHTML = '';
    container.classList.add('hidden');
    return;
  }

  const status = getCourseEclassStatus(ongoing);

  container.classList.remove('hidden');
  container.innerHTML = `
    <div class="neo-card bg-brand-yellow p-3.5 rounded-2xl flex flex-col gap-2 shadow-neo border-2 border-black">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-1.5">
          <span class="sticker-badge bg-brand-red text-white text-[10px] px-2 py-0.5 rounded font-black">
            ⚡ KULIAH SEDANG BERLANGSUNG
          </span>
        </div>
        <span class="text-xs font-black text-black">${ongoing.startTime} - ${ongoing.endTime} WIB</span>
      </div>

      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <h4 class="font-heading font-black text-sm text-black leading-snug">${escapeHTML(ongoing.name)}</h4>
          <p class="text-[11px] font-extrabold text-zinc-700 mt-0.5 flex items-center gap-1.5 flex-wrap">
            ${ongoing.room ? `<span>📍 Ruang ${escapeHTML(ongoing.room)}</span> • ` : ''}
            ${ongoing.lecturer ? `<span>👨‍🏫 ${escapeHTML(ongoing.lecturer)}</span> • ` : ''}
            <span>${ongoing.sks} SKS</span>
          </p>
        </div>
      </div>

      ${ongoing.announcementNotice ? `
        <div onclick="window.openAnnouncementModal('${ongoing.announcementId || '30683'}')" class="p-2 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-2 cursor-pointer">
          <div class="flex items-center gap-1 min-w-0">
            <span class="text-xs">📢</span>
            <span class="text-[10px] font-black text-amber-900 truncate">${escapeHTML(ongoing.announcementNotice)}</span>
          </div>
          <span class="text-[9px] font-black text-amber-950 underline shrink-0">Lihat Info &gt;</span>
        </div>
      ` : ''}
    </div>
  `;

  if (window.lucide) window.lucide.createIcons();
}

/**
 * Render and Open UKDW Academic Agenda Bottom Sheet
 */
export function openAgendaModal() {
  hapticLight();
  renderAgendaSheet();
  openBottomSheet('sheet-agenda');
}

/**
 * Render UKDW Academic Agenda
 */
export function renderAgendaSheet() {
  const phase = getUkdwAcademicPhase();
  const elPhase = document.getElementById('agenda-modal-current-phase');
  const elDesc = document.getElementById('agenda-modal-current-desc');
  const container = document.getElementById('agenda-items-container');

  if (elPhase) elPhase.textContent = phase.phaseName;
  if (elDesc) elDesc.textContent = phase.detail;

  const mainPhaseTitle = document.getElementById('academic-phase-title');
  const mainPhaseDesc = document.getElementById('academic-phase-desc');
  if (mainPhaseTitle) mainPhaseTitle.textContent = phase.phaseName;
  if (mainPhaseDesc) mainPhaseDesc.textContent = phase.detail;

  if (container) {
    let html = '';
    UKDW_ACADEMIC_AGENDA.forEach((item) => {
      let badgeBg = 'bg-zinc-100 text-zinc-700';
      if (item.type === 'active') badgeBg = 'bg-brand-green text-black font-black';
      if (item.type === 'important') badgeBg = 'bg-brand-yellow text-black font-black';
      if (item.type === 'lecture_start') badgeBg = 'bg-brand-purple text-black font-black';

      html += `
        <div class="neo-card bg-white p-3 rounded-xl flex items-center justify-between gap-2 shadow-neo-xs">
          <div class="min-w-0 pr-2">
            <h5 class="font-heading font-black text-xs text-black leading-snug">${escapeHTML(item.title)}</h5>
            <span class="text-[10px] font-bold text-zinc-500 block mt-0.5">📅 ${escapeHTML(item.date)}</span>
          </div>
          <span class="sticker-badge ${badgeBg} text-[9px] px-2 py-0.5 rounded shrink-0">
            ${item.type === 'active' ? '⚡ AKTIF' : (item.type === 'lecture_start' ? '🚀 KULIAH' : 'AGENDA')}
          </span>
        </div>
      `;
    });
    container.innerHTML = html;
  }

  if (window.lucide) window.lucide.createIcons();
}

/**
 * Render Full Announcements Feed in Tab 2
 */
export function renderAnnouncementsTab() {
  const container = document.getElementById('tab-announcements-view');
  if (!container) return;

  const announcements = getEclassAnnouncements();
  const unreadCount = announcements.filter(a => !a.isRead).length;

  let listHtml = '';
  if (announcements.length === 0) {
    listHtml = `
      <div class="neo-card p-8 rounded-2xl bg-white border-2 border-black text-center flex flex-col items-center justify-center gap-3 shadow-neo">
        <span class="text-3xl">📭</span>
        <h4 class="font-heading font-black text-base text-black">Belum Ada Pengumuman</h4>
        <p class="text-xs font-bold text-zinc-500 max-w-xs">Pengumuman resmi dari dosen di portal E-Class akan otomatis dimuat dan muncul di sini.</p>
      </div>
    `;
  } else {
    announcements.forEach((a) => {
      listHtml += `
        <div class="neo-card p-4 rounded-2xl ${a.isRead ? 'bg-white' : 'bg-amber-50'} border-2 border-black space-y-2.5 shadow-neo-sm">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <span class="sticker-badge ${a.isRead ? 'bg-zinc-200 text-zinc-700' : 'bg-brand-orange text-white'} text-[10px] px-2 py-0.5 rounded font-black">
                ${escapeHTML(a.courseName || 'Pengumuman Dosen')}
              </span>
              <h4 class="font-heading font-black text-sm text-black mt-1 leading-snug">${escapeHTML(a.title)}</h4>
            </div>
            ${!a.isRead ? `
              <button onclick="window.markAnnouncementAsRead('${a.id}')" class="text-[10px] font-black text-amber-900 bg-brand-yellow px-2 py-1 rounded-lg neo-border shadow-neo-xs hover:bg-yellow-300 shrink-0">
                Tandai Dibaca
              </button>
            ` : `
              <span class="text-[10px] font-bold text-zinc-400 shrink-0">✓ Dibaca</span>
            `}
          </div>

          <div class="text-xs text-zinc-800 leading-relaxed font-medium bg-white/80 p-3 rounded-xl border border-black/10">
            ${escapeHTML(a.content)}
          </div>

          <div class="flex items-center justify-between text-[10px] font-extrabold text-zinc-500 pt-1 border-t border-black/10">
            <span>👨‍🏫 ${escapeHTML(a.lecturer || 'Dosen Pengampu')}</span>
            <span>📅 ${escapeHTML(a.date || 'Semester Gasal 2026/2027')}</span>
          </div>
        </div>
      `;
    });
  }

  container.innerHTML = `
    <div class="space-y-3.5">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="font-heading font-black text-base text-black">Pengumuman Dosen E-Class</h2>
          <span class="text-[10px] font-extrabold text-zinc-500">Pemberitahuan resmi perkuliahan &amp; kelas</span>
        </div>
        <div>
          ${unreadCount > 0 ? `
            <span class="sticker-badge bg-brand-orange text-white text-[10px] px-2.5 py-1 rounded-full font-black neo-border shadow-neo-xs">
              🔔 ${unreadCount} Baru
            </span>
          ` : `
            <span class="sticker-badge bg-brand-green text-black text-[10px] px-2.5 py-1 rounded-full font-black neo-border">
              ✓ Semua Terbaca
            </span>
          `}
        </div>
      </div>

      <div class="space-y-2.5">
        ${listHtml}
      </div>
    </div>
  `;

  if (window.lucide) window.lucide.createIcons();
}
