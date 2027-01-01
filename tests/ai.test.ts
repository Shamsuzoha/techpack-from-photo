import type Anthropic from '@anthropic-ai/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXAMPLE_ANALYSIS } from '@/lib/example';

const oidc = vi.hoisted(() => ({ token: vi.fn<() => Promise<string>>() }));
vi.mock('@vercel/oidc', () => ({ getVercelOidcToken: oidc.token }));

const { reader, readPhoto } = await import('@/lib/ai');

beforeEach(() => {
  vi.stubEnv('ANTHROPIC_BASE_URL', undefined);
  vi.stubEnv('ANTHROPIC_API_KEY', undefined);
  vi.stubEnv('ANTHROPIC_AUTH_TOKEN', undefined);
  oidc.token.mockReset();
  oidc.token.mockRejectedValue(new Error('not on Vercel'));
});

afterEach(() => { vi.unstubAllEnvs(); });

describe('choosing how to reach the photo reader', () => {
  it('goes straight to Anthropic when there is an Anthropic key, with Opus 5.6 and fallbacks', async () => {
    const r = (await reader({ ANTHROPIC_API_KEY: 'sk-test', AI_GATEWAY_API_KEY: 'gw-test' }))!;
    expect(r).toMatchObject({ via: 'anthropic', model: 'claude-opus-5-6', fallbacks: true, effort: 'medium' });
    expect(r.client.baseURL).toBe('https://api.anthropic.com');
    expect(oidc.token).not.toHaveBeenCalled();
  });

  it('goes straight to Anthropic without a key when asked to, leaving the sign-in to the SDK', async () => {
    for (const env of [{ TECHPACK_AI: 'anthropic' }, { ANTHROPIC_PROFILE: 'default' }, { ANTHROPIC_AUTH_TOKEN: 'token', AI_GATEWAY_API_KEY: 'gw-test' }]) {
      const r = (await reader(env))!;
      expect(r).toMatchObject({ via: 'anthropic', model: 'claude-opus-5-6', fallbacks: true });
      expect(r.client.apiKey).toBeNull();
      expect(r.client.baseURL).toBe('https://api.anthropic.com');
    }
    expect(oidc.token).not.toHaveBeenCalled();
  });

  it('uses the gateway with a gateway key, under the gateway’s name for the model', async () => {
    const r = (await reader({ AI_GATEWAY_API_KEY: 'gw-test' }))!;
    expect(r).toMatchObject({ via: 'gateway', model: 'anthropic/claude-opus-5.6', fallbacks: false });
    expect(r.client.baseURL).toBe('https://ai-gateway.vercel.sh');
    expect(oidc.token).not.toHaveBeenCalled();
  });

  it('signs in with the deployment’s own identity on Vercel', async () => {
    oidc.token.mockResolvedValue('oidc-token');
    const r = (await reader({}))!;
    expect(r.via).toBe('gateway');
    expect(r.client.apiKey).toBe('oidc-token');
  });

  it('gives nothing when there is no way in', async () => {
    expect(await reader({})).toBeNull();
    oidc.token.mockResolvedValue('');
    expect(await reader({})).toBeNull();
  });

  it('picks the model and the effort from the settings', async () => {
    expect(await reader({ ANTHROPIC_API_KEY: 'k', TECHPACK_MODEL: 'sonnet' })).toMatchObject({ model: 'claude-sonnet-5-6', fallbacks: true });
    expect(await reader({ ANTHROPIC_API_KEY: 'k', TECHPACK_MODEL: 'haiku', TECHPACK_EFFORT: 'low' })).toMatchObject({ model: 'claude-haiku-5-5', fallbacks: false, effort: 'low' });
    expect(await reader({ AI_GATEWAY_API_KEY: 'k', TECHPACK_MODEL: 'haiku' })).toMatchObject({ model: 'anthropic/claude-haiku-5.5' });
    expect(await reader({ AI_GATEWAY_API_KEY: 'k', TECHPACK_MODEL: ' sonnet ' })).toMatchObject({ model: 'anthropic/claude-sonnet-5.6' });
    expect(await reader({ ANTHROPIC_API_KEY: 'k', TECHPACK_EFFORT: 'extreme' })).toMatchObject({ effort: 'medium' });
  });

  it('passes a full model name through as written, without fallbacks it cannot vouch for', async () => {
    expect(await reader({ ANTHROPIC_API_KEY: 'k', TECHPACK_MODEL: 'claude-opus-5-5' })).toMatchObject({ model: 'claude-opus-5-5', fallbacks: false });
  });

  it('lets fallbacks be switched off directly, and on through the gateway', async () => {
    expect(await reader({ ANTHROPIC_API_KEY: 'k', TECHPACK_FALLBACKS: 'off' })).toMatchObject({ fallbacks: false });
    expect(await reader({ AI_GATEWAY_API_KEY: 'k', TECHPACK_FALLBACKS: 'on' })).toMatchObject({ fallbacks: true });
    expect(await reader({ AI_GATEWAY_API_KEY: 'k', TECHPACK_FALLBACKS: 'on', TECHPACK_MODEL: 'haiku' })).toMatchObject({ fallbacks: false });
  });
});

