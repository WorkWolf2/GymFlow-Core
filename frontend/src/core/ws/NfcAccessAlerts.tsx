import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { useRealtime } from './useRealtime';
import type { RealtimeEvent } from './StompClient';

interface NfcToastItem {
  key: string;
  granted: boolean;
  title: string;
  name: string;
  tagLabel: string;
  reasonLabel: string;
  packageName?: string | null;
  remainingEntries?: number | null;
}

const DENIAL_LABELS: Record<string, string> = {
  TAG_UNKNOWN: 'Tag sconosciuto',
  NO_USER: 'Tag non assegnato',
  USER_INACTIVE: 'Utente inattivo',
  NO_ACTIVE_SUBSCRIPTION: 'Abbonamento assente',
  NO_ACTIVE_INSURANCE: 'Quota Associativa assente',
  CERT_EXPIRED: 'Certificato scaduto',
  CERT_MISSING: 'Certificato assente',
  PACKAGE_ENTRIES_EXHAUSTED: 'Ingressi pacchetto esauriti',
};

function denialText(reason?: string | null): string {
  if (!reason) return 'Negato';
  return DENIAL_LABELS[reason] ?? reason;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

function playNfcSound(granted: boolean): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const schedule = () => {
      const start = ctx.currentTime + 0.01;
      const master = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      master.gain.setValueAtTime(granted ? 0.75 : 0.62, start);
      compressor.threshold.value = -12;
      compressor.knee.value = 16;
      compressor.ratio.value = 8;
      master.connect(compressor);
      compressor.connect(ctx.destination);

      if (granted) {
        const notes: Array<[number, number]> = [
          [880, 0],
          [1320, 0.16],
        ];
        notes.forEach(([frequency, offset]) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const noteStart = start + offset;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(frequency, noteStart);
          gain.gain.setValueAtTime(0.001, noteStart);
          gain.gain.exponentialRampToValueAtTime(0.9, noteStart + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.001, noteStart + 0.34);
          osc.connect(gain);
          gain.connect(master);
          osc.start(noteStart);
          osc.stop(noteStart + 0.36);
        });
      } else {
        [0, 0.22, 0.44].forEach((offset) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const pulseStart = start + offset;
          osc.type = 'square';
          osc.frequency.setValueAtTime(260, pulseStart);
          osc.frequency.linearRampToValueAtTime(190, pulseStart + 0.16);
          gain.gain.setValueAtTime(0.001, pulseStart);
          gain.gain.linearRampToValueAtTime(0.72, pulseStart + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.001, pulseStart + 0.18);
          osc.connect(gain);
          gain.connect(master);
          osc.start(pulseStart);
          osc.stop(pulseStart + 0.19);
        });
      }
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(schedule).catch(() => {});
    } else {
      schedule();
    }
  } catch {
    // ignore Web Audio failures
  }
}

