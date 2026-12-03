/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import EncryptedStorage from 'react-native-encrypted-storage';
import App from '../App';
import i18n from '../src/i18n';
import { useAppStore } from '../src/store/useAppStore';

const storage = (EncryptedStorage as unknown as { __store: Map<string, string> }).__store;

function text(tree: ReactTestRenderer.ReactTestRenderer): string {
  return tree.root
    .findAll((n) => typeof n.props.children === 'string')
    .map((n) => n.props.children)
    .join(' | ');
}

async function render() {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  // Let hydrate() finish.
  await ReactTestRenderer.act(async () => {
    await new Promise<void>((r) => setTimeout(r, 0));
  });
  return tree;
}

beforeEach(async () => {
  storage.clear();
  useAppStore.setState({ hydrated: false, session: null });
  await i18n.changeLanguage('en');
});

test('a new user starts at signup', async () => {
  const tree = await render();
  expect(text(tree)).toContain('Choose your language');
  expect(text(tree)).toContain('Exit');
});

test('a signed-up user opens straight on Home, in her language', async () => {
  storage.set(
    'safeher.session',
    JSON.stringify({
      userId: 'u1',
      token: 't',
      phone: '+251911234567',
      language: 'am',
      pin: '1234',
      contacts: [{ name: 'Hana', phone: '+251911000000', order: 1 }],
    }),
  );
  storage.set('safeher.settings', JSON.stringify({ language: 'am' }));
  const tree = await render();
  const shown = text(tree);
  expect(shown).toContain('ጸጥ ያለ SOS');
  expect(shown).toContain('ውጣ');
  expect(shown).not.toContain('Choose your language');
});
