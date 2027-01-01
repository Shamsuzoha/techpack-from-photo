// POST /api/analyze: a JPEG in, a first-draft reading of the garment out.
// The photo is passed to the AI and then forgotten: nothing is stored or logged.
import Anthropic from '@anthropic-ai/sdk';
import { reader, readPhoto } from '@/lib/ai';
import { EXAMPLE_ANALYSIS } from '@/lib/example';
import { jpegSize } from '@/lib/jpeg';
import { RateLimiter } from '@/lib/ratelimit';

export const maxDuration = 200;

const MAX_BYTES = 3_500_000;
const MAX_EDGE = 2600;
const MIN_EDGE = 120;
// One visitor: 5 photos in ten minutes, 30 in a day. Everyone together, on this server instance: 400 in a day.
const perVisitor = new RateLimiter([{ limit: 5, ms: 10 * 60_000 }, { limit: 30, ms: 24 * 3_600_000 }]);
const everyone = new RateLimiter([{ limit: 400, ms: 24 * 3_600_000 }]);

const MESSAGES = {
  forbidden: [403, 'This address only answers the tech pack page itself.'],
  bad_photo: [400, "That file isn't a photo we can read. Try a JPG or PNG."],
  too_big: [413, 'That photo is too large. Try a smaller one.'],
  slow_down: [429, 'That is a lot of photos in a short time. Wait a few minutes and try again.'],
  not_configured: [503, "The photo reader isn't switched on here. You can still build the tech pack by hand."],
  out_of_credit: [503, 'The photo reader has used up its allowance for now. You can still build the tech pack by hand: everything else works.'],
  busy: [503, 'The photo reader is busy. Try again in a minute.'],
  refused: [422, 'The photo reader declined this picture. Try a photo that shows only the garment.'],
  failed: [502, "The photo reader couldn't make sense of that picture. Try again, or use a clearer photo."],
} as const;
type Code = keyof typeof MESSAGES;

const fail = (code: Code, headers: Record<string, string> = {}) =>
  Response.json({ error: { code, message: MESSAGES[code][1] } }, { status: MESSAGES[code][0], headers: { 'Cache-Control': 'no-store', ...headers } });

/** Browsers say where a request comes from. Only the page itself may call this. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

function log(fields: Record<string, unknown>) {
  console.log(JSON.stringify({ evt: 'analyze', ...fields }));
}

function codeFor(error: unknown): Code {
  if (error instanceof Anthropic.CredentialsError) return 'not_configured';
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'busy';
  if (error instanceof Anthropic.APIConnectionError) return 'busy';
  if (error instanceof Anthropic.RateLimitError) return 'busy';
  if (error instanceof Anthropic.PaymentRequiredError) return 'out_of_credit';
  if (error instanceof Anthropic.AuthenticationError) return 'not_configured';
  if (error instanceof Anthropic.PermissionDeniedError) return 'not_configured';
  if (error instanceof Anthropic.APIError) return typeof error.status === 'number' && error.status >= 500 ? 'busy' : 'failed';
  return 'failed';
}

export async function POST(request: Request) {
  const started = Date.now();
  if (!sameOrigin(request)) return fail('forbidden');
  if (!(request.headers.get('content-type') ?? '').startsWith('image/jpeg')) return fail('bad_photo');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) return fail('too_big');

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const visitor = perVisitor.check(ip);
  if (!visitor.ok) return fail('slow_down', { 'Retry-After': String(visitor.retryAfter) });

  let bytes: Uint8Array;
  try { bytes = new Uint8Array(await request.arrayBuffer()); } catch { return fail('bad_photo'); }
  if (bytes.length > MAX_BYTES) return fail('too_big');
  const size = jpegSize(bytes);
  if (!size || Math.max(size.width, size.height) > MAX_EDGE || Math.min(size.width, size.height) < MIN_EDGE) return fail('bad_photo');

  // For trying the page out without any AI. It never runs on the live site.
  if (process.env.TECHPACK_MOCK === '1' && process.env.VERCEL_ENV !== 'production') {
    await new Promise((resolve) => setTimeout(resolve, 900));
    return Response.json({ analysis: EXAMPLE_ANALYSIS }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const ai = process.env.TECHPACK_AI === 'off' ? null : await reader();
  if (!ai) return fail('not_configured');
  const all = everyone.check('all');
  if (!all.ok) return fail('out_of_credit', { 'Retry-After': String(all.retryAfter) });

  const photo = Buffer.from(bytes).toString('base64');
  try {
    // A second try only when the answer came back in the wrong shape, which resending can fix,
    // and only while there is time left for it.
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (attempt > 1 && Date.now() - started > 40_000) break;
      let reading;
      try {
        reading = await readPhoto(ai, photo);
      } catch (error) {
        // The SDK's own errors go to the handler below; anything else here is an answer that did not parse.
        if (error instanceof Anthropic.APIError || error instanceof Anthropic.CredentialsError) throw error;
        reading = { ok: false as const, reason: 'bad_shape' as const };
      }
      if (reading.ok) {
        log({ ok: true, ms: Date.now() - started, model: reading.model, via: ai.via, in: reading.usage.input, out: reading.usage.output, garment: reading.analysis.is_garment, attempt });
        if (!reading.analysis.is_garment) {
          return Response.json({ analysis: null, problem: reading.analysis.problem || "We couldn't find a garment in that photo." }, { headers: { 'Cache-Control': 'no-store' } });
        }
        return Response.json({ analysis: reading.analysis }, { headers: { 'Cache-Control': 'no-store' } });
      }
      log({ ok: false, ms: Date.now() - started, model: ai.model, via: ai.via, reason: reading.reason, attempt });
      if (reading.reason === 'refused') return fail('refused');
      if (reading.reason === 'cut_short') return fail('failed');
    }
    return fail('failed');
  } catch (error) {
    const code = codeFor(error);
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error(JSON.stringify({ evt: 'analyze_error', code, status, name: error instanceof Error ? error.name : 'unknown', message: error instanceof Error ? error.message.slice(0, 300) : '' }));
    return fail(code);
  }
}
