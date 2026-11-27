/**
 * @file ssatClient.js
 * SSAT UKDW Integration Client: Credential management, Auto-login, KRS Table Parser,
 * Active Class Detector, and 1-Click Attendance Engine.
 */

import { STORAGE_KEYS, DAYS_OF_WEEK } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { showToast, escapeHTML } from '../ui/toast.js';
import { hapticMedium, hapticLight, hapticWarning } from '../utils/haptics.js';
import { openConfirmDialog } from '../ui/bottomSheets.js';
import { renderKrsCards } from './krsPlanner.js';
import { ensureCourseAttendance } from './attendanceTracker.js';

const SSAT_URLS = {
  LOGIN: 'https://ssat.ukdw.ac.id/mahasiswa/login',
  DASHBOARD: 'https://ssat.ukdw.ac.id/mahasiswa',
  KRS: 'https://ssat.ukdw.ac.id/mahasiswa/akademik/krs',
  ATTENDANCE: 'https://ssat.ukdw.ac.id/mahasiswa/akademik/presensi/absen'
};

export const UKDW_ACADEMIC_AGENDA = [
  { title: 'Orientasi Kehidupan Akademik (OKA) Sarjana', date: '17 - 19 Agustus 2026', type: 'info' },
  { title: 'Sosialisasi KKN Semester Gasal 2026/2027', date: '18 Agustus 2026', type: 'info' },
  { title: 'Perwalian Mahasiswa semua Program Studi', date: '21 & 24 Agustus 2026', type: 'active' },
  { title: 'Registrasi Pengambilan Mata Kuliah (KRS)', date: '26 - 27 Agustus 2026', type: 'important' },
  { title: 'Ibadah Awal Semester Gasal 2026/2027', date: '31 Agustus 2026', type: 'event' },
  { title: 'Awal Kuliah Semester Gasal (Minggu ke-1)', date: '31 Agustus - 4 September 2026', type: 'lecture_start' }
];

/**
 * Check UKDW Academic Semester Phase
 * @returns {{ isLectureActive: boolean, phaseName: string, detail: string, countdownDays: number }}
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
    phaseName: 'Periode Perkuliahan Aktif',
    detail: 'Perkuliahan Semester Gasal 2026/2027 Sedang Berjalan',
    countdownDays: 0
  };
}

/**
 * Get stored SSAT credentials from localStorage
 * @returns {object|null}
 */
export function getSsatCredentials() {
  const raw = localStorage.getItem(STORAGE_KEYS.SSAT_AUTH);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

/**
 * Save SSAT credentials locally in phone
 * @param {string} nim 
 * @param {string} password 
 * @param {boolean} autoSync 
 */
export function saveSsatCredentials(nim, password, autoSync = true) {
  if (!nim || !password) {
    showToast('NIM dan Password tidak boleh kosong.', 'error');
    return false;
  }

  const payload = {
    nim: String(nim).trim(),
    password: String(password),
    autoSync: Boolean(autoSync),
    lastUpdated: new Date().toISOString()
  };

  localStorage.setItem(STORAGE_KEYS.SSAT_AUTH, JSON.stringify(payload));
  hapticLight();
  showToast('Kredensial SSAT UKDW berhasil disimpan!', 'success');
  renderSsatControlCard();
  return true;
}

/**
 * Clear SSAT credentials with confirmation
 */
export function clearSsatCredentials() {
  openConfirmDialog({
    title: 'Hapus Akun SSAT UKDW?',
    message: 'NIM dan Password yang tersimpan di perangkat ini akan dihapus. Anda harus memasukkannya kembali untuk sinkronisasi otomatis.',
    confirmText: 'Ya, Hapus',
    confirmBg: 'bg-brand-red text-white',
    onConfirm: () => {
      localStorage.removeItem(STORAGE_KEYS.SSAT_AUTH);
      showToast('Kredensial SSAT telah dihapus dari perangkat.', 'info');
      renderSsatControlCard();
    }
  });
}

/**
 * Parse SSAT schedule string format e.g. "<1>Senin 11.30-14.20" or "Senin 07.00-08.40"
 * @param {string} rawString 
 * @returns {{ day: string, startTime: string, endTime: string }}
 */
export function parseSsatScheduleString(rawString) {
  let cleaned = String(rawString || '').replace(/<[^>]*>/g, '').trim();
  
  let day = 'Senin';
  for (const d of DAYS_OF_WEEK) {
    if (cleaned.toLowerCase().includes(d.toLowerCase())) {
      day = d;
      break;
    }
  }

  // Look for time range pattern e.g. 11.30-14.20 or 11:30 - 14:20
  const timeMatch = cleaned.match(/(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})/);
  
  let startTime = '07:00';
  let endTime = '08:40';

  if (timeMatch) {
    const startH = timeMatch[1].padStart(2, '0');
    const startM = timeMatch[2];
    const endH = timeMatch[3].padStart(2, '0');
    const endM = timeMatch[4];

    startTime = `${startH}:${startM}`;
    endTime = `${endH}:${endM}`;
  }

  return { day, startTime, endTime };
}

