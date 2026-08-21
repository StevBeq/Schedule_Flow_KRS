/**
 * @file transcript.js
 * Academic performance calculator, GPA computation, and Chart.js distribution renderer.
 */

import { GRADE_POINTS } from '../config/constants.js';

let chartInstance = null;

/**
 * Calculates academic statistics (Total SKS, Total Quality Points, GPA).
 * @param {Array<object>} history - Array of history course records
 * @returns {object} { totalSks, totalPoints, gpa, honorTitle, honorBadgeClass }
 */
export function calculateAcademicStats(history) {
  if (!Array.isArray(history) || history.length === 0) {
    return {
      totalSks: 0,
      totalPoints: '0.0',
      gpa: '0.00',
      honorTitle: '-',
      honorBadgeClass: 'sticker-badge bg-zinc-200 text-zinc-700 px-2 py-0.5 rounded text-[10px] font-bold mt-1'
    };
  }

  let totalSks = 0;
  let totalQualityPoints = 0;

  history.forEach((item) => {
    const sks = Number(item.sks) || 0;
    const point = typeof GRADE_POINTS[item.grade] === 'number' ? GRADE_POINTS[item.grade] : (typeof item.point === 'number' ? item.point : 4.0);
    totalSks += sks;
    totalQualityPoints += (sks * point);
  });

  const numericGpa = totalSks > 0 ? (totalQualityPoints / totalSks) : 0;
  const formattedGpa = numericGpa.toFixed(2);

  let honorTitle = 'Cukup';
  let honorBadgeClass = 'sticker-badge bg-zinc-200 text-zinc-800 px-2 py-0.5 rounded text-[10px] font-bold mt-1';

  if (numericGpa >= 3.51) {
    honorTitle = 'Cum Laude';
    honorBadgeClass = 'sticker-badge bg-brand-green text-black px-2 py-0.5 rounded text-[10px] font-black mt-1';
  } else if (numericGpa >= 3.00) {
    honorTitle = 'Sangat Memuaskan';
    honorBadgeClass = 'sticker-badge bg-brand-blue text-black px-2 py-0.5 rounded text-[10px] font-black mt-1';
  } else if (numericGpa >= 2.76) {
    honorTitle = 'Memuaskan';
    honorBadgeClass = 'sticker-badge bg-brand-yellow text-black px-2 py-0.5 rounded text-[10px] font-black mt-1';
  }

  return {
    totalSks,
    totalPoints: totalQualityPoints.toFixed(1),
    gpa: formattedGpa,
    honorTitle,
    honorBadgeClass
  };
}

/**
 * Returns distinct neo-brutalist badge styling for each grade
 * @param {string} grade
 * @returns {string} Tailwind CSS classes
 */
export function getGradeBadgeClass(grade) {
  switch (grade) {
    case 'A':
      return 'bg-[#4ade80] text-black border border-black'; // Emerald Green
    case 'A-':
      return 'bg-[#38bdf8] text-black border border-black'; // Sky / Cyan Blue
    case 'B+':
      return 'bg-[#fde047] text-black border border-black'; // Bright Golden Yellow
    case 'B':
      return 'bg-[#fb923c] text-black border border-black'; // Vibrant Orange
    case 'B-':
      return 'bg-[#c084fc] text-black border border-black'; // Lavender / Purple
    default:
      return 'bg-zinc-200 text-black border border-black';
  }
} 

/**
 * Initializes the Chart.js doughnut chart instance.
 * @param {HTMLCanvasElement} canvasEl
 */
export function initGradeDistributionChart(canvasEl) {
  if (!canvasEl || typeof Chart === 'undefined') return;

  const ctx = canvasEl.getContext('2d');
  chartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['A (4.0)', 'A- (3.7)', 'B+ (3.3)', 'B (3.0)', 'B- (2.7)'],
      datasets: [{
        data: [0, 0, 0, 0, 0],
        backgroundColor: ['#4ADE80', '#38BDF8', '#FDE047', '#FB923C', '#C084FC'],
        borderColor: '#000000',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            boxWidth: 10,
            font: { family: 'Plus Jakarta Sans', weight: 'bold', size: 10 }
          }
        }
      }
    }
  });
}

/**
 * Updates the Chart.js doughnut chart with current history data.
 * @param {Array<object>} history
 */
export function updateGradeDistributionChart(history) {
  if (!chartInstance) return;

  let countA = 0;
  let countAminus = 0;
  let countBplus = 0;
  let countB = 0;
  let countBminus = 0;

  if (Array.isArray(history)) {
    history.forEach((h) => {
      const sks = Number(h.sks) || 0;
      const grade = (h.grade || '').trim();
      if (grade === 'A') {
        countA += sks;
      } else if (grade === 'A-') {
        countAminus += sks;
      } else if (grade === 'B+') {
        countBplus += sks;
      } else if (grade === 'B') {
        countB += sks;
      } else if (grade === 'B-') {
        countBminus += sks;
      } else if (grade.startsWith('A')) {
        countA += sks;
      } else if (grade.startsWith('B')) {
        countB += sks;
      }
    });
  }

  chartInstance.data.datasets[0].data = [countA, countAminus, countBplus, countB, countBminus];
  chartInstance.update();
}

