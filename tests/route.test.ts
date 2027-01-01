import Anthropic from '@anthropic-ai/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXAMPLE_ANALYSIS } from '@/lib/example';
import { jpeg } from './helpers/jpeg';

const ai = vi.hoisted(() => ({ reader: vi.fn(), readPhoto: vi.fn() }));
vi.mock('@/lib/ai', () => ai);

const { POST } = await import('@/app/api/analyze/route');

let visitor = 0;
/** A request as the page sends it. Each one comes from a new address unless told otherwise. */
function request(over: { body?: Uint8Array | string; headers?: Record<string, string | null>; ip?: string } = {}) {
  const headers = new Headers({ origin: 'https://tool.test', host: 'tool.test', 'content-type': 'image/jpeg', 'x-forwarded-for': over.ip ?? `10.0.${Math.floor(visitor / 250)}.${visitor++ % 250}` });
  for (const [key, value] of Object.entries(over.headers ?? {})) value === null ? headers.delete(key) : headers.set(key, value);
  return new Request('https://tool.test/api/analyze', { method: 'POST', headers, body: (over.body ?? jpeg(1200, 900)) as BodyInit });
}
const body = async (response: Response) => (await response.json()) as { analysis?: unknown; problem?: string; error?: { code: string; message: string } };
const good = { ok: true as const, analysis: EXAMPLE_ANALYSIS, usage: { input: 2000, output: 800 }, model: 'claude-opus-5-6' };
const apiError = (status: number) => Anthropic.APIError.generate(status, { type: 'error', error: { type: 'x', message: 'x' } }, 'x', new Headers());

beforeEach(() => {
  vi.stubEnv('TECHPACK_MOCK', '');
  vi.stubEnv('TECHPACK_AI', '');
  vi.stubEnv('VERCEL_ENV', '');
  ai.reader.mockReset().mockResolvedValue({ via: 'anthropic', model: 'claude-opus-5-6' });
  ai.readPhoto.mockReset().mockResolvedValue(good);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('POST /api/analyze: who may call it and with what', () => {
  it('answers only the page itself', async () => {
    for (const headers of [{ origin: null }, { origin: 'https://elsewhere.test' }, { origin: 'not a url' }, { origin: 'null' }]) {
      const response = await POST(request({ headers }));
      expect(response.status).toBe(403);
      expect((await body(response)).error!.code).toBe('forbidden');
    }
    expect(ai.readPhoto).not.toHaveBeenCalled();
  });

  it('trusts the forwarded host when it sits behind a proxy', async () => {
    const response = await POST(request({ headers: { host: 'internal:3000', 'x-forwarded-host': 'tool.test' } }));
    expect(response.status).toBe(200);
  });

  it('takes JPEG only', async () => {
    const response = await POST(request({ headers: { 'content-type': 'image/png' } }));
    expect(response.status).toBe(400);
    expect((await body(response)).error!.code).toBe('bad_photo');
  });

  it('refuses bytes that are not a JPEG, whatever the label says', async () => {
    for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'GIF89a.....................', '']) {
      const response = await POST(request({ body: bad }));
      expect(response.status, bad.slice(0, 10)).toBe(400);
    }
    expect(ai.readPhoto).not.toHaveBeenCalled();
  });

  it('refuses pictures that are tiny or huge', async () => {
    expect((await POST(request({ body: jpeg(100, 900) }))).status).toBe(400);
    expect((await POST(request({ body: jpeg(4000, 3000) }))).status).toBe(400);
    expect((await POST(request({ body: jpeg(2600, 120) }))).status).toBe(200);
  });

  it('refuses a body that is too large, by its header or by its real size', async () => {
    const declared = await POST(request({ headers: { 'content-length': '9000000' } }));
    expect(declared.status).toBe(413);
    const large = new Uint8Array(3_600_000);
    large.set(jpeg(1200, 900));
    const real = await POST(request({ body: large, headers: { 'content-length': '10' } }));
    expect(real.status).toBe(413);
    expect(ai.readPhoto).not.toHaveBeenCalled();
  });

  it('never lets an answer be cached', async () => {
    expect((await POST(request())).headers.get('cache-control')).toBe('no-store');
    expect((await POST(request({ headers: { origin: null } }))).headers.get('cache-control')).toBe('no-store');
  });
});

describe('POST /api/analyze: limits', () => {
  it('slows one visitor down after five photos in ten minutes, and tells them when to come back', async () => {
    for (let i = 0; i < 5; i++) expect((await POST(request({ ip: '203.0.113.7' }))).status).toBe(200);
    const sixth = await POST(request({ ip: '203.0.113.7' }));
    expect(sixth.status).toBe(429);
    expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await body(sixth)).error!.code).toBe('slow_down');
    expect((await POST(request({ ip: '203.0.113.8' }))).status).toBe(200); // someone else is not affected
    expect(ai.readPhoto).toHaveBeenCalledTimes(6);
  });

  it('uses the first address in the forwarded list', async () => {
    for (let i = 0; i < 5; i++) await POST(request({ ip: `198.51.100.9, 10.1.1.${i}` }));
    expect((await POST(request({ ip: '198.51.100.9, 10.9.9.9' }))).status).toBe(429);
  });
});

