/**
 * @file animations.js
 * GSAP micro-animations, bottom sheet spring dynamics, and smooth tab transitions.
 */

/**
 * Animate tab switch transition
 * @param {HTMLElement} tabElement 
 */
export function animateTabEnter(tabElement) {
  if (!tabElement) return;

  if (window.gsap) {
    window.gsap.fromTo(
      tabElement,
      { opacity: 0, y: 15 },
      { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' }
    );
  }
}

/**
 * Animate Bottom Sheet opening with spring effect
 * @param {HTMLElement} sheetContent 
 */
export function animateBottomSheetOpen(sheetContent) {
  if (!sheetContent) return;

  if (window.gsap) {
    window.gsap.fromTo(
      sheetContent,
      { y: '100%', opacity: 0.5 },
      { y: '0%', opacity: 1, duration: 0.35, ease: 'back.out(1.1)' }
    );
  }
}

/**
 * Animate Bottom Sheet closing
 * @param {HTMLElement} sheetContent 
 * @param {Function} onComplete 
 */
export function animateBottomSheetClose(sheetContent, onComplete) {
  if (!sheetContent) {
    if (onComplete) onComplete();
    return;
  }

  if (window.gsap) {
    window.gsap.to(sheetContent, {
      y: '100%',
      opacity: 0,
      duration: 0.2,
      ease: 'power2.in',
      onComplete
    });
  } else {
    if (onComplete) onComplete();
  }
}
