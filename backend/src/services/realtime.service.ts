import http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { RealtimeEventPayload } from '../types';
import { logger } from '../utils/logger';

class RealtimeService {
  private wss: WebSocketServer | null = null;
  private clients = new Set<WebSocket>();

  init(server: http.Server) {
    this.wss = new WebSocketServer({ server });

    this.wss.on('connection', (ws, req) => {
      this.clients.add(ws);
      logger.info('WebSocket client connected', {
        url: req.url,
        activeClients: this.clients.size,
      });

      const welcome: RealtimeEventPayload = {
        type: 'system.connected',
        timestamp: new Date().toISOString(),
        data: { activeClients: this.clients.size },
      };
      ws.send(JSON.stringify(welcome));

      ws.on('close', () => {
        this.clients.delete(ws);
      });

      ws.on('error', (err) => {
        logger.warn('WebSocket client error', { error: err.message });
        this.clients.delete(ws);
      });
    });
  }

  broadcast(type: RealtimeEventPayload['type'], data: unknown) {
    const payload: RealtimeEventPayload = {
      type,
      timestamp: new Date().toISOString(),
      data,
    };
    const serialized = JSON.stringify(payload);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }

  getClientCount(): number {
    return this.clients.size;
  }
}

export const realtimeService = new RealtimeService();