describe('POST /api/analyze: the reading', () => {
  it('returns the reading, and sends the photo to the reader as base64', async () => {
    const photo = jpeg(1200, 900);
    const response = await POST(request({ body: photo }));
    expect(response.status).toBe(200);
    expect((await body(response)).analysis).toEqual(EXAMPLE_ANALYSIS);
    expect(ai.readPhoto.mock.calls[0][1]).toBe(Buffer.from(photo).toString('base64'));
  });

  it('says what the photo shows instead when it is not a garment', async () => {
    ai.readPhoto.mockResolvedValue({ ...good, analysis: { ...EXAMPLE_ANALYSIS, is_garment: false, problem: 'This looks like a photo of a dog.' } });
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({ analysis: null, problem: 'This looks like a photo of a dog.' });
  });

  it('tries once more when the answer came back in the wrong shape, and only then', async () => {
    ai.readPhoto.mockResolvedValueOnce({ ok: false, reason: 'bad_shape' }).mockResolvedValueOnce(good);
    expect((await POST(request())).status).toBe(200);
    expect(ai.readPhoto).toHaveBeenCalledTimes(2);

    ai.readPhoto.mockReset().mockResolvedValue({ ok: false, reason: 'bad_shape' });
    const failed = await POST(request());
    expect(failed.status).toBe(502);
    expect(ai.readPhoto).toHaveBeenCalledTimes(2);

    ai.readPhoto.mockReset().mockRejectedValueOnce(new SyntaxError('Unexpected end of JSON input')).mockResolvedValueOnce(good);
    expect((await POST(request())).status).toBe(200);
  });

  it('does not retry a refusal or a cut-off answer', async () => {
    ai.readPhoto.mockResolvedValue({ ok: false, reason: 'refused' });
    const refused = await POST(request());
    expect(refused.status).toBe(422);
    expect((await body(refused)).error!.code).toBe('refused');
    ai.readPhoto.mockResolvedValue({ ok: false, reason: 'cut_short' });
    expect((await POST(request())).status).toBe(502);
    expect(ai.readPhoto).toHaveBeenCalledTimes(2);
  });

  it('turns the reader’s errors into plain answers, without leaking details', async () => {
    const cases: [unknown, number, string][] = [
      [apiError(429), 503, 'busy'],
      [apiError(529), 503, 'busy'],
      [apiError(500), 503, 'busy'],
      [apiError(402), 503, 'out_of_credit'],
      [apiError(401), 503, 'not_configured'],
      [apiError(403), 503, 'not_configured'],
      [apiError(400), 502, 'failed'],
      [new Anthropic.APIConnectionError({ message: 'socket hang up secret-host' }), 503, 'busy'],
      [new Anthropic.APIConnectionTimeoutError(), 503, 'busy'],
      [new Anthropic.CredentialsError('no sign-in found in /home/someone/.config/secret-host'), 503, 'not_configured'],
    ];
    for (const [error, status, code] of cases) {
      ai.readPhoto.mockReset().mockRejectedValue(error);
      const response = await POST(request());
      const json = await body(response);
      expect([response.status, json.error!.code], code).toEqual([status, code]);
      expect(JSON.stringify(json)).not.toMatch(/secret-host|stack|sk-/);
      expect(ai.readPhoto, code).toHaveBeenCalledTimes(1);
    }
  });

  it('says so when no reader is set up, or when it is switched off', async () => {
    ai.reader.mockResolvedValue(null);
    const none = await POST(request());
    expect(none.status).toBe(503);
    expect((await body(none)).error!.code).toBe('not_configured');
    ai.reader.mockResolvedValue({ via: 'anthropic', model: 'x' });
    vi.stubEnv('TECHPACK_AI', 'off');
    expect((await POST(request())).status).toBe(503);
    expect(ai.readPhoto).not.toHaveBeenCalled();
  });

  it('logs the outcome but never the photo or the visitor’s address', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await POST(request({ ip: '192.0.2.44' }));
    const lines = log.mock.calls.map((call) => String(call[0])).join('\n');
    expect(lines).toMatch(/"evt":"analyze"/);
    expect(lines).not.toMatch(/192\.0\.2\.44/);
    expect(lines).not.toMatch(/\/9j\//); // the start of every base64 JPEG
    expect(lines.length).toBeLessThan(600);
  });
});

describe('POST /api/analyze: trying the page out without AI', () => {
  it('returns the example reading in mock mode', async () => {
    vi.stubEnv('TECHPACK_MOCK', '1');
    vi.useFakeTimers();
    const pending = POST(request());
    await vi.advanceTimersByTimeAsync(1000);
    const response = await pending;
    vi.useRealTimers();
    expect(response.status).toBe(200);
    expect((await body(response)).analysis).toEqual(EXAMPLE_ANALYSIS);
    expect(ai.reader).not.toHaveBeenCalled();
  });

  it('never uses mock mode on the live site', async () => {
    vi.stubEnv('TECHPACK_MOCK', '1');
    vi.stubEnv('VERCEL_ENV', 'production');
    await POST(request());
    expect(ai.reader).toHaveBeenCalled();
    expect(ai.readPhoto).toHaveBeenCalled();
  });
});
