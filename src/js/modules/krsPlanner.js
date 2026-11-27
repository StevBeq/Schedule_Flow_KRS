/**
 * @file krsPlanner.js
 * Timetable matrix grid and course card list rendering with conflict detection.
 */

import { DAYS_OF_WEEK } from '../config/constants.js';
import { appState } from '../state/store.js';
import { calculateClashes, timeToMinutes } from './clashDetector.js';
import { calculateAcademicStats } from './transcript.js';
import { escapeHTML } from '../ui/toast.js';
import { animateConflictShake, animateCardGrid } from '../ui/animations.js';

/**
 * Updates top metric counters and conflict banner.
 */
export function updateTopMetrics() {
  const clashSet = calculateClashes(appState.courses);

  const totalSks = appState.courses.reduce((acc, c) => acc + (Number(c.sks) || 0), 0);
  const conflictSks = appState.courses
    .filter((c) => clashSet.has(c.id))
    .reduce((acc, c) => acc + (Number(c.sks) || 0), 0);
  const validSks = Math.max(0, totalSks - conflictSks);

  const statTotal = document.getElementById('stat-total-sks');
  const statValid = document.getElementById('stat-valid-sks');
  const statConflict = document.getElementById('stat-conflict-sks');
  const statConflictText = document.getElementById('stat-conflict-text');
  const clashBox = document.getElementById('clash-alert-box');
  const conflictCard = document.getElementById('metric-conflict-card');

  if (statTotal) statTotal.innerText = totalSks;
  if (statValid) statValid.innerText = validSks;
  if (statConflict) statConflict.innerText = conflictSks;

  if (clashSet.size > 0) {
    if (clashBox) clashBox.classList.remove('hidden');
    if (statConflictText) statConflictText.innerText = `${clashSet.size} mata kuliah bertabrakan!`;
    if (conflictCard) animateConflictShake(conflictCard);
  } else {
    if (clashBox) clashBox.classList.add('hidden');
    if (statConflictText) statConflictText.innerText = 'Semua jadwal sinkron & aman';
  }

  // Academic GPA stats
  const academic = calculateAcademicStats(appState.history);
  const statGpa = document.getElementById('stat-gpa');
  const transGpaVal = document.getElementById('transcript-gpa-val');
  const statGpaSks = document.getElementById('stat-gpa-sks');
  const transTotalSks = document.getElementById('transcript-total-sks');
  const transTotalPoints = document.getElementById('transcript-total-points');
  const transCourseCount = document.getElementById('transcript-course-count');
  const honorBadge = document.getElementById('transcript-honor-badge');

  if (statGpa) statGpa.innerText = academic.gpa;
  if (transGpaVal) transGpaVal.innerText = academic.gpa;
  if (statGpaSks) statGpaSks.innerText = `${academic.totalSks} SKS riwayat lulus`;
  if (transTotalSks) transTotalSks.innerText = academic.totalSks;
  if (transTotalPoints) transTotalPoints.innerText = academic.totalPoints;
  if (transCourseCount) transCourseCount.innerText = String(appState.history.length);
  if (honorBadge) {
    honorBadge.innerText = academic.honorTitle;
    honorBadge.className = academic.honorBadgeClass;
  }
}

/**
 * Renders weekly timetable matrix grid with clean, non-distorted headers and spacious cells.
 */
