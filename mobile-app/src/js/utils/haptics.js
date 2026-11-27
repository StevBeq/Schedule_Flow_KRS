/**
 * @file haptics.js
 * Cross-platform haptic feedback engine with Capacitor Haptics and Web Vibration API fallback.
 */

let CapacitorHaptics = null;

// Dynamically import or detect Capacitor Haptics
try {
  if (window.Capacitor && window.Capacitor.isPluginAvailable('Haptics')) {
    CapacitorHaptics = window.Capacitor.Plugins.Haptics;
  }
} catch (e) {
  // Silent fallback
}

/**
 * Trigger subtle light haptic feedback (button press, tab switch)
 */
export async function hapticLight() {
  try {
    if (CapacitorHaptics) {
      await CapacitorHaptics.impact({ style: 'LIGHT' });
    } else if (navigator.vibrate) {
      navigator.vibrate(12);
    }
  } catch (err) {
    // Ignore if not supported
  }
}

/**
 * Trigger medium haptic feedback (form submit, toggle option)
 */
export async function hapticMedium() {
  try {
    if (CapacitorHaptics) {
      await CapacitorHaptics.impact({ style: 'MEDIUM' });
    } else if (navigator.vibrate) {
      navigator.vibrate(25);
    }
  } catch (err) {
    // Ignore
  }
}

/**
 * Trigger warning/heavy haptic feedback (delete, conflict alert, reset)
 */
export async function hapticWarning() {
  try {
    if (CapacitorHaptics) {
      await CapacitorHaptics.notification({ type: 'WARNING' });
    } else if (navigator.vibrate) {
      navigator.vibrate([30, 40, 30]);
    }
  } catch (err) {
    // Ignore
  }
}

/**
 * Trigger selection haptic feedback (day/semester selector scroll)
 */
export async function hapticSelection() {
  try {
    if (CapacitorHaptics) {
      await CapacitorHaptics.selectionChanged();
    } else if (navigator.vibrate) {
      navigator.vibrate(8);
    }
  } catch (err) {
    // Ignore
  }
}
