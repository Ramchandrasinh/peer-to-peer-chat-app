import { CONFIG } from '../config.js';
import { store } from '../state/store.js';
import { signaling } from './signaling.js';
import * as crypto from './crypto.js';

/**
 * Orchestrates WebRTC peer-to-peer lifecycle,
 * SDP negotiation, and data channel communication.
 */
class WebRTCManager {
  constructor() {
    this.peerConnection = null;
    this.dataChannel = null;
    
    // Key material variables (strictly local in memory)
    this.localKeyPair = null;
    this.peerPublicKey = null;
    this.sharedAesKey = null;
    this.isInitiator = false;
  }

  /**
   * Initializes local cryptographic context.
   */
  async initCrypto() {
    this.localKeyPair = await crypto.generateKeyPair();
    this.peerPublicKey = null;
    this.sharedAesKey = null;
  }

  /**
   * Initializes a new WebRTC Connection.
   * @param {boolean} isInitiator 
   */
  async createConnection(isInitiator) {
    this.isInitiator = isInitiator;
    this.close(); // Clean up any active sessions
    
    await this.initCrypto();
    store.setState({ connectionState: 'connecting' });
    console.log('[WEBRTC] Instantiating connection. Initiator:', isInitiator);

    this.peerConnection = new RTCPeerConnection(CONFIG.RTC_CONFIG);
    this.setupIceEventHandlers();

    if (isInitiator) {
      // 1. Create data channel
      this.dataChannel = this.peerConnection.createDataChannel('secure-chat-channel', {
        ordered: true
      });
      this.setupDataChannelEvents();

      // 2. Generate offer
      const offer = await this.peerConnection.createOffer();
      await this.peerConnection.setLocalDescription(offer);
      
      // 3. Dispatch offer to signaling server
      signaling.send('signal', store.state.roomId, { offer });
    } else {
      // Receiver listens for incoming data channel
      this.peerConnection.ondatachannel = (event) => {
        this.dataChannel = event.channel;
        this.setupDataChannelEvents();
      };
    }
  }

