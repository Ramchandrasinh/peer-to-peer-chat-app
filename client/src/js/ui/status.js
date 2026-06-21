import { store } from '../state/store.js';

/**
 * Syncs the connection status badge in the header.
 */
export function initStatusIndicator() {
  const statusBadge = document.getElementById('connection-status');
  const statusDot = statusBadge.querySelector('.status-dot');
  const statusText = statusBadge.querySelector('.status-text');

  const STATES = {
    offline: { class: 'offline', text: 'Disconnected' },
    signaling: { class: 'signaling', text: 'Connecting Signaling' },
    connecting: { class: 'connecting', text: 'Connecting Peer' },
    secure: { class: 'secure', text: 'Encrypted E2E' },
    disconnected: { class: 'signaling', text: 'Reconnecting' },
    failed: { class: 'offline', text: 'Failed' }
  };

  store.subscribe((state) => {
    const config = STATES[state.connectionState] || STATES.offline;

    // Reset classes
    statusBadge.className = 'status-badge';
    statusBadge.classList.add(config.class);
    
    statusText.textContent = config.text;
  });
}
