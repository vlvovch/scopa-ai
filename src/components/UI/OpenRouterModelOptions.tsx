// <option>s for an OpenRouter model picker: the catalogue grouped by vendor
// (<optgroup>), each model with its per-million-token prices so a 400-entry
// list stays navigable in a native <select>. A featured model, when given,
// leads the list under a heading of its own. The selected id is always an
// option, so the <select> never shows a model other than the one in state:
// a retired id shows up flagged (and the pickers then normalize it).

import { formatOpenRouterPrice, groupOpenRouterModels, isOpenRouterCatalogueLoaded, type OpenRouterModelInfo } from '../../ai/openrouterProvider';
import { useT } from '../../i18n/LanguageContext';

interface OpenRouterModelOptionsProps {
  models: OpenRouterModelInfo[];
  /** The id in state; rendered on its own when the catalogue lacks it. */
  selectedId?: string;
  /** Listed first, under "Strongest in our tests" (Scopa: STRONGEST_SCOPA_OPENROUTER_MODEL). */
  featuredId?: string;
}

function openRouterOptionLabel(model: OpenRouterModelInfo): string {
  const price = formatOpenRouterPrice(model);
  return price ? `${model.displayName} (${price})` : model.displayName;
}

export function OpenRouterModelOptions({ models, selectedId, featuredId }: OpenRouterModelOptionsProps) {
  const t = useT();
  if (models.length === 0) {
    return selectedId ? <option value={selectedId}>{selectedId}</option> : null;
  }
  const groups = groupOpenRouterModels(models, featuredId);
  const selectedMissing = !!selectedId && !models.some((m) => m.id === selectedId);
  return (
    <>
      {groups.map((group) => (
        <optgroup key={group.featured ? 'featured' : group.label} label={group.featured ? t.start.strongestModelGroup : group.label}>
          {group.models.map((model) => (
            <option key={model.id} value={model.id}>{openRouterOptionLabel(model)}</option>
          ))}
        </optgroup>
      ))}
      {selectedMissing && (
        <option value={selectedId}>
          {isOpenRouterCatalogueLoaded() ? `${selectedId} (${t.start.modelUnavailable})` : selectedId}
        </option>
      )}
    </>
  );
}
