/**
 * @file constants.js
 * Mobile App constants, default presets, and configuration keys.
 */

export const APP_METADATA = {
  name: 'ScheduleFlow',
  version: '2.5',
  tagline: 'Neo-Brutalist Timetable & Multi-Semester KRS Mobile Planner'
};

export const STORAGE_KEYS = {
  SESSIONS: 'sched_master_sessions',
  COURSES: 'sched_planned_courses',
  HISTORY: 'sched_history_courses',
  SIMULATIONS: 'sched_simulation_courses',
  CURRENT_SEMESTER: 'sched_current_student_semester',
  SSAT_AUTH: 'sched_ssat_auth',
  ECLASS_AUTH: 'sched_eclass_auth',
  READ_ANNOUNCEMENTS: 'sched_read_announcements'
};

export const DEFAULT_ECLASS_ANNOUNCEMENTS = [
  {
    id: '30683',
    courseCode: 'PR5003',
    courseName: 'Praktikum Perancangan Basis Data',
    title: 'Jadwal Praktikum Perancangan Basis Data',
    date: '31 Agustus 2026',
    author: 'Aloysius Airlangga Bajuadji, S.Kom., M.Eng.',
    content: `Salam Harmoni,

Praktikum Perancangan Basis Data akan dimulai pada:
1) Senin, 7 September 2026 - Grup B
2) Rabu, 9 September 2026 - Grup A
pada sesi 4.

Terima Kasih.`
  }
];

export const DAYS_OF_WEEK = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat'
];

export const AVAILABLE_SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

export const DEFAULT_SESSIONS = [
  { id: 'sess-1', name: 'Sesi 1', start: '07:00', end: '08:40' },
  { id: 'sess-2', name: 'Sesi 2', start: '08:45', end: '10:25' },
  { id: 'sess-3', name: 'Sesi 3', start: '10:30', end: '12:10' },
  { id: 'sess-4', name: 'Sesi 4', start: '13:00', end: '14:40' },
  { id: 'sess-5', name: 'Sesi 5', start: '14:45', end: '16:25' },
  { id: 'sess-6', name: 'Sesi 6 (Malam)', start: '18:30', end: '20:10' }
];

export const GRADE_POINTS = {
  'A': 4.0,
  'A-': 3.7,
  'B+': 3.3,
  'B': 3.0,
  'B-': 2.7
};
