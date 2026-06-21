/**
 * Application configurations.
 */

// Determine signaling URL based on environment (supporting separate static client + signaling deployments)
const getSignalingUrl = () => {
  // 1. Allow overriding via global window configuration (useful for runtime injection)
  if (window.SIGNALING_URL) {
    return window.SIGNALING_URL;
  }

  // 2. Production signaling server override (e.g., 'wss://your-signaling-server.onrender.com')
  // If left empty, the client will fall back to using the same host at /ws (ideal for Docker/Nginx proxies)
  const PRODUCTION_SIGNALING_URL = '';

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.host;

  // Local development fallback
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    // If client is served directly from the signaling server (same port)
    if (window.location.port === '8080') {
      return `${protocol}//${host}/ws`;
    }
    // If client is served from a development static server (e.g., Python on port 8000)
    return `${protocol}//localhost:8080/ws`;
  }

  return PRODUCTION_SIGNALING_URL || `${protocol}//${host}/ws`;
};

export const CONFIG = {
  SIGNALING_URL: getSignalingUrl(),
  
  // WebRTC ICE Configurations
  RTC_CONFIG: {
    iceServers: [
      {
        urls: [
          'stun:stun.l.google.com:19302',
          'stun:stun1.l.google.com:19302',
          'stun:stun2.l.google.com:19302'
        ]
      }
      // In production, insert private TURN configurations here:
      // {
      //   urls: "turn:your-turn-server.com:3478",
      //   username: "p2p-user",
      //   credential: "secure-password"
      // }
    ]
  }
};
