export interface EmailMessage {
  subject: string;
  html: string;
  text: string;
}

interface DakbakshoEmailLayoutOptions {
  subject: string;
  preheader: string;
  kicker: string;
  titleLine: string;
  highlightLine: string;
  greetingName?: string | null;
  paragraphs: string[];
  calloutLabel?: string;
  calloutValue?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  secondaryNote?: string;
  legalNote: string;
}

const DEFAULT_APP_URL = 'https://dakbaksho.org';
export const EMAIL_PILLAR_BOX_URL = `${DEFAULT_APP_URL}/assets/images/pillar-postbox-email.png?v=1`;

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeEmailUrl(raw: string | undefined): string {
  if (!raw) return DEFAULT_APP_URL;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return DEFAULT_APP_URL;
  }
  return DEFAULT_APP_URL;
}

export function normalizeGreetingName(name?: string | null): string {
  const cleaned = typeof name === 'string' ? name.trim() : '';
  if (!cleaned) return 'বন্ধু';
  const firstToken = cleaned.split(/\s+/)[0] ?? '';
  return firstToken.length > 0 ? firstToken.slice(0, 40) : 'বন্ধু';
}

function renderDakbakshoEmail(options: DakbakshoEmailLayoutOptions): EmailMessage {
  const safeName = escapeHtml(normalizeGreetingName(options.greetingName));
  const safeTitle = escapeHtml(options.subject);
  const safePreheader = escapeHtml(options.preheader);
  const safeKicker = escapeHtml(options.kicker);
  const safeTitleLine = escapeHtml(options.titleLine);
  const safeHighlight = escapeHtml(options.highlightLine);
  const safeLegal = escapeHtml(options.legalNote);
  const safeCtaUrl = options.ctaUrl ? sanitizeEmailUrl(options.ctaUrl) : '';
  const escapedCtaUrl = escapeHtml(safeCtaUrl);
  const safeCtaLabel = options.ctaLabel ? escapeHtml(options.ctaLabel) : '';

  const paragraphsHtml = options.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px 0;">${escapeHtml(paragraph)}</p>`
    )
    .join('\n              ');

  const calloutHtml =
    options.calloutLabel && options.calloutValue
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; margin:4px 0 20px 0; border-collapse:collapse;">
                <tr>
                  <td bgcolor="#FAF8F3" style="padding:14px 18px; background-color:#FAF8F3; border:1px solid #E8E1D3; border-left:3px solid #86201D;">
                    <div style="font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:12px; font-weight:600; letter-spacing:0.06em; text-transform:uppercase; color:#7A7367; margin-bottom:4px;">${escapeHtml(options.calloutLabel)}</div>
                    <div style="font-family:'Courier New',Courier,monospace; font-size:18px; font-weight:700; letter-spacing:0.08em; color:#111111;">${escapeHtml(options.calloutValue)}</div>
                  </td>
                </tr>
              </table>`
      : '';

  const ctaHtml =
    safeCtaLabel && safeCtaUrl
      ? `<tr>
            <td class="mobile-pad" bgcolor="#FFFFFF" style="padding:4px 36px 26px 36px; background-color:#FFFFFF;">
              <table role="presentation" class="cta-table" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td align="center" bgcolor="#86201D" style="background-color:#86201D; border:1px solid #86201D; border-bottom:3px solid #4D100E; border-radius:2px; -webkit-clip-path:polygon(5px 0,calc(100% - 5px) 0,100% 5px,100% calc(100% - 5px),calc(100% - 5px) 100%,5px 100%,0 calc(100% - 5px),0 5px); clip-path:polygon(5px 0,calc(100% - 5px) 0,100% 5px,100% calc(100% - 5px),calc(100% - 5px) 100%,5px 100%,0 calc(100% - 5px),0 5px);">
                    <a class="cta-btn" href="${escapedCtaUrl}" target="_blank" style="display:inline-block; padding:10px 20px; font-family:'Hind Siliguri','Noto Sans Bengali','Courier New',Courier,Arial,sans-serif; font-size:13px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#FAF4E8; text-decoration:none; mso-padding-alt:0;">
                      <!--[if mso]><i style="letter-spacing:20px; mso-font-width:-100%; mso-text-raise:20pt;">&nbsp;</i><![endif]-->
                      <span style="mso-text-raise:10pt;">${safeCtaLabel}</span>
                      <!--[if mso]><i style="letter-spacing:20px; mso-font-width:-100%;">&nbsp;</i><![endif]-->
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:14px 0 0 0; font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:13px; line-height:1.6; color:#5A554C; word-break:break-all;">
                বাটন কাজ না করলে এই লিংকটি ব্রাউজারে খুলুন:<br />
                <a href="${escapedCtaUrl}" target="_blank" style="color:#1F4E52; text-decoration:underline;">${escapedCtaUrl}</a>
              </p>
              ${
                options.secondaryNote
                  ? `<p style="margin:14px 0 0 0; font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:14px; line-height:1.65; color:#555555;">${escapeHtml(options.secondaryNote)}</p>`
                  : ''
              }
            </td>
          </tr>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="bn" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no" />
  <title>${safeTitle}</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:AllowPNG/>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=swap" rel="stylesheet" />
  <style type="text/css">
    html, body {
      margin: 0 auto !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #FAF8F3 !important;
      overflow-x: hidden !important;
    }
    * {
      -ms-text-size-adjust: 100%;
      -webkit-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt !important;
      mso-table-rspace: 0pt !important;
      border-collapse: collapse !important;
    }
    a {
      text-decoration: none;
    }
    @media only screen and (max-width: 620px) {
      .outer-pad {
        padding: 14px 8px 24px 8px !important;
      }
      .email-container {
        width: 100% !important;
        max-width: 100% !important;
      }
      .mobile-pad {
        padding-left: 20px !important;
        padding-right: 20px !important;
      }
      .hero-title {
        font-size: 25px !important;
        line-height: 1.28 !important;
      }
      .hero-highlight {
        font-size: 23px !important;
        line-height: 1.3 !important;
        padding: 5px 12px 7px 12px !important;
      }
      .stack-col {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
      }
      .stack-col-right {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        padding-top: 14px !important;
      }
    }
    @media only screen and (max-width: 420px) {
      .cta-table,
      .cta-btn {
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
    }
  </style>
</head>
<body bgcolor="#FAF8F3" width="100%" style="margin:0; padding:0 !important; background-color:#FAF8F3; font-family:'Hind Siliguri','Noto Sans Bengali',-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif; color:#1A1A1A; -webkit-font-smoothing:antialiased;">
  <div style="display:none; font-size:1px; color:#FAF8F3; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden; mso-hide:all;">
    ${safePreheader}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FAF8F3" style="background-color:#FAF8F3; width:100%; margin:0; padding:0; border-collapse:collapse;">
    <tr>
      <td class="outer-pad" align="center" valign="top" style="padding:28px 12px 36px 12px;">
        <!--[if mso]>
        <table role="presentation" align="center" width="600" cellpadding="0" cellspacing="0" border="0">
        <tr>
        <td width="600">
        <![endif]-->
        <table role="presentation" class="email-container" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:100%; max-width:600px; margin:0 auto; background-color:#FFFFFF; border:1px solid #E8E1D3; border-collapse:collapse;">
          <tr>
            <td bgcolor="#86201D" height="5" style="background-color:#86201D; height:5px; line-height:5px; font-size:1px;">&nbsp;</td>
          </tr>
          <tr>
            <td class="mobile-pad" bgcolor="#FAF8F3" style="padding:24px 36px 18px 36px; background-color:#FAF8F3; border-bottom:1px solid #ECE5D8;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td align="left" valign="middle" style="font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:14px; font-weight:600; color:#86201D; line-height:1.2;">
                    <span style="color:#86201D; font-weight:700;">&#8212;</span>&nbsp;${safeKicker}
                  </td>
                  <td align="right" valign="middle">
                    <table role="presentation" align="right" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                      <tr>
                        <td valign="middle" width="18" style="width:18px; line-height:0; font-size:0;">
                          <img src="${EMAIL_PILLAR_BOX_URL}" alt="" width="18" height="36" border="0" style="display:block; width:18px; height:36px; border:0; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic;" />
                        </td>
                        <td width="8" style="width:8px; font-size:1px; line-height:1px;">&nbsp;</td>
                        <td valign="middle" style="font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:21px; font-weight:700; color:#111111; line-height:1; white-space:nowrap;">ডাকবাক্স</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="mobile-pad" bgcolor="#FFFFFF" style="padding:30px 36px 14px 36px; background-color:#FFFFFF; word-wrap:break-word; overflow-wrap:break-word;">
              <div class="hero-title" style="font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:31px; font-weight:700; line-height:1.26; color:#111111; margin:0 0 10px 0;">${safeTitleLine}</div>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td class="hero-highlight" bgcolor="#86201D" style="background-color:#86201D; color:#FAF4E8; font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:29px; font-weight:700; line-height:1.26; padding:6px 15px 8px 15px;">${safeHighlight}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="mobile-pad" bgcolor="#FFFFFF" style="padding:14px 36px 12px 36px; background-color:#FFFFFF; font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:16px; line-height:1.78; color:#2B2B2B; word-wrap:break-word; overflow-wrap:break-word;">
              <p style="margin:0 0 16px 0; font-weight:600; color:#111111;">প্রিয় ${safeName},</p>
              ${paragraphsHtml}
              ${calloutHtml}
            </td>
          </tr>
          ${ctaHtml}
          <tr>
            <td class="mobile-pad" bgcolor="#FFFFFF" style="padding:0 36px; background-color:#FFFFFF;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; border-collapse:collapse;">
                <tr>
                  <td width="25%" height="2" bgcolor="#86201D" style="width:25%; height:2px; background-color:#86201D; font-size:1px; line-height:2px;">&nbsp;</td>
                  <td width="25%" height="2" bgcolor="#1F4E52" style="width:25%; height:2px; background-color:#1F4E52; font-size:1px; line-height:2px;">&nbsp;</td>
                  <td width="25%" height="2" bgcolor="#4D6B53" style="width:25%; height:2px; background-color:#4D6B53; font-size:1px; line-height:2px;">&nbsp;</td>
                  <td width="25%" height="2" bgcolor="#7C4D1E" style="width:25%; height:2px; background-color:#7C4D1E; font-size:1px; line-height:2px;">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="mobile-pad" bgcolor="#FAF8F3" style="padding:24px 36px 26px 36px; background-color:#FAF8F3;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; border-collapse:collapse;">
                <tr>
                  <td class="stack-col" align="left" valign="bottom">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                      <tr>
                        <td style="font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:18px; font-weight:700; line-height:1.3; padding-bottom:5px; border-bottom:2px solid #86201D;">
                          <span style="color:#111111;">মনের কথা, </span><span style="color:#86201D;">ডাকবাক্সে</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding-top:8px; font-family:'Hind Siliguri',Arial,sans-serif; font-size:13px; color:#333333;">
                          <a href="${DEFAULT_APP_URL}" target="_blank" style="color:#1F4E52; text-decoration:none; font-weight:600;">dakbaksho.org</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="stack-col-right" align="right" valign="bottom" style="font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:13px; line-height:1.6; color:#5A554C;">
                    শুভেচ্ছান্তে,<br />
                    <strong style="color:#111111;">ডাকবাক্স টিম</strong><br />
                    ঢাকা, বাংলাদেশ
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <table role="presentation" class="email-container" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:600px; margin:0 auto; border-collapse:collapse;">
          <tr>
            <td align="center" style="padding:16px 16px 0 16px; font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif; font-size:12px; line-height:1.6; color:#7A7367; word-wrap:break-word; overflow-wrap:break-word;">${safeLegal}</td>
          </tr>
        </table>
        <!--[if mso]>
        </td>
        </tr>
        </table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines: string[] = [
    `${options.titleLine} ${options.highlightLine}`,
    '',
    `প্রিয় ${normalizeGreetingName(options.greetingName)},`,
    '',
    ...options.paragraphs,
  ];
  if (options.calloutLabel && options.calloutValue) {
    textLines.push('', `${options.calloutLabel}: ${options.calloutValue}`);
  }
  if (safeCtaLabel && safeCtaUrl) {
    textLines.push('', `${options.ctaLabel}: ${safeCtaUrl}`);
  }
  if (options.secondaryNote) {
    textLines.push('', options.secondaryNote);
  }
  textLines.push('', 'শুভেচ্ছান্তে,', 'ডাকবাক্স টিম', DEFAULT_APP_URL, '', options.legalNote);

  return {
    subject: options.subject,
    html,
    text: textLines.join('\n'),
  };
}

