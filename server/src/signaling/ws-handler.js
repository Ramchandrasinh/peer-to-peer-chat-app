const roomManager = require('../rooms/room-manager');

/**
 * Handle incoming WebSocket connections and routing.
 * @param {WebSocket} ws 
 */
function handleConnection(ws) {
  console.log('[SIGNALING] New client socket connected');

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      const { type, roomId, payload } = data;

      switch (type) {
        case 'join':
          handleJoin(ws, roomId);
          break;

        case 'signal':
          handleSignal(ws, payload);
          break;

        case 'leave':
          handleLeave(ws);
          break;

        default:
          console.warn(`[SIGNALING] Unknown message type: ${type}`);
      }
    } catch (err) {
      console.error('[SIGNALING] Error parsing ws frame:', err.message);
    }
  });

  ws.on('close', () => {
    handleDisconnect(ws);
  });

  ws.on('error', (err) => {
    console.error('[SIGNALING] Socket error:', err.message);
    handleDisconnect(ws);
  });
}

function handleJoin(ws, roomId) {
  if (!roomId || typeof roomId !== 'string') {
    ws.send(JSON.stringify({ type: 'error', payload: 'Invalid Room ID' }));
    return;
  }

  const success = roomManager.joinRoom(roomId, ws);

  if (!success) {
    console.log(`[SIGNALING] Room join failed: Room ${roomId} is full`);
    ws.send(JSON.stringify({ type: 'full', roomId }));
    return;
  }

  console.log(`[SIGNALING] Client joined Room: ${roomId}`);
  ws.send(JSON.stringify({ type: 'joined', roomId }));

  // Notify the existing peer in the room (who will initiate the WebRTC SDP offer)
  const peers = roomManager.getPeer(ws);
  peers.forEach(peer => {
    peer.send(JSON.stringify({ type: 'peer-joined' }));
  });
}

function handleSignal(ws, payload) {
  const peers = roomManager.getPeer(ws);
  if (peers.length === 0) {
    console.warn('[SIGNALING] Attempted to signal but peer not found in room');
    return;
  }

  // Relay the signaling offer/answer/candidate payload to the other client
  peers.forEach(peer => {
    peer.send(JSON.stringify({ type: 'signal', payload }));
  });
}

function handleLeave(ws) {
  const roomId = roomManager.leaveRoom(ws);
  if (roomId) {
    console.log(`[SIGNALING] Client voluntarily left Room: ${roomId}`);
    notifyPeerLeave(ws);
  }
}

function handleDisconnect(ws) {
  console.log('[SIGNALING] Client disconnected');
  const roomId = roomManager.leaveRoom(ws);
  if (roomId) {
    notifyPeerLeave(ws);
  }
}

function notifyPeerLeave(ws) {
  const peers = roomManager.getPeer(ws);
  peers.forEach(peer => {
    peer.send(JSON.stringify({ type: 'peer-left' }));
  });
}

module.exports = {
  handleConnection
};
