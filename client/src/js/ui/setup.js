import { store } from '../state/store.js';
import { signaling } from '../core/signaling.js';

/**
 * Handles Setup Screen UI interactions.
 */
export function initSetupScreen() {
  const setupScreen = document.getElementById('setup-screen');
  const setupForm = document.getElementById('setup-form');
  const aliasInput = document.getElementById('alias-input');
  const roomInput = document.getElementById('room-input');
  const generateRoomBtn = document.getElementById('generate-room-btn');

  // Generate random 8-character Room Code
  generateRoomBtn.addEventListener('click', () => {
    const randomCode = Math.random().toString(36).substring(2, 10).toUpperCase();
    roomInput.value = randomCode;
    roomInput.focus();
  });

  // Handle Join Form Submit
  setupForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const localAlias = aliasInput.value.trim();
    const roomId = roomInput.value.trim().toUpperCase();

    if (!localAlias || !roomId) return;

    // Update state
    store.setState({
      localAlias,
      roomId
    });

    console.log(`[UI] Initiating join for room ${roomId} as alias: ${localAlias}`);

    // Connect to signaling server
    signaling.connect();
  });

  // Subscribe to changes to hide/show screen
  store.subscribe((state) => {
    if (state.roomId && state.connectionState !== 'offline') {
      setupScreen.classList.remove('active');
    } else {
      setupScreen.classList.add('active');
      
      // Sync inputs if they were cleared
      if (!state.roomId) {
        roomInput.value = '';
      }
    }
  });
}