export function buildVerificationEmail(params: {
  name?: string | null;
  verificationUrl: string;
}): EmailMessage {
  return renderDakbakshoEmail({
    subject: 'ডাকবাক্সে আপনার ইমেইল ভেরিফাই করুন',
    preheader: 'আপনার ডাকবাক্স অ্যাকাউন্ট অ্যাক্টিভেট করতে নিচের লিংকে ক্লিক করুন।',
    kicker: 'ইমেইল ভেরিফাই',
    titleLine: 'আপনার ইমেইল',
    highlightLine: 'ভেরিফাই করুন',
    greetingName: params.name,
    paragraphs: [
      'Dakbaksho-তে অ্যাকাউন্ট খোলার জন্য ধন্যবাদ। আপনার অ্যাকাউন্ট সিকিউর রাখতে এবং সব ফিচার ব্যবহার করতে নিচের বাটনে ক্লিক করে ইমেইল ঠিকানাটি ভেরিফাই করুন।',
    ],
    ctaLabel: 'ইমেইল ভেরিফাই করুন →',
    ctaUrl: params.verificationUrl,
    secondaryNote:
      'সিকিউরিটির জন্য এই লিংকটি ২৪ ঘণ্টা পর্যন্ত কাজ করবে। আপনি যদি এই অ্যাকাউন্টটি না খুলে থাকেন, তবে এই ইমেইলটি ইগনোর করতে পারেন।',
    legalNote: 'এটি dakbaksho.org থেকে পাঠানো একটি অটোমেটেড ইমেইল—এই ইমেইলে রিপ্লাই দেওয়া যাবে না।',
  });
}

