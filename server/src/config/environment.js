/**
 * Validates and exposes environment configurations.
 */

const PORT = parseInt(process.env.PORT || '8080', 10);
const NODE_ENV = process.env.NODE_ENV || 'development';

if (isNaN(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`[CONFIG ERROR] Invalid port specified: ${process.env.PORT}`);
  process.exit(1);
}

module.exports = {
  PORT,
  NODE_ENV
};
