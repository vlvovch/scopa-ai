// The free-AI proxy's chat request (OpenAI or OpenRouter) and the answer it
// passes back in the shape the clients read.
import { describe, it, expect } from 'vitest';
import { chatRequestBody, moveFromChatCompletion, FREE_AI_MODELS } from './chat.js';

// The app's move schema (src/ai/moveSchema.ts), outside this package's sources
const MOVE_JSON_SCHEMA = {
  type: 'object',
  properties: { moveIndex: { type: 'integer' }, reasoning: { type: 'string' } },
  required: ['moveIndex', 'reasoning'],
};

const request = {
  systemInstruction: 'You play Scopa.',
  contents: [
    { role: 'user' as const, parts: [{ text: 'Turn 1.' }] },
    { role: 'model' as const, parts: [{ text: '{"moveIndex":0,"reasoning":"x"}' }] },
    { role: 'user' as const, parts: [{ text: 'Turn ' }, { text: '2.' }] },
  ],
  responseJsonSchema: MOVE_JSON_SCHEMA,
  gameId: 'g1',
  model: 'gpt-6.2-sol',
};

describe('chatRequestBody', () => {
  it('sends the instruction first and the conversation as chat turns', () => {
    const body = chatRequestBody({ ...request, useThinking: true }, 'openai', 'gpt-6.2-sol');
    expect(body.model).toBe('gpt-6.2-sol');
    expect(body.messages).toEqual([
      { role: 'system', content: 'You play Scopa.' },
      { role: 'user', content: 'Turn 1.' },
      { role: 'assistant', content: '{"moveIndex":0,"reasoning":"x"}' },
      { role: 'user', content: 'Turn 2.' },
    ]);
  });

  it('asks for a strict move schema, closed to other fields', () => {
    const body = chatRequestBody(request, 'openrouter', 'openai/gpt-6.2-sol');
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema).toMatchObject({ ...MOVE_JSON_SCHEMA, additionalProperties: false });
  });

  it('thinks at medium for a choice and low for a forced move, in each service\'s words', () => {
    expect(chatRequestBody({ ...request, useThinking: true }, 'openai', 'm')).toMatchObject({ reasoning_effort: 'medium', max_completion_tokens: 4096 });
    expect(chatRequestBody({ ...request, useThinking: false }, 'openai', 'm')).toMatchObject({ reasoning_effort: 'low' });
    expect(chatRequestBody({ ...request, useThinking: true }, 'openrouter', 'm')).toMatchObject({ reasoning: { effort: 'medium' }, max_tokens: 4096 });
    expect(chatRequestBody(request, 'openrouter', 'm')).toMatchObject({ reasoning: { effort: 'low' } });
    expect(chatRequestBody(request, 'openai', 'm')).not.toHaveProperty('reasoning');
    expect(chatRequestBody(request, 'openrouter', 'm')).not.toHaveProperty('reasoning_effort');
  });

  it('knows GPT-6.2 Sol under both services\' ids', () => {
    expect(FREE_AI_MODELS['gpt-6.2-sol']).toEqual({ openai: 'gpt-6.2-sol', openrouter: 'openai/gpt-6.2-sol' });
  });
});

describe('moveFromChatCompletion', () => {
  it('passes the answer on with Gemini\'s usage names, thinking apart from the answer', () => {
    const move = moveFromChatCompletion({
      choices: [{ message: { content: '{"moveIndex":1,"reasoning":"y"}' } }],
      usage: { prompt_tokens: 900, completion_tokens: 300, total_tokens: 1200, prompt_tokens_details: { cached_tokens: 512 }, completion_tokens_details: { reasoning_tokens: 220 } },
    });
    expect(move).toEqual({
      text: '{"moveIndex":1,"reasoning":"y"}',
      usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 80, thoughtsTokenCount: 220, totalTokenCount: 1200, cachedContentTokenCount: 512 },
    });
  });

  it('gives an empty text for an answer without content, which the client reports as empty', () => {
    expect(moveFromChatCompletion({}).text).toBe('');
    expect(moveFromChatCompletion({ choices: [{ message: { content: null } }] }).text).toBe('');
  });
});