export function buildPasswordResetEmail(params: {
  name?: string | null;
  resetUrl: string;
}): EmailMessage {
  return renderDakbakshoEmail({
    subject: 'ডাকবাক্স পাসওয়ার্ড রিসেট করুন',
    preheader: 'নতুন পাসওয়ার্ড সেট করতে নিচের সিকিউর লিংকটি ব্যবহার করুন।',
    kicker: 'সিকিউরিটি',
    titleLine: 'পাসওয়ার্ড',
    highlightLine: 'রিসেট করুন',
    greetingName: params.name,
    paragraphs: [
      'আপনার Dakbaksho অ্যাকাউন্টের পাসওয়ার্ড রিসেটের একটি রিকোয়েস্ট আমরা পেয়েছি। নতুন পাসওয়ার্ড সেট করতে নিচের বাটনে ক্লিক করুন।',
    ],
    ctaLabel: 'নতুন পাসওয়ার্ড সেট করুন →',
    ctaUrl: params.resetUrl,
    secondaryNote:
      'সিকিউরিটির জন্য এই লিংকটি ১ ঘণ্টা পর্যন্ত কাজ করবে। আপনি যদি এই রিকোয়েস্ট না করে থাকেন, তবে কিছুই করতে হবে না—আপনার বর্তমান পাসওয়ার্ড আগের মতোই থাকবে।',
    legalNote: 'এটি dakbaksho.org থেকে পাঠানো একটি অটোমেটেড সিকিউরিটি ইমেইল—এই ইমেইলে রিপ্লাই দেওয়া যাবে না।',
  });
}

