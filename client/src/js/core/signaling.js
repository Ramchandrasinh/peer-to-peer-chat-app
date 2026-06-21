import { CONFIG } from '../config.js';
import { store } from '../state/store.js';

/**
 * Signaling server connection manager.
 * Manages WebSocket state, routing, and backoff reconnection.
 */
class SignalingService {
  constructor() {
    this.socket = null;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.isVoluntaryClose = false;
    this.listeners = new Map();
  }

  /**
   * Establishes connection to WebSocket server.
   */
  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.isVoluntaryClose = false;
    store.setState({ connectionState: 'signaling' });
    console.log('[SIGNALING] Connecting to:', CONFIG.SIGNALING_URL);

    try {
      this.socket = new WebSocket(CONFIG.SIGNALING_URL);
      this.setupSocketEvents();
    } catch (err) {
      console.error('[SIGNALING] Connection initiation error:', err);
      this.scheduleReconnect();
    }
  }

  setupSocketEvents() {
    this.socket.onopen = () => {
      console.log('[SIGNALING] WebSocket connection established');
      this.reconnectAttempts = 0;
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      
      // Auto-rejoin if we were previously in a room
      const { roomId } = store.state;
      if (roomId) {
        console.log(`[SIGNALING] Auto-rejoining previous Room: ${roomId}`);
        this.send('join', roomId);
      } else {
        store.setState({ connectionState: 'offline' });
      }
    };

    this.socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        this.trigger(message.type, message);
      } catch (err) {
        console.error('[SIGNALING] Error parsing message payload:', err);
      }
    };

    this.socket.onclose = (event) => {
      console.log(`[SIGNALING] Socket closed (code: ${event.code})`);
      store.setState({ connectionState: 'offline' });
      
      if (!this.isVoluntaryClose) {
        this.scheduleReconnect();
      }
    };

    this.socket.onerror = (err) => {
      console.error('[SIGNALING] Socket error observed:', err);
      // Let onclose handle scheduling the reconnect
    };
  }

  /**
   * Formats and transmits message over the socket.
   */
  send(type, roomId, payload = null) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      console.warn('[SIGNALING] Cannot send, socket is closed');
      return;
    }

    const packet = JSON.stringify({ type, roomId, payload });
    this.socket.send(packet);
  }

  /**
   * Implements exponential backoff reconnect logic.
   */
  scheduleReconnect() {
    if (this.reconnectTimer) return;

    this.reconnectAttempts++;
    // Calculate backoff: Min(1000 * 1.5^attempts, 15000) ms
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), 15000);
    console.log(`[SIGNALING] Reconnecting in ${(delay / 1000).toFixed(1)} seconds... (Attempt: ${this.reconnectAttempts})`);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  /**
   * Closes connection voluntarily.
   */
  disconnect() {
    this.isVoluntaryClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    if (this.socket) {
      if (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING) {
        const { roomId } = store.state;
        if (roomId) {
          this.send('leave', roomId);
        }
        this.socket.close(1000, 'Voluntary Disconnect');
      }
      this.socket = null;
    }
    this.reconnectAttempts = 0;
  }

  /**
   * Attaches subscription callbacks for message types.
   */
  on(type, callback) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type).add(callback);
  }

  /**
   * Removes subscriptions.
   */
  off(type, callback) {
    if (this.listeners.has(type)) {
      this.listeners.get(type).delete(callback);
    }
  }

  trigger(type, data) {
    if (this.listeners.has(type)) {
      this.listeners.get(type).forEach(callback => callback(data));
    }
  }
}

export const signaling = new SignalingService();
