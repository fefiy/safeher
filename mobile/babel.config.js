const fs = require('fs');
const path = require('path');

function loadEnvApiUrl() {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(/^API_BASE_URL=(.+)$/m);
    if (match && match[1]) {
      return match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  return process.env.API_BASE_URL || 'http://10.0.2.2:3000';
}

function inlineApiBaseUrlPlugin({ types: t }) {
  const apiUrl = loadEnvApiUrl();
  return {
    visitor: {
      MemberExpression(memberPath) {
        if (memberPath.matchesPattern('process.env.SAFEHER_API_BASE_URL')) {
          memberPath.replaceWith(t.stringLiteral(apiUrl));
        }
      },
    },
  };
}

module.exports = {
  presets: ['module:@react-native/babel-preset', 'nativewind/babel'],
  plugins: [inlineApiBaseUrlPlugin],
};
