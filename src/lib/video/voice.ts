import { elevenLabsKey } from "@/lib/env";

/**
 * Voiceovers from ElevenLabs. Merismos's own key; each one counts as a run
 * towards the business's daily limit. The audio goes straight back to the
 * browser and isn't stored.
 */

const API = "https://api.elevenlabs.io";
const MAX_AUDIO_BYTES = 6 * 1024 * 1024;

export class VoiceError extends Error {}

let cachedVoice: string | null = null;

/** ELEVENLABS_VOICE_ID when set, otherwise the first of ElevenLabs's ready-made voices. */
async function voiceId(key: string): Promise<string> {
  const configured = process.env.ELEVENLABS_VOICE_ID?.trim();
  if (configured) return configured;
  if (cachedVoice) return cachedVoice;
  const response = await fetch(`${API}/v2/voices?category=premade&page_size=10`, { headers: { "xi-api-key": key }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw await voiceError(response);
  const body = (await response.json().catch(() => null)) as { voices?: { voice_id?: unknown }[] } | null;
  const first = body?.voices?.find((voice) => typeof voice.voice_id === "string" && voice.voice_id.length > 0);
  if (!first) throw new VoiceError("ElevenLabs returned no voices. Set ELEVENLABS_VOICE_ID to a voice from your ElevenLabs Voices page.");
  cachedVoice = first.voice_id as string;
  return cachedVoice;
}

/** Says the text; returns MP3 bytes. */
export async function speak(text: string): Promise<ArrayBuffer> {
  const key = elevenLabsKey();
  if (!key) throw new VoiceError("Voiceovers need ELEVENLABS_API_KEY in Vercel.");
  const voice = await voiceId(key);
  const response = await fetch(`${API}/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_multilingual_v2" }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw await voiceError(response);
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("json") || type.includes("text/")) throw await voiceError(response);
  const audio = await response.arrayBuffer();
  if (audio.byteLength === 0) throw new VoiceError("ElevenLabs sent back no audio. Try again.");
  if (audio.byteLength > MAX_AUDIO_BYTES) throw new VoiceError("The voiceover came back too long. Shorten it and try again.");
  return audio;
}

async function voiceError(response: Response): Promise<VoiceError> {
  if (response.status === 401) return new VoiceError("ElevenLabs refused the key. Check ELEVENLABS_API_KEY in Vercel.");
  if (response.status === 429) return new VoiceError("ElevenLabs is busy, or the plan's characters have run out. Try again later.");
  const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  const detail = body?.detail;
  const message =
    typeof detail === "string" ? detail
    : detail && typeof detail === "object" && "message" in detail && typeof detail.message === "string" ? detail.message
    : Array.isArray(detail) && typeof detail[0]?.msg === "string" ? detail[0].msg
    : `status ${response.status}`;
  if (response.status === 404 && process.env.ELEVENLABS_VOICE_ID) return new VoiceError("ElevenLabs doesn't know the voice in ELEVENLABS_VOICE_ID. Copy a voice ID from your ElevenLabs Voices page.");
  return new VoiceError(`ElevenLabs said: ${message.replace(/\s+/g, " ").slice(0, 200)}`);
}
