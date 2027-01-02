// Sound effects hook for game audio
// Audio files from Kenney.nl Casino Audio pack (CC0 license)

import { useCallback, useRef, useEffect } from 'react';
import { assetUrl } from '../assetUrl';
import { isAndroidDevice } from '../platform/device';
import { IS_NATIVE_BUILD, NATIVE_PLATFORM } from '../platform/native';

// The packaged app cannot rely on an MP3 decoder in its web view (the iPad
// build on a Mac has none), so its bundle carries the effects in the format
// named by VITE_NATIVE_SOUND_FORMAT (WAV, or AAC in .m4a), converted at
// build time (vite.config.ts nativeSounds). The website keeps the MP3s.
const NATIVE_SOUND_EXT = (import.meta.env.VITE_NATIVE_SOUND_FORMAT as string | undefined) || 'wav';
const soundFile = (mp3: string): string => assetUrl(IS_NATIVE_BUILD ? mp3.replace(/\.mp3$/, `.${NATIVE_SOUND_EXT}`) : mp3);

// Sound types available in the game
export type SoundType =
  | 'deal'      // Card dealing (fan sound)
  | 'play'      // Playing a card to table
  | 'capture'   // Capturing cards
  | 'slide'     // Card sliding
  | 'scopa'     // Scopa celebration
  | 'setteBello' // Sette Bello celebration
  | 'victory'   // Game end victory
  | 'coin';     // Denari (coin) captured

// Sound file mapping with variants for variety
// Use absolute paths to work correctly with SPA routing (e.g., /join/CODE paths)
const SOUND_FILES: Record<SoundType, string[]> = {
  deal: ['/sounds/card-fan-1.mp3'].map(soundFile),
  play: ['/sounds/card-place-1.mp3', '/sounds/card-place-2.mp3'].map(soundFile),
  capture: ['/sounds/card-shove-1.mp3', '/sounds/card-shove-2.mp3'].map(soundFile),
  slide: ['/sounds/card-slide-1.mp3', '/sounds/card-slide-2.mp3'].map(soundFile),
  scopa: ['/sounds/broom-sweep.mp3'].map(soundFile),
  setteBello: ['/sounds/chips-stack-4.mp3'].map(soundFile),
  victory: ['/sounds/chips-stack-1.mp3', '/sounds/chips-stack-4.mp3'].map(soundFile),
  coin: ['/sounds/coin-dropped-81172.mp3'].map(soundFile),
};

// --- Web Audio API Singleton ---

// Global AudioContext
let audioContext: AudioContext | null = null;

// Cache for decoded AudioBuffers
const bufferCache: Map<string, AudioBuffer> = new Map();

// Track loading state to prevent redundant fetches
const loadingPromises: Map<string, Promise<AudioBuffer>> = new Map();

function newAudioContext(options?: AudioContextOptions): AudioContext {
  // Standard AudioContext with fallback for older browsers
  // @ts-expect-error - webkitAudioContext is a vendor prefix for older Safari
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const context = new AudioCtx(options);
  if (NATIVE_PLATFORM === 'android') quietInBackground(context);
  return context;
}

const inBackground = (): boolean => document.visibilityState === 'hidden';

/**
 * The Android app would go on computing silence while another app is on the
 * screen, and when it comes back could not tell its own sound from that of
 * another app (OtherAudioPlugin.java). Safari and the iOS app stop by themselves.
 */
function quietInBackground(context: AudioContext): void {
  let stopped = false;
  const look = () => {
    if (inBackground() && context.state === 'running') {
      stopped = true;
      void context.suspend().catch(() => undefined);
    } else if (!inBackground() && context.state === 'suspended' && stopped) {
      stopped = false;
      void context.resume().catch(() => undefined);
    }
  };
  document.addEventListener('visibilitychange', look);
  context.addEventListener('statechange', look);
}

/** Get or create the global AudioContext. */
export function getAudioContext(): AudioContext {
  return (audioContext ??= newAudioContext());
}

