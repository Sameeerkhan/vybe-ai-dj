// Pure queue operations for adding a searched favourite song to a live set.
// Queue is an array of track ids; currentId is the playing track (not in queue).

export function isInSet(queue = [], currentId = null, trackId) {
  return trackId === currentId || queue.includes(trackId);
}

// Insert right after the current track (front of queue). Moves it if already queued.
export function insertNext(queue = [], trackId) {
  return [trackId, ...queue.filter(id => id !== trackId)];
}

// Append to the end of the set. No-op (same contents) if already queued.
export function appendToQueue(queue = [], trackId) {
  return queue.includes(trackId) ? [...queue] : [...queue, trackId];
}

// AI reasoning line acknowledging the user's pick.
export function pickReasoning(action, track, current) {
  const bpmBit = current?.bpm && track?.bpm
    ? ` — will match ${current.bpm}→${track.bpm} BPM`
    : track?.bpm ? ` — ${track.bpm} BPM` : "";
  if (action === "mix-now") return `AI: mixing into your pick now${bpmBit} — ${track.title}`;
  if (action === "play-next") return `AI: your pick queued next${bpmBit} — ${track.title}`;
  return `AI: your pick added to the set${bpmBit} — ${track.title}`;
}
