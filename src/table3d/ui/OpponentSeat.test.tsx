// Who sits there is chosen by portraits, whichever view of the table is on.
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { StartScreen as ScopaStart } from '../../components/UI/StartScreen';
import { StartScreen as BriscolaStart } from '../../games/briscola/StartScreen';
import type { TableView } from '../../hooks/useSettings';
import { en } from '../../i18n/en';
import { PORTRAITS } from './portraits';
import { PREVIEWS } from './portraits/previews';

const nothing = () => {};

// The start screens look there for what is left of the free AI's games
beforeAll(() => void vi.stubGlobal('localStorage', { getItem: () => null, setItem: nothing, removeItem: nothing }));
afterAll(() => void vi.unstubAllGlobals());

const scopa = (tableView: TableView, more: Partial<ComponentProps<typeof ScopaStart>> = {}) =>
  renderToStaticMarkup(
    <ScopaStart
      onStartGame={nothing} onStartMultiplayer={nothing} onShowMode={nothing} selectedAI="heuristic" onSelectAI={nothing}
      spectatorAIs={{ player1: 'heuristic', player2: 'random' }} onSelectSpectatorAI={nothing} geminiModel="" onSelectGeminiModel={nothing}
      openaiModel="" onSelectOpenAIModel={nothing} claudeModel="" onSelectClaudeModel={nothing} openrouterModel="" onSelectOpenRouterModel={nothing}
      spectatorModels={{ player1: '', player2: '' }} onSelectSpectatorModel={nothing} defaultTargetScore={11} thinkingLevel="off" onCycleThinking={nothing}
      tableView={tableView} onChangeTableView={nothing}
      aiAvailability={{ geminiFree: true, gemini: true, openai: true, claude: true, openrouter: true, apple: true }}
      {...more}
    />,
  );

const briscola = (tableView: TableView, more: Partial<ComponentProps<typeof BriscolaStart>> = {}) =>
  renderToStaticMarkup(
    <BriscolaStart
      available={{ random: true, heuristic: true, expert: true, 'gemini-free': true, gemini: true, openai: true, claude: true, openrouter: true, apple: true }}
      opponentName="expert" onSetOpponentName={nothing} geminiModel="" onSetGeminiModel={nothing} openaiModel="" onSetOpenAIModel={nothing}
      claudeModel="" onSetClaudeModel={nothing} openrouterModel="" onSetOpenRouterModel={nothing} thinkingLevel="off" onCycleThinking={nothing}
      conversationMode="multiturn" onToggleConversationMode={nothing} watchOpponents={{ player1: 'heuristic', player2: 'random' }} onSetWatchOpponent={nothing}
      defaultBestOf={1} onStartGame={nothing} onStartMultiplayer={nothing} onShowMode={nothing} tableView={tableView} onChangeTableView={nothing}
      {...more}
    />,
  );

/** The pictures on a page, and the radio button that is chosen. */
const pictures = (page: string) => Object.values(PORTRAITS).filter((src) => page.includes(`src="${src}"`));
const previews = (page: string) => Object.values(PREVIEWS).filter((src) => page.includes(`src="${src}"`));
const radios = (page: string) => page.match(/<input type="radio"[^>]*>/g) ?? [];
const chosen = (page: string) => radios(page).filter((radio) => radio.includes('checked')).map((radio) => /value="(\w+)"/.exec(radio)![1]);

/** Without the switch between the views, the only thing that may differ. */
const withoutSwitch = (page: string) => {
  const without = page.replace(/<div role="group"[^>]*data-testid="table-view-toggle">.*?<\/div>/, '');
  expect(without).not.toBe(page);
  return without;
};

it.each([['Scopa', scopa], ['Briscola', briscola]] as const)('has the same start screen for %s in either view of the table', (_, start) => {
  expect(pictures(start('2d'))).toHaveLength(3);
  expect(withoutSwitch(start('2d'))).toBe(withoutSwitch(start('3d')));
});

it('has it for the language models too', () => {
  for (const selectedAI of ['claude', 'gemini-free', 'apple'] as const) {
    expect(withoutSwitch(scopa('2d', { selectedAI }))).toBe(withoutSwitch(scopa('3d', { selectedAI })));
    expect(withoutSwitch(briscola('2d', { opponentName: selectedAI }))).toBe(withoutSwitch(briscola('3d', { opponentName: selectedAI })));
  }
});

it('says of the free AI that it needs no key and how many games there are, in both games', () => {
  for (const page of [scopa('2d', { selectedAI: 'gemini-free' }), briscola('2d', { opponentName: 'gemini-free' })]) {
    expect(page).toContain(en.aiDescriptions['gemini-free']);
  }
  expect(en.aiDescriptions['gemini-free']).toMatch(/No key needed.*3 games a day/);
});