// The one of the 3D table on Android
let tableContext: AudioContext | null = null;

/**
 * What the voices, the cards and the music at the 3D table sound through
 * (src/table3d/speech/Speaker.ts, src/table3d/sound/CardSounds.ts,
 * src/table3d/music/Music.ts): the global one, but on Android one of its own.
 * There the global one computes only 2.7 ms of sound ahead. That is right for a
 * single effect, which has to come at once, but music and a voice are late now
 * and then, and each time it crackles (docs/table3d.md, Sound).
 */
export function getTableAudioContext(): AudioContext {
  if (!isAndroidDevice()) return getAudioContext();
  return (tableContext ??= newAudioContext({ latencyHint: 'balanced' }));
}

/**
 * Decode an audio file from a URL into an AudioBuffer
 */
async function loadAndDecodeAudio(url: string): Promise<AudioBuffer> {
  // Check cache first
  const cached = bufferCache.get(url);
  if (cached) return cached;

  // Check if already loading
  const existingPromise = loadingPromises.get(url);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      const context = getAudioContext();
      const audioBuffer = await context.decodeAudioData(arrayBuffer);
      bufferCache.set(url, audioBuffer);
      return audioBuffer;
    } catch (error) {
      console.error(`Failed to load/decode audio from ${url}:`, error);
      throw error;
    } finally {
      loadingPromises.delete(url);
    }
  })();

  loadingPromises.set(url, promise);
  return promise;
}

/**
 * Preload all audio files
 */
function preloadAllAudio(): void {
  Object.values(SOUND_FILES).flat().forEach(src => {
    loadAndDecodeAudio(src).catch(() => {
      // Errors logged in loadAndDecodeAudio
    });
  });
}

/**
 * Resume AudioContext on user gesture (standard requirement)
 */
async function resumeContext(): Promise<void> {
  const context = getAudioContext();
  // Not waited for: one that may not start yet never answers
  if (tableContext && tableContext.state !== 'running') void tableContext.resume().catch(() => undefined);
  if (context.state === 'suspended') {
    await context.resume().catch(err => {
      console.warn('[sound] Failed to resume AudioContext:', err);
    });
  }
}

/**
 * Get a random variant of a sound type
 */
function getRandomSound(type: SoundType): string {
  const files = SOUND_FILES[type];
  return files[Math.floor(Math.random() * files.length)];
}

/**
 * Fire a decoded buffer immediately — no awaits. Pulled out so both the
 * synchronous fast path and the async fallback share identical playback.
 */
function startBuffer(
  context: AudioContext,
  buffer: AudioBuffer,
  active: Set<AudioBufferSourceNode>
): void {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  active.add(source);
  source.onended = () => active.delete(source);
  source.start(0);
}

/**
 * While the 3D table is on screen it makes the sounds of cards, coins and broom
 * itself, when they touch something (src/table3d/sound/CardSounds.ts). A switch
 * here and not a prop: `play` is among the dependencies of effects that run turn
 * timers, so it must stay the same function when the view changes.
 */
let tableIsHeard = false;
export function hearTable(itself: boolean): void {
  tableIsHeard = itself;
}

// --- Hook Implementation ---

export interface UseSoundOptions {
  /** Whether sounds are enabled (default: true) */
  enabled?: boolean;
}

export interface UseSoundReturn {
  /** Play a sound effect */
  play: (type: SoundType) => void;
  /** Play deal sound for multiple cards (staggered) */
  playDeal: (cardCount: number, staggerMs?: number) => void;
  /** Stop all sounds (immediate) */
  stopAll: () => void;
  /** Resume AudioContext (call after user interaction if sounds aren't playing) */
  resume: () => Promise<void>;
}

/**
 * Hook for playing game sound effects using Web Audio API.
 * This is more robust than HTMLAudioElement for Mac/Safari compatibility
 * and prevents sound blocking by resuming context on every interaction.
 */
