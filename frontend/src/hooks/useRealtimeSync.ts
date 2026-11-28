'use client';

import { useEffect, useRef, useState } from 'react';
import { WS_BASE_URL } from '@/lib/api';

export interface RealtimeMessage {
  type: string;
  timestamp: string;
  data: unknown;
}

export function useRealtimeSync(onEvent: (msg: RealtimeMessage) => void) {
  const [connected, setConnected] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const callbackRef = useRef(onEvent);
  callbackRef.current = onEvent;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    function connect() {
      if (unmounted) return;
      try {
        ws = new WebSocket(WS_BASE_URL);
        ws.onopen = () => {
          if (unmounted) return;
          setConnected(true);
          setLastSyncAt(new Date());
        };
        ws.onmessage = (evt) => {
          if (unmounted) return;
          setLastSyncAt(new Date());
          try {
            const parsed = JSON.parse(evt.data) as RealtimeMessage;
            callbackRef.current(parsed);
          } catch {
            // ignore non-json frames
          }
        };
        ws.onclose = () => {
          if (unmounted) return;
          setConnected(false);
          reconnectTimer = setTimeout(connect, 2500);
        };
        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        setConnected(false);
        reconnectTimer = setTimeout(connect, 3000);
      }
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  return { connected, lastSyncAt };
}
