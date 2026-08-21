/**
 * @file clashDetector.js
 * Conflict detection engine and time utilities using integer absolute minutes.
 */

/**
 * Converts "HH:mm" time string into total minutes from 00:00.
 * @param {string} timeStr - Time string formatted as "HH:mm"
 * @returns {number} Total minutes
 */
export function timeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return 0;
  const parts = timeStr.split(':');
  if (parts.length < 2) return 0;
  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  return hours * 60 + minutes;
} 

/**
 * Validates that startTime is strictly before endTime.
 * @param {string} startTime - Format "HH:mm"
 * @param {string} endTime - Format "HH:mm"
 * @returns {boolean} True if startTime < endTime
 */
export function isValidTimeRange(startTime, endTime) {
  if (!startTime || !endTime) return false;
  return timeToMinutes(startTime) < timeToMinutes(endTime);
}

/**
 * Checks for schedule overlaps across planned courses.
 * Overlap formula: (StartA < EndB) && (EndA > StartB) on the same day.
 * Touching boundaries (e.g. 07:00-08:40 and 08:40-10:20) are NOT conflicts.
 *
 * @param {Array<object>} courses - Array of PlannedCourse objects
 * @returns {Set<string>} Set of clashing course IDs
 */
export function calculateClashes(courses) {
  const clashSet = new Set();
  if (!Array.isArray(courses)) return clashSet;

  const len = courses.length;
  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      const c1 = courses[i];
      const c2 = courses[j];

      if (c1.day === c2.day) {
        const startA = timeToMinutes(c1.startTime);
        const endA = timeToMinutes(c1.endTime);
        const startB = timeToMinutes(c2.startTime);
        const endB = timeToMinutes(c2.endTime);

        if (startA < endB && endA > startB) {
          clashSet.add(c1.id);
          clashSet.add(c2.id);
        }
      }
    }
  }

  return clashSet;
}
