/**
 * Subtle tactile mobile haptic feedback (`navigator.vibrate?.(10)`).
 * Completely safe no-op on desktop browsers and iOS Safari where Vibration API is unsupported.
 */
export function triggerHaptic(durationMs = 10): void {
  if (typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Ignore restricted/unsupported vibration calls silently
  }
}
