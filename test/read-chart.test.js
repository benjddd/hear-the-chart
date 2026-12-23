import test from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import { readChart } from '../lib/index.js';

const fake = (finalMessage) => {
  const calls = [];
  return { calls, client: { messages: { stream: (params) => { calls.push(params); return { finalMessage }; } } } };
};
const answer = (text, stop_reason = 'end_turn') => async () => ({ model: 'test-model', stop_reason, content: [{ type: 'text', text }] });

test('sends one image and returns the parsed reading', async () => {
  const { client, calls } = fake(answer('Here it is: {"title":"T","series":[]}'));
  const result = await readChart({ image: 'abc', mediaType: 'image/png', client });
  assert.equal(result.reading.title, 'T');
  assert.equal(result.model, 'test-model');
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].messages[0].content[0].source, { type: 'base64', media_type: 'image/png', data: 'abc' });
});

test('failures carry a code', async () => {
  const code = async (finalMessage) => {
    const err = await readChart({ image: 'abc', client: fake(finalMessage).client }).catch((e) => e);
    return `${err.name}:${err.code}`;
  };
  assert.equal(await code(answer('no json')), 'ChartReadError:failed');
  assert.equal(await code(answer('{"title":"T"}', 'max_tokens')), 'ChartReadError:failed');
  assert.equal(await code(async () => { throw new Anthropic.APIConnectionTimeoutError(); }), 'ChartReadError:timeout');
  const body = { error: { details: { error_code: 'enforced_spend_limit_reached' } } };
  assert.equal(await code(async () => { throw new Anthropic.APIError(429, body, 'limit', new Headers()); }), 'ChartReadError:spend_limit');
});
