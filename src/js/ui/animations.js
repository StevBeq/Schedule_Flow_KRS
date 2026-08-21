/**
 * @file animations.js
 * GSAP motion controllers, physics spring easings, and micro-interactions.
 */

/**
 * Runs a bouncy entrance animation for a tab container.
 * @param {string} selector
 */
export function animateTabEnter(selector) {
  if (window.gsap && document.querySelector(selector)) {
    window.gsap.from(selector, {
      opacity: 0,
      y: 10,
      duration: 0.25,
      ease: 'power2.out'
    });
  }
}
 
/**
 * Staggers in course card items.
 * @param {string} selector
 */
export function animateCardGrid(selector) {
  if (window.gsap && document.querySelectorAll(selector).length > 0) {
    window.gsap.from(selector, {
      scale: 0.95,
      opacity: 0,
      stagger: 0.04,
      duration: 0.25,
      ease: 'back.out(1.7)'
    });
  }
}

/**
 * Triggers a wobble/shake animation on a target element for conflict alert.
 * @param {HTMLElement|string} target
 */
export function animateConflictShake(target) {
  if (window.gsap) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (el) {
      window.gsap.to(el, {
        rotate: 2.5,
        duration: 0.1,
        yoyo: true,
        repeat: 5,
        onComplete: () => {
          window.gsap.set(el, { rotate: 0 });
        }
      });
    }
  }
}

/**
 * Animate modal card entrance.
 * @param {HTMLElement} modalCard
 */
export function animateModalIn(modalCard) {
  if (window.gsap && modalCard) {
    window.gsap.from(modalCard, {
      scale: 0.9,
      y: 15,
      duration: 0.2,
      ease: 'back.out(1.7)'
    });
  }
}