describe('one reading of a photo', () => {
  const answer = (over: Record<string, unknown> = {}) => ({
    stop_reason: 'end_turn', parsed_output: EXAMPLE_ANALYSIS, model: 'claude-opus-5-6', usage: { input_tokens: 2100, output_tokens: 900 }, ...over,
  });
  function fake(result: unknown) {
    const plain = vi.fn().mockResolvedValue(result);
    const beta = vi.fn().mockResolvedValue(result);
    const client = { messages: { parse: plain }, beta: { messages: { parse: beta } } } as unknown as Anthropic;
    return { client, plain, beta };
  }
  const using = (client: Anthropic, fallbacks: boolean, via: 'anthropic' | 'gateway' = 'anthropic') => ({ client, via, model: 'claude-opus-5-6', fallbacks, effort: 'medium' as const });

  it('sends the photo as a JPEG with the instructions, and asks for the enforced shape', async () => {
    const { client, plain, beta } = fake(answer());
    const result = await readPhoto(using(client, false), 'QUJD');
    expect(result).toMatchObject({ ok: true, model: 'claude-opus-5-6', usage: { input: 2100, output: 900 } });
    expect(beta).not.toHaveBeenCalled();
    const request = plain.mock.calls[0][0];
    expect(request.model).toBe('claude-opus-5-6');
    expect(request.max_tokens).toBeGreaterThanOrEqual(4000);
    expect(request.system).toMatch(/tech pack/);
    expect(request.messages).toHaveLength(1);
    expect(request.messages[0].content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } });
    expect(request.messages[0].content[1].type).toBe('text');
    expect(request.output_config.effort).toBe('medium');
    expect(request.output_config.format.type).toBe('json_schema');
  });

  it('leaves out the settings the current models refuse', async () => {
    const { client, plain } = fake(answer());
    await readPhoto(using(client, false), 'QUJD');
    const request = plain.mock.calls[0][0];
    for (const key of ['thinking', 'temperature', 'top_p', 'top_k', 'tool_choice', 'fallbacks', 'betas', 'providerOptions']) expect(key in request, key).toBe(false);
  });

  it('keeps a gateway request with Anthropic itself, as the privacy page promises', async () => {
    for (const fallbacks of [false, true]) {
      const { client, plain, beta } = fake(answer());
      await readPhoto(using(client, fallbacks, 'gateway'), 'QUJD');
      const request = (fallbacks ? beta : plain).mock.calls[0][0];
      expect(request.providerOptions).toEqual({ gateway: { only: ['anthropic'] } });
    }
  });

  it('asks Anthropic to retry a declined request on another model when fallbacks are on', async () => {
    const { client, plain, beta } = fake(answer());
    await readPhoto(using(client, true), 'QUJD');
    expect(plain).not.toHaveBeenCalled();
    const request = beta.mock.calls[0][0];
    expect(request.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(request.fallbacks).toBe('default');
    expect(request.output_config.format.type).toBe('json_schema');
  });

  it('cleans the answer before handing it on', async () => {
    const { client } = fake(answer({ parsed_output: { ...EXAMPLE_ANALYSIS, style_name: 'x'.repeat(500), fabric: { ...EXAMPLE_ANALYSIS.fabric, weight_gsm: 99999 } } }));
    const result = await readPhoto(using(client, false), 'QUJD');
    expect(result.ok && result.analysis.style_name.length).toBe(50);
    expect(result.ok && result.analysis.fabric.weight_gsm).toBe(600);
  });

  it('reads the stop reason before the content', async () => {
    const outcome = async (over: Record<string, unknown>) => readPhoto(using(fake(answer(over)).client, false), 'QUJD');
    expect(await outcome({ stop_reason: 'refusal' })).toEqual({ ok: false, reason: 'refused' });
    expect(await outcome({ stop_reason: 'refusal', parsed_output: EXAMPLE_ANALYSIS })).toEqual({ ok: false, reason: 'refused' });
    expect(await outcome({ stop_reason: 'max_tokens' })).toEqual({ ok: false, reason: 'cut_short' });
    expect(await outcome({ stop_reason: 'schema_enforcement_failed' })).toEqual({ ok: false, reason: 'bad_shape' });
    expect(await outcome({ stop_reason: 'end_turn', parsed_output: null })).toEqual({ ok: false, reason: 'bad_shape' });
    expect(await outcome({ stop_reason: 'tool_use' })).toEqual({ ok: false, reason: 'bad_shape' });
  });

  it('lets the SDK’s own errors through to the caller', async () => {
    const client = { messages: { parse: vi.fn().mockRejectedValue(new Error('network down')) } } as unknown as Anthropic;
    await expect(readPhoto(using(client, false), 'QUJD')).rejects.toThrow('network down');
  });
});
