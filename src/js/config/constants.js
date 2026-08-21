/**
 * @file constants.js
 * Application constants, default presets, and configuration keys.
 */

export const APP_METADATA = {
  name: 'ScheduleFlow',
  version: '2.5',
  tagline: 'Neo-Brutalist Timetable & Multi-Semester KRS Planner'
};

export const STORAGE_KEYS = {
  SESSIONS: 'sched_master_sessions',
  COURSES: 'sched_planned_courses',
  HISTORY: 'sched_history_courses',
  SIMULATIONS: 'sched_simulation_courses',
  CURRENT_SEMESTER: 'sched_current_student_semester'
};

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
 