export function renderMatrixTimetable() {
  const container = document.getElementById('timetable-matrix-body');
  if (!container) return;

  container.innerHTML = '';
  const clashSet = calculateClashes(appState.courses);

  if (appState.sessions.length === 0) {
    container.innerHTML = `
      <div class="p-8 text-center text-sm font-bold text-zinc-500 bg-zinc-50 rounded-2xl neo-border">
        Belum ada master sesi perkuliahan. Tambahkan sesi baru di tab 'Atur Sesi'.
      </div>
    `;
    return;
  }

  appState.sessions.forEach((sess) => {
    const row = document.createElement('div');
    row.className = 'grid grid-cols-7 gap-3 py-2.5 items-stretch';

    let rowHtml = `
      <div class="p-3 bg-brand-bg rounded-xl neo-border flex flex-col justify-center items-center text-center shadow-neo-sm">
        <span class="font-heading font-black text-sm tracking-tight">${escapeHTML(sess.name)}</span>
        <span class="text-xs font-bold text-zinc-700 mt-1 bg-white px-2 py-0.5 rounded-md neo-border">${escapeHTML(sess.start)} - ${escapeHTML(sess.end)}</span>
      </div>
    `;

    const sessStartMin = timeToMinutes(sess.start);
    const sessEndMin = timeToMinutes(sess.end);

    DAYS_OF_WEEK.forEach((day) => {
      const matchingCourses = appState.courses.filter((c) => {
        if (c.day !== day) return false;
        const cStart = timeToMinutes(c.startTime);
        const cEnd = timeToMinutes(c.endTime);
        return cStart < sessEndMin && cEnd > sessStartMin;
      });

      if (matchingCourses.length === 0) {
        rowHtml += `
          <div class="p-3 rounded-xl border-2 border-dashed border-zinc-200 min-h-[85px] flex items-center justify-center hover:bg-zinc-50 transition-colors">
            <span class="text-xs text-zinc-400 font-semibold">Kosong</span>
          </div>
        `;
      } else {
        rowHtml += `<div class="flex flex-col gap-2 min-h-[85px]">`;
        matchingCourses.forEach((c) => {
          const isClash = clashSet.has(c.id);
          const cardBg = isClash ? 'bg-brand-red text-black' : 'bg-white text-black';
          const borderCls = isClash ? 'border-2 border-black ring-2 ring-red-500' : 'neo-border';
 
          rowHtml += `
            <div class="${cardBg} ${borderCls} p-3 rounded-xl text-left shadow-neo-sm relative group flex flex-col justify-between">
              ${isClash ? `<span class="sticker-badge bg-black text-brand-yellow text-[10px] px-1.5 py-0.5 rounded absolute -top-2.5 -right-1 rotate-2 animate-pulse">⚠️ BENTROK</span>` : ''}
              <div>
                <div class="font-extrabold text-xs leading-snug line-clamp-2">${escapeHTML(c.name)}</div>
                <div class="text-[11px] font-bold text-zinc-700 mt-1">${c.sks} SKS • ${escapeHTML(c.startTime)}-${escapeHTML(c.endTime)}</div>
                <div class="text-[10px] text-zinc-600 font-medium truncate mt-0.5">${escapeHTML(c.lecturer || 'Dosen -')}</div>
                ${c.room ? `<div class="text-[10px] text-zinc-800 font-bold truncate mt-0.5 flex items-center gap-1"><i data-lucide="map-pin" class="w-3 h-3 text-zinc-600 shrink-0"></i><span>${escapeHTML(c.room)}</span></div>` : ''}
              </div>
              
              <div class="mt-2.5 pt-1.5 border-t border-black/20 flex items-center justify-end gap-1.5">
                <button onclick="window.appHandler.openEditCourseModal('${c.id}')" class="p-1.5 rounded-lg bg-brand-yellow neo-border text-xs hover:scale-105 transition-transform" title="Edit Jadwal">
                  <i data-lucide="edit-2" class="w-3 h-3"></i>
                </button>
                <button onclick="window.appHandler.deleteCourse('${c.id}')" class="p-1.5 rounded-lg bg-brand-red text-white neo-border text-xs hover:scale-105 transition-transform" title="Hapus Jadwal">
                  <i data-lucide="trash-2" class="w-3 h-3"></i>
                </button>
              </div>
            </div>
          `;
        });
        rowHtml += `</div>`;
      }
    });

    row.innerHTML = rowHtml;
    container.appendChild(row);
  });
}

/**
 * Renders courses cards list view.
 */
