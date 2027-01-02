import { calculate1886Transit } from '@/lib/postal/transit';
import type {
  DeskContact,
  DeskContactRequest,
  DeskNotification,
  DeskOutgoingContactRequest,
} from '@/types/desk';
import type { LetterRecord } from '@/types/postal';

export const DEV_TEST_ID_PREFIX = 'dev-test-';

function isLocalDevRuntime(): boolean {
  if (process.env.NODE_ENV !== 'development') return false;
  if (process.env.NEXT_PUBLIC_ENABLE_DEV_FIXTURES === 'false') return false;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local');
}

export function isDevTestLetter(id?: string | null): boolean {
  return process.env.NODE_ENV === 'development' && Boolean(id?.startsWith(DEV_TEST_ID_PREFIX));
}

export function stripDevTestLetters(letters: LetterRecord[]): LetterRecord[] {
  if (process.env.NODE_ENV !== 'development') return letters;
  return letters.filter((l) => !l.id.startsWith(DEV_TEST_ID_PREFIX));
}

function makeFixture(
  nowMs: number,
  spec: {
    id: string;
    direction: 'incoming' | 'outgoing';
    senderType?: 'USER' | 'ANONYMOUS';
    senderName: string;
    senderCity: string;
    recipientName: string;
    recipientCity: string;
    salutation: string;
    body: string;
    closing: string;
    paper: LetterRecord['paper'];
    frame: LetterRecord['frame'];
    ink: LetterRecord['ink'];
    font: LetterRecord['font'];
    stamp: LetterRecord['stamp'];
    seal: LetterRecord['seal'];
    waxColor: string;
    sentAgoMs: number;
    arrivesInMs: number;
    express?: boolean;
    opened?: boolean;
    archived?: boolean;
    collected?: boolean;
    quarantined?: boolean;
    deliveryState: LetterRecord['deliveryState'];
    recalledAtMs?: number | null;
    postcardVariant?: LetterRecord['postcardVariant'];
    attachedTrack?: LetterRecord['attachedTrack'];
    senderPostalAddress?: string;
    recipientPoBoxCode?: string;
    recipientPostalAddress?: string;
    contactStatus?: LetterRecord['contactStatus'];
  }
): LetterRecord {
  const transit = calculate1886Transit(spec.senderCity, spec.recipientCity, {
    express: Boolean(spec.express),
  });
  const senderType = spec.senderType ?? 'USER';
  return {
    id: `${DEV_TEST_ID_PREFIX}${spec.id}`,
    direction: spec.direction,
    senderType,
    senderName: spec.senderName,
    senderCity: senderType === 'ANONYMOUS' ? 'undisclosed' : spec.senderCity,
    recipientName: spec.recipientName,
    recipientCity: spec.recipientCity,
    salutation: spec.salutation,
    body: spec.body,
    closing: spec.closing,
    paper: spec.paper,
    frame: spec.frame,
    ink: spec.ink,
    font: spec.font,
    stamp: spec.stamp,
    seal: spec.seal,
    waxColor: spec.waxColor,
    postcardVariant: spec.postcardVariant,
    attachedTrack: spec.attachedTrack ?? null,
    sentAtMs: nowMs - spec.sentAgoMs,
    arrivesAtMs: nowMs + spec.arrivesInMs,
    distanceKm: transit.distanceKm,
    leagues: transit.leagues,
    carrier: transit.carrier,
    totalHours: transit.totalHours,
    postage: transit.postage,
    opened: Boolean(spec.opened),
    archived: Boolean(spec.archived),
    collected: Boolean(spec.collected),
    quarantined: Boolean(spec.quarantined),
    deliveryState: spec.deliveryState,
    version: 1,
    recalledAtMs: spec.recalledAtMs ?? null,
    senderPostalAddress: spec.senderPostalAddress,
    recipientPoBoxCode: spec.recipientPoBoxCode,
    recipientPostalAddress: spec.recipientPostalAddress,
    canRequestContact: false,
    contactStatus: spec.contactStatus ?? 'none',
  };
}

