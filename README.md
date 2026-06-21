# Secure P2P Encrypted Chat

A secure, serverless-state, 1-to-1 peer-to-peer encrypted chat application utilizing WebRTC, native Web Cryptography, WebSockets for signaling, and Docker containerization.

## Key Features

*   **1-to-1 Ephemeral Messaging**: No rooms support more than 2 peers.
*   **Zero Database / Ephemeral State**: Messages and keys are held purely in browser memory state. Refreshing the tab destroys all history and session keys.
*   **End-to-End Encryption (E2EE)**: Key exchange is executed via ephemeral prime256v1 Elliptic Curve Diffie-Hellman (ECDH) over the WebRTC Data Channel.
*   **Message Encryption**: Symmetric encryption uses 256-bit AES-GCM with a cryptographically secure random 12-byte initialization vector (IV) per message.
*   **MitM Protection**: Displays a 5-emoji Short Authentication String (SAS) computed from public key hashes. Users can verify this visually to ensure no active middleman intercepts negotiations.
*   **Persistent Reconnection**: Robust WebSocket reconnection with exponential backoff and WebRTC disconnection handling.

---

## Getting Started

### Prerequisites
*   [Docker](https://www.docker.com/) and Docker Compose (Optional)
*   [Node.js](https://nodejs.org/) (v18+)

### Method 1: Running with Docker (Recommended)

1.  From the root directory, start the containers:
    ```bash
    docker-compose up --build
    ```
2.  Open your browser and navigate to:
    *   Client Application: [http://localhost](http://localhost)
    *   Signaling Server endpoint: [http://localhost:8080/health](http://localhost:8080/health)

### Method 2: Running Locally (Development)

#### 1. Signaling Server
```bash
cd server
npm install
npm start
```
The server will run on `http://localhost:8080`.

#### 2. Web Client
Since the client is written in pure vanilla HTML, CSS, and JS (ES Modules), you can serve the `client/` folder using any static web server:

Using Python:
```bash
cd client
python -m http.server 8000
```
Open [http://localhost:8000](http://localhost:8000) in your browser.

---

## Architectural Data Flow

1.  **Discovery**: Both clients join a shared Room Code via secure WebSockets.
2.  **WebRTC Negotiation**: The signaling server relays SDP offers, answers, and ICE network candidates.
3.  **Data Channel**: Direct P2P communication is established. WebSocket signaling is now idle.
4.  **Crypto Handshake**: Ephemeral ECDH public keys are sent over the data channel. Both clients derive a shared secret and hash it to compute the SAS emoji code.
5.  **Secure Chatting**: Text is encrypted locally with AES-GCM-256 and sent over the Data Channel.
