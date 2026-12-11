import { Client, type IMessage, type StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

export interface RealtimeEvent {
  entity?: string;
  action?: string;
  id?: string;
  gymId?: string;
  payload?: unknown;
  [key: string]: unknown;
}

export type RealtimeStatus = 'connected' | 'connecting' | 'disconnected';
type Listener = (event: RealtimeEvent) => void;
type StatusListener = (status: RealtimeStatus) => void;

class RealtimeService {
  private client: Client | null = null;
  private listeners = new Map<string, Set<Listener>>();
  private activeSubs = new Map<string, StompSubscription>();
  private statusListeners = new Set<StatusListener>();
  private status: RealtimeStatus = 'disconnected';
  private gymId: string | null = null;

  private resolveTopic(topic: string): string {
    if ((topic === '/topic/realtime' || topic === '/topic/accesses') && this.gymId) {
      return `${topic}/${this.gymId}`;
    }
    return topic;
  }

  private setStatus(next: RealtimeStatus) {
    this.status = next;
    this.statusListeners.forEach((cb) => cb(next));
  }

  getStatus(): RealtimeStatus {
    return this.status;
  }

  onStatusChange(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  connect(endpoint = '/ws', gymId?: string | null): void {
    const nextGymId = gymId ?? null;
    if (this.client?.active && this.gymId === nextGymId) return;
    if (this.client?.active && this.gymId !== nextGymId) {
      this.disconnect();
    }
    this.gymId = nextGymId;

    this.setStatus('connecting');
    this.client = new Client({
      webSocketFactory: () => new SockJS(endpoint) as WebSocket,
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        this.setStatus('connected');
        for (const topic of this.listeners.keys()) {
          this.ensureSubscribed(topic);
        }
      },
      onDisconnect: () => this.setStatus('disconnected'),
      onWebSocketClose: () => {
        if (this.client?.active) this.setStatus('connecting');
      },
    });

    this.client.activate();
  }

  disconnect(): void {
    this.activeSubs.forEach((sub) => sub.unsubscribe());
    this.activeSubs.clear();
    void this.client?.deactivate();
    this.client = null;
    this.setStatus('disconnected');
  }

  subscribe(topic: string, listener: Listener): () => void {
    let set = this.listeners.get(topic);
    if (!set) {
      set = new Set();
      this.listeners.set(topic, set);
    }
    set.add(listener);

    if (this.client?.connected) {
      this.ensureSubscribed(topic);
    }

    return () => {
      const current = this.listeners.get(topic);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(topic);
        const sub = this.activeSubs.get(topic);
        if (sub) {
          sub.unsubscribe();
          this.activeSubs.delete(topic);
        }
      }
    };
  }

  private ensureSubscribed(topic: string): void {
    const resolved = this.resolveTopic(topic);
    if (!this.client?.connected || this.activeSubs.has(topic)) return;

    const sub = this.client.subscribe(resolved, (msg: IMessage) => {
      let parsed: RealtimeEvent = {};
      try {
        parsed = JSON.parse(msg.body) as RealtimeEvent;
      } catch {
        parsed = { payload: msg.body };
      }
      this.listeners.get(topic)?.forEach((cb) => cb(parsed));
    });
    this.activeSubs.set(topic, sub);
  }
}

export const realtimeClient = new RealtimeService();