export function NfcAccessAlerts() {
  const qc = useQueryClient();
  const [toasts, setToasts] = useState<NfcToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  // Unlock AudioContext on first user interaction
  useEffect(() => {
    const unlock = () => {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    };
    document.addEventListener('pointerdown', unlock, { once: true, passive: true });
    document.addEventListener('keydown', unlock, { once: true });
    return () => {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const dismissToast = useCallback((key: string) => {
    const existingTimer = timersRef.current.get(key);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(key);
    }
    setToasts((prev) => prev.filter((t) => t.key !== key));
  }, []);

  const pushAccessToast = useCallback(
    (raw: {
      granted?: boolean;
      tagUid?: string | null;
      userName?: string | null;
      userFullName?: string | null;
      clientCode?: number | string | null;
      denialReason?: string | null;
      packageName?: string | null;
      remainingEntries?: number | null;
    }) => {
      const granted = Boolean(raw.granted);
      const clientCode = raw.clientCode;
      const tagUid = raw.tagUid;
      const userName = raw.userName ?? raw.userFullName;

      const tagLabel =
        clientCode && String(tagUid) === String(clientCode)
          ? `ID #${clientCode}`
          : tagUid
            ? `NFC ${tagUid}`
            : clientCode
              ? `ID #${clientCode}`
              : '-';

      const name =
        clientCode && userName
          ? `#${clientCode} - ${userName}`
          : userName || 'Tag non assegnato';

      const key = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: NfcToastItem = {
        key,
        granted,
        title: granted ? 'Accesso consentito' : 'Accesso negato',
        name,
        tagLabel,
        reasonLabel: denialText(raw.denialReason),
        packageName: raw.packageName,
        remainingEntries: raw.remainingEntries,
      };

      setToasts((prev) => [item, ...prev].slice(0, 3));

      window.requestAnimationFrame(() => {
        playNfcSound(granted);
      });

      const timer = window.setTimeout(() => dismissToast(key), 6000);
      timersRef.current.set(key, timer);
    },
    [dismissToast],
  );

  // Direct /topic/accesses/{gymId} stream
  useRealtime('/topic/accesses', (ev: RealtimeEvent) => {
    pushAccessToast({
      granted: Boolean(ev.granted),
      tagUid: typeof ev.tagUid === 'string' ? ev.tagUid : null,
      userName: typeof ev.userName === 'string' ? ev.userName : null,
      userFullName: typeof ev.userFullName === 'string' ? ev.userFullName : null,
      clientCode:
        typeof ev.clientCode === 'number' || typeof ev.clientCode === 'string'
          ? ev.clientCode
          : null,
      denialReason: typeof ev.denialReason === 'string' ? ev.denialReason : null,
      packageName: typeof ev.packageName === 'string' ? ev.packageName : null,
      remainingEntries:
        typeof ev.remainingEntries === 'number' ? ev.remainingEntries : null,
    });
    void qc.invalidateQueries({ queryKey: ['accesses'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
  });

  // Realtime gateway errors on /topic/realtime/{gymId}
  useRealtime('/topic/realtime', (ev: RealtimeEvent) => {
    const type = String(ev.type ?? ev.entity ?? '').toUpperCase();
    const action = String(ev.action ?? '').toUpperCase();
    if (type === 'ACCESS' && action === 'ERROR') {
      const payload = (ev.payload ?? {}) as { tagUid?: string; reason?: string };
      pushAccessToast({
        granted: false,
        tagUid: payload.tagUid ?? null,
        denialReason: payload.reason ?? 'Errore gateway NFC',
      });
    } else if (type === 'ACCESS') {
      void qc.invalidateQueries({ queryKey: ['accesses'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    }
  });

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-[72px] left-1/2 -translate-x-1/2 z-[10000] w-[min(560px,calc(100vw-32px))] space-y-3 pointer-events-none"
      aria-live="assertive"
    >
      {toasts.map((t) => (
        <div
          key={t.key}
          className={`pointer-events-auto bg-surface border-l-4 ${
            t.granted ? 'border-emerald-500' : 'border-red-500'
          } rounded-xl px-5 py-4 shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_18px_50px_rgba(0,0,0,0.45)] transition-all`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`shrink-0 flex items-center justify-center rounded-full w-14 h-14 ${
                t.granted
                  ? 'text-emerald-400 bg-emerald-500/15'
                  : 'text-red-400 bg-red-500/15'
              }`}
            >
              {t.granted ? (
                <CheckCircle2 className="w-8 h-8" />
              ) : (
                <XCircle className="w-8 h-8" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p
                className={`font-bold uppercase tracking-wide text-lg leading-tight ${
                  t.granted ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {t.title}
              </p>
              <p className="text-foreground font-semibold truncate mt-1 text-base">
                {t.name}
              </p>

              {t.granted &&
                t.remainingEntries !== null &&
                t.remainingEntries !== undefined && (
                  <p
                    className={`mt-1 text-[13px] ${
                      t.remainingEntries === 0
                        ? 'text-amber-400 font-bold'
                        : 'text-primary font-semibold'
                    }`}
                  >
                    {t.packageName || 'Pacchetto'}:{' '}
                    {t.remainingEntries === 0
                      ? 'Ultimo ingresso utilizzato (0 rimasti)'
                      : `${t.remainingEntries} ingressi rimanenti`}
                  </p>
                )}

              <p className="text-foreground-muted font-mono mt-1 text-[13px]">
                {t.tagLabel}
                {t.granted ? '' : ` - ${t.reasonLabel}`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => dismissToast(t.key)}
              className="p-1.5 rounded-lg text-foreground-muted hover:text-foreground hover:bg-surface-hover shrink-0"
              aria-label="Chiudi avviso"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