export function buildDevTestLetters(nowMs = Date.now()): LetterRecord[] {
  const min = 60 * 1000;
  const hour = 60 * min;
  const day = 24 * hour;

  return [
    makeFixture(nowMs, {
      id: 'flipbook-en-multipage',
      direction: 'incoming',
      senderName: 'Arundhati Sen',
      senderCity: 'chattogram',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      senderPostalAddress: 'arundhati@dakbaksho.org',
      salutation: 'My Dear Friend,',
      body: [
        'The monsoon reached the harbor just before dusk today, turning the tin roofs along Agrabad into a steady drumbeat that made it impossible to keep working at the ledger. I stepped onto the veranda with a cup of ginger tea and watched the ferries cross the Karnaphuli with their amber lanterns swaying in the mist.',
        'You asked in your last letter whether slow mail still feels different once the novelty fades. **Honestly, it feels even better.** Knowing that a sheet has to cross bridges, wait at a sorting table, and arrive hours later makes me choose words I would never bother typing into a chat window.',
        'Last Friday I walked past the old General Post Office before the morning crowd gathered. A clerk was sorting bundles tied with red cotton twine, stamping each packet with a crisp *thump* that echoed across the stone hallway. For a brief moment the whole city felt unhurried.',
        'I enclosed a pressed eucalyptus leaf inside my notebook from the hill road near Foy’s Lake—if digital ink could carry scent, this sheet would smell faintly of rain and wet red earth. When you have a quiet evening in Dhaka, tell me what the sky looks like from your roof.',
        'Until the next mail coach clears the river crossing, keep your fountain pen uncapped and your desk lamp warm. Some stories only reveal themselves when you give them several sheets of paper to breathe.',
      ].join('\n\n'),
      closing: 'Yours across the river,',
      paper: 'stock-parchment',
      frame: 'frame-airmail',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'chattogram',
      seal: 'compass',
      waxColor: '#8C2D23',
      sentAgoMs: 6 * hour,
      arrivesInMs: -4 * min,
      collected: true,
      opened: true,
      deliveryState: 'OPENED',
      postcardVariant: 'archival-cream',
      contactStatus: 'connected',
    }),
    makeFixture(nowMs, {
      id: 'flipbook-bn-multipage',
      direction: 'incoming',
      senderName: 'মেঘলা রহমান',
      senderCity: 'sylhet',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      senderPostalAddress: 'meghla@dakbaksho.org',
      salutation: 'প্রিয় বন্ধু,',
      body: [
        'সিলেটে আজ সকাল থেকেই টিপটিপ বৃষ্টি। জানালার পাশে বসে চা খেতে খেতে হঠাৎ মনে হলো, কতদিন হাতে লেখা চিঠির মতো করে কাউকে কিছু বলা হয়নি। ফোনের ছোট্ট মেসেজে মনের কথাগুলো কেমন যেন তাড়াহুড়ো করে শেষ হয়ে যায়।',
        'গত বিকেলে সুরমার পাড়ে হাঁটতে গিয়েছিলাম। কীন ব্রিজের ওপর দিয়ে ঠান্ডা বাতাস বইছিল, আর আকাশে হালকা কমলা রঙের মেঘ জমে ছিল। সেই দৃশ্য দেখে মনে হলো, শহরের কোলাহল থেকে একটু দূরে সরে দাঁড়ালে সময়টা সত্যিই ধীরে চলে।',
        'চা বাগানের সরু পথ ধরে হাঁটতে হাঁটতে পুরোনো ডাকঘরের লাল বাক্সটা চোখে পড়ল। মনে হচ্ছিল কত মানুষের না বলা কথা, অপেক্ষা আর স্মৃতি ওই বাক্সের ভেতর জমে আছে। ডিজিটাল যুগে এসেও এমন ধীরগতির চিঠির আলাদা একটা প্রশান্তি আছে।',
        'তুমি জানিয়েছিলে ঢাকায় নাকি এখন রাতে বেশ ঠান্ডা পড়ছে। কাজ আর কোডের ভিড়ে নিজের যত্ন নিতে ভুলো না যেন। মাঝে মাঝে স্ক্রিন বন্ধ করে ছাদে গিয়ে একটু খোলা বাতাসে দাঁড়ালে মাথার জট অনেকটাই খুলে যায়।',
        'পরের চিঠিতে জানিও তোমার নতুন কাজের কী খবর। আমি অপেক্ষায় থাকলাম ডাকপিয়নের খামের।',
      ].join('\n\n'),
      closing: 'ইতি, শুভেচ্ছান্তে',
      paper: 'stock-lined',
      frame: 'frame-classic',
      ink: 'ink-indigo',
      font: 'font-bn-serif',
      stamp: 'sylhet',
      seal: 'rose',
      waxColor: '#2B4263',
      sentAgoMs: 7 * hour,
      arrivesInMs: -7 * min,
      collected: true,
      opened: true,
      deliveryState: 'OPENED',
      postcardVariant: 'ivory-post',
      contactStatus: 'connected',
    }),
    makeFixture(nowMs, {
      id: 'gramophone-pal',
      direction: 'incoming',
      senderName: 'Afifa Tasnim',
      senderCity: 'bogra',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'প্রিয় বন্ধু,',
      body: 'বৃষ্টির বিকেলে এই গানটা শুনতে শুনতে চিঠিটা লিখলাম। খোলার পর উপরের গ্রামোফোন বারে Play চাপলেই গানটা বাজবে।',
      closing: 'ইতি,',
      paper: 'stock-cream',
      frame: 'frame-airmail',
      ink: 'ink-sepia',
      font: 'font-bn-nobin',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#7A1F1F',
      sentAgoMs: 2 * hour,
      arrivesInMs: -15 * min,
      collected: true,
      opened: false,
      deliveryState: 'COLLECTED',
      postcardVariant: 'airmail-frame',
      attachedTrack: {
        trackId: '1435917781',
        title: 'Pal (From "Jalebi")',
        artist: 'Javed Mohsin, Arijit Singh & Shreya Ghoshal',
        artworkUrl:
          'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/91/79/fc/9179fc5e-e60b-221a-9b61-62fa5a77f165/886447322208.jpg/100x100bb.jpg',
        previewUrl:
          'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/b0/45/3a/b0453aba-4aa3-6d10-e70f-367a7e559e84/mzaf_6465472741528865032.plus.aac.p.m4a',
        durationMs: 30000,
      },
    }),
    makeFixture(nowMs, {
      id: 'stack-lined',
      direction: 'incoming',
      senderName: 'Eleanor Vance',
      senderCity: 'london',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'My Dear Friend,',
      body: 'This express packet crossed the sea ahead of the winter fog. I wrote it on fresh lined stationery by the window before catching the evening post cart.',
      closing: 'Warmly yours,',
      paper: 'stock-lined',
      frame: 'frame-airmail',
      ink: 'ink-indigo',
      font: 'font-inkpen',
      stamp: 'packet',
      seal: 'compass',
      waxColor: '#22364E',
      sentAgoMs: 14 * hour,
      arrivesInMs: -18 * min,
      express: true,
      collected: false,
      opened: false,
      deliveryState: 'ARRIVED_AT_POSTBOX',
      postcardVariant: 'express-ribbon',
    }),
    makeFixture(nowMs, {
      id: 'stack-aged',
      direction: 'incoming',
      senderName: 'অনিন্দ্য সেন',
      senderCity: 'kolkata',
      recipientName: 'প্রিয় বন্ধু',
      recipientCity: 'dhaka',
      salutation: 'প্রিয় সুহৃদ,',
      body: 'অনেকদিন পর পুরনো হলদে কাগজে চিঠি লিখছি। শীতের বিকেলে বইমেলার গন্ধ আর চায়ের আড্ডার কথা খুব মনে পড়ছে। সময় পেলে অবশ্যই উত্তর দিও।',
      closing: 'শুভেচ্ছান্তে,',
      paper: 'stock-aged',
      frame: 'frame-ornate',
      ink: 'ink-sepia',
      font: 'font-bn-calligraphy',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#7A1F1F',
      sentAgoMs: 9 * hour,
      arrivesInMs: -42 * min,
      collected: false,
      opened: false,
      deliveryState: 'ARRIVED_AT_POSTBOX',
      postcardVariant: 'kraft-post',
    }),
    makeFixture(nowMs, {
      id: 'stack-anon',
      direction: 'incoming',
      senderType: 'ANONYMOUS',
      senderName: 'Anonymous',
      senderCity: 'sylhet',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'To the Keeper of the Desk,',
      body: 'Left beneath the brass lamp just after dusk. No return address is stamped upon the flap, only a wish that the tea stays warm while you read.',
      closing: 'From the shadows,',
      paper: 'stock-botanical',
      frame: 'frame-classic',
      ink: 'ink-pine',
      font: 'font-hand',
      stamp: 'rail',
      seal: 'owl',
      waxColor: '#254736',
      sentAgoMs: 6 * hour,
      arrivesInMs: -55 * min,
      collected: false,
      opened: false,
      deliveryState: 'ARRIVED_AT_POSTBOX',
      postcardVariant: 'ivory-post',
    }),
    makeFixture(nowMs, {
      id: 'transit-queued',
      direction: 'outgoing',
      senderName: 'Rahat Himel',
      senderCity: 'dhaka',
      recipientName: 'Farhana Karim',
      recipientCity: 'sylhet',
      salutation: 'Dear Farhana,',
      body: 'Just posted this before the sorting bell. You can test the 5-minute recall button right from In Transit while it remains queued.',
      closing: 'Yours faithfully,',
      paper: 'stock-cream',
      frame: 'frame-classic',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#7A1F1F',
      sentAgoMs: 1 * min,
      arrivesInMs: 4 * hour,
      collected: true,
      opened: false,
      deliveryState: 'QUEUED',
      postcardVariant: 'archival-cream',
    }),
    makeFixture(nowMs, {
      id: 'transit-express',
      direction: 'outgoing',
      senderName: 'Rahat Himel',
      senderCity: 'dhaka',
      recipientName: 'Arthur Pendelton',
      recipientCity: 'london',
      salutation: 'Dear Arthur,',
      body: 'The revised folio notes are tucked inside this steamer pouch. Expect clear weather across the channel by Tuesday morning.',
      closing: 'With best regards,',
      paper: 'stock-foreign',
      frame: 'frame-airmail',
      ink: 'ink-indigo',
      font: 'font-chancery',
      stamp: 'packet',
      seal: 'compass',
      waxColor: '#22364E',
      sentAgoMs: 4 * hour,
      arrivesInMs: 7 * hour,
      express: true,
      collected: true,
      opened: false,
      deliveryState: 'IN_TRANSIT',
      postcardVariant: 'express-ribbon',
    }),
    makeFixture(nowMs, {
      id: 'transit-incoming',
      direction: 'incoming',
      senderName: 'Kenji Sato',
      senderCity: 'tokyo',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'Hello from Kyoto Station,',
      body: 'Our steamer passed Singapore at sunrise. I sketched the harbour lighthouse inside the fold so you can compare it with your atlas.',
      closing: 'Sincerely,',
      paper: 'stock-parchment',
      frame: 'frame-ornate',
      ink: 'ink-charcoal',
      font: 'font-typewriter',
      stamp: 'imperial',
      seal: 'anchor',
      waxColor: '#8A611C',
      sentAgoMs: 8 * hour,
      arrivesInMs: 3 * hour,
      collected: false,
      opened: false,
      deliveryState: 'IN_TRANSIT',
      postcardVariant: 'sky-airmail',
    }),
    makeFixture(nowMs, {
      id: 'transit-coach',
      direction: 'incoming',
      senderName: 'Nusrat Jahan',
      senderCity: 'chittagong',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'Dear Friend,',
      body: 'The railway mail van leaves the port siding shortly. I enclosed the harbor timetable and a note for Sunday evening.',
      closing: 'Warm wishes,',
      paper: 'stock-lined',
      frame: 'frame-plain',
      ink: 'ink-pine',
      font: 'font-literary',
      stamp: 'rail',
      seal: 'monogram',
      waxColor: '#254736',
      sentAgoMs: 2 * hour,
      arrivesInMs: 2 * hour,
      collected: false,
      opened: false,
      deliveryState: 'IN_TRANSIT',
      postcardVariant: 'ribbon-slate',
    }),
    makeFixture(nowMs, {
      id: 'recalled-fresh',
      direction: 'outgoing',
      senderName: 'Rahat Himel',
      senderCity: 'dhaka',
      recipientName: 'Tariq Hasan',
      recipientCity: 'rajshahi',
      salutation: 'Dear Tariq,',
      body: 'I pulled this draft back from the sorting tray before departure so I can add the final train schedule.',
      closing: 'Regards,',
      paper: 'stock-cream',
      frame: 'frame-classic',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#7A1F1F',
      sentAgoMs: 35 * min,
      arrivesInMs: 3 * hour,
      collected: true,
      opened: false,
      deliveryState: 'RECALLED',
      recalledAtMs: nowMs - 30 * min,
      postcardVariant: 'archival-cream',
    }),
    makeFixture(nowMs, {
      id: 'recalled-expiring',
      direction: 'outgoing',
      senderName: 'Rahat Himel',
      senderCity: 'dhaka',
      recipientName: 'Mina Chowdhury',
      recipientCity: 'khulna',
      salutation: 'Dear Mina,',
      body: 'This recalled dispatch is close to the 7-day retention limit and will be removed automatically once it expires.',
      closing: 'Kind regards,',
      paper: 'stock-parchment',
      frame: 'frame-plain',
      ink: 'ink-charcoal',
      font: 'font-gazette',
      stamp: 'rail',
      seal: 'monogram',
      waxColor: '#2A2522',
      sentAgoMs: 6 * day + 12 * hour,
      arrivesInMs: -6 * day,
      collected: true,
      opened: false,
      deliveryState: 'RECALLED',
      recalledAtMs: nowMs - (6 * day + 12 * hour),
      postcardVariant: 'kraft-post',
    }),
    makeFixture(nowMs, {
      id: 'inbox-sealed-cream',
      direction: 'incoming',
      senderName: 'Clara Bennett',
      senderCity: 'paris',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'My Dear Friend,',
      body: 'Open this envelope to test the **wax seal crack**, *flap liner flip*, __letter slide-out__, and ~~old snap~~ smooth unfolding animation on Cream Laid stock.',
      closing: 'Affectionately,',
      paper: 'stock-cream',
      frame: 'frame-classic',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#7A1F1F',
      sentAgoMs: 2 * day,
      arrivesInMs: -5 * hour,
      collected: true,
      opened: false,
      deliveryState: 'COLLECTED',
      postcardVariant: 'archival-cream',
    }),
    makeFixture(nowMs, {
      id: 'inbox-sealed-parchment',
      direction: 'incoming',
      senderName: 'Edward Hartley',
      senderCity: 'singapore',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'Dearest Companion,',
      body: 'Sealed with ochre wax on Aged Parchment. The express pouch carried it smoothly past the straits to your letterbox.',
      closing: 'Ever yours,',
      paper: 'stock-parchment',
      frame: 'frame-ornate',
      ink: 'ink-indigo',
      font: 'font-cursive',
      stamp: 'imperial',
      seal: 'anchor',
      waxColor: '#8A611C',
      sentAgoMs: 1 * day + 6 * hour,
      arrivesInMs: -8 * hour,
      express: true,
      collected: true,
      opened: false,
      deliveryState: 'COLLECTED',
      postcardVariant: 'express-ribbon',
    }),
    makeFixture(nowMs, {
      id: 'inbox-opened-lined-bn',
      direction: 'incoming',
      senderName: 'সুমাইয়া রহমান',
      senderCity: 'sylhet',
      recipientName: 'প্রিয় বন্ধু',
      recipientCity: 'dhaka',
      salutation: 'প্রিয় বন্ধু,',
      body: 'রোল-টানা কাগজে বাংলা ফন্ট কেমন দেখাচ্ছে সেটা পরীক্ষা করার জন্য এই চিঠিটি পাঠানো হলো। শুরুর সম্ভাষণ, মূল লেখা ও শেষের স্বাক্ষর সব এক ফন্টে দেখাবে।',
      closing: 'ইতি তোমার,',
      paper: 'stock-lined',
      frame: 'frame-airmail',
      ink: 'ink-charcoal',
      font: 'font-bn-serif',
      stamp: 'packet',
      seal: 'owl',
      waxColor: '#2A2522',
      sentAgoMs: 3 * day,
      arrivesInMs: -1 * day,
      collected: true,
      opened: true,
      deliveryState: 'OPENED',
      postcardVariant: 'airmail-frame',
    }),
    makeFixture(nowMs, {
      id: 'inbox-opened-aged',
      direction: 'incoming',
      senderType: 'ANONYMOUS',
      senderName: 'Anonymous',
      senderCity: 'cairo',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'To the Reader,',
      body: 'An already opened anonymous letter printed on Old Vintage Paper so you can inspect the reader sheet, regular closing weight, and hidden origin styling.',
      closing: 'Respectfully,',
      paper: 'stock-aged',
      frame: 'frame-ornate',
      ink: 'ink-sepia',
      font: 'font-chancery',
      stamp: 'bengal',
      seal: 'compass',
      waxColor: '#7A1F1F',
      sentAgoMs: 4 * day,
      arrivesInMs: -2 * day,
      collected: true,
      opened: true,
      deliveryState: 'OPENED',
      postcardVariant: 'kraft-post',
    }),
    makeFixture(nowMs, {
      id: 'keepsake-botanical',
      direction: 'incoming',
      senderName: 'Hannah Sterling',
      senderCity: 'sydney',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'Dear Correspondent,',
      body: 'Saved in Keepsakes to preview Botanical stock with Plain Deckle framing, Pine ink, and Imperial Gazette typography.',
      closing: 'Always,',
      paper: 'stock-botanical',
      frame: 'frame-plain',
      ink: 'ink-pine',
      font: 'font-gazette',
      stamp: 'rail',
      seal: 'rose',
      waxColor: '#254736',
      sentAgoMs: 9 * day,
      arrivesInMs: -7 * day,
      collected: true,
      opened: true,
      archived: true,
      deliveryState: 'ARCHIVED',
      postcardVariant: 'ivory-post',
    }),
    makeFixture(nowMs, {
      id: 'keepsake-foreign',
      direction: 'incoming',
      senderName: 'Vikram Mehta',
      senderCity: 'delhi',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'My Dear Friend,',
      body: 'Telegraph Type set on Foreign Post with Par Avion airmail trim and Prussian wax seal.',
      closing: 'Stop. Regards,',
      paper: 'stock-foreign',
      frame: 'frame-airmail',
      ink: 'ink-indigo',
      font: 'font-typewriter',
      stamp: 'packet',
      seal: 'monogram',
      waxColor: '#22364E',
      sentAgoMs: 12 * day,
      arrivesInMs: -10 * day,
      collected: true,
      opened: true,
      archived: true,
      deliveryState: 'ARCHIVED',
      postcardVariant: 'sky-airmail',
    }),
    makeFixture(nowMs, {
      id: 'held-anon',
      direction: 'incoming',
      senderType: 'ANONYMOUS',
      senderName: 'Anonymous',
      senderCity: 'rangpur',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      salutation: 'Hello,',
      body: 'A sample held letter inside Settings → Held mail so you can preview Accept, Discard, and Discard & block actions locally.',
      closing: 'Unknown sender,',
      paper: 'stock-parchment',
      frame: 'frame-classic',
      ink: 'ink-charcoal',
      font: 'font-literary',
      stamp: 'imperial',
      seal: 'owl',
      waxColor: '#2A2522',
      sentAgoMs: 5 * hour,
      arrivesInMs: -1 * hour,
      collected: false,
      opened: false,
      quarantined: true,
      deliveryState: 'QUARANTINED',
      postcardVariant: 'ribbon-slate',
    }),
    makeFixture(nowMs, {
      id: 'contact-afifa-in',
      direction: 'incoming',
      senderName: 'Afifa Tasnim',
      senderCity: 'dhaka',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      senderPostalAddress: 'afifa@dakbaksho.org',
      salutation: 'My Dear Friend,',
      body: 'Rain drummed softly over Old Dhaka this afternoon. I picked up two notebooks from Nilkhet and wrote this note while the tea was still steaming.',
      closing: 'Always warmly,',
      paper: 'stock-cream',
      frame: 'frame-classic',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#86201D',
      sentAgoMs: 3 * day,
      arrivesInMs: -2 * day,
      collected: true,
      opened: true,
      archived: true,
      deliveryState: 'ARCHIVED',
      contactStatus: 'connected',
    }),
    makeFixture(nowMs, {
      id: 'contact-afifa-out',
      direction: 'outgoing',
      senderName: 'Desk Correspondent',
      senderCity: 'dhaka',
      recipientName: 'Afifa Tasnim',
      recipientCity: 'dhaka',
      recipientPoBoxCode: 'BD-1205-AF21X',
      recipientPostalAddress: 'afifa@dakbaksho.org',
      salutation: 'Dearest Afifa,',
      body: 'Sending back a quick reply before the evening dispatch closes. Save one of those notebooks for our next bookshop walk.',
      closing: 'Yours faithfully,',
      paper: 'stock-lined',
      frame: 'frame-classic',
      ink: 'ink-indigo',
      font: 'font-literary',
      stamp: 'rail',
      seal: 'monogram',
      waxColor: '#20364F',
      sentAgoMs: 1 * day,
      arrivesInMs: -18 * hour,
      collected: true,
      opened: true,
      deliveryState: 'OPENED',
      contactStatus: 'connected',
    }),
    makeFixture(nowMs, {
      id: 'contact-tariq-in',
      direction: 'incoming',
      senderName: 'Tariq Rahman',
      senderCity: 'chittagong',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      senderPostalAddress: 'tariq@dakbaksho.org',
      salutation: 'Dear Correspondent,',
      body: 'The morning steamer just cleared Karnaphuli harbour. Posting this letter on port ledger stock so you get the Chittagong postmark for your passport.',
      closing: 'With regards,',
      paper: 'stock-parchment',
      frame: 'frame-classic',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'packet',
      seal: 'anchor',
      waxColor: '#244836',
      sentAgoMs: 420 * day,
      arrivesInMs: -418 * day,
      collected: true,
      opened: true,
      archived: true,
      deliveryState: 'ARCHIVED',
      contactStatus: 'connected',
    }),
    makeFixture(nowMs, {
      id: 'contact-clara-in',
      direction: 'incoming',
      senderName: 'Clara Vance',
      senderCity: 'london',
      recipientName: 'Desk Correspondent',
      recipientCity: 'dhaka',
      senderPostalAddress: 'clara@dakbaksho.org',
      salutation: 'Dear Friend in Dhaka,',
      body: 'Autumn fog rolled across the Thames this week. Your last letter arrived with its crimson wax intact and sits beside my inkwell.',
      closing: 'Cordially,',
      paper: 'stock-cream',
      frame: 'frame-airmail',
      ink: 'ink-charcoal',
      font: 'font-literary',
      stamp: 'imperial',
      seal: 'compass',
      waxColor: '#8F641B',
      sentAgoMs: 12 * day,
      arrivesInMs: -7 * day,
      collected: true,
      opened: true,
      archived: false,
      deliveryState: 'OPENED',
      contactStatus: 'connected',
    }),
  ];
}