export function useSound(options: UseSoundOptions = {}): UseSoundReturn {
  const { enabled = true } = options;

  // Track active buffer sources for cleanup (though normally they're one-shot)
  const activeSources = useRef<Set<AudioBufferSourceNode>>(new Set());

  // Initialize and preload on mount
  useEffect(() => {
    preloadAllAudio();

    // Interaction handlers to resume AudioContext
    const handleInteraction = () => {
      resumeContext();
    };

    document.addEventListener('touchstart', handleInteraction, { once: false });
    document.addEventListener('mousedown', handleInteraction, { once: false });
    document.addEventListener('keydown', handleInteraction, { once: false });

    // Safari suspends the AudioContext when the tab is hidden; resume on
    // return so the next sound takes the synchronous fast path instead of
    // the slow resume-then-play fallback.
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') resumeContext();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('touchstart', handleInteraction);
      document.removeEventListener('mousedown', handleInteraction);
      document.removeEventListener('keydown', handleInteraction);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  /**
   * Play a single sound using Web Audio API.
   *
   * Latency-critical. The common case (sound preloaded + AudioContext
   * already running, which holds after the first user gesture) takes a
   * fully synchronous path: no awaits between the call and source.start(),
   * so there's zero perceptible delay — important on Safari, where
   * `await context.resume()` can take hundreds of ms to a second+ to
   * resolve and Safari aggressively suspends the context. Only the first
   * sound, or one right after Safari suspended/interrupted the context,
   * takes the async fallback.
   */
  // False once the owning game component has unmounted (runtime game
  // switch): a timer or promise continuation that outlives the component
  // must not make the previous game audible under the next one.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const play = useCallback((type: SoundType) => {
    if (!enabled || !mountedRef.current) return;
    if (tableIsHeard && type !== 'victory') return;
    if (NATIVE_PLATFORM === 'android' && inBackground()) return; // It would wake the sound up

    const src = getRandomSound(type);
    const context = getAudioContext();
    const cached = bufferCache.get(src);

    // Fast path — fire now, no awaits.
    if (cached && context.state === 'running') {
      try {
        startBuffer(context, cached, activeSources.current);
      } catch (err) {
        console.warn('[sound] play failed:', err);
      }
      return;
    }

    // Fallback — context suspended/interrupted (Safari) or buffer not yet
    // decoded. Resume + decode off the hot path so it never delays the
    // common case above.
    (async () => {
      try {
        // Safari uses 'interrupted' as well as 'suspended'.
        if (context.state !== 'running') {
          await context.resume().catch(() => {});
        }
        const buffer = cached ?? (await loadAndDecodeAudio(src));
        // The component may have unmounted (runtime game switch) while the
        // resume / decode above was pending — re-check before starting.
        if (!mountedRef.current) return;
        startBuffer(context, buffer, activeSources.current);
      } catch (err) {
        console.warn('[sound] play failed:', err);
      }
    })();
  }, [enabled]);

  /**
   * Play staggered deal sounds for multiple cards
   */
  const playDeal = useCallback((cardCount: number, staggerMs = 100) => {
    if (!enabled || cardCount <= 0) return;

    // First card immediately
    play('deal');

    // Subsequent cards with stagger
    for (let i = 1; i < cardCount; i++) {
      setTimeout(() => play('deal'), i * staggerMs);
    }
  }, [enabled, play]);

  /**
   * Stop all currently playing sounds (rarely needed for short effects)
   */
  const stopAll = useCallback(() => {
    activeSources.current.forEach(source => {
      try {
        source.stop();
      } catch {
        // Source might already have stopped
      }
    });
    activeSources.current.clear();
  }, []);

  /**
   * Manually resume AudioContext (useful when game starts after inactivity)
   */
  const resume = useCallback(async () => {
    await resumeContext();
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      activeSources.current.forEach(source => {
        try {
          source.stop();
        } catch {
          // Ignore errors
        }
      });
      activeSources.current.clear();
    };
  }, []);

  return { play, playDeal, stopAll, resume };
}
