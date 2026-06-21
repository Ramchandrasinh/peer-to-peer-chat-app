import { store } from './state/store.js';
import { signaling } from './core/signaling.js';
import { webrtc } from './core/webrtc.js';
import { initSetupScreen } from './ui/setup.js';
import { initChatScreen } from './ui/chat.js';
import { initStatusIndicator } from './ui/status.js';

/**
 * Bootstraps the Vanilla JavaScript Client Application.
 */
document.addEventListener('DOMContentLoaded', () => {
  console.log('[APP] Initializing SecureP2P App...');

  // Initialize UI Controllers
  initSetupScreen();
  initChatScreen();
  initStatusIndicator();

  // Register WebSocket Signaling Handlers
  setupSignalingListeners();
});

function setupSignalingListeners() {
  // 1. Join Room Confirmation
  signaling.on('joined', (data) => {
    console.log(`[APP] Successfully joined room: ${data.roomId}`);
    store.addMessage({ sender: 'system', text: `Joined Room: ${data.roomId}` });
  });

  // 2. Room is Full (Max 2 clients limit reached)
  signaling.on('full', (data) => {
    console.warn(`[APP] Room ${data.roomId} is full`);
    alert(`Connection failed: Room "${data.roomId}" is full. Please try another code.`);
    
    // Clear state and return to setup
    webrtc.close();
    signaling.disconnect();
    store.clearState();
  });

  // 3. New Peer Joined (This client acts as the Initiator)
  signaling.on('peer-joined', async () => {
    console.log('[APP] A peer joined the room. Initiating WebRTC SDP negotiation...');
    store.addMessage({ sender: 'system', text: 'Peer joined. Initializing secure handshake...' });
    
    try {
      await webrtc.createConnection(true); // true = initiator
    } catch (err) {
      console.error('[APP] WebRTC connection initiation failed:', err);
      store.addMessage({ sender: 'system', text: 'Failed to initiate secure connection.' });
    }
  });

  // 4. Relay SDP and ICE candidates to WebRTC Manager
  signaling.on('signal', async (message) => {
    await webrtc.handleSignalingPayload(message.payload);
  });

  // 5. Peer Left the Room
  signaling.on('peer-left', () => {
    console.log('[APP] Peer disconnected from room');
    store.addMessage({ sender: 'system', text: 'Peer disconnected. Waiting for them to return...' });
    
    // Close WebRTC but keep WebSocket signaling active for reconnects/rejoins
    webrtc.close();
    
    store.setState({
      peerAlias: null,
      sasCode: null,
      connectionState: 'offline' // WebSocket is still connected, but P2P peer is gone
    });
  });

  // 6. General Errors
  signaling.on('error', (message) => {
    console.error('[APP] Signaling error:', message.payload);
    store.addMessage({ sender: 'system', text: `Server Error: ${message.payload}` });
  });
}
