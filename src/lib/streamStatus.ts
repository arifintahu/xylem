export type StreamStatus = 'connecting' | 'ws' | 'polling' | 'disconnected';
export type StreamEvent =
  | { type: 'rpc-ok'; via: 'ws' | 'http' }
  | { type: 'ws-error' }
  | { type: 'rpc-error' };

export const STATUS_PILL = {
  ws: { text: 'Live (WS)', live: true },
  polling: { text: 'Live (polling)', live: true },
  disconnected: { text: 'Disconnected', live: false },
  connecting: { text: 'Connecting…', live: false },
} as const satisfies Record<StreamStatus, { text: string; live: boolean }>;

export function nextStatus(current: StreamStatus, event: StreamEvent): StreamStatus {
  switch (event.type) {
    case 'rpc-ok':
      return event.via === 'ws' ? 'ws' : 'polling';
    case 'ws-error':
      return current === 'ws' || current === 'connecting' ? 'polling' : current;
    case 'rpc-error':
      return 'disconnected';
  }
}
