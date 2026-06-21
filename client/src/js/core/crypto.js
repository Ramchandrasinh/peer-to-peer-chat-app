/**
 * Cryptographic helper module.
 * Implements ephemeral end-to-end encryption (ECDH + AES-GCM)
 * strictly in-memory using native Web Crypto APIs.
 */

// List of 32 distinct emojis for Short Authentication String (SAS) verification
const EMOJIS = [
  '🚀', '🔮', '💎', '🔒', '🦊', '🦉', '🌋', '🌊', '🌈', '🍀',
  '🍕', '🎈', '🎉', '🎸', '🪐', '🦄', '🦁', '🌴', '🍩', '🥑',
  '👾', '👑', '🎭', '⚓', '🧸', '💡', '🔔', '🔋', '🎲', '🧩',
  '🎨', '⚡'
];

/**
 * Generates an ephemeral ECDH keypair on P-256 curve.
 * @returns {Promise<CryptoKeyPair>}
 */
export async function generateKeyPair() {
  return await window.crypto.subtle.generateKey(
    {
      name: 'ECDH',
      namedCurve: 'P-256'
    },
    true, // extractable (required to share public key)
    ['deriveKey', 'deriveBits']
  );
}

/**
 * Exports public key into raw binary array.
 * @param {CryptoKey} publicKey 
 * @returns {Promise<Uint8Array>}
 */
export async function exportPublicKey(publicKey) {
  const buffer = await window.crypto.subtle.exportKey('raw', publicKey);
  return new Uint8Array(buffer);
}

/**
 * Imports raw binary public key from peer.
 * @param {Uint8Array} rawKeyBytes 
 * @returns {Promise<CryptoKey>}
 */
export async function importPeerPublicKey(rawKeyBytes) {
  return await window.crypto.subtle.importKey(
    'raw',
    rawKeyBytes,
    {
      name: 'ECDH',
      namedCurve: 'P-256'
    },
    true,
    []
  );
}

/**
 * Derives a shared symmetric AES-GCM-256 key from our private key and peer's public key.
 * @param {CryptoKey} privateKey 
 * @param {CryptoKey} peerPublicKey 
 * @returns {Promise<CryptoKey>}
 */
export async function deriveSymmetricKey(privateKey, peerPublicKey) {
  // 1. Perform ECDH key agreement to get bits
  const sharedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'ECDH',
      public: peerPublicKey
    },
    privateKey,
    256 // Number of bits to derive
  );

  // 2. Import derived bits as raw key material for HKDF
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    sharedBits,
    'HKDF',
    false,
    ['deriveKey']
  );

  // 3. Derive final AES-GCM 256-bit key using HKDF
  return await window.crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(16), // Ephemeral connection; empty salt is cryptographically secure here
      info: new TextEncoder().encode('p2p-chat-e2ee-key')
    },
    baseKey,
    {
      name: 'AES-GCM',
      length: 256
    },
    false, // Not extractable (cannot leak from memory)
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts cleartext using AES-GCM and prepends a random 12-byte IV.
 * @param {CryptoKey} aesKey 
 * @param {string} plaintext 
 * @returns {Promise<string>} Base64-encoded encrypted packet
 */
export async function encrypt(aesKey, plaintext) {
  const encoder = new TextEncoder();
  const data = encoder.encode(plaintext);
  
  // Generate cryptographically secure random 12-byte IV
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  
  const ciphertextBuffer = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv
    },
    aesKey,
    data
  );

  // Pack IV + ciphertext into a single array
  const packet = new Uint8Array(iv.length + ciphertextBuffer.byteLength);
  packet.set(iv, 0);
  packet.set(new Uint8Array(ciphertextBuffer), iv.length);

  // Return base64 encoded packet
  return btoa(String.fromCharCode(...packet));
}

/**
 * Decrypts a base64-encoded encrypted packet using AES-GCM.
 * @param {CryptoKey} aesKey 
 * @param {string} base64Packet 
 * @returns {Promise<string>} Decrypted cleartext
 */
export async function decrypt(aesKey, base64Packet) {
  const binaryString = atob(base64Packet);
  const packet = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    packet[i] = binaryString.charCodeAt(i);
  }

  // Extract IV (first 12 bytes) and ciphertext
  const iv = packet.slice(0, 12);
  const ciphertext = packet.slice(12);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv
    },
    aesKey,
    ciphertext
  );

  return new TextDecoder().decode(decryptedBuffer);
}

/**
 * Generates a shared 5-emoji SAS verification string based on a hash of public keys.
 * @param {Uint8Array} ourRawPub 
 * @param {Uint8Array} peerRawPub 
 * @returns {Promise<string>} Emoji sequence string
 */
export async function generateSAS(ourRawPub, peerRawPub) {
  // Sort lexicographically to ensure order independence (both peers generate identical order)
  const isOurKeySmaller = [...ourRawPub].map((val, i) => val - peerRawPub[i]).find(val => val !== 0) < 0;
  const orderedKeys = isOurKeySmaller 
    ? concatUint8Arrays(ourRawPub, peerRawPub)
    : concatUint8Arrays(peerRawPub, ourRawPub);

  // Compute SHA-256 digest
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', orderedKeys);
  const hashArray = new Uint8Array(hashBuffer);

  // Map 5 bytes of the digest to 5 emojis (masking to 5 bits / index 0-31)
  const sasEmojis = [];
  for (let i = 0; i < 5; i++) {
    const index = hashArray[i] & 0x1f; // 0x1f mask restricts index to 0-31
    sasEmojis.push(EMOJIS[index]);
  }

  return sasEmojis.join(' ');
}

function concatUint8Arrays(a, b) {
  const c = new Uint8Array(a.length + b.length);
  c.set(a, 0);
  c.set(b, a.length);
  return c;
}
