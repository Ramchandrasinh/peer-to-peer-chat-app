/**
 * Ephemeral reactive state store.
 * Holds runtime-only parameters to prevent storage leaks.
 */
class StateStore {
  constructor() {
    this._state = {
      roomId: null,
      localAlias: '',
      peerAlias: null,
      connectionState: 'offline', // 'offline' | 'signaling' | 'connecting' | 'connected' | 'disconnected' | 'failed'
      messages: [], // Array of { id, sender: 'me' | 'peer' | 'system', text, timestamp }
      sasCode: null
    };
    
    // Set of active callbacks listening to state changes
    this.listeners = new Set();
  }

  /**
   * Get read-only copy of current state.
   */
  get state() {
    return { ...this._state };
  }

  /**
   * Updates state parameters and triggers listeners.
   * @param {Object} updates 
   */
  setState(updates) {
    this._state = {
      ...this._state,
      ...updates
    };
    this.notify();
  }

  /**
   * Appends message to message array.
   */
  addMessage(message) {
    this._state.messages.push({
      id: Math.random().toString(36).substring(2, 9),
      timestamp: new Date(),
      ...message
    });
    this.notify();
  }

  /**
   * Resets parameters back to default (e.g. on exit)
   */
  clearState() {
    this._state = {
      roomId: null,
      localAlias: '',
      peerAlias: null,
      connectionState: 'offline',
      messages: [],
      sasCode: null
    };
    this.notify();
  }

  /**
   * Add a listener callback.
   * @param {Function} callback 
   * @returns {Function} Unsubscribe method
   */
  subscribe(callback) {
    this.listeners.add(callback);
    // Execute immediately to fetch current state
    callback(this.state);
    return () => this.listeners.delete(callback);
  }

  notify() {
    const currentState = this.state;
    this.listeners.forEach(callback => {
      try {
        callback(currentState);
      } catch (err) {
        console.error('[STORE] Listener callback error:', err);
      }
    });
  }
}

export const store = new StateStore();
