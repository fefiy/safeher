const fs = require('fs');
const path = require('path');

/**
 * Reads mobile/.env (falls back to process.env) so values can be inlined at build time.
 * Only non-secret values belong here: the API address and the mock-API switch.
 */
function loadEnv() {
  const values = {};
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match) {
        values[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
      }
    }
  }
  return {
    SAFEHER_API_BASE_URL:
      values.API_BASE_URL || process.env.API_BASE_URL || 'http://10.0.2.2:3000',
    SAFEHER_USE_MOCK_API:
      values.USE_MOCK_API || process.env.USE_MOCK_API || 'true',
  };
}

function inlineEnvPlugin({ types: t }) {
  const env = loadEnv();
  return {
    visitor: {
      MemberExpression(memberPath) {
        for (const key of Object.keys(env)) {
          if (memberPath.matchesPattern(`process.env.${key}`)) {
            memberPath.replaceWith(t.stringLiteral(env[key]));
            return;
          }
        }
      },
    },
  };
}

module.exports = {
  presets: ['module:@react-native/babel-preset', 'nativewind/babel'],
  plugins: [inlineEnvPlugin],
};