export function buildWelcomeEmail(params: {
  name?: string | null;
  poBoxCode?: string | null;
  appUrl?: string;
}): EmailMessage {
  const poBox = params.poBoxCode?.trim() || '';
  return renderDakbakshoEmail({
    subject: 'ডাকবাক্সে আপনাকে ওয়েলকাম',
    preheader: 'আপনার পার্সোনাল ডাকবাক্স রেডি। আজই প্রথম চিঠি পাঠান।',
    kicker: 'ওয়েলকাম',
    titleLine: 'ডাকবাক্সে আপনাকে',
    highlightLine: 'স্বাগতম',
    greetingName: params.name,
    paragraphs: [
      'Dakbaksho-এর সাথে যুক্ত হওয়ার জন্য ধন্যবাদ। দ্রুতগতির এই সময়ে আমরা পুরোনো চিঠির সেই শান্ত, আন্তরিক অনুভূতিকে ফিরিয়ে আনতে চাই—যেখানে প্রতিটি শব্দের পেছনে থাকে একটুখানি সময় আর যত্ন।',
    ],
    calloutLabel: poBox ? 'আপনার পিও বক্স অ্যাড্রেস' : undefined,
    calloutValue: poBox || undefined,
    ctaLabel: 'প্রথম চিঠি লিখুন →',
    ctaUrl: params.appUrl || DEFAULT_APP_URL,
    secondaryNote:
      'শুরু করতে কোনো হেল্প লাগলে সরাসরি dakbaksho.org ভিজিট করুন।',
    legalNote:
      'আপনি dakbaksho.org-এ জয়েন করায় এই অটোমেটেড ওয়েলকাম ইমেইলটি পেয়েছেন—এই ইমেইলে রিপ্লাই দেওয়া যাবে না।',
  });
}

