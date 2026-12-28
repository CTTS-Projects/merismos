"use client";

import { ActionButton } from "@/components/action-button";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { RunMetaLine } from "@/components/research/shared";
import { cleanColour, contrastRatio, FORMATS, pickRecordingType, speechSeconds, timeline, VIDEO_LIMITS, videoFileName, type VideoFormat, type VideoScene } from "@/lib/video/rules";
import type { VideoScriptsResult } from "@/lib/video/write";
import { drawFrame, type Look } from "./video-draw";

const DEFAULT_LOOK = { background: "#1b1512", text: "#ffffff", accent: "#b5321e" };
type Download = { url: string; name: string; size: number; ext: string };

/** Writes short video ad scripts, shows them as motion text, and records an MP4 in the browser. */
export function VideoMaker({ initial, live, voice, brandLook }: { initial: VideoScriptsResult | null; live: boolean; voice: boolean; brandLook?: typeof DEFAULT_LOOK | null }) {
  // The brand kit's colours when there is one; Merismos's own otherwise.
  const startLook = brandLook ?? DEFAULT_LOOK;
  const [result, setResult] = useState<VideoScriptsResult | null>(initial);
  const [goal, setGoal] = useState(initial?.goal ?? "");
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState(initial?.scripts[0]?.id ?? "v1");
  const [edits, setEdits] = useState<Record<string, VideoScene[]>>({});
  const [format, setFormat] = useState<VideoFormat>("9:16");
  const [colours, setColours] = useState(startLook);
  const [withVoice, setWithVoice] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [playing, setPlaying] = useState<"preview" | "recording" | null>(null);
  const [progress, setProgress] = useState(0);
  const [download, setDownload] = useState<Download | null>(null);
  const [font, setFont] = useState("sans-serif");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const buffers = useRef(new Map<string, AudioBuffer>());
  const stopRef = useRef<(() => void) | null>(null);

  const script = result?.scripts.find((item) => item.id === chosen) ?? result?.scripts[0] ?? null;
  const scenes = script ? edits[script.id] ?? script.scenes : [];
  const voiceBuffer = script && withVoice ? buffers.current.get(script.id) ?? null : null;
  const line = useMemo(() => timeline(scenes, voiceBuffer?.duration ?? null), [scenes, voiceBuffer]);
  const look: Look = useMemo(() => ({ ...colours, font }), [colours, font]);
  const end = useMemo(() => ({ company: result?.company ?? "", cta: script?.cta ?? "", domain: result?.domain ?? "" }), [result, script]);
  const size = FORMATS[format];
  const canVoice = voice && Boolean(result?.saved) && Boolean(script?.voiceover);
  const lowContrast = contrastRatio(colours.background, colours.text) < 4.5;

  useEffect(() => {
    const family = getComputedStyle(document.body).fontFamily;
    if (family) setFont(family);
    document.fonts?.ready.then(() => setFont(getComputedStyle(document.body).fontFamily || "sans-serif")).catch(() => {});
    return () => {
      stopRef.current?.();
      void audioRef.current?.close().catch(() => {});
    };
  }, []);

  // A still of the first scene whenever something changes and nothing is playing.
  useEffect(() => {
    if (playing || !script) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) drawFrame(ctx, Math.min(0.9, line.endStart), line, look, end);
  }, [playing, script, line, look, end, format]);

  useEffect(() => () => { if (download) URL.revokeObjectURL(download.url); }, [download]);

  async function write() {
    setError(null);
    setWriting(true);
    try {
      const response = await fetch("/api/ads/video/write", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ goal }) });
      const body = (await response.json().catch(() => ({}))) as { result?: VideoScriptsResult; error?: string };
      if (!response.ok || !body.result) throw new Error(body.error ?? "Writing the scripts failed. Try again.");
      buffers.current.clear();
      setEdits({});
      setDownload(null);
      setVoiceNote(null);
      setResult(body.result);
      setChosen(body.result.scripts[0]?.id ?? "v1");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Writing the scripts failed. Try again.");
    } finally {
      setWriting(false);
    }
  }

  function audio(): AudioContext {
    if (!audioRef.current || audioRef.current.state === "closed") audioRef.current = new AudioContext();
    return audioRef.current;
  }

  async function loadVoice(): Promise<AudioBuffer | null> {
    if (!script || !result?.saved) return null;
    const cached = buffers.current.get(script.id);
    if (cached) return cached;
    setVoiceLoading(true);
    setVoiceNote(null);
    try {
      const response = await fetch("/api/ads/video/voice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ runId: result.saved.runId, scriptId: script.id }) });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Making the voiceover failed. Try again.");
      }
      const decoded = await audio().decodeAudioData(await response.arrayBuffer());
      buffers.current.set(script.id, decoded);
      return decoded;
    } catch (caught) {
      setVoiceNote(caught instanceof Error ? caught.message : "Making the voiceover failed. Try again.");
      return null;
    } finally {
      setVoiceLoading(false);
    }
  }

  async function run(record: boolean) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !script) return;
    stopRef.current?.();
    setError(null);
    const context = withVoice ? audio() : null;
    await context?.resume().catch(() => {});
    const buffer = withVoice ? await loadVoice() : null;
    if (withVoice && !buffer) return;
    const timed = timeline(scenes, buffer?.duration ?? null);

    let recorder: MediaRecorder | null = null;
    let stream: MediaStream | null = null;
    let discard = false;
    if (record) {
      const type = typeof MediaRecorder === "undefined" ? null : pickRecordingType((mime) => MediaRecorder.isTypeSupported(mime));
      if (!type || typeof canvas.captureStream !== "function") {
        setError("This browser can't record video. Use Chrome, Edge or Safari on a computer.");
        return;
      }
      stream = canvas.captureStream(30);
      if (buffer && context) {
        const destination = context.createMediaStreamDestination();
        destination.stream.getAudioTracks().forEach((track) => stream?.addTrack(track));
        (stream as MediaStream & { _destination?: MediaStreamAudioDestinationNode })._destination = destination;
      }
      const chunks: Blob[] = [];
      recorder = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 128_000 });
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        stream?.getTracks().forEach((track) => track.stop());
        if (discard || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: type.mime.split(";")[0] });
        setDownload({ url: URL.createObjectURL(blob), name: videoFileName(end.company, script.angle, format, type.ext), size: blob.size, ext: type.ext });
      };
      setDownload(null);
      recorder.start(250);
    }

    let source: AudioBufferSourceNode | null = null;
    const delay = 0.15;
    let begin: number;
    const clock = context && buffer ? () => context.currentTime : () => performance.now() / 1000;
    if (context && buffer) {
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      const destination = (stream as (MediaStream & { _destination?: MediaStreamAudioDestinationNode }) | null)?._destination;
      if (destination) source.connect(destination);
      begin = context.currentTime + delay;
      source.start(begin);
    } else begin = clock() + delay;

    let frame = 0;
    let shown = -1;
    const finish = (keep: boolean) => {
      cancelAnimationFrame(frame);
      stopRef.current = null;
      try { source?.stop(); } catch {}
      discard = !keep;
      if (recorder && recorder.state !== "inactive") window.setTimeout(() => recorder?.state !== "inactive" && recorder?.stop(), keep ? 200 : 0);
      setPlaying(null);
      setProgress(keep ? 1 : 0);
    };
    const tick = () => {
      const t = Math.max(0, clock() - begin);
      drawFrame(ctx, t, timed, look, end);
      const step = Math.floor((t / timed.total) * 50);
      if (step !== shown) { shown = step; setProgress(Math.min(1, t / timed.total)); }
      if (t >= timed.total) { drawFrame(ctx, timed.total, timed, look, end); finish(true); return; }
      frame = requestAnimationFrame(tick);
    };
    stopRef.current = () => finish(false);
    setPlaying(record ? "recording" : "preview");
    frame = requestAnimationFrame(tick);
  }

  function editScene(index: number, text: string) {
    if (!script) return;
    const next = scenes.map((scene, at) => (at === index ? { ...scene, text: text.slice(0, VIDEO_LIMITS.sceneText) } : scene));
    setEdits((current) => ({ ...current, [script.id]: next }));
    setDownload(null);
  }

  const busy = playing !== null || voiceLoading;
  return (
    <>
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Video scripts</h2>
            <p>Three short videos with big words on screen, each from a different angle, using only facts you approved. Most people watch with the sound off, so the words work alone.</p>
          </div>
        </div>
        <div className="tool-body">
          <label className="field">
            <span>What should viewers do? (optional)</span>
            <input value={goal} onChange={(event) => setGoal(event.target.value)} maxLength={200} placeholder="Book a call" disabled={writing} />
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <ActionButton className={`button${result?.mode === "live" ? "" : " button-primary"}`} onClick={() => void write()} busy={writing} busyLabel="Writing scripts…" disabled={busy}>
              {result?.mode === "live" ? "Write new scripts" : "Write 3 scripts"} <Icon name="arrowRight" size={16} />
            </ActionButton>
            <span className="muted">{live ? "About 30 seconds. Costs 1–3 cents." : "You'll see examples until your AI key is added."}</span>
          </div>
          {result ? <RunMetaLine meta={result} extra={`${result.scripts.length} scripts`} /> : null}
        </div>
      </section>

      {result && script ? (
        <section className="card video-maker">
          <div className="video-columns">
            <div className="video-settings">
              <div className="channel-kinds" role="radiogroup" aria-label="Script">
                {result.scripts.map((item) => (
                  <label key={item.id} className={item.id === script.id ? "is-on" : undefined}>
                    <input type="radio" name="script" checked={item.id === script.id} onChange={() => { setChosen(item.id); setDownload(null); }} disabled={busy} />
                    {item.angle}
                  </label>
                ))}
              </div>

              {script.unapproved.length ? (
                <p className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span><strong>Check before using.</strong> This script relies on something you haven&rsquo;t approved: {script.unapproved.join("; ")}</span></p>
              ) : null}

              <fieldset className="video-scenes" disabled={busy}>
                <legend>Words on screen</legend>
                {scenes.map((scene, index) => (
                  <label key={index} className="field">
                    <span>Scene {index + 1} · {line.scenes[index] ? `${(line.scenes[index].end - line.scenes[index].start).toFixed(1)} s` : ""}</span>
                    <input value={scene.text} onChange={(event) => editScene(index, event.target.value)} maxLength={VIDEO_LIMITS.sceneText} />
                  </label>
                ))}
                <p className="muted video-note">Then the last card: <strong>{end.company}</strong>, <strong>{script.cta}</strong>{end.domain ? <>, {end.domain}</> : null}.</p>
                {edits[script.id] ? <button className="button button-small" type="button" onClick={() => setEdits((current) => { const next = { ...current }; delete next[script.id]; return next; })}>Undo my changes</button> : null}
              </fieldset>

              <div className="video-voice">
                <label className="check-field">
                  <input type="checkbox" checked={withVoice && canVoice} onChange={(event) => { setWithVoice(event.target.checked); setDownload(null); setVoiceNote(null); }} disabled={!canVoice || busy} />
                  Add the voiceover
                </label>
                <p className="muted video-note">&ldquo;{script.voiceover}&rdquo; About {Math.round(speechSeconds(script.voiceover))} seconds.</p>
                {!voice ? <p className="muted video-note">Voiceovers need <code>ELEVENLABS_API_KEY</code> in Vercel. Without it the video has words only.</p> : !result.saved ? <p className="muted video-note">Write your own scripts first: examples have no voice.</p> : null}
                {withVoice && canVoice ? <p className="muted video-note">Made by ElevenLabs the first time you play or record this script. Counts as one of today&rsquo;s 40 runs.</p> : null}
                {voiceNote ? <p className="form-error" role="alert">{voiceNote}</p> : null}
              </div>

              <div className="video-look">
                <div className="channel-kinds" role="radiogroup" aria-label="Shape">
                  {(Object.keys(FORMATS) as VideoFormat[]).map((key) => (
                    <label key={key} className={key === format ? "is-on" : undefined}>
                      <input type="radio" name="format" checked={key === format} onChange={() => { setFormat(key); setDownload(null); }} disabled={busy} />
                      {FORMATS[key].label}
                    </label>
                  ))}
                </div>
                <div className="video-colours">
                  {(["background", "text", "accent"] as const).map((key) => (
                    <label key={key} className="video-colour">
                      <input type="color" value={colours[key]} onChange={(event) => { setColours((current) => ({ ...current, [key]: cleanColour(event.target.value, startLook[key]) })); setDownload(null); }} disabled={busy} />
                      <span>{key === "background" ? "Background" : key === "text" ? "Words" : "Highlight"}</span>
                    </label>
                  ))}
                  <button className="button button-small" type="button" onClick={() => setColours(startLook)} disabled={busy}>{brandLook ? "Use my brand colours" : "Reset colours"}</button>
                </div>
                {lowContrast ? <p className="form-error" role="alert">The words are hard to read on this background. Pick a lighter or darker colour.</p> : null}
              </div>
            </div>

            <div className="video-preview">
              <canvas ref={canvasRef} width={size.width} height={size.height} className="video-canvas" style={{ aspectRatio: `${size.width} / ${size.height}` }} aria-label={`Preview: ${scenes.map((scene) => scene.text).join(". ")}`} />
              <div className="video-progress" aria-hidden="true"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>
              <div className="tool-actions">
                {playing ? (
                  <button className="button" type="button" onClick={() => stopRef.current?.()}><Icon name="pause" size={15} />Stop</button>
                ) : (
                  <>
                    <button className="button" type="button" onClick={() => void run(false)} disabled={busy}><Icon name="play" size={15} />{voiceLoading ? "Making the voice…" : "Play"}</button>
                    <button className={`button${download ? "" : " button-primary"}`} type="button" onClick={() => void run(true)} disabled={busy || lowContrast}><Icon name="upload" size={15} />Make the video</button>
                  </>
                )}
                <span className="muted">{Math.round(line.total)} seconds</span>
              </div>
              {playing === "recording" ? <p className="muted video-note" role="status">Recording in real time. Keep this tab in front until it finishes.</p> : null}
              {download ? (
                <div className="video-download" role="status">
                  <a className="button button-primary" href={download.url} download={download.name}><Icon name="arrowDownRight" size={15} />Download ({download.ext.toUpperCase()}, {(download.size / 1_048_576).toFixed(1)} MB)</a>
                  <p className="muted video-note">Upload it in Meta Ads Manager, TikTok Ads Manager or X Ads.{download.ext === "webm" ? " This browser saved WebM, which some ad platforms don't take: Chrome, Edge and Safari save MP4." : ""}</p>
                </div>
              ) : null}
            </div>
          </div>
          <p className="muted pages-note">No people and no customer quotes: the FTC&rsquo;s rule on fake reviews covers AI-made ones too. Use real customers only with their permission.</p>
        </section>
      ) : null}
    </>
  );
}
