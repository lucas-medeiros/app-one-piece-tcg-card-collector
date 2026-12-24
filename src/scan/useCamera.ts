import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraState = 'starting' | 'on' | 'denied' | 'missing' | 'failed';
/** Ainda fora dos tipos do DOM: https://w3c.github.io/mediacapture-image/ */
interface Extra { zoom?: { min: number; max: number }; torch?: boolean; focusMode?: string[] }

/** Câmera traseira na maior resolução oferecida. Desliga ao sair da tela ou quando o app vai para segundo plano. */
export function useCamera(chosen: number | null) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>('starting');
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [sharp, setSharp] = useState(false);
  const [torch, setTorch] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const extra = (track?.getCapabilities?.() ?? {}) as Extra;
  // Perto demais, muitos celulares não focam. Com 2x a carta enche a moldura a uns 15 cm, desde que sobre resolução para isso.
  const zoom = chosen ?? (extra.zoom || sharp ? 2 : 1);
  // O zoom da câmera aproveita o sensor inteiro. Onde ele não existe, a imagem é ampliada na tela e no recorte.
  const native = extra.zoom ? Math.min(extra.zoom.max, Math.max(extra.zoom.min, zoom)) : null;

  useEffect(() => {
    let alive = true, stream: MediaStream | null = null;
    const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; setTrack(null); setTorch(false); };
    const start = async () => {
      if (stream) return;
      if (!navigator.mediaDevices?.getUserMedia) return setState('missing');
      setState('starting');
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
        if (!alive || document.hidden) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const t = s.getVideoTracks()[0]!;
        t.addEventListener('ended', () => { if (alive && stream === s) { stop(); setState('failed'); } });
        if ((t.getCapabilities?.() as Extra | undefined)?.focusMode?.includes('continuous')) await t.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        if (!alive || stream !== s) return;
        video.current!.srcObject = s;
        await video.current!.play().catch(() => {});
        setSharp(Math.min(video.current!.videoWidth, video.current!.videoHeight) >= 1600);
        setTrack(t);
        setState('on');
      } catch (e) {
        if (!alive) return;
        const name = e instanceof DOMException ? e.name : '';
        setState(name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'missing' : 'failed');
      }
    };
    const onVisibility = () => { if (document.hidden) stop(); else void start(); };
    void start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { alive = false; document.removeEventListener('visibilitychange', onVisibility); stop(); };
  }, [attempt]);

  useEffect(() => { if (track && native !== null) void track.applyConstraints({ advanced: [{ zoom: native } as MediaTrackConstraintSet] }).catch(() => {}); }, [track, native]);

  const toggleTorch = useCallback(() => {
    if (!track) return;
    track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch), () => {});
  }, [track, torch]);

  return { video, state, zoom, retry: () => setAttempt((n) => n + 1), torch, toggleTorch: extra.torch ? toggleTorch : null, digitalZoom: native === null ? zoom : 1 };
}