export const ADMIN_EMAIL_TEMPLATE_IDS = [
  'welcome',
  'announcement',
  'reminder',
  'reengagement',
  'verify_reminder',
  'maintenance',
  'official_notice',
  'custom',
] as const;

export type AdminEmailTemplateId = (typeof ADMIN_EMAIL_TEMPLATE_IDS)[number];

export interface AdminEmailTemplatePreset {
  id: AdminEmailTemplateId;
  label: string;
  kicker: string;
  titleLine: string;
  highlightLine: string;
  subject: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
}

export const ADMIN_EMAIL_TEMPLATE_PRESETS: readonly AdminEmailTemplatePreset[] = [
  {
    id: 'welcome',
    label: 'Welcome Note',
    kicker: 'ওয়েলকাম',
    titleLine: 'ডাকবাক্সে আপনাকে',
    highlightLine: 'স্বাগতম',
    subject: 'ডাকবাক্সে আপনাকে ওয়েলকাম',
    body: 'Dakbaksho-এর সাথে যুক্ত হওয়ার জন্য ধন্যবাদ। দ্রুতগতির এই সময়ে আমরা পুরোনো চিঠির সেই শান্ত, আন্তরিক অনুভূতিকে ফিরিয়ে আনতে চাই—যেখানে প্রতিটি শব্দের পেছনে থাকে একটুখানি সময় আর যত্ন।\n\nআপনার প্রথম চিঠি লিখতে বা পার্সোনাল পিও বক্স ঘুরে দেখতে নিচের বাটনে ক্লিক করুন।',
    ctaLabel: 'প্রথম চিঠি লিখুন →',
    ctaUrl: DEFAULT_APP_URL,
  },
  {
    id: 'announcement',
    label: 'Announcement',
    kicker: 'নতুন আপডেট',
    titleLine: 'ডাকবাক্সে যুক্ত হলো',
    highlightLine: 'নতুন ফিচার',
    subject: 'ডাকবাক্সে নতুন আপডেট এসেছে',
    body: 'Dakbaksho-তে আমরা নতুন কিছু আপডেট ও ফিচার যোগ করেছি যা আপনার চিঠি লেখার অভিজ্ঞতাকে আরও স্মুথ ও সুন্দর করবে।\n\nনতুন আপডেটগুলো চেক করতে নিচের বাটনে ক্লিক করুন।',
    ctaLabel: 'নতুন আপডেট দেখুন →',
    ctaUrl: DEFAULT_APP_URL,
  },
  {
    id: 'reminder',
    label: 'Letter Reminder',
    kicker: 'লেটার রিমাইন্ডার',
    titleLine: 'আপনার ডাকবাক্স',
    highlightLine: 'একবার চেক করুন',
    subject: 'আপনার ডাকবাক্স একবার চেক করুন',
    body: 'কেমন আছেন? ব্যস্ততার ভিড়ে কখনো কখনো প্রিয়জনের পাঠানো চিঠি বা পুরোনো স্মৃতিগুলো চোখে পড়ে না।\n\nআপনার লেটারবক্সে নতুন কোনো চিঠি ওয়েট করছে কি না তা দেখতে এখনই Dakbaksho ওপেন করুন।',
    ctaLabel: 'লেটারবক্স খুলুন →',
    ctaUrl: `${DEFAULT_APP_URL}/letterbox`,
  },
  {
    id: 'reengagement',
    label: 'Write Again',
    kicker: 'রিমাইন্ডার',
    titleLine: 'অনেকদিন হলো',
    highlightLine: 'চিঠি লেখেননি',
    subject: 'একটি চিঠি লেখার সময় হয়েছে',
    body: 'মেসেজের ভিড়েও একটি চিঠির অনুভূতি আলাদা। অনেকদিন হলো আপনার ডেস্ক থেকে নতুন কোনো চিঠি যায়নি।\n\nআজই পছন্দের কোনো বন্ধু বা নিজের জন্য দুটি লাইন লিখে পাঠান—চাইলে সিলগালা লিংক হিসেবেও শেয়ার করতে পারেন।',
    ctaLabel: 'ডেস্কে ফিরে যান →',
    ctaUrl: DEFAULT_APP_URL,
  },
  {
    id: 'verify_reminder',
    label: 'Verify Email',
    kicker: 'ইমেইল ভেরিফাই',
    titleLine: 'অ্যাকাউন্ট সিকিউর রাখতে',
    highlightLine: 'ইমেইল ভেরিফাই করুন',
    subject: 'দয়া করে আপনার ডাকবাক্স ইমেইল ভেরিফাই করুন',
    body: 'আমাদের রেকর্ডে দেখা যাচ্ছে আপনার Dakbaksho অ্যাকাউন্টের ইমেইল অ্যাড্রেস এখনো ভেরিফাই করা হয়নি।\n\nপাসওয়ার্ড রিকভারি ও অ্যাকাউন্ট সিকিউরিটির জন্য সেটিংস পেইজে গিয়ে ভেরিফিকেশন লিংক রিসেন্ড করে কনফার্ম করুন।',
    ctaLabel: 'সেটিংসে যান →',
    ctaUrl: `${DEFAULT_APP_URL}/settings`,
  },
  {
    id: 'maintenance',
    label: 'Maintenance',
    kicker: 'মেইনটেন্যান্স',
    titleLine: 'শিডিউলড',
    highlightLine: 'মেইনটেন্যান্স নোটিশ',
    subject: 'ডাকবাক্স মেইনটেন্যান্স নোটিশ',
    body: 'পারফরম্যান্স ও স্পিড আরও ভালো করতে Dakbaksho-তে একটি সংক্ষিপ্ত মেইনটেন্যান্স কাজ চলবে। এই সময়ে কিছুক্ষণের জন্য সাইট লোড হতে সাময়িক সমস্যা হতে পারে।\n\nআপনার কোনো চিঠি বা ডেটা এতে নষ্ট হবে না। সাময়িক অসুবিধার জন্য দুঃখিত।',
    ctaLabel: 'ডাকবাক্সে যান →',
    ctaUrl: DEFAULT_APP_URL,
  },
  {
    id: 'official_notice',
    label: 'Official Notice',
    kicker: 'জরুরি নোটিশ',
    titleLine: 'ডাকবাক্স',
    highlightLine: 'অফিশিয়াল নোটিশ',
    subject: 'ডাকবাক্স থেকে জরুরি নোটিশ',
    body: 'আপনার Dakbaksho অ্যাকাউন্ট ও সার্ভিসের মান ভালো রাখতে আমাদের পলিসি বা সিস্টেমে একটি গুরুত্বপূর্ণ আপডেট আনা হচ্ছে।\n\nবিস্তারিত জানতে dakbaksho.org ভিজিট করুন।',
    ctaLabel: 'বিস্তারিত দেখুন →',
    ctaUrl: DEFAULT_APP_URL,
  },
  {
    id: 'custom',
    label: 'Custom Note',
    kicker: 'ডাকবাক্স মেসেজ',
    titleLine: 'আপনার জন্য',
    highlightLine: 'একটি স্পেশাল মেসেজ',
    subject: 'ডাকবাক্স থেকে মেসেজ',
    body: 'এখানে আপনার মেসেজটি লিখুন। নতুন প্যারাগ্রাফ শুরু করতে মাঝখানে একটি ফাঁকা লাইন রাখুন।',
    ctaLabel: '',
    ctaUrl: '',
  },
];