export function mergeDevTestLetters(letters: LetterRecord[]): LetterRecord[] {
  if (!isLocalDevRuntime()) return letters;
  const existingIds = new Set(letters.map((l) => l.id));
  const fixtures = buildDevTestLetters().filter((f) => !existingIds.has(f.id));
  return [...letters, ...fixtures];
}


const DEV_TEST_CONTACT_BOXES = new Set([
  'BD-1205-AF21X',
  'BD-4000-TR88M',
  'GB-1001-CV44L',
  'JP-6000-KS19P',
]);

export function isDevTestContact(poBox?: string | null): boolean {
  if (process.env.NODE_ENV !== 'development' || !poBox) return false;
  return DEV_TEST_CONTACT_BOXES.has(poBox.trim().toUpperCase());
}

export function isDevTestRequestId(id?: string | null): boolean {
  return process.env.NODE_ENV === 'development' && Boolean(id?.startsWith(DEV_TEST_ID_PREFIX));
}

export function buildDevTestContacts(): DeskContact[] {
  return [
    {
      name: 'Afifa Tasnim',
      city: 'dhaka',
      poBox: 'BD-1205-AF21X',
      poBoxCode: 'BD-1205-AF21X',
      postalAddress: 'afifa@dakbaksho.org',
    },
    {
      name: 'Tariq Rahman',
      city: 'chittagong',
      poBox: 'BD-4000-TR88M',
      poBoxCode: 'BD-4000-TR88M',
      postalAddress: 'tariq@dakbaksho.org',
    },
    {
      name: 'Clara Vance',
      city: 'london',
      poBox: 'GB-1001-CV44L',
      poBoxCode: 'GB-1001-CV44L',
      postalAddress: 'clara@dakbaksho.org',
    },
    {
      name: 'Kenji Sato',
      city: 'kyoto',
      poBox: 'JP-6000-KS19P',
      poBoxCode: 'JP-6000-KS19P',
      postalAddress: 'kenji@dakbaksho.org',
    },
  ];
}

