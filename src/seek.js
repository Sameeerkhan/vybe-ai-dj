// Seek / fast-forward logic for the now-playing deck.
// Pure helpers so the mix-point recompute after a seek is testable.
import { fastMixPoint } from "./aiDj.js";

const finite = (v) => Number.isFinite(v) && v > 0;

// Clamp a seek destination. `target` (absolute seconds) wins over `delta`
// (relative seconds from currentTime). With a known duration we stop a
// hair before the very end so the element doesn't fire `ended` mid-seek;
// with an unknown duration (stream metadata not loaded yet) a forward
// jump is allowed through unclamped and the browser clamps it.
export function clampSeekTarget({ currentTime = 0, delta = 0, target = null, duration = 0 } = {}) {
  const raw = target !== null && target !== undefined ? target : (currentTime || 0) + (delta || 0);
  if (!Number.isFinite(raw)) return Math.max(0, currentTime || 0);
  const floor = Math.max(0, raw);
  if (finite(duration)) return Math.min(floor, Math.max(0, duration - 0.25));
  return floor;
}

// Where to jump for "end this track": just before the end-of-track
// crossfade window, so the normal transition takes over immediately.
export function endSeekTarget({ duration = 0, crossfadeSeconds = 8 } = {}) {
  if (!finite(duration)) return null;
  return Math.max(0, duration - Math.min(crossfadeSeconds + 1, Math.max(2, duration / 4)));
}

// After landing at `elapsed`, when will the AI mix next?
// Fast mix: at the phrase-aligned mix point (unless the track is too
// short for it, mirroring shouldFastMix). Full songs: at the
// end-of-track crossfade window. Returns countdown + whether a mix is
// already due at the new position.
export function seekPlan({ elapsed = 0, duration = 0, bpm = null, fastMix = true, mixAfterSeconds = 45, crossfadeSeconds = 8 } = {}) {
  const endMixAt = finite(duration) ? Math.max(0, duration - (crossfadeSeconds + 1)) : null;
  if (fastMix) {
    const point = fastMixPoint({ bpm, minSeconds: mixAfterSeconds });
    const tooShort = finite(duration) && duration - point.seconds < crossfadeSeconds + 2;
    if (!tooShort) {
      return {
        mixAt: point.seconds,
        bars: point.bars,
        tooShort: false,
        mixDue: elapsed >= point.seconds,
        nextMixIn: Math.max(0, Math.ceil(point.seconds - elapsed))
      };
    }
    return {
      mixAt: endMixAt, bars: point.bars, tooShort: true,
      mixDue: endMixAt !== null && elapsed >= endMixAt,
      nextMixIn: endMixAt === null ? null : Math.max(0, Math.ceil(endMixAt - elapsed))
    };
  }
  return {
    mixAt: endMixAt, bars: null, tooShort: false,
    mixDue: endMixAt !== null && elapsed >= endMixAt,
    nextMixIn: endMixAt === null ? null : Math.max(0, Math.ceil(endMixAt - elapsed))
  };
}
