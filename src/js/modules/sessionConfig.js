/**
 * @file sessionConfig.js
 * Master session configuration and cascade fallback management.
 */

import { STORAGE_KEYS, DEFAULT_SESSIONS } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { isValidTimeRange } from './clashDetector.js';
 
/**
 * Creates or updates a master session.
 * Automatically synchronizes startTime and endTime for all courses & simulations using this session.
 * @param {object} sessionData - { id, name, start, end }
 * @returns {{ success: boolean, message: string, syncCount?: number }}
 */
export function saveMasterSession({ id, name, start, end }) {
  if (!name || !start || !end) {
    return { success: false, message: 'Semua kolom sesi wajib diisi!' };
  }

  if (!isValidTimeRange(start, end)) {
    return { success: false, message: 'Jam selesai sesi harus lebih akhir dari jam mulai!' };
  }

  let syncCount = 0;

  if (id) {
    const index = appState.sessions.findIndex((s) => s.id === id);
    if (index === -1) {
      return { success: false, message: 'Sesi tidak ditemukan!' };
    }
    appState.sessions[index] = { id, name: name.trim(), start, end };

    // Auto-sync start and end times for all active KRS courses bound to this session
    let coursesUpdated = false;
    appState.courses = appState.courses.map((course) => {
      if (course.sessionId === id && !course.isCustomTime) {
        syncCount++;
        coursesUpdated = true;
        return {
          ...course,
          startTime: start,
          endTime: end
        };
      }
      return course;
    });
    if (coursesUpdated) {
      saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
    }

    // Auto-sync start and end times for all Simulation courses bound to this session
    let simulationsUpdated = false;
    appState.simulations = appState.simulations.map((sim) => {
      if (sim.sessionId === id && !sim.isCustomTime) {
        syncCount++;
        simulationsUpdated = true;
        return {
          ...sim,
          startTime: start,
          endTime: end
        };
      }
      return sim;
    });
    if (simulationsUpdated) {
      saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
    }
  } else {
    const newSession = {
      id: `sess-${Date.now()}`,
      name: name.trim(),
      start,
      end
    };
    appState.sessions.push(newSession);
  }

  saveToStorage(STORAGE_KEYS.SESSIONS, appState.sessions);
  const msg = id
    ? (syncCount > 0
        ? `Master sesi diperbarui! ${syncCount} jadwal mata kuliah otomatis disinkronkan ke jam baru.`
        : 'Master sesi berhasil diperbarui!')
    : 'Sesi baru berhasil ditambahkan!';

  return { success: true, message: msg, syncCount };
}

/**
 * Deletes a session and executes CASCADE FALLBACK on courses & simulations:
 * Any course referencing this sessionId is migrated to isCustomTime = true and sessionId = "".
 * @param {string} id - Session ID to delete
 * @returns {{ success: boolean, affectedCount: number }}
 */
export function deleteMasterSession(id) {
  if (!id) return { success: false, affectedCount: 0 };

  appState.sessions = appState.sessions.filter((s) => s.id !== id);
  saveToStorage(STORAGE_KEYS.SESSIONS, appState.sessions);

  let affectedCount = 0;
  appState.courses = appState.courses.map((course) => {
    if (course.sessionId === id) {
      affectedCount++;
      return {
        ...course,
        sessionId: '',
        isCustomTime: true
      };
    }
    return course;
  });

  if (affectedCount > 0) {
    saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
  }

  let simAffectedCount = 0;
  appState.simulations = appState.simulations.map((sim) => {
    if (sim.sessionId === id) {
      simAffectedCount++;
      return {
        ...sim,
        sessionId: '',
        isCustomTime: true
      };
    }
    return sim;
  });

  if (simAffectedCount > 0) {
    saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
  }

  return { success: true, affectedCount: affectedCount + simAffectedCount };
}

/**
 * Resets sessions to default presets.
 */
export function resetMasterSessions() {
  appState.sessions = [...DEFAULT_SESSIONS];
  saveToStorage(STORAGE_KEYS.SESSIONS, appState.sessions);
}