export function mergeDevTestContacts(contacts: DeskContact[]): DeskContact[] {
  if (!isLocalDevRuntime()) return contacts;
  const existingKeys = new Set(
    contacts.flatMap((c) => [
      c.poBox.trim().toLowerCase(),
      (c.poBoxCode || '').trim().toLowerCase(),
      (c.postalAddress || '').trim().toLowerCase(),
    ])
  );
  const additions = buildDevTestContacts().filter(
    (c) => !existingKeys.has(c.poBox.toLowerCase()) && !existingKeys.has((c.postalAddress || '').toLowerCase())
  );
  return [...contacts, ...additions];
}

export function mergeDevTestContactRequests(
  incoming: DeskContactRequest[],
  nowMs = Date.now()
): DeskContactRequest[] {
  if (!isLocalDevRuntime()) return incoming;
  const id = `${DEV_TEST_ID_PREFIX}req-in-1`;
  if (incoming.some((r) => r.requestId === id)) return incoming;
  return [
    ...incoming,
    {
      requestId: id,
      letterId: null,
      requesterName: 'Nabila Karim',
      requesterCity: 'sylhet',
      requesterAddress: 'BD-3100-NK72R',
      createdAtMs: nowMs - 4 * 3_600_000,
    },
  ];
}

export function mergeDevTestOutgoingRequests(
  outgoing: DeskOutgoingContactRequest[],
  nowMs = Date.now()
): DeskOutgoingContactRequest[] {
  if (!isLocalDevRuntime()) return outgoing;
  const id = `${DEV_TEST_ID_PREFIX}req-out-1`;
  if (outgoing.some((r) => r.requestId === id)) return outgoing;
  return [
    ...outgoing,
    {
      requestId: id,
      letterId: null,
      targetName: 'Farhan Ahmed',
      targetCity: 'rajshahi',
      targetAddress: 'farhan@dakbaksho.org',
      createdAtMs: nowMs - 9 * 3_600_000,
    },
  ];
}

