/**
 * @file sessionConfig.js
 * Master session CRUD with cascade integrity for mobile.
 */

import { DEFAULT_SESSIONS, STORAGE_KEYS } from '../config/constants.js';
import { appState, saveToStorage } from '../state/store.js';
import { showToast } from '../ui/toast.js';
import { openConfirmDialog } from '../ui/bottomSheets.js';

/**
 * Delete a session and safely unlink references
 * @param {string} sessionId 
 * @param {Function} [onSuccess]
 */
export function deleteMasterSession(sessionId, onSuccess) {
  const idx = appState.sessions.findIndex((s) => s.id === sessionId);
  if (idx === -1) return;

  const deletedSession = appState.sessions[idx];

  openConfirmDialog({
    title: `Hapus Sesi "${deletedSession.name}"?`,
    message: `Slot jam ${deletedSession.start} - ${deletedSession.end} akan dihapus. Mata kuliah yang menggunakan sesi ini akan otomatis dialihkan ke mode Jam Kustom.`,
    confirmText: 'Ya, Hapus Sesi',
    confirmBg: 'bg-brand-red text-white',
    onConfirm: () => {
      appState.sessions.splice(idx, 1);
      saveToStorage(STORAGE_KEYS.SESSIONS, appState.sessions);

      // Cascade fallback: migrate any planned or simulation course that used this session to custom time
      let cascadedCount = 0;
      appState.courses.forEach((c) => {
        if (c.sessionId === sessionId) {
          c.sessionId = '';
          c.isCustomTime = true;
          cascadedCount++;
        }
      });
      if (cascadedCount > 0) {
        saveToStorage(STORAGE_KEYS.COURSES, appState.courses);
      }

      let simCascadedCount = 0;
      appState.simulations.forEach((s) => {
        if (s.sessionId === sessionId) {
          s.sessionId = '';
          s.isCustomTime = true;
          simCascadedCount++;
        }
      });
      if (simCascadedCount > 0) {
        saveToStorage(STORAGE_KEYS.SIMULATIONS, appState.simulations);
      }

      showToast(`Sesi "${deletedSession.name}" dihapus.`, 'success');
      if (typeof onSuccess === 'function') onSuccess();
    }
  });
}

/**
 * Reset master sessions to default campus presets
 * @param {Function} [onSuccess]
 */
export function resetToDefaultSessions(onSuccess) {
  openConfirmDialog({
    title: 'Reset Jam Sesi ke Standar Kampus?',
    message: 'Seluruh konfigurasi jam perkuliahan yang telah diubah atau ditambahkan akan dikembalikan ke standar awal (Sesi 1 s/d Sesi 6). Lanjutkan?',
    confirmText: 'Ya, Reset Standar',
    confirmBg: 'bg-brand-yellow text-black',
    onConfirm: () => {
      appState.sessions = [...DEFAULT_SESSIONS];
      saveToStorage(STORAGE_KEYS.SESSIONS, appState.sessions);
      showToast('Sesi berhasil dikembalikan ke standar awal.', 'success');
      if (typeof onSuccess === 'function') onSuccess();
    }
  });
}
