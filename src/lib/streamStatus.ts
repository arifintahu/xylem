export type StreamStatus = 'connecting' | 'ws' | 'polling' | 'disconnected';
export type StreamEvent =
  | { type: 'rpc-ok'; via: 'ws' | 'http' }
  | { type: 'ws-error' }
  | { type: 'rpc-error' };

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