export function isDevTestNotificationId(id?: string | null): boolean {
  return process.env.NODE_ENV === 'development' && Boolean(id?.startsWith(`${DEV_TEST_ID_PREFIX}notif-`));
}

export function buildDevTestNotifications(nowMs = Date.now()): DeskNotification[] {
  const min = 60 * 1000;
  const hour = 60 * min;
  const day = 24 * hour;

  return [
    {
      id: `${DEV_TEST_ID_PREFIX}notif-arrived-express`,
      letterId: `${DEV_TEST_ID_PREFIX}stack-lined`,
      title: 'Express letter arrived in your Postbox',
      message: 'A sealed Express packet from London is waiting in your Postbox to be collected.',
      createdAtMs: nowMs - 14 * min,
      read: false,
    },
    {
      id: `${DEV_TEST_ID_PREFIX}notif-arrived-aged`,
      letterId: `${DEV_TEST_ID_PREFIX}stack-aged`,
      title: 'New letter arrived from Kolkata',
      message: 'A letter on Old Vintage Paper is ready to collect in your Postbox.',
      createdAtMs: nowMs - 42 * min,
      read: false,
    },
    {
      id: `${DEV_TEST_ID_PREFIX}notif-arrived-anon`,
      letterId: `${DEV_TEST_ID_PREFIX}stack-anon`,
      title: 'Anonymous letter arrived in your Postbox',
      message: 'Origin hidden · A wax-sealed letter has been left at your Postbox.',
      createdAtMs: nowMs - 55 * min,
      read: false,
    },
    {
      id: `${DEV_TEST_ID_PREFIX}notif-transit-steamer`,
      letterId: `${DEV_TEST_ID_PREFIX}transit-incoming`,
      title: 'Mail On The Way',
      message: 'Ocean Mail Steamer · 4,880 km · ETA 3h 15m.',
      createdAtMs: nowMs - 2 * hour,
      read: false,
    },
    {
      id: `${DEV_TEST_ID_PREFIX}notif-transit-coach`,
      letterId: `${DEV_TEST_ID_PREFIX}transit-coach`,
      title: 'Express Mail On The Way',
      message: 'Express · Steam Railway Post · 248 km · ETA 2h.',
      createdAtMs: nowMs - 3 * hour,
      read: true,
    },
    {
      id: `${DEV_TEST_ID_PREFIX}notif-delivered-1`,
      letterId: `${DEV_TEST_ID_PREFIX}contact-afifa-out`,
      title: 'Your letter was delivered',
      message: 'Your correspondence to Afifa Tasnim reached her Postbox in Dhaka.',
      createdAtMs: nowMs - 18 * hour,
      read: true,
    },
    {
      id: `${DEV_TEST_ID_PREFIX}notif-contact-accepted`,
      letterId: '',
      title: 'Contact request accepted',
      message: 'Arundhati Sen (arundhati@dakbaksho.org) is now a mutual contact.',
      createdAtMs: nowMs - 1 * day - 2 * hour,
      read: true,
    },
    {
      id: `${DEV_TEST_ID_PREFIX}notif-delivered-2`,
      letterId: `${DEV_TEST_ID_PREFIX}keepsake-foreign`,
      title: 'Your letter was delivered',
      message: 'Steam Railway Post completed delivery to Delhi GPO.',
      createdAtMs: nowMs - 3 * day,
      read: true,
    },
  ];
}

export function mergeDevTestNotifications(notifications: DeskNotification[]): DeskNotification[] {
  if (!isLocalDevRuntime()) return notifications;
  const existingIds = new Set(notifications.map((n) => n.id));
  const fixtures = buildDevTestNotifications().filter((n) => !existingIds.has(n.id));
  return [...notifications, ...fixtures];
}
