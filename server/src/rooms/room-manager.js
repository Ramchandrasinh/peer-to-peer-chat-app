/**
 * In-memory registry managing transient room state.
 * Restricts rooms to 1-to-1 communication (max 2 clients).
 */
class RoomManager {
  constructor() {
    // Maps roomId -> Set of ws client sockets
    this.rooms = new Map();
    // Maps clientSocket -> roomId (for fast cleanup on disconnect)
    this.clientRooms = new Map();
  }

  /**
   * Joins a client to a room.
   * @param {string} roomId 
   * @param {WebSocket} ws 
   * @returns {boolean} True if successfully joined, false if room is full
   */
  joinRoom(roomId, ws) {
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, new Set());
    }

    const roomClients = this.rooms.get(roomId);

    // Limit to 1-to-1 communication
    if (roomClients.size >= 2) {
      return false;
    }

    roomClients.add(ws);
    this.clientRooms.set(ws, roomId);
    return true;
  }

  /**
   * Gets all other clients in the same room.
   * @param {WebSocket} ws 
   * @returns {WebSocket[]} List of other client sockets in the room
   */
  getPeer(ws) {
    const roomId = this.clientRooms.get(ws);
    if (!roomId) return [];

    const roomClients = this.rooms.get(roomId);
    if (!roomClients) return [];

    return Array.from(roomClients).filter(client => client !== ws);
  }

  /**
   * Cleans up a client socket from their active room.
   * @param {WebSocket} ws 
   * @returns {string|null} The roomId the user left, or null
   */
  leaveRoom(ws) {
    const roomId = this.clientRooms.get(ws);
    if (!roomId) return null;

    const roomClients = this.rooms.get(roomId);
    if (roomClients) {
      roomClients.delete(ws);
      if (roomClients.size === 0) {
        this.rooms.delete(roomId);
      }
    }

    this.clientRooms.delete(ws);
    return roomId;
  }
}

module.exports = new RoomManager();