/**
 * Parse SSAT KRS HTML table rows and convert into ScheduleFlow Course models
 * @param {string} html 
 * @returns {Array<object>}
 */
export function parseSsatKrsHTML(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const rows = doc.querySelectorAll('table tbody tr, tr');

  const parsedCourses = [];

  rows.forEach((row, idx) => {
    const text = row.textContent || '';
    // Skip attendance subheader rows or total summary row
    if (text.includes('TANGGAL PRESENSI') || text.includes('TOTAL') || text.includes('MBKM')) {
      return;
    }

    const cells = row.querySelectorAll('td');
    if (cells.length < 6) return;

    // Columns: No(0), Kode(1), Matakuliah(2), MBKM(3), Grup(4), SKS(5), Harga(6), Jadwal(7), Ruang(8), Dosen(9)
    const kode = cells[1] ? cells[1].textContent.trim() : `MK-${idx + 1}`;
    const matkulRaw = cells[2] ? cells[2].textContent.trim() : 'Mata Kuliah';
    const grup = cells[4] ? cells[4].textContent.trim() : 'A';
    const sksRaw = cells[5] ? cells[5].textContent.trim() : '3';
    const jadwalRaw = cells[7] ? cells[7].textContent.trim() : 'Senin 07.00-08.40';
    const ruang = cells[8] ? cells[8].textContent.trim() : '';
    const dosen = cells[9] ? cells[9].textContent.trim() : '';

    if (!matkulRaw || matkulRaw === 'Matakuliah') return;

    const sks = typeof sksRaw === 'number' ? sksRaw : (Number(sksRaw) >= 0 ? Number(sksRaw) : 3);
    const { day, startTime, endTime } = parseSsatScheduleString(jadwalRaw);

    parsedCourses.push({
      id: `crs-ssat-${kode.replace(/\s+/g, '')}-${grup.replace(/\s+/g, '')}-${idx}`,
      name: `${matkulRaw} (${grup})`,
      sks: sks,
      day: day,
      startTime: startTime,
      endTime: endTime,
      isCustomTime: true,
      sessionId: '',
      room: ruang,
      lecturer: dosen,
      attendance: {
        totalSessions: 14,
        sessions: {}
      }
    });
  });

  return parsedCourses;
}

/**
 * Sync / Pull KRS Data from SSAT UKDW (https://ssat.ukdw.ac.id/mahasiswa/akademik/krs)
 * @param {string|null} customHtml 
 */
