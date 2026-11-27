/**
 * @file dataBackup.js
 * JSON data export and safe schema validation for state restoration.
 * 100% two-way compatible with ScheduleFlow web edition.
 */

import { APP_METADATA, STORAGE_KEYS, DEFAULT_SESSIONS } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { hapticMedium, hapticWarning } from '../utils/haptics.js';

/**
 * Generates an export snapshot object.
 * @returns {object}
 */
export function createExportSnapshot() {
  return {
    app: APP_METADATA.name,
    version: APP_METADATA.version,
    timestamp: new Date().toISOString(),
    data: {
      sessions: appState.sessions,
      courses: appState.courses,
      history: appState.history,
      simulations: appState.simulations
    }
  };
}

/**
 * Triggers download of current state as a JSON file.
 */
export function downloadBackupJSON() {
  hapticMedium();
  const snapshot = createExportSnapshot();
  const jsonString = JSON.stringify(snapshot, null, 2);
  const dataUri = 'data:text/json;charset=utf-8,' + encodeURIComponent(jsonString);

  const dateSlug = new Date().toISOString().slice(0, 10);
  const downloadLink = document.createElement('a');
  downloadLink.setAttribute('href', dataUri);
  downloadLink.setAttribute('download', `ScheduleFlow_Backup_${dateSlug}.json`);
  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();
}

/**
 * Validates and restores state from an uploaded JSON file text.
 * @param {string} jsonText - Raw string from FileReader
 * @returns {{ success: boolean, message: string }}
 */
export function parseAndRestoreJSON(jsonText) {
  try {
    if (!jsonText || typeof jsonText !== 'string') {
      throw new Error('File cadangan kosong atau tidak dapat dibaca.');
    }

    const parsed = JSON.parse(jsonText);

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Format root JSON tidak valid.');
    }

    const payload = parsed.data || parsed; // Support nested { data: {...} } or flat object

    if (!payload || typeof payload !== 'object') {
      throw new Error('Data payload tidak ditemukan dalam file backup.');
    }

    // Validate courses
    if (!Array.isArray(payload.courses)) {
      throw new Error('Struktur data `courses` harus berupa Array.');
    }

    // Safe extraction with fallbacks
    const newSessions = Array.isArray(payload.sessions) ? payload.sessions : [...DEFAULT_SESSIONS];
    const newCourses = payload.courses.map((c, idx) => ({
      id: c.id || `crs-imported-${Date.now()}-${idx}`,
      name: String(c.name || 'Mata Kuliah').trim(),
      sks: typeof c.sks === 'number' ? c.sks : (Number(c.sks) >= 0 ? Number(c.sks) : 0),
      day: c.day || 'Senin',
      lecturer: String(c.lecturer || ''),
      room: String(c.room || ''),
      isCustomTime: Boolean(c.isCustomTime),
      sessionId: String(c.sessionId || ''),
      startTime: String(c.startTime || '07:00'),
      endTime: String(c.endTime || '08:40'),
      attendance: c.attendance && typeof c.attendance === 'object' ? c.attendance : { totalSessions: 14, sessions: {} }
    }));

    const newHistory = Array.isArray(payload.history)
      ? payload.history.map((h, idx) => ({
          id: h.id || `his-imported-${Date.now()}-${idx}`,
          name: String(h.name || 'Mata Kuliah Terdahulu').trim(),
          sks: typeof h.sks === 'number' ? h.sks : (Number(h.sks) >= 0 ? Number(h.sks) : 0),
          grade: String(h.grade || 'A'),
          point: typeof h.point === 'number' ? h.point : 4.0
        }))
      : [];

    const newSimulations = Array.isArray(payload.simulations)
      ? payload.simulations.map((s, idx) => ({
          id: s.id || `sim-imported-${Date.now()}-${idx}`,
          semester: Number(s.semester) || 1,
          name: String(s.name || 'Mata Kuliah Simulasi').trim(),
          classCode: String(s.classCode || 'Kelas A').trim(),
          isActive: s.isActive !== false,
          sks: typeof s.sks === 'number' ? s.sks : (Number(s.sks) >= 0 ? Number(s.sks) : 0),
          day: s.day || 'Senin',
          lecturer: String(s.lecturer || ''),
          room: String(s.room || ''),
          isCustomTime: Boolean(s.isCustomTime),
          sessionId: String(s.sessionId || ''),
          startTime: String(s.startTime || '07:00'),
          endTime: String(s.endTime || '08:40')
        }))
      : [];

    // Apply to in-memory state
    appState.sessions = newSessions;
    appState.courses = newCourses;
    appState.history = newHistory;
    appState.simulations = newSimulations;

    // Persist to local storage
    saveToStorage(STORAGE_KEYS.SESSIONS, appState.sessions);
    saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
    saveToStorage(STORAGE_KEYS.HISTORY, appState.history);
    saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);

    hapticMedium();

    return {
      success: true,
      message: `Pemulihan berhasil! (${newCourses.length} jadwal, ${newHistory.length} transkrip, ${newSimulations.length} simulasi)`
    };
  } catch (err) {
    hapticWarning();
    return {
      success: false,
      message: `Gagal memulihkan cadangan: ${err.message}`
    };
  }
}