export function renderCoursesCards() {
  const grid = document.getElementById('courses-card-grid');
  const emptyState = document.getElementById('courses-empty-state');
  if (!grid) return;

  grid.innerHTML = '';
  const clashSet = calculateClashes(appState.courses);
  const filtered = appState.courses.filter((c) => {
    if (appState.activeDayFilter === 'ALL') return true;
    return c.day === appState.activeDayFilter;
  });

  if (filtered.length === 0) {
    if (emptyState) emptyState.classList.remove('hidden');
    return;
  } else {
    if (emptyState) emptyState.classList.add('hidden');
  }

  filtered.forEach((course) => {
    const isClash = clashSet.has(course.id);
    const card = document.createElement('div');
    card.className = `neo-card neo-card-interactive p-5 rounded-2xl relative flex flex-col justify-between ${
      isClash ? 'bg-red-50 border-red-600 ring-2 ring-red-500' : 'bg-white'
    }`;

    card.innerHTML = `
      <div>
        <div class="flex items-start justify-between gap-2 mb-3">
          <span class="sticker-badge ${isClash ? 'bg-brand-red text-black' : 'bg-brand-yellow'} px-2.5 py-1 rounded-lg">
            ${escapeHTML(course.day)}
          </span>
          <span class="sticker-badge bg-black text-white px-2.5 py-1 rounded-lg">
            ${course.sks} SKS
          </span>
        </div>

        ${isClash ? `
          <div class="mb-3 p-2 bg-brand-red rounded-xl neo-border text-xs font-black flex items-center gap-1.5 text-black">
            <i data-lucide="alert-octagon" class="w-4 h-4 shrink-0"></i>
            <span>Waktu kuliah ini bertabrakan!</span>
          </div>
        ` : ''}

        <h3 class="font-heading font-black text-base sm:text-lg leading-snug tracking-tight">${escapeHTML(course.name)}</h3>
        
        <div class="mt-3.5 space-y-1.5 text-xs font-semibold text-zinc-700">
          <div class="flex items-center gap-2">
            <i data-lucide="clock" class="w-4 h-4 text-zinc-500 shrink-0"></i>
            <span>${escapeHTML(course.startTime)} - ${escapeHTML(course.endTime)} ${course.isCustomTime ? '(Jam Kustom)' : ''}</span>
          </div>
          <div class="flex items-center gap-2">
            <i data-lucide="user" class="w-4 h-4 text-zinc-500 shrink-0"></i>
            <span class="truncate">${escapeHTML(course.lecturer || 'Dosen Pengampu Belum Diatur')}</span>
          </div>
          <div class="flex items-center gap-2">
            <i data-lucide="map-pin" class="w-4 h-4 text-zinc-500 shrink-0"></i>
            <span class="truncate">${escapeHTML(course.room || 'Ruangan Belum Diatur')}</span>
          </div>
        </div>
      </div>

      <div class="mt-5 pt-3.5 border-t-2 border-dashed border-zinc-200 flex items-center justify-between">
        <span class="text-xs font-bold text-zinc-500">${course.sessionId ? 'Terjadwal Sesi' : 'Jam Mandiri'}</span>
        <div class="flex items-center gap-2">
          <button onclick="window.appHandler.openEditCourseModal('${course.id}')" class="neo-btn px-3 py-1.5 bg-brand-yellow rounded-xl text-xs flex items-center gap-1.5">
            <i data-lucide="edit" class="w-3.5 h-3.5"></i> Edit
          </button>
          <button onclick="window.appHandler.deleteCourse('${course.id}')" class="neo-btn px-3 py-1.5 bg-brand-red text-white rounded-xl text-xs flex items-center gap-1.5">
            <i data-lucide="trash" class="w-3.5 h-3.5"></i> Hapus
          </button>
        </div>
      </div>
    `;

    grid.appendChild(card);
  });

  animateCardGrid('#courses-card-grid > div');
}