export function buildAdminCustomEmail(params: {
  templateId: AdminEmailTemplateId;
  subject: string;
  kicker?: string;
  titleLine?: string;
  highlightLine?: string;
  greetingName?: string | null;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): EmailMessage {
  const preset =
    ADMIN_EMAIL_TEMPLATE_PRESETS.find((item) => item.id === params.templateId) ??
    ADMIN_EMAIL_TEMPLATE_PRESETS[ADMIN_EMAIL_TEMPLATE_PRESETS.length - 1];
  const paragraphs = params.body
    .split(/\r?\n\s*\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 12);
  const safeParagraphs = paragraphs.length > 0 ? paragraphs : [preset.body];
  const subject = params.subject.trim() || preset.subject;
  const ctaLabel = params.ctaLabel?.trim() || '';
  const ctaUrl = ctaLabel ? params.ctaUrl?.trim() || DEFAULT_APP_URL : '';

  return renderDakbakshoEmail({
    subject,
    preheader: safeParagraphs[0].slice(0, 120),
    kicker: params.kicker?.trim() || preset.kicker,
    titleLine: params.titleLine?.trim() || preset.titleLine,
    highlightLine: params.highlightLine?.trim() || preset.highlightLine,
    greetingName: params.greetingName,
    paragraphs: safeParagraphs,
    ctaLabel: ctaLabel || undefined,
    ctaUrl: ctaUrl || undefined,
    secondaryNote: 'যেকোনো হেল্প বা সাপোর্টের জন্য সরাসরি dakbaksho.org ভিজিট করুন।',
    legalNote:
      'এটি dakbaksho.org থেকে পাঠানো একটি অটোমেটেড ইমেইল—এই ইমেইলে রিপ্লাই দেওয়া যাবে না।',
  });
}
