import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { GameSettings } from '../../hooks/useSettings';
import { useLanguage } from '../../i18n/LanguageContext';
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
  return useMemo(
    () => ({
      opponent, deck, tableCloth, speed: animationSpeed, quality: view3dQuality, soundEnabled, voice: opponentVoice, music: tableMusic,
      language, calm,
    }),
    [opponent, deck, tableCloth, animationSpeed, view3dQuality, soundEnabled, opponentVoice, tableMusic, language, calm],
  );
}