  setupIceEventHandlers() {
    // Collect local candidates and relay to peer
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        signaling.send('signal', store.state.roomId, { candidate: event.candidate });
      }
    };

    // Monitor connectivity state change
    this.peerConnection.onconnectionstatechange = () => {
      const state = this.peerConnection.connectionState;
      console.log(`[WEBRTC] Connection state changed to: ${state}`);
      
      if (state === 'failed') {
        store.setState({ connectionState: 'failed' });
        this.close();
      } else if (state === 'disconnected') {
        store.setState({ connectionState: 'disconnected' });
      } else if (state === 'closed') {
        store.setState({ connectionState: 'offline' });
      }
    };
  }

  setupDataChannelEvents() {
    if (!this.dataChannel) return;

    this.dataChannel.onopen = async () => {
      console.log('[WEBRTC] Data channel opened');
      
      // Start Cryptographic Handshake by sending our public key in raw format
      const rawPub = await crypto.exportPublicKey(this.localKeyPair.publicKey);
      const base64Pub = btoa(String.fromCharCode(...rawPub));

      this.dataChannel.send(JSON.stringify({
        type: 'key-exchange',
        publicKey: base64Pub
      }));
    };

    this.dataChannel.onmessage = async (event) => {
      try {
        const payload = JSON.parse(event.data);
        await this.handleChannelMessage(payload);
      } catch (err) {
        console.error('[WEBRTC] Error processing data channel message:', err);
      }
    };

    this.dataChannel.onclose = () => {
      console.log('[WEBRTC] Data channel closed');
      store.setState({ connectionState: 'offline' });
      this.close();
    };

    this.dataChannel.onerror = (err) => {
      console.error('[WEBRTC] Data channel error:', err);
    };
  }

  /**
   * Processes data packets sent over the direct data channel.
   * @param {Object} message 
   */
  async handleChannelMessage(message) {
    const { type, publicKey, payload, alias } = message;

    switch (type) {
      case 'key-exchange':
        console.log('[WEBRTC] Receiving peer public key for ECDH agreement');
        const binaryString = atob(publicKey);
        const rawPeerPub = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          rawPeerPub[i] = binaryString.charCodeAt(i);
        }

        // Import and derive shared symmetric AES key
        this.peerPublicKey = await crypto.importPeerPublicKey(rawPeerPub);
        this.sharedAesKey = await crypto.deriveSymmetricKey(
          this.localKeyPair.privateKey,
          this.peerPublicKey
        );

        // Generate Short Authentication String (SAS)
        const localRawPub = await crypto.exportPublicKey(this.localKeyPair.publicKey);
        const sas = await crypto.generateSAS(localRawPub, rawPeerPub);

        store.setState({ 
          sasCode: sas,
          connectionState: 'secure'
        });
        
        console.log('[WEBRTC] Cryptographic handshake complete. E2E Active.');

        // Share local alias securely (encrypted)
        const encryptedAlias = await crypto.encrypt(this.sharedAesKey, store.state.localAlias);
        this.dataChannel.send(JSON.stringify({
          type: 'alias-exchange',
          payload: encryptedAlias
        }));
        break;

      case 'alias-exchange':
        if (!this.sharedAesKey) return;
        const decryptedAlias = await crypto.decrypt(this.sharedAesKey, payload);
        store.setState({ peerAlias: decryptedAlias });
        store.addMessage({ sender: 'system', text: `Connected securely with ${decryptedAlias}` });
        break;

      case 'chat':
        if (!this.sharedAesKey) return;
        const plaintext = await crypto.decrypt(this.sharedAesKey, payload);
        store.addMessage({ sender: 'peer', text: plaintext });
        break;

      default:
        console.warn(`[WEBRTC] Unknown data channel message type: ${type}`);
    }
  }

  /**
   * Handles incoming signaling messages (offers, answers, candidates) forwarded by the server.
   */
  async handleSignalingPayload(data) {
    try {
      const { offer, answer, candidate } = data;

      if (offer) {
        console.log('[WEBRTC] Received offer from signaling server');
        if (!this.peerConnection) {
          await this.createConnection(false);
        }
        await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
        const localAnswer = await this.peerConnection.createAnswer();
        await this.peerConnection.setLocalDescription(localAnswer);
        signaling.send('signal', store.state.roomId, { answer: localAnswer });
      } 
      
      else if (answer) {
        if (!this.peerConnection) return;
        console.log('[WEBRTC] Received answer from signaling server');
        await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
      } 
      
      else if (candidate) {
        if (!this.peerConnection) return;
        console.log('[WEBRTC] Received ICE candidate from signaling server');
        await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      }
    } catch (err) {
      console.error('[WEBRTC] Error handling signaling payload:', err);
    }
  }

  /**
   * Encrypts and transmits chat text over the Data Channel.
   * @param {string} text 
   */
  async sendMessage(text) {
    if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
      console.warn('[WEBRTC] Cannot send message, data channel is not open');
      return;
    }

    if (!this.sharedAesKey) {
      console.warn('[WEBRTC] Shared AES key not derived yet');
      return;
    }

    const ciphertext = await crypto.encrypt(this.sharedAesKey, text);
    this.dataChannel.send(JSON.stringify({
      type: 'chat',
      payload: ciphertext
    }));

    store.addMessage({ sender: 'me', text: text });
  }

  /**
   * Closes WebRTC connections and clears keys.
   */
  close() {
    if (this.dataChannel) {
      this.dataChannel.close();
      this.dataChannel = null;
    }

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    this.localKeyPair = null;
    this.peerPublicKey = null;
    this.sharedAesKey = null;
    this.isInitiator = false;
  }
}

export const webrtc = new WebRTCManager();
