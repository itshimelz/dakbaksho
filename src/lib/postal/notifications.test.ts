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
    guestReadIds: new Set(['guest_ntf_transit_reply-transit']),
  });

  assert.equal(notices.length, 3);
  assert.equal(notices[0].id, 'guest_ntf_arrived_reply-arrived-unread');
  assert.equal(notices[0].kind, 'mail_arrived');
  assert.equal(notices[0].read, false);
  assert.equal(notices[0].title, 'Reply arrived');

  assert.equal(notices[1].id, 'guest_ntf_arrived_reply-arrived-opened');
  assert.equal(notices[1].read, true);

  assert.equal(notices[2].id, 'guest_ntf_transit_reply-transit');
  assert.equal(notices[2].kind, 'mail_in_transit');
  assert.equal(notices[2].isAnonymous, true);
  assert.equal(notices[2].read, true);
  assert.equal(notices[2].title, 'Anonymous reply on the way');

  const afterArrival = resolveDeskNotifications({
    serverNotifications: [],
    letters,
    nowMs: 1_190_000,
    isSignedIn: false,
    guestReadIds: new Set(['guest_ntf_transit_reply-transit']),
  });
  const arrivedReply = afterArrival.find((n) => n.letterId === 'reply-transit');
  assert.ok(arrivedReply);
  assert.equal(arrivedReply.id, 'guest_ntf_arrived_reply-transit');
  assert.equal(arrivedReply.kind, 'mail_arrived');
  assert.equal(arrivedReply.read, false);
});

test('resolveDeskNotifications preserves sender delivery, return, and contact notices referencing letters', () => {
  const letters = [
    makeLetter({
      id: 'ltr-out-delivered',
      direction: 'outgoing',
      senderName: 'Shankhaneel',
      recipientName: 'Rahat',
      postage: 'Express · 4d',
      arrivesAtMs: 1_100_000,
      deliveryState: 'OPENED',
      opened: true,
    }),
    makeLetter({
      id: 'ltr-out-returned',
      direction: 'outgoing',
      senderName: 'Shankhaneel',
      recipientName: 'unregistered@example.com',
      arrivesAtMs: 1_050_000,
      deliveryState: 'RETURNED_TO_SENDER',
      opened: false,
    }),
    makeLetter({
      id: 'ltr-in-contact',
      direction: 'incoming',
      senderName: 'Afifa',
      arrivesAtMs: 1_020_000,
      deliveryState: 'OPENED',
      opened: true,
    }),
  ];

  const serverNotifications = [
    {
      id: 'ntf-delivered',
      letterId: 'ltr-out-delivered',
      title: 'Letter delivered',
      message: 'Your letter to Rahat has arrived in their waiting stack and is ready to collect.',
      createdAtMs: 1_100_000,
      read: false,
    },
    {
      id: 'ntf-delivered-unloaded',
      letterId: 'ltr-not-in-page',
      title: 'Letter delivered',
      message: 'Your letter to Karim has arrived in their waiting stack and is ready to collect.',
      createdAtMs: 1_090_000,
      read: true,
    },
    {
      id: 'ntf-returned',
      letterId: 'ltr-out-returned',
      title: 'Letter Returned (Unclaimed)',
      message: 'A letter sent to an unregistered email was not claimed within 30 days and has been returned.',
      createdAtMs: 1_080_000,
      read: false,
    },
    {
      id: 'ntf-contact-with-letter',
      letterId: 'ltr-in-contact',
      title: 'Afifa accepted your request',
      message: 'Now in your Contacts — you can send Express mail.',
      createdAtMs: 1_070_000,
      read: false,
    },
  ];

  const notices = resolveDeskNotifications({
    serverNotifications,
    letters,
    nowMs: 1_200_000,
    isSignedIn: true,
    guestReadIds: new Set(),
  });

  assert.equal(notices.length, 4);

  assert.equal(notices[0].id, 'ntf-delivered');
  assert.equal(notices[0].kind, 'mail_delivered');
  assert.equal(notices[0].title, 'Letter delivered');
  assert.equal(
    notices[0].message,
    'Your letter to Rahat has arrived in their waiting stack and is ready to collect.'
  );
  assert.equal(notices[0].isExpress, false);
  assert.equal(notices[0].isAnonymous, false);
  assert.equal(notices[0].targetTab, 'atlas');

  assert.equal(notices[1].id, 'ntf-delivered-unloaded');
  assert.equal(notices[1].kind, 'mail_delivered');
  assert.equal(notices[1].title, 'Letter delivered');
  assert.equal(notices[1].targetTab, 'atlas');

  assert.equal(notices[2].id, 'ntf-returned');
  assert.equal(notices[2].kind, 'general');
  assert.equal(notices[2].title, 'Letter Returned (Unclaimed)');
  assert.equal(notices[2].targetTab, 'atlas');

  assert.equal(notices[3].id, 'ntf-contact-with-letter');
  assert.equal(notices[3].kind, 'contact_accepted');
  assert.equal(notices[3].title, 'Afifa accepted your request');
  assert.equal(notices[3].message, 'Now in your Contacts — you can send Express mail.');
  assert.equal(notices[3].targetTab, 'contacts');
});