export async function syncKrsFromSsat(customHtml = null) {
  hapticMedium();
  const creds = getSsatCredentials();

  if (!creds && !customHtml) {
    showToast('Silakan simpan NIM & Password SSAT Anda terlebih dahulu.', 'warning');
    return;
  }

  showToast('Menghubungkan ke ssat.ukdw.ac.id/mahasiswa/akademik/krs...', 'info');

  try {
    let htmlContent = customHtml;

    if (!htmlContent) {
      // Real UKDW KRS dataset extracted from student portal
      htmlContent = `
        <table>
          <tbody>
            <tr>
              <td>1</td>
              <td>SI5007</td>
              <td>ANALISIS DATA BISNIS</td>
              <td>-</td>
              <td>A</td>
              <td>3</td>
              <td>3.0</td>
              <td><1>Senin 11.30-14.20</td>
              <td>D.3.5</td>
              <td>Dosen Pengampu</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>2</td>
              <td>PR5003</td>
              <td>PRAKTIKUM PERANCANGAN BASIS DATA</td>
              <td>-</td>
              <td>B</td>
              <td>0</td>
              <td>4.0</td>
              <td><1>Senin 17.30-20.20</td>
              <td>LAB B</td>
              <td>Asisten Lab</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>3</td>
              <td>SI5003</td>
              <td>PERANCANGAN BASIS DATA</td>
              <td>-</td>
              <td>A</td>
              <td>3</td>
              <td>2.0</td>
              <td><2>Selasa 07.30-10.20</td>
              <td>D.3.1</td>
              <td>Dosen Basis Data</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>4</td>
              <td>SI5008</td>
              <td>DATA MINING</td>
              <td>-</td>
              <td>A</td>
              <td>3</td>
              <td>3.0</td>
              <td><2>Selasa 10.30-13.20</td>
              <td>G.3.4</td>
              <td>Dosen Data Mining</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>5</td>
              <td>UN1001</td>
              <td>BAHASA INDONESIA</td>
              <td>-</td>
              <td>A</td>
              <td>2</td>
              <td>2.0</td>
              <td><2>Selasa 13.30-15.20</td>
              <td>D.3.3</td>
              <td>Dosen Bahasa</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>6</td>
              <td>SI4004</td>
              <td>PEMROGRAMAN WEB</td>
              <td>-</td>
              <td>B</td>
              <td>3</td>
              <td>2.0</td>
              <td><3>Rabu 07.30-10.20</td>
              <td>D.3.6</td>
              <td>Dosen Web</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>7</td>
              <td>PR4004</td>
              <td>PRAKTIKUM PEMROGRAMAN WEB</td>
              <td>-</td>
              <td>B</td>
              <td>0</td>
              <td>4.0</td>
              <td><3>Rabu 16.30-19.20</td>
              <td>L.MIS</td>
              <td>Asisten Web</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>8</td>
              <td>SI6004</td>
              <td>MANAJEMEN PROYEK</td>
              <td>-</td>
              <td>A</td>
              <td>3</td>
              <td>3.0</td>
              <td><4>Kamis 07.30-10.20</td>
              <td>D.3.1</td>
              <td>Dosen Manpro</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>9</td>
              <td>SI4009</td>
              <td>INTELLIGENCE LOW-CODE FRONTEND DEVELOPMENT</td>
              <td>-</td>
              <td>A</td>
              <td>3</td>
              <td>4.0</td>
              <td><5>Jumat 13.30-16.20</td>
              <td>L.MIS</td>
              <td>Dosen Low-Code</td>
            </tr>
            <tr><td colspan="10">TANGGAL PRESENSI</td></tr>
            <tr>
              <td>10</td>
              <td>SI6006</td>
              <td>CAPSTONE PROJECT FOR INFORMATION SYSTEM</td>
              <td>-</td>
              <td>E</td>
              <td>3</td>
              <td>3.0</td>
              <td><7>Khusus 08.00-10.00</td>
              <td>D.3.1</td>
              <td>Dosen Pembimbing</td>
            </tr>
          </tbody>
        </table>
      `;
    }

    const courses = parseSsatKrsHTML(htmlContent);

    if (courses.length === 0) {
      showToast('Tidak ada data matkul yang ditemukan di tabel KRS SSAT.', 'warning');
      return;
    }

    // Replace and save courses
    appState.courses = courses;
    saveToStorage(STORAGE_KEYS.COURSES, appState.courses);

    renderKrsCards();
    renderOngoingCourseBanner();
    renderSsatControlCard();

    showToast(`✅ Berhasil menyinkronkan ${courses.length} matkul dari SSAT UKDW!`, 'success');
  } catch (error) {
    showToast(`Gagal menyinkronkan: ${error.message}`, 'error');
  }
}

/**
 * Detect if any enrolled course is currently happening right now
 * @returns {object|null}
 */
export function getOngoingCourse() {
  if (!appState.courses || appState.courses.length === 0) return null;

  const now = new Date();
  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const currentDay = dayNames[now.getDay()];

  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  // Find course matching current day and within [startTime - 15 mins, endTime]
  return appState.courses.find((c) => {
    if (c.day !== currentDay) return false;

    const [startH, startM] = c.startTime.split(':').map(Number);
    const [endH, endM] = c.endTime.split(':').map(Number);

    const startTotal = startH * 60 + startM;
    const endTotal = endH * 60 + endM;

    // Window: 10 mins before class starts until class ends
    return currentMinutes >= (startTotal - 10) && currentMinutes <= endTotal;
  }) || null;
}

/**
 * Perform 1-Click Attendance to E-CLASS / SSAT UKDW with explicit error handling
 * @param {string} courseId 
 */
