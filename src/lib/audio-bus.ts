export type AudioChannelOwner = 'classroom' | 'video' | 'flashcard';

type StopHandler = () => void;

const handlers = new Map<AudioChannelOwner, Set<StopHandler>>();

/**
 * Registers a stop callback for a given audio source so other sources
 * can immediately silence it before starting playback.
 */
export function registerAudioChannel(owner: AudioChannelOwner, stopFn: StopHandler): () => void {
  let set = handlers.get(owner);
  if (!set) {
    set = new Set();
    handlers.set(owner, set);
  }
  set.add(stopFn);
  return () => {
    set?.delete(stopFn);
  };
}

/**
 * Claims exclusive playback for `owner`, stopping every other active audio
 * channel (and cancelling any stale browser SpeechSynthesis utterance).
 */
export function claimAudioChannel(owner: AudioChannelOwner): void {
  for (const [otherOwner, set] of handlers.entries()) {
    if (otherOwner === owner) continue;
    for (const stopFn of set) {
      try {
        stopFn();
      } catch {
        // Ignore cleanup errors from unmounted or stopped audio nodes
      }
    }
  }
}

export function stopAllAudioChannels(): void {
  for (const set of handlers.values()) {
    for (const stopFn of set) {
      try {
        stopFn();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel errors
    }
  }
}
