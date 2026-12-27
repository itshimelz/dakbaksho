import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContactAcceptedNotificationCopy,
  buildDispatchNotificationCopy,
  resolveDeskNotifications,
} from '@/lib/postal/notifications';
import type { LetterRecord } from '@/types/postal';

function makeLetter(overrides: Partial<LetterRecord> = {}): LetterRecord {
  return {
    id: 'ltr-1',
    direction: 'incoming',
    senderType: 'USER',
    senderName: 'Ayesha',
    senderCity: 'chittagong',
    recipientName: 'Rahat',
    recipientCity: 'dhaka',
    salutation: 'Dear Rahat,',
    body: 'Hello there.',
    closing: 'Warmly,',
    paper: 'stock-cream',
    frame: 'frame-classic',
    ink: 'ink-sepia',
    font: 'font-literary',
    stamp: 'bengal',
    seal: 'rose',
    waxColor: '#7A1F1F',
    sentAtMs: 1_000_000,
    arrivesAtMs: 1_180_000,
    distanceKm: 242,
    leagues: 50,
    carrier: 'Steam Railway Post',
    totalHours: 1,
    postage: '2d',
    opened: false,
    archived: false,
    collected: false,
    deliveryState: 'IN_TRANSIT',
    version: 1,
    ...overrides,
  };
}

test('buildDispatchNotificationCopy handles anonymous, named guest, and express routes', () => {
  const anon = buildDispatchNotificationCopy({
    senderName: 'Ignored Name',
    isAnonymous: true,
    isExpress: false,
    carrier: 'City Foot Post',
    distanceKm: 120,
    durationMinutes: 3,
  });
  assert.equal(anon.title, 'Anonymous letter on the way');
  assert.equal(anon.message, 'Via City Foot Post · Origin hidden · Arrives in 3 min.');

  const namedGuest = buildDispatchNotificationCopy({
    senderName: 'Guest from Sylhet',
    isAnonymous: false,
    isExpress: false,
    carrier: 'Horse Mail Coach',
    distanceKm: 198,
    durationMinutes: 3,
  });
  assert.equal(namedGuest.title, 'Letter from Guest from Sylhet');
  assert.equal(namedGuest.message, 'Via Horse Mail Coach (198 km) · Arrives in 3 min.');

  const express = buildDispatchNotificationCopy({
    senderName: 'Afifa',
    isAnonymous: false,
    isExpress: true,
    carrier: 'Steam Railway Post',
    distanceKm: 242,
    durationMinutes: 15,
  });
  assert.equal(express.title, 'Express letter from Afifa');
  assert.equal(express.message, 'Via Steam Railway Post (242 km) · Arrives in 15 min.');
});

test('buildContactAcceptedNotificationCopy formats clean contact copy', () => {
  const copy = buildContactAcceptedNotificationCopy('Rafiq');
  assert.equal(copy.title, 'Rafiq accepted your request');
  assert.equal(copy.message, 'Now in your Contacts — you can send Express mail.');
});

test('resolveDeskNotifications upgrades in-transit mail to arrived and filters stale or duplicate rows', () => {
  const baseNotifs = [
    {
      id: 'ntf-1',
      letterId: 'ltr-1',
      title: 'Mail On The Way',
      message: 'Old static ETA',
      createdAtMs: 1_000_000,
      read: false,
    },
    {
      id: 'ntf-dup',
      letterId: 'ltr-1',
      title: 'Contact request',
      message: 'Duplicate row',
      createdAtMs: 1_001_000,
      read: false,
    },
    {
      id: 'ntf-recalled',
      letterId: 'ltr-recalled',
      title: 'Mail On The Way',
      message: 'Should vanish',
      createdAtMs: 1_002_000,
      read: false,
    },
    {
      id: 'ntf-contact',
      letterId: '',
      title: 'Contact added',
      message: 'Afifa accepted your request.',
      createdAtMs: 1_003_000,
      read: true,
    },
  ];
  const letters = [
    makeLetter({ id: 'ltr-1', arrivesAtMs: 1_180_000, deliveryState: 'IN_TRANSIT' }),
    makeLetter({ id: 'ltr-recalled', deliveryState: 'RECALLED' }),
  ];

  const duringTransit = resolveDeskNotifications({
    serverNotifications: baseNotifs,
    letters,
    nowMs: 1_060_000,
    isSignedIn: true,
    guestReadIds: new Set(),
  });
  assert.equal(duringTransit.length, 2);
  assert.equal(duringTransit[0].kind, 'mail_in_transit');
  assert.equal(duringTransit[0].targetTab, 'transit');
  assert.equal(duringTransit[0].title, 'Letter from Ayesha');
  assert.equal(duringTransit[1].kind, 'contact_accepted');
  assert.equal(duringTransit[1].targetTab, 'contacts');

  const afterArrival = resolveDeskNotifications({
    serverNotifications: baseNotifs,
    letters: [makeLetter({ id: 'ltr-1', arrivesAtMs: 1_180_000, deliveryState: 'ARRIVED_AT_POSTBOX' })],
    nowMs: 1_200_000,
    isSignedIn: true,
    guestReadIds: new Set(),
  });
  assert.equal(afterArrival[0].kind, 'mail_arrived');
  assert.equal(afterArrival[0].targetTab, 'letterbox');
  assert.equal(afterArrival[0].title, 'Letter arrived');
  assert.equal(afterArrival[0].message, 'From Ayesha · Ready to unseal in Letterbox.');
});

test('resolveDeskNotifications derives live reply notices for guest private desks', () => {
  const letters = [
    makeLetter({
      id: 'reply-transit',
      direction: 'incoming',
      senderType: 'ANONYMOUS',
      senderCity: 'undisclosed',
      arrivesAtMs: 1_180_000,
      deliveryState: 'IN_TRANSIT',
    }),
    makeLetter({
      id: 'reply-arrived-unread',
      direction: 'incoming',
      senderName: 'Karim',
      arrivesAtMs: 1_100_000,
      deliveryState: 'ARRIVED_AT_POSTBOX',
      opened: false,
    }),
    makeLetter({
      id: 'reply-arrived-opened',
      direction: 'incoming',
      senderName: 'Nila',
      arrivesAtMs: 1_090_000,
      deliveryState: 'COLLECTED',
      opened: true,
    }),
    makeLetter({
      id: 'sent-out',
      direction: 'outgoing',
      arrivesAtMs: 1_180_000,
      deliveryState: 'IN_TRANSIT',
    }),
  ];

  const notices = resolveDeskNotifications({
    serverNotifications: [],
    letters,
    nowMs: 1_120_000,
    isSignedIn: false,
    guestReadIds: new Set(['guest_ntf_reply-transit']),
  });

  assert.equal(notices.length, 3);
  assert.equal(notices[0].id, 'guest_ntf_reply-arrived-unread');
  assert.equal(notices[0].kind, 'mail_arrived');
  assert.equal(notices[0].read, false);
  assert.equal(notices[0].title, 'Reply arrived');

  assert.equal(notices[1].id, 'guest_ntf_reply-arrived-opened');
  assert.equal(notices[1].read, true);

  assert.equal(notices[2].id, 'guest_ntf_reply-transit');
  assert.equal(notices[2].kind, 'mail_in_transit');
  assert.equal(notices[2].isAnonymous, true);
  assert.equal(notices[2].read, true);
  assert.equal(notices[2].title, 'Anonymous reply on the way');
});
