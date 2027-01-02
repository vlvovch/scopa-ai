import { useMemo, useSyncExternalStore } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { GameSettings } from '../../hooks/useSettings';
import { useLanguage } from '../../i18n/LanguageContext';
import { isOtherAudioPlaying, onOtherAudio } from '../../platform/otherAudio';
import type { PersonaId } from '../contract';
import type { EngineOptions } from '../TableEngine';

/**
 * What the engine is told, by the view and by whoever has the table made
 * before there is one: with other options the scene would be made twice.
 */
export function useEngineOptions(opponent: PersonaId, settings: GameSettings): EngineOptions {
  const { language } = useLanguage();
  const calm = useReducedMotion() ?? false;
  const { deck, tableCloth, animationSpeed, view3dQuality, soundEnabled, opponentVoice, tableMusic } = settings;
  // The player's own music comes first
  const music = !useSyncExternalStore(onOtherAudio, isOtherAudioPlaying) && tableMusic;
  return useMemo(
    () => ({
      opponent, deck, tableCloth, speed: animationSpeed, quality: view3dQuality, soundEnabled, voice: opponentVoice, music,
      language, calm,
    }),
    [opponent, deck, tableCloth, animationSpeed, view3dQuality, soundEnabled, opponentVoice, music, language, calm],
  );
}
