import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../data/seedData';
import {
  buildCloudBackupEnvelope,
  buildPublicStatsSummary,
  generateCandidateHandles,
  getInitials,
  mapFirebaseAuthError,
  MAX_BACKUP_PAYLOAD_BYTES,
  mergeBackupIntoLocalState,
  mergeCaddyBooks,
  normalizeHandle,
  parseAndValidateBackupPayload,
  suggestHandleFromUser,
  validateAvatarDataUrl,
  validateEmail,
  validateHandle,
  validatePassword,
  validateProfileInput,
} from '../profileValidation';

describe('profileValidation', () => {
  it('normalizes and validates player handles strictly', () => {
    expect(normalizeHandle(' @Chain_Bang_99 ')).toBe('chain_bang_99');
    expect(validateHandle('@chain_bang_99')).toBeNull();
    expect(validateHandle('ab')).toMatch(/at least 3/i);
    expect(validateHandle('a'.repeat(21))).toMatch(/20 characters/i);
    expect(validateHandle('bad-handle!')).toMatch(/lowercase letters/i);
    expect(validateHandle('')).toMatch(/required/i);
  });

  it('validates email and password constraints', () => {
    expect(validateEmail('player@openflight.app')).toBeNull();
    expect(validateEmail('not-an-email')).toMatch(/valid email/i);
    expect(validatePassword('1234567')).toMatch(/at least 8/i);
    expect(validatePassword('strongpass123')).toBeNull();
  });

  it('formats avatar initials cleanly', () => {
    expect(getInitials('Maya Lin')).toBe('ML');
    expect(getInitials('hyzer')).toBe('HY');
    expect(getInitials('   ')).toBe('OF');
  });

  it('validates and cleans full profile form input', () => {
    const valid = validateProfileInput({
      handle: '@Forest_Ace',
      displayName: '  Forest Ace  ',
      pdgaNumber: '123456',
      homeCourse: ' DeLaveaga ',
      throwHand: 'RHFH',
      distanceUnit: 'm',
      bio: 'Throwing beat-in putters.',
      avatarColor: '#1F5139',
      avatarDataUrl: null,
      isPublic: true,
    });
    expect(valid.ok).toBe(true);
    expect(valid.cleaned).toEqual({
      handle: 'forest_ace',
      displayName: 'Forest Ace',
      pdgaNumber: 123456,
      homeCourse: 'DeLaveaga',
      throwHand: 'RHFH',
      distanceUnit: 'm',
      bio: 'Throwing beat-in putters.',
      avatarColor: '#1F5139',
      avatarDataUrl: null,
      isPublic: true,
    });

    const bad = validateProfileInput({
      handle: '!',
      displayName: '   ',
      pdgaNumber: '0',
      homeCourse: 'x'.repeat(85),
      throwHand: 'RHBH',
      distanceUnit: 'ft',
      bio: 'y'.repeat(245),
      avatarColor: '#C94A1E',
      isPublic: false,
    });
    expect(bad.ok).toBe(false);
    expect(Object.keys(bad.errors)).toEqual(
      expect.arrayContaining(['handle', 'displayName', 'pdgaNumber', 'homeCourse', 'bio'])
    );
  });

  it('builds Firestore-rule-compliant public stats summary', () => {
    const seed = createInitialState();
    const stats = buildPublicStatsSummary(seed);
    expect(stats.roundsPlayed).toBeGreaterThanOrEqual(0);
    expect(stats.birdiePct).toBeGreaterThanOrEqual(0);
    expect(stats.birdiePct).toBeLessThanOrEqual(100);
    expect(stats.discCount).toBe(seed.bag.filter((d) => d.inBag).length);
    if (stats.avgRating !== null) {
      expect(stats.avgRating).toBeGreaterThanOrEqual(400);
      expect(stats.avgRating).toBeLessThanOrEqual(1200);
    }
  });

  it('builds, enforces size cap, parses, and merges cloud backups non-destructively', () => {
    const local = createInitialState();
    const remote = createInitialState();
    const remoteRound = {
      ...remote.rounds[0],
      id: 'rnd-cloud-only',
      startedAt: '2026-12-20T18:00:00.000Z',
    };
    remote.rounds = [remoteRound, ...remote.rounds];

    const caddyBook = {
      [local.courses[0].id]: {
        'layout-1:1': {
          preferredDisc: 'Teebird',
          shotShape: 'hyzer' as const,
          strategy: 'Low ceiling left',
          updatedAt: '2026-12-20T18:00:00.000Z',
        },
      },
    };

    const env = buildCloudBackupEnvelope(
      remote,
      caddyBook,
      'uid-123',
      'Web Browser',
      '2026-12-20T18:05:00.000Z'
    );
    expect(env.ok).toBe(true);
    expect(env.bytes).toBeLessThan(MAX_BACKUP_PAYLOAD_BYTES);
    expect(env.doc?.schemaVersion).toBe(3);
    expect(env.doc?.counts.caddyBookCourses).toBe(1);

    const parsed = parseAndValidateBackupPayload(env.doc!.payloadJson);
    expect(parsed.ok).toBe(true);
    const mergedState = mergeBackupIntoLocalState(local, parsed.state!);
    expect(mergedState.rounds.some((r) => r.id === 'rnd-cloud-only')).toBe(true);
    expect(mergedState.rounds.length).toBe(local.rounds.length + 1);

    const mergedBook = mergeCaddyBooks(
      {
        [local.courses[0].id]: {
          'layout-1:1': { strategy: 'Keep local', updatedAt: '2026-12-21T00:00:00.000Z' },
        },
      },
      {
        [local.courses[0].id]: {
          'layout-1:1': { strategy: 'Older remote', updatedAt: '2026-12-19T00:00:00.000Z' },
          'layout-1:2': { strategy: 'Remote hole 2', updatedAt: '2026-12-20T00:00:00.000Z' },
        },
      }
    );
    expect(mergedBook[local.courses[0].id]['layout-1:1'].strategy).toBe('Keep local');
    expect(mergedBook[local.courses[0].id]['layout-1:2'].strategy).toBe('Remote hole 2');

    // Enforce 950 KB limit
    const bloated = createInitialState();
    bloated.settings.primaryPlayerName = 'x'.repeat(MAX_BACKUP_PAYLOAD_BYTES + 10);
    const tooBig = buildCloudBackupEnvelope(bloated, {}, 'uid-123', 'Web');
    expect(tooBig.ok).toBe(false);
    expect(tooBig.error).toMatch(/single-snapshot limit/i);
  });

  it('maps Firebase auth error codes into plain-English copy', () => {
    expect(mapFirebaseAuthError({ code: 'auth/email-already-in-use' })).toMatch(
      /already exists/i
    );
    expect(mapFirebaseAuthError({ code: 'auth/invalid-credential' })).toMatch(
      /incorrect email or password/i
    );
    expect(mapFirebaseAuthError({ code: 'auth/network-request-failed' })).toMatch(
      /offline/i
    );
    expect(mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' })).toMatch(
      /closed/i
    );
    expect(mapFirebaseAuthError({ code: 'auth/popup-blocked' })).toMatch(
      /Email & Password/i
    );
    expect(
      mapFirebaseAuthError({ code: 'auth/account-exists-with-different-credential' })
    ).toMatch(/Email & Password/i);
    expect(mapFirebaseAuthError({ code: 'auth/unauthorized-domain' })).toMatch(
      /Email & Password/i
    );
  });

  it('suggests valid handles from Google display names or emails', () => {
    expect(suggestHandleFromUser('Forest Ace!', 'forest@example.com')).toBe('forest_ace');
    expect(suggestHandleFromUser('', 'chain.bang+99@example.com')).toBe('chain_bang_99');
    expect(suggestHandleFromUser('Al', 'a@example.com')).toBe('al_dg');
    expect(suggestHandleFromUser('Super Long Disc Golfer Name Extra', null).length).toBeLessThanOrEqual(20);
    expect(suggestHandleFromUser('', '')).toBe('');
  });

  it('generates unique valid candidate handles for auto-provisioning', () => {
    const detA = generateCandidateHandles('Quick Hook Player', 'q@example.com', 245);
    const detB = generateCandidateHandles('Quick Hook Player', 'q@example.com', 245);
    expect(detA).toEqual(detB);
    expect(detA.length).toBeGreaterThanOrEqual(6);
    expect(new Set(detA).size).toBe(detA.length);
    for (const h of detA) {
      expect(validateHandle(h)).toBeNull();
    }

    const empty = generateCandidateHandles('', '', 500);
    expect(empty[0]).toBe('player');
    expect(empty.length).toBe(8);
    for (const h of empty) {
      expect(validateHandle(h)).toBeNull();
    }

    const short = generateCandidateHandles('Al', null, 111);
    const veryLong = generateCandidateHandles(
      'Super Extremely Long Disc Golfer Name Ever',
      null,
      8888
    );
    for (const h of [...short, ...veryLong]) {
      expect(validateHandle(h)).toBeNull();
      expect(h.length).toBeGreaterThanOrEqual(3);
      expect(h.length).toBeLessThanOrEqual(20);
    }

    const special = generateCandidateHandles('!!! ###', null, 321);
    expect(special.length).toBe(8);
    for (const h of special) {
      expect(validateHandle(h)).toBeNull();
    }
  });

  it('validates safe raster avatar data URLs and blocks SVG/HTTP/oversized strings', () => {
    expect(validateAvatarDataUrl(null)).toBeNull();
    expect(validateAvatarDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBeNull();
    expect(validateAvatarDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBeNull();
    expect(validateAvatarDataUrl('data:image/webp;base64,UklGRg==')).toBeNull();
    expect(validateAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toMatch(/JPEG, PNG, or WebP/i);
    expect(validateAvatarDataUrl('https://evil.example/a.png')).toMatch(/JPEG, PNG, or WebP/i);
    expect(
      validateAvatarDataUrl(`data:image/jpeg;base64,${'A'.repeat(96_000)}`)
    ).toMatch(/too large/i);
  });
});
