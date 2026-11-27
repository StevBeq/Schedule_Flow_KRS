/**
 * @file store.js
 * In-memory state store with safe localStorage persistence and subscriber notifications.
 */

import { STORAGE_KEYS, DEFAULT_SESSIONS } from '../config/constants.js';

export const appState = {
  sessions: [],
  courses: [],
  history: [],
  simulations: [],
  activeDayFilter: 'ALL',
  viewMode: 'matrix', // 'matrix' | 'list'
  currentStudentSemester: 5,
  activeSimulationSemester: 5,
  isPastSemestersExpanded: false,
  simulationViewMode: 'matrix',
  transcriptPage: 1,
  transcriptPageSize: 5,
  transcriptSortColumn: 'none', // 'none' | 'name' | 'grade' | 'sks' | 'point'
  transcriptSortOrder: 'asc' // 'asc' | 'desc'
};

const subscribers = new Set();

export function subscribe(callback) {
  subscribers.add(callback);
  return () => subscribers.delete(callback);
}

export function notifyStateChange() {
  subscribers.forEach((fn) => {
    try {
      fn(appState);
    } catch (err) {
      console.error('Error in state change subscriber:', err);
    }
  });
}

/**
 * Save data securely to localStorage with error handling
 */
export function saveToStorage(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    console.error(`Failed to save to localStorage (${key}):`, err);
  }
}

/**
 * Load initial data from localStorage with safe fallbacks
 */
