import assert from 'node:assert/strict';
import test from 'node:test';
import { CLUBS_BY_ID } from '../src/data/catalog';
import {
  DEFAULT_AMBIENT_PRIMARY,
  hexToRgbTriplet,
  isFreshArticle,
  resolveClubAmbientGlow,
} from './ambientTheme';

test('resolveClubAmbientGlow tints top ambient glow with user #1 followed club and falls back to Apple Sapphire', () => {
  const bayernGlow = resolveClubAmbientGlow(['bayern', 'real-madrid'], CLUBS_BY_ID);
  assert.equal(bayernGlow.clubName, CLUBS_BY_ID.bayern.name);
  assert.equal(bayernGlow.primaryHex, CLUBS_BY_ID.bayern.primaryColor);
  assert.ok(bayernGlow.primaryRgb.includes(','));

  // Empty followed list defaults cleanly to Apple Sapphire #0A84FF
  const defaultGlow = resolveClubAmbientGlow([], CLUBS_BY_ID);
  assert.equal(defaultGlow.primaryHex, DEFAULT_AMBIENT_PRIMARY);
  assert.equal(defaultGlow.primaryRgb, '10, 132, 255');
  assert.equal(defaultGlow.clubName, null);

  // Neutral white primary (e.g. Real Madrid #FFFFFF) automatically uses its vibrant secondary accent or Sapphire
  const realGlow = resolveClubAmbientGlow(['real-madrid'], CLUBS_BY_ID);
  assert.notEqual(realGlow.primaryHex.toLowerCase(), '#ffffff');
});

test('isFreshArticle returns true strictly for articles published under 30 minutes ago', () => {
  assert.equal(isFreshArticle(0), true);
  assert.equal(isFreshArticle(12), true);
  assert.equal(isFreshArticle(29), true);
  assert.equal(isFreshArticle(30), false);
  assert.equal(isFreshArticle(65), false);
  assert.equal(isFreshArticle(undefined), false);
  assert.equal(hexToRgbTriplet('#0A84FF'), '10, 132, 255');
});