test('resolveDeskNotifications maps Wax seal broken to sealed_link_opened and /profile/shared', () => {
  const notices = resolveDeskNotifications({
    serverNotifications: [
      {
        id: 'ntf-sealed-open',
        letterId: 'ltr-shared-1',
        title: 'Wax seal broken',
        message: 'Your sealed letter to The Guest was just opened.',
        createdAtMs: 1_150_000,
        read: false,
      },
    ],
    letters: [],
    nowMs: 1_200_000,
    isSignedIn: true,
    guestReadIds: new Set(),
  });

  assert.equal(notices.length, 1);
  assert.equal(notices[0].kind, 'sealed_link_opened');
  assert.equal(notices[0].targetPath, '/profile/shared');
  assert.equal(notices[0].isServerNotification, true);
});

test('resolveDeskNotifications deduplicates dispatch and arrival rows for the same incoming letter', () => {
  const notices = resolveDeskNotifications({
    serverNotifications: [
      {
        id: 'ntf-arrived',
        letterId: 'ltr-dup-1',
        title: 'Mail arrived',
        message: 'Ready in waiting stack.',
        createdAtMs: 1_200_000,
        read: false,
      },
      {
        id: 'ntf-dispatch',
        letterId: 'ltr-dup-1',
        title: 'Letter from Ayesha',
        message: 'Via City Foot Post.',
        createdAtMs: 1_000_000,
        read: false,
      },
    ],
    letters: [
      makeLetter({ id: 'ltr-dup-1', arrivesAtMs: 1_190_000, deliveryState: 'ARRIVED_AT_POSTBOX' }),
    ],
    nowMs: 1_250_000,
    isSignedIn: true,
    guestReadIds: new Set(),
  });

  assert.equal(notices.length, 1);
  assert.equal(notices[0].id, 'ntf-arrived');
  assert.equal(notices[0].kind, 'mail_arrived');
});

test('resolveDeskNotifications maps Sealed link paused to sealed_link_frozen and /profile/shared', () => {
  const notices = resolveDeskNotifications({
    serverNotifications: [
      {
        id: 'ntf-sealed-frozen',
        letterId: 'ltr-shared-2',
        title: 'Sealed link paused',
        message: 'Unusual traffic detected.',
        createdAtMs: 1_160_000,
        read: false,
      },
    ],
    letters: [],
    nowMs: 1_200_000,
    isSignedIn: true,
    guestReadIds: new Set(),
  });

  assert.equal(notices.length, 1);
  assert.equal(notices[0].kind, 'sealed_link_frozen');
  assert.equal(notices[0].targetPath, '/profile/shared');
  assert.equal(notices[0].isServerNotification, true);
});
