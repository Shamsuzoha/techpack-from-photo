// Sends one photo to Claude and gets a checked reading back.
//
// Two ways in, picked by what the environment holds:
//   straight to Anthropic   with ANTHROPIC_API_KEY, or with TECHPACK_AI=anthropic and the
//                           sign-in that `ant auth login` saved on this machine
//   Vercel AI Gateway       with AI_GATEWAY_API_KEY or, on Vercel, with the deployment's
//                           own identity (no key to keep)
// Both use Anthropic's own SDK; only the address and the model name differ.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { getVercelOidcToken } from '@vercel/oidc';
import type { Analysis } from './analysis';
import { AnalysisSchema, sanitize } from './analysis';
import { REQUEST, SYSTEM } from './prompt';

const GATEWAY = 'https://ai-gateway.vercel.sh';
// fallbacks: whether Anthropic can re-run a declined request on another model for us.
const MODELS = {
  opus: { direct: 'claude-opus-5-6', gateway: 'anthropic/claude-opus-5.6', fallbacks: true },
  sonnet: { direct: 'claude-sonnet-5-6', gateway: 'anthropic/claude-sonnet-5.6', fallbacks: true },
  haiku: { direct: 'claude-haiku-5-5', gateway: 'anthropic/claude-haiku-5.5', fallbacks: false },
} as const;
const EFFORTS = ['low', 'medium', 'high'] as const;

export interface Reader { client: Anthropic; via: 'anthropic' | 'gateway'; model: string; fallbacks: boolean; effort: (typeof EFFORTS)[number] }

/** The reader this environment can run, or null when no credentials are set. */
export async function reader(env: Record<string, string | undefined> = process.env): Promise<Reader | null> {
  const choice = (env.TECHPACK_MODEL || 'opus').trim();
  const known = choice in MODELS ? MODELS[choice as keyof typeof MODELS] : null;
  const effort = EFFORTS.find((e) => e === env.TECHPACK_EFFORT) ?? 'medium';
  // The model thinks first and nothing arrives until the whole answer is ready, so one reading can take over a minute.
  const options = { timeout: 120_000, maxRetries: 1 };
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE || env.TECHPACK_AI === 'anthropic') {
    // Without a key here, the SDK looks for credentials itself when the first request is made.
    const client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, ...options }) : new Anthropic(options);
    return { client, via: 'anthropic', model: known?.direct ?? choice, fallbacks: env.TECHPACK_FALLBACKS !== 'off' && (known?.fallbacks ?? false), effort };
  }
  let key = env.AI_GATEWAY_API_KEY;
  if (!key) {
    try { key = await getVercelOidcToken(); } catch { return null; }
  }
  if (!key) return null;
  // Fallbacks are an Anthropic beta. They are left off through the gateway unless TECHPACK_FALLBACKS=on says it accepts them.
  return { client: new Anthropic({ apiKey: key, baseURL: GATEWAY, ...options }), via: 'gateway', model: known?.gateway ?? choice, fallbacks: env.TECHPACK_FALLBACKS === 'on' && (known?.fallbacks ?? false), effort };
}

export type Reading =
  | { ok: true; analysis: Analysis; usage: { input: number; output: number }; model: string }
  | { ok: false; reason: 'refused' | 'cut_short' | 'bad_shape' };

/** One attempt at reading a photo. Throws the SDK's own errors for anything that went wrong on the way. */
export async function readPhoto({ client, via, model, fallbacks, effort }: Reader, jpegBase64: string): Promise<Reading> {
  // The gateway can hand a Claude request to other companies that host the model. The privacy page
  // says Anthropic reads the photo, so the request is kept with Anthropic and fails rather than moves.
  const routing = via === 'gateway' ? { providerOptions: { gateway: { only: ['anthropic'] } } } : {};
  const common = {
    ...routing,
    model,
    max_tokens: 10_000, // room for the thinking as well as the answer; only what is used is paid for
    system: SYSTEM,
    messages: [{
      role: 'user' as const,
      content: [
        { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: jpegBase64 } },
        { type: 'text' as const, text: REQUEST },
      ],
    }],
  };
  const message = fallbacks
    ? await client.beta.messages.parse({ ...common, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort, format: betaZodOutputFormat(AnalysisSchema) } })
    : await client.messages.parse({ ...common, output_config: { effort, format: zodOutputFormat(AnalysisSchema) } });

  // Read the stop reason before the content: anything but a clean finish has no usable answer.
  if (message.stop_reason === 'refusal') return { ok: false, reason: 'refused' };
  if (message.stop_reason === 'max_tokens') return { ok: false, reason: 'cut_short' };
  if (message.stop_reason !== 'end_turn' || !message.parsed_output) return { ok: false, reason: 'bad_shape' };
  return {
    ok: true,
    analysis: sanitize(message.parsed_output),
    usage: { input: message.usage.input_tokens, output: message.usage.output_tokens },
    model: message.model,
  };
}