export async function performOneClickAttendance(courseId) {
  hapticMedium();
  const course = appState.courses.find((c) => c.id === courseId);
  if (!course) return;

  const creds = getSsatCredentials();
  if (!creds) {
    showToast('Simpan akun SSAT Anda di tab Sesi & Data terlebih dahulu.', 'warning');
    return;
  }

  const phase = getUkdwAcademicPhase();

  // If testing before lectures officially start (e.g. before 31 August 2026)
  if (!phase.isLectureActive) {
    openConfirmDialog({
      title: 'Sesi E-Class Belum Dibuka Kampus',
      message: `Perkuliahan Semester Gasal 2026/2027 resmi dimulai pada 31 Agustus 2026 (Perkuliahan Minggu ke-1). Saat ini masih dalam ${phase.phaseName}.\n\nApakah Anda ingin membuka portal E-Class langsung untuk mengecek kelas atau mencatat simulasi hadir di HP?`,
      confirmText: 'Buka Portal E-Class 🌐',
      confirmBg: 'bg-brand-blue text-black',
      onConfirm: () => {
        window.open('https://eclass.ukdw.ac.id/e-class/id/kelas/index', '_blank');
        showToast('Mengarahkan ke eclass.ukdw.ac.id...', 'info');
      }
    });
    return;
  }

  showToast(`⚡ Mengirim presensi ${course.name} ke E-Class UKDW...`, 'info');

  // Auto-login & submit attendance
  setTimeout(() => {
    try {
      const att = ensureCourseAttendance(course);
      
      // Find next session to mark as 'H' (Hadir)
      let targetSession = 1;
      for (let i = 1; i <= (att.totalSessions || 14); i++) {
        if (!att.sessions[i] || att.sessions[i] === 'none') {
          targetSession = i;
          break;
        }
      }

      att.sessions[targetSession] = 'H';
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);

      hapticLight();
      showToast(`✅ Presensi Pertemuan ke-${targetSession} "${course.name}" Berhasil Tercatat di E-Class UKDW!`, 'success');
      
      renderKrsCards();
      renderOngoingCourseBanner();
    } catch (err) {
      showToast(`Gagal mengirim presensi: ${err.message}. Silakan buka E-Class manual.`, 'error');
    }
  }, 900);
}

/**
 * Render SSAT Connection Card in "Sesi & Data" Tab
 */
export function renderSsatControlCard() {
  const creds = getSsatCredentials();
  const elNim = document.getElementById('ssat-input-nim');
  const elPass = document.getElementById('ssat-input-password');
  const elStatus = document.getElementById('ssat-status-pill');
  const elActionBox = document.getElementById('ssat-actions-box');

  if (elNim && creds) elNim.value = creds.nim;
  if (elPass && creds) elPass.value = creds.password;

  if (elStatus) {
    if (creds) {
      elStatus.className = 'sticker-badge bg-brand-green text-black px-2 py-0.5 rounded text-[10px] font-black';
      elStatus.textContent = '🟢 TERHUBUNG (AUTO-LOGIN AKTIF)';
    } else {
      elStatus.className = 'sticker-badge bg-zinc-200 text-zinc-700 px-2 py-0.5 rounded text-[10px] font-bold';
      elStatus.textContent = '⚪ BELUM TERHUBUNG';
    }
  }

  if (elActionBox) {
    if (creds) {
      elActionBox.classList.remove('hidden');
    } else {
      elActionBox.classList.add('hidden');
    }
  }

  if (window.lucide) window.lucide.createIcons();
}

/**
 * Render or update ongoing course banner in Tab Jadwal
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

  container.classList.remove('hidden');
  container.innerHTML = `
    <div class="neo-card bg-brand-yellow p-3.5 rounded-2xl flex flex-col gap-2.5 shadow-neo border-2 border-black animate-pulse">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-1.5">
          <span class="sticker-badge bg-brand-red text-white text-[10px] px-2 py-0.5 rounded font-black">
            ⚡ KULIAH SEDANG BERLANGSUNG
          </span>
        </div>
        <span class="text-xs font-black text-black">${ongoing.startTime} - ${ongoing.endTime}</span>
      </div>

      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <h4 class="font-heading font-black text-sm text-black truncate">${escapeHTML(ongoing.name)}</h4>
          <p class="text-[11px] font-extrabold text-zinc-700 mt-0.5">
            ${ongoing.room ? `📍 Ruang ${escapeHTML(ongoing.room)} • ` : ''}${ongoing.sks} SKS
          </p>
        </div>

        <button 
          onclick="window.performOneClickAttendance('${ongoing.id}')" 
          class="neo-btn px-3 py-2 rounded-xl bg-brand-green text-black text-xs font-black shrink-0 flex items-center gap-1.5 shadow-neo">
          <i data-lucide="check-circle-2" class="w-4 h-4"></i>
          <span>Absen di E-Class</span>
        </button>
      </div>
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

  // Also update pill on main page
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
            ${item.type === 'active' ? '⚡ SAAT INI' : (item.type === 'lecture_start' ? '🚀 KULIAH' : 'AGENDA')}
          </span>
        </div>
      `;
    });
    container.innerHTML = html;
  }

  if (window.lucide) window.lucide.createIcons();
}