export function loadStorageData() {
  // 1. Sessions
  try {
    const rawSessions = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    if (rawSessions) {
      const parsed = JSON.parse(rawSessions);
      appState.sessions = Array.isArray(parsed) ? parsed : [...DEFAULT_SESSIONS];
    } else {
      appState.sessions = [...DEFAULT_SESSIONS];
      saveToStorage(STORAGE_KEYS.SESSIONS, appState.sessions);
    }
  } catch (err) {
    console.warn('Corrupted sessions data in localStorage, resetting to default:', err);
    appState.sessions = [...DEFAULT_SESSIONS];
  }

  // 2. Planned Courses (KRS Aktif)
  try {
    const rawCourses = localStorage.getItem(STORAGE_KEYS.COURSES);
    if (rawCourses) {
      const parsed = JSON.parse(rawCourses);
      appState.courses = Array.isArray(parsed) ? parsed : [];
    } else {
      appState.courses = [
        {
          id: 'crs-1',
          name: 'Pemrograman Web Lanjut',
          sks: 3,
          day: 'Senin',
          sessionId: 'sess-1',
          startTime: '07:00',
          endTime: '08:40',
          lecturer: 'Dr. Indah Permata, M.Kom',
          room: 'Lab Komputer 3',
          isCustomTime: false
        },
        {
          id: 'crs-2',
          name: 'Kecerdasan Buatan',
          sks: 3,
          day: 'Senin',
          sessionId: 'sess-2',
          startTime: '08:45',
          endTime: '10:25',
          lecturer: 'Ir. Rudi Hermawan, Ph.D',
          room: 'Ruang 402',
          isCustomTime: false
        },
        {
          id: 'crs-3',
          name: 'Basis Data Terdistribusi (Urgent Pilihan)',
          sks: 3,
          day: 'Senin',
          sessionId: '',
          startTime: '08:00',
          endTime: '09:40',
          lecturer: 'Agus Setiawan, M.T',
          room: 'Gedung B - R.301',
          isCustomTime: true
        }
      ];
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
    }
  } catch (err) {
    console.warn('Corrupted courses data in localStorage, resetting:', err);
    appState.courses = [];
  }

  // 3. History Courses (Transcript)
  try {
    const rawHistory = localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (rawHistory) {
      const parsed = JSON.parse(rawHistory);
      appState.history = Array.isArray(parsed) ? parsed : [];
    } else {
      appState.history = [
        { id: 'his-1', name: 'Algoritma & Struktur Data', sks: 4, grade: 'A', point: 4.0 },
        { id: 'his-2', name: 'Matematika Diskrit', sks: 3, grade: 'B+', point: 3.3 },
        { id: 'his-3', name: 'Desain Pengalaman Pengguna (UI/UX)', sks: 3, grade: 'A-', point: 3.7 }
      ];
      saveToStorage(STORAGE_KEYS.HISTORY, appState.history);
    }
  } catch (err) {
    console.warn('Corrupted transcript history in localStorage, resetting:', err);
    appState.history = [];
  }

  // 4. Multi-Semester Simulations
  try {
    const rawSim = localStorage.getItem(STORAGE_KEYS.SIMULATIONS);
    if (rawSim) {
      const parsed = JSON.parse(rawSim);
      appState.simulations = Array.isArray(parsed)
        ? parsed.map((s) => ({
            ...s,
            classCode: s.classCode || 'Kelas A',
            room: s.room || '',
            isActive: s.isActive !== false
          }))
        : [];
    } else {
      // Preload realistic multi-semester examples with parallel class options in Semester 5
      appState.simulations = [
        {
          id: 'sim-5-1a',
          semester: 5,
          name: 'Rekayasa Perangkat Lunak Lanjut',
          classCode: 'Kelas A',
          isActive: true,
          sks: 3,
          day: 'Senin',
          sessionId: 'sess-1',
          startTime: '07:00',
          endTime: '08:40',
          lecturer: 'Dr. Hendra Gunawan, S.T., M.Kom',
          room: 'Ruang 401',
          isCustomTime: false
        },
        {
          id: 'sim-5-1b',
          semester: 5,
          name: 'Rekayasa Perangkat Lunak Lanjut',
          classCode: 'Kelas B',
          isActive: false,
          sks: 3,
          day: 'Rabu',
          sessionId: 'sess-4',
          startTime: '13:00',
          endTime: '14:40',
          lecturer: 'Dr. Hendra Gunawan, S.T., M.Kom',
          room: 'Lab RPL 2',
          isCustomTime: false
        },
        {
          id: 'sim-5-2',
          semester: 5,
          name: 'Machine Learning & Big Data',
          classCode: 'Kelas A',
          isActive: true,
          sks: 4,
          day: 'Selasa',
          sessionId: 'sess-2',
          startTime: '08:45',
          endTime: '10:25',
          lecturer: 'Prof. Diana Kusuma, Ph.D',
          room: 'Lab AI & Data',
          isCustomTime: false
        },
        {
          id: 'sim-5-3',
          semester: 5,
          name: 'Cloud Computing & DevOps',
          classCode: 'Kelas A',
          isActive: true,
          sks: 3,
          day: 'Kamis',
          sessionId: 'sess-3',
          startTime: '10:30',
          endTime: '12:10',
          lecturer: 'Fajar Nugraha, M.T',
          room: 'Gedung C - R.205',
          isCustomTime: false
        },
        {
          id: 'sim-6-1',
          semester: 6,
          name: 'Keamanan Siber & Kriptografi',
          classCode: 'Kelas A',
          isActive: true,
          sks: 3,
          day: 'Senin',
          sessionId: 'sess-2',
          startTime: '08:45',
          endTime: '10:25',
          lecturer: 'Dr. Ahmad Fauzi, M.Cs',
          room: 'Lab Cyber Security',
          isCustomTime: false
        },
        {
          id: 'sim-6-2',
          semester: 6,
          name: 'Pengembangan Aplikasi Mobile Lanjut',
          classCode: 'Kelas A',
          isActive: true,
          sks: 3,
          day: 'Kamis',
          sessionId: 'sess-4',
          startTime: '13:00',
          endTime: '14:40',
          lecturer: 'Rian Pratama, M.Kom',
          room: 'Lab Mobile Dev',
          isCustomTime: false
        }
      ];
      saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
    }
  } catch (err) {
    console.warn('Corrupted simulations in localStorage, resetting:', err);
    appState.simulations = [];
  }

  // 5. Current Student Semester
  try {
    const rawCurrentSem = localStorage.getItem(STORAGE_KEYS.CURRENT_SEMESTER);
    if (rawCurrentSem) {
      appState.currentStudentSemester = Math.max(1, Math.min(8, parseInt(rawCurrentSem, 10) || 5));
    } else {
      appState.currentStudentSemester = 5;
      saveToStorage(STORAGE_KEYS.CURRENT_SEMESTER, 5);
    }
  } catch (err) {
    appState.currentStudentSemester = 5;
  }
} 