it('offers the three CPU opponents as radio buttons with their portraits, in both games', () => {
  for (const [page, who] of [[scopa('3d'), 'heuristic'], [briscola('3d'), 'expert']] as const) {
    expect(pictures(page)).toEqual([PORTRAITS.scimmietta, PORTRAITS.furbo, PORTRAITS.esperto]);
    expect(radios(page)).toHaveLength(3);
    expect(chosen(page)).toEqual([who]);
    expect(page).toMatch(/role="radiogroup" aria-labelledby="([^"]+)".*/);
    // Name and strength are the label's text
    expect(page.replace(/<[^>]+>/g, '|')).toMatch(/Furbo\| \|+Medium/);
    // One group with one name: a screen reader must not say "Opponent" twice
    expect(page).toMatch(/<div class="[^"]*" data-testid="opponent-seat">/);
    // The category stays, the names are not there twice
    expect(page).toContain('<option value="cpu" selected="">CPU</option>');
    expect(page).not.toContain('🦊 Furbo</option>');
  }
});

it('shows the figure that a language model will be, beside its dropdowns', () => {
  const sits = { claude: 'claude', 'openai-singleturn': 'gpt', gemini: 'gemini', 'gemini-free': 'gpt', openrouter: 'openrouter', apple: 'apple' } as const;
  for (const [selectedAI, persona] of Object.entries(sits) as [keyof typeof sits, (typeof sits)[keyof typeof sits]][]) {
    const page = scopa('3d', { selectedAI });
    expect(pictures(page)).toEqual([PORTRAITS[persona]]);
    expect(radios(page)).toEqual([]);
    expect(page).toMatch(/role="group" aria-labelledby="([^"]+)".*<span id="\1"[^>]*>Opponent</);
  }
  expect(pictures(briscola('3d', { opponentName: 'openai' }))).toEqual([PORTRAITS.gpt]);
});

it('has something of every face with the start screen itself, before a portrait is asked for', () => {
  expect(previews(scopa('3d'))).toEqual([PREVIEWS.scimmietta, PREVIEWS.furbo, PREVIEWS.esperto]);
  expect(previews(briscola('3d', { opponentName: 'openai' }))).toEqual([PREVIEWS.gpt]);
  // The sharp one is not shown before it is there, and neither is read out
  const page = scopa('3d', { selectedAI: 'claude' });
  expect(page).toMatch(/<span class="[^"]*" aria-hidden="true"><img [^>]*data-shown="soft"[^>]*><img [^>]*data-shown="soft"[^>]*><\/span>/);
  expect(page.match(/<img [^>]*data-shown[^>]*>/g)!.every((img) => img.includes('alt=""'))).toBe(true);
});

it('keeps a dropdown within the card, however long the name of a model is', () => {
  // A <select> is as wide as its longest option unless it is told not to be: "Gemini 2.5 Flash Lite Preview 09-2025 ($0.1 · $0.4 /M)"
  // made the page of a phone scroll sideways. There is no layout here to measure, only the rule that prevents it.
  const css = readFileSync(join(__dirname, 'OpponentSeat.module.css'), 'utf8');
  const [, rule] = /\n\.withModel select \{([^}]+)\}/.exec(css)!;
  expect(rule).toContain('width: 100%');
  expect(rule).toContain('min-width: 0');
  // Safari: the page must not grow with the text inside either
  expect(rule).toContain('overflow: hidden');
  // ... and the columns it lies in must not grow with it
  expect(/\n\.withModel \{([^}]+)\}/.exec(css)![1]).toMatch(/grid-template-columns: .*minmax\(0, 1fr\)/);
});

it('lets watch mode put the caption above the category when there is one dropdown alone', () => {
  // The rules for one dropdown alone (free AI) once weighed more than those of watch mode, where the seat is half as wide: "Player 1" lay under the category
  const css = readFileSync(join(__dirname, 'OpponentSeat.module.css'), 'utf8');
  const alone = css.match(/^.*:only-child\)+ \.(label|head).*$/gm);
  // The compact rules (a name alone, Apple Intelligence) weigh nothing; the Free AI's dropdown alone
  // has the line layout of the free models with buttons (2026-12-31), the same column watch mode gives
  expect(alone).toEqual([
    '.withModel:has(.models > select:only-child) .head select {',
    '.withModel:where(:has(.models > span:only-child)) .label {',
    '.withModel:where(:has(.models > span:only-child)) .head select {',
  ]);
  const freeAI = css.slice(css.indexOf('.withModel:has(.models > select:only-child) .head select {'));
  expect(freeAI.slice(0, freeAI.indexOf('}'))).toContain('grid-column: 2 / -1;');
  expect(css).toMatch(/\.narrow\.withModel \.label,\s*\.narrow\.withModel \.head select \{\s*grid-column: 2 \/ -1;/);
});
