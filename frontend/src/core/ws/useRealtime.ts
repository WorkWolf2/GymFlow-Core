import { useEffect, useRef } from 'react';
import { realtimeClient, type RealtimeEvent } from './StompClient';

export function useRealtime(
  topic: string,
  onEvent: (event: RealtimeEvent) => void,
  enabled = true,
): void {
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    if (!enabled) return;
    return realtimeClient.subscribe(topic, (ev) => {
      handlerRef.current(ev);
    });
  }, [topic, enabled]);
}
