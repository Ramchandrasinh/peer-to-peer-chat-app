import { store } from '../state/store.js';
import { webrtc } from '../core/webrtc.js';
import { signaling } from '../core/signaling.js';

/**
 * Handles Chat Screen UI interactions and renders message log streams.
 */
export function initChatScreen() {
  const chatScreen = document.getElementById('chat-screen');
  const peerAliasDisplay = document.getElementById('peer-alias-display');
  const activeRoomDisplay = document.getElementById('active-room-display');
  const sasWidget = document.getElementById('sas-widget');
  const sasValue = document.getElementById('sas-value');
  const leaveBtn = document.getElementById('leave-btn');
  const messagesContainer = document.getElementById('messages-container');
  const chatForm = document.getElementById('chat-form');
  const messageInput = document.getElementById('message-input');
  const sendBtn = document.getElementById('send-btn');

  // Track rendered message count to avoid full list re-renders
  let renderedMessageCount = 0;

  // Handle Form Submit (Sending message)
  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    if (!text) return;

    messageInput.value = '';
    messageInput.focus();

    try {
      await webrtc.sendMessage(text);
    } catch (err) {
      console.error('[UI] Failed to send message:', err);
      store.addMessage({ sender: 'system', text: 'Error sending message. Connection might be unstable.' });
    }
  });

  // Handle Leave Session Button
  leaveBtn.addEventListener('click', () => {
    console.log('[UI] User clicked disconnect');
    webrtc.close();
    signaling.disconnect();
    store.clearState();
    renderedMessageCount = 0;
  });

  // Subscribe to reactive state updates
  store.subscribe((state) => {
    const isSessionActive = state.roomId && state.connectionState !== 'offline';

    if (isSessionActive) {
      chatScreen.classList.add('active');
      activeRoomDisplay.textContent = state.roomId;
      
      // Update Peer Name representation
      if (state.peerAlias) {
        peerAliasDisplay.textContent = state.peerAlias;
      } else {
        peerAliasDisplay.textContent = 'Connecting with peer...';
      }

      // Render SAS emoji verification widget once connection is secure
      if (state.connectionState === 'secure' && state.sasCode) {
        sasValue.textContent = state.sasCode;
        sasWidget.classList.remove('hidden');
        messageInput.disabled = false;
        sendBtn.disabled = false;
      } else {
        sasWidget.classList.add('hidden');
        messageInput.disabled = true;
        sendBtn.disabled = true;
      }

      // Render incremental message updates
      renderMessages(state.messages);
    } else {
      chatScreen.classList.remove('active');
      renderedMessageCount = 0;
      messagesContainer.innerHTML = `
        <div class="system-message">
            Waiting for peer to join this room... Send them the Room Code to connect.
        </div>
      `;
    }
  });

  function renderMessages(messages) {
    // If the list was reset (e.g. peer left and came back)
    if (messages.length === 0) {
      messagesContainer.innerHTML = '';
      renderedMessageCount = 0;
      return;
    }

    // Append new messages only
    for (let i = renderedMessageCount; i < messages.length; i++) {
      const msg = messages[i];
      const bubble = createMessageBubble(msg);
      messagesContainer.appendChild(bubble);
    }

    renderedMessageCount = messages.length;
    scrollToBottom();
  }

  function createMessageBubble(msg) {
    const isMe = msg.sender === 'me';
    const isSystem = msg.sender === 'system';

    if (isSystem) {
      const div = document.createElement('div');
      div.className = 'system-message';
      div.textContent = msg.text;
      return div;
    }

    const bubble = document.createElement('div');
    bubble.className = `message-bubble ${isMe ? 'me' : 'peer'}`;

    // Sender Label
    const header = document.createElement('div');
    header.className = 'msg-header';
    header.textContent = isMe ? 'You' : (store.state.peerAlias || 'Peer');
    bubble.appendChild(header);

    // Text Content
    const content = document.createElement('div');
    content.className = 'msg-content';
    content.textContent = msg.text;
    bubble.appendChild(content);

    // Timestamp
    const time = document.createElement('div');
    time.className = 'msg-time';
    const date = new Date(msg.timestamp);
    time.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    bubble.appendChild(time);

    return bubble;
  }

  function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }
}
