'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CloseIcon } from '@/components/icons/PostalIcons';
import { Button, IconButton } from '@/components/ui/primitives';
import type {
  AdminEmailLookupResult,
  AdminEmailSegment,
  EmailAdminSnapshot,
} from '@/lib/email/controls';
import {
  ADMIN_EMAIL_TEMPLATE_PRESETS,
  EMAIL_PILLAR_BOX_URL,
  buildAdminCustomEmail,
  normalizeGreetingName,
  type AdminEmailTemplateId,
} from '@/lib/email/templates';

interface QuotaMeta {
  segmentCounts: Record<AdminEmailSegment, number>;
  remainingToday: number;
  batchBudget: number;
  authReserveBuffer: number;
  batchCap: number;
}

const SEGMENT_LABELS: Record<AdminEmailSegment, string> = {
  verified_users: 'Verified correspondents',
  active_7d: 'Active in last 7 days',
  all_active: 'All active correspondents',
};

const LOCAL_PREVIEW_CREST_PATH = '/assets/images/pillar-postbox-email.png';

function formatCityLabel(slug: string): string {
  return slug
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function AdminEmailComposeModal({
  open,
  remainingToday,
  onClose,
  onSent,
}: {
  open: boolean;
  remainingToday: number;
  onClose: () => void;
  onSent: (snapshot: EmailAdminSnapshot, message: string) => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const iframeInitializedRef = useRef(false);
  const initialPreset = ADMIN_EMAIL_TEMPLATE_PRESETS[0];
  const [templateId, setTemplateId] = useState<AdminEmailTemplateId>(initialPreset.id);
  const [mode, setMode] = useState<'single' | 'list' | 'segment'>('single');
  const [singleQuery, setSingleQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<AdminEmailLookupResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [emailsText, setEmailsText] = useState('');
  const [segment, setSegment] = useState<AdminEmailSegment>('verified_users');
  const [subject, setSubject] = useState(initialPreset.subject);
  const [kicker, setKicker] = useState(initialPreset.kicker);
  const [titleLine, setTitleLine] = useState(initialPreset.titleLine);
  const [highlightLine, setHighlightLine] = useState(initialPreset.highlightLine);
  const [body, setBody] = useState(initialPreset.body);
  const [ctaLabel, setCtaLabel] = useState(initialPreset.ctaLabel);
  const [ctaUrl, setCtaUrl] = useState(initialPreset.ctaUrl);
  const [mobilePane, setMobilePane] = useState<'compose' | 'preview'>('compose');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [meta, setMeta] = useState<QuotaMeta | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      iframeInitializedRef.current = false;
      setConfirmOpen(false);
      setConfirmError(null);
      return;
    }
    setError(null);
    setMetaError(null);
    let active = true;
    void fetch('/api/admin/email/send', { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as
          | (QuotaMeta & { error?: string })
          | null;
        if (!active) return;
        if (!res.ok || !data?.segmentCounts) {
          setMetaError(
            data?.error ||
              (res.status === 401 || res.status === 403
                ? 'Session expired or missing permission to load email quota.'
                : `Could not load segment counts (HTTP ${res.status}).`)
          );
          return;
        }
        setMeta(data);
      })
      .catch(() => {
        if (active) {
          setMetaError('Network error loading segment counts and remaining quota.');
        }
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || sending) return;
      if (confirmOpen) {
        setConfirmOpen(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, sending, confirmOpen, onClose]);

  useEffect(() => {
    if (!open || mode !== 'single') {
      setLookupLoading(false);
      setLookupResult(null);
      setLookupError(null);
      return;
    }
    const query = singleQuery.trim();
    if (query.length < 2) {
      setLookupLoading(false);
      setLookupResult(null);
      setLookupError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setLookupResult(null);
    setLookupError(null);
    setLookupLoading(true);
    const timer = window.setTimeout(() => {
      void fetch(`/api/admin/email/send?lookup=${encodeURIComponent(query)}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
        .then(async (res) => {
          const data = (await res.json().catch(() => null)) as
            | { lookup?: AdminEmailLookupResult; error?: string }
            | null;
          if (!active) return;
          if (!res.ok) {
            setLookupResult(null);
            setLookupError(
              data?.error ||
                (res.status === 401 || res.status === 403
                  ? 'Session expired or missing permission to search users.'
                  : `Could not look up correspondent (HTTP ${res.status}).`)
            );
            return;
          }
          setLookupResult(data?.lookup ?? null);
        })
        .catch((err: unknown) => {
          if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
          setLookupResult(null);
          setLookupError('Network error looking up correspondent.');
        })
        .finally(() => {
          if (active) setLookupLoading(false);
        });
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, mode, singleQuery]);

  const parsedEmailList = useMemo(() => {
    const tokens = emailsText
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes('@'));
    return Array.from(new Set(tokens)).slice(0, meta?.batchCap ?? 50);
  }, [emailsText, meta?.batchCap]);

  const estimatedRecipients = useMemo(() => {
    if (mode === 'single') return singleQuery.trim() ? 1 : 0;
    if (mode === 'list') return parsedEmailList.length;
    return meta?.segmentCounts[segment] ?? 0;
  }, [mode, singleQuery, parsedEmailList.length, meta, segment]);

  const matchedUser =
    mode === 'single' && lookupResult?.found && lookupResult.kind === 'user'
      ? lookupResult.user
      : null;

  const greetingName = matchedUser ? normalizeGreetingName(matchedUser.name) : 'পাঠক';

  const previewHtml = useMemo(() => {
    const html = buildAdminCustomEmail({
      templateId,
      subject,
      kicker,
      titleLine,
      highlightLine,
      greetingName,
      body,
      ctaLabel,
      ctaUrl,
    }).html;
    return html.replaceAll(EMAIL_PILLAR_BOX_URL, LOCAL_PREVIEW_CREST_PATH);
  }, [templateId, subject, kicker, titleLine, highlightLine, greetingName, body, ctaLabel, ctaUrl]);

  const previewParagraphs = useMemo(() => {
    const list = body
      .split(/\r?\n\s*\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 12);
    return list.length > 0 ? list : [body.trim()];
  }, [body]);

  useEffect(() => {
    if (!open) return;
    const iframe = iframeRef.current;
    if (!iframe) return;
    const doc = iframe.contentDocument;
    if (!doc) return;

    const writeFresh = () => {
      doc.open();
      doc.write(previewHtml);
      doc.close();
      iframeInitializedRef.current = true;
    };

    if (!iframeInitializedRef.current || !doc.body || !doc.head?.childElementCount) {
      writeFresh();
      return;
    }

    try {
      const parser = new DOMParser();
      const parsed = parser.parseFromString(previewHtml, 'text/html');
      const scrollY = iframe.contentWindow?.scrollY ?? 0;
      doc.title = parsed.title;
      doc.body.innerHTML = parsed.body.innerHTML;
      iframe.contentWindow?.scrollTo(0, scrollY);
    } catch {
      writeFresh();
    }
  }, [open, previewHtml, mobilePane]);

  if (!open) return null;

  const activePreset =
    ADMIN_EMAIL_TEMPLATE_PRESETS.find((item) => item.id === templateId) ?? initialPreset;

  const applyPreset = (id: AdminEmailTemplateId) => {
    const preset = ADMIN_EMAIL_TEMPLATE_PRESETS.find((item) => item.id === id);
    if (!preset) return;
    setTemplateId(preset.id);
    setSubject(preset.subject);
    setKicker(preset.kicker);
    setTitleLine(preset.titleLine);
    setHighlightLine(preset.highlightLine);
    setBody(preset.body);
    setCtaLabel(preset.ctaLabel);
    setCtaUrl(preset.ctaUrl);
    setError(null);
  };

  const singleBlockedError =
    mode === 'single' && lookupResult && !lookupResult.found
      ? lookupResult.error
      : mode === 'single' && lookupResult?.found && lookupResult.blockedReason
        ? lookupResult.blockedReason
        : null;

  const liveRemaining = meta?.remainingToday ?? remainingToday;
  const liveBatchBudget = meta?.batchBudget ?? Math.max(0, liveRemaining - 20);
  const effectiveBudget = estimatedRecipients === 1 ? liveRemaining : liveBatchBudget;
  const budgetAfterSend = Math.max(0, effectiveBudget - estimatedRecipients);
  const isOverBudget = estimatedRecipients > 0 && estimatedRecipients > effectiveBudget;
  const singleLookupReady =
    mode !== 'single' || (!lookupLoading && Boolean(lookupResult?.found) && !singleBlockedError);

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmError(null);

    if (estimatedRecipients <= 0) {
      setError('Add at least one valid recipient before sending.');
      return;
    }
    if (mode === 'single' && lookupLoading) {
      setError('Wait for the correspondent lookup to finish before sending.');
      return;
    }
    if (singleBlockedError) {
      setError(singleBlockedError);
      return;
    }
    if (mode === 'single' && !lookupResult?.found) {
      setError('Enter a valid user email, PO Box, or @handle before sending.');
      return;
    }
    if (isOverBudget) {
      setError(`Recipient count (${estimatedRecipients}) exceeds available budget (${effectiveBudget}).`);
      return;
    }
    if (subject.trim().length < 3 || body.trim().length < 5) {
      setError('Enter both a subject (3+ chars) and message body (5+ chars).');
      return;
    }
    const trimmedUrl = ctaUrl.trim();
    if (
      ctaLabel.trim() &&
      trimmedUrl &&
      !trimmedUrl.startsWith('https://') &&
      !trimmedUrl.startsWith('http://')
    ) {
      setError('Button URL must start with https:// or http://.');
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmSend = async () => {
    setSending(true);
    setError(null);
    setConfirmError(null);
    try {
      const res = await fetch('/api/admin/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          singleQuery: mode === 'single' ? singleQuery.trim() : undefined,
          emailsText: mode === 'list' ? emailsText : undefined,
          segment: mode === 'segment' ? segment : undefined,
          templateId,
          subject: subject.trim(),
          kicker: kicker.trim(),
          titleLine: titleLine.trim(),
          highlightLine: highlightLine.trim(),
          body: body.trim(),
          ctaLabel: ctaLabel.trim(),
          ctaUrl: ctaUrl.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            sentCount?: number;
            skippedCount?: number;
            error?: string;
            snapshot?: EmailAdminSnapshot;
          }
        | null;
      if (!res.ok || !data?.ok || !data.snapshot) {
        const fallback =
          res.status === 401 || res.status === 403
            ? 'Session expired or missing system:write permission.'
            : res.status === 503
              ? 'RESEND_API_KEY is not configured on this server.'
              : res.status === 429
                ? 'Rate limit or daily quota reached. Wait before sending again.'
                : res.status === 502
                  ? 'Resend failed to accept this email. Check domain verification and API key.'
                  : `Could not send email (HTTP ${res.status}).`;
        const message = data?.error || fallback;
        setConfirmError(message);
        setError(message);
        return;
      }
      const skipNote = data.skippedCount ? ` (${data.skippedCount} skipped)` : '';
      setConfirmOpen(false);
      setSingleQuery('');
      setEmailsText('');
      setLookupResult(null);
      setLookupError(null);
      applyPreset(initialPreset.id);
      onSent(
        data.snapshot,
        `Sent ${data.sentCount} email${data.sentCount === 1 ? '' : 's'}${skipNote}.`
      );
      onClose();
    } catch {
      const message = 'Network error while sending email. Check your connection and try again.';
      setConfirmError(message);
      setError(message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="admin-compose-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-email-compose-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !sending && !confirmOpen) onClose();
      }}
    >
      <div className="admin-compose-dialog">
        <header className="admin-compose-head">
          <div className="admin-compose-head-copy">
            <h2 id="admin-email-compose-title" className="admin-panel-title">
              Compose Email
            </h2>
            <div className="admin-compose-meta-row" aria-label="Daily sending budget">
              <span className="admin-status-pill">Remaining: {liveRemaining}</span>
              <span className="admin-status-pill is-ok">Batch budget: {liveBatchBudget}</span>
              <span className="admin-compose-meta-note">
                {meta?.authReserveBuffer ?? 20} reserved for auth
              </span>
            </div>
          </div>
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Close compose modal"
            disabled={sending}
            onClick={onClose}
          >
            <CloseIcon className="btn-svg-ico btn-ico-sm" />
          </IconButton>
        </header>

        <div className="admin-compose-mobile-tabs" role="tablist" aria-label="Compose view">
          <button
            type="button"
            role="tab"
            aria-selected={mobilePane === 'compose'}
            className={`admin-compose-tab${mobilePane === 'compose' ? ' is-active' : ''}`}
            onClick={() => setMobilePane('compose')}
          >
            Compose
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePane === 'preview'}
            className={`admin-compose-tab${mobilePane === 'preview' ? ' is-active' : ''}`}
            onClick={() => setMobilePane('preview')}
          >
            Preview
          </button>
        </div>

        <form className="admin-compose-body" onSubmit={handleOpenConfirm}>
          <div
            className={`admin-compose-editor${mobilePane === 'preview' ? ' is-mobile-hidden' : ''}`}
          >
            <section className="admin-compose-group" aria-label="Template and recipients">
              <div className="admin-compose-row-2col">
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">Template</span>
                  <select
                    id="admin-compose-template"
                    className="admin-input admin-compose-select"
                    disabled={sending}
                    value={templateId}
                    onChange={(e) => applyPreset(e.target.value as AdminEmailTemplateId)}
                  >
                    {ADMIN_EMAIL_TEMPLATE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="admin-broadcast-field">
                  <span className="admin-mini-label">Recipients</span>
                  <div className="admin-compose-segmented" role="group" aria-label="Recipient mode">
                    <button
                      type="button"
                      className={`admin-compose-seg-btn${mode === 'single' ? ' is-active' : ''}`}
                      disabled={sending}
                      aria-pressed={mode === 'single'}
                      onClick={() => setMode('single')}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      className={`admin-compose-seg-btn${mode === 'list' ? ' is-active' : ''}`}
                      disabled={sending}
                      aria-pressed={mode === 'list'}
                      onClick={() => setMode('list')}
                    >
                      List
                    </button>
                    <button
                      type="button"
                      className={`admin-compose-seg-btn${mode === 'segment' ? ' is-active' : ''}`}
                      disabled={sending}
                      aria-pressed={mode === 'segment'}
                      onClick={() => setMode('segment')}
                    >
                      Segment
                    </button>
                  </div>
                </div>
              </div>

              {mode === 'single' ? (
                <div className="admin-compose-group-tight">
                  <label className="admin-broadcast-field">
                    <span className="admin-mini-label">User email, PO Box, or @handle</span>
                    <input
                      type="text"
                      className="admin-input"
                      disabled={sending}
                      placeholder="reader@gmail.com or BD-1209-CD5G6 or @handle"
                      value={singleQuery}
                      onChange={(e) => setSingleQuery(e.target.value)}
                    />
                  </label>

                  {lookupLoading && (
                    <p className="admin-compose-lookup-note" role="status">
                      Looking up correspondent…
                    </p>
                  )}

                  {!lookupLoading && lookupResult?.found && lookupResult.kind === 'user' && (
                    <div
                      className={`admin-compose-user-card${
                        lookupResult.blockedReason || lookupResult.user.status !== 'ACTIVE'
                          ? ' is-warn'
                          : ''
                      }`}
                      role="status"
                    >
                      <div className="admin-compose-user-top">
                        <strong className="admin-compose-user-name">{lookupResult.user.name}</strong>
                        <span
                          className={`admin-tag${lookupResult.user.emailVerified ? ' secure' : ' warn'}`}
                        >
                          {lookupResult.user.emailVerified ? 'Verified' : 'Unverified'}
                        </span>
                        {lookupResult.user.status !== 'ACTIVE' && (
                          <span className="admin-tag warn">{lookupResult.user.status}</span>
                        )}
                      </div>
                      <div className="admin-compose-user-email admin-mono">
                        {lookupResult.user.email}
                      </div>
                      <div className="admin-compose-user-meta admin-mono">
                        <span>{lookupResult.user.poBoxCode}</span>
                        {lookupResult.user.handle && <span>@{lookupResult.user.handle}</span>}
                        <span>{formatCityLabel(lookupResult.user.homeCitySlug)}</span>
                      </div>
                      {lookupResult.blockedReason && (
                        <div className="admin-compose-lookup-err">{lookupResult.blockedReason}</div>
                      )}
                    </div>
                  )}

                  {!lookupLoading && lookupResult?.found && lookupResult.kind === 'external' && (
                    <div
                      className={`admin-compose-user-card${lookupResult.blockedReason ? ' is-warn' : ''}`}
                      role="status"
                    >
                      <div className="admin-compose-user-top">
                        <strong className="admin-compose-user-name admin-mono">
                          {lookupResult.email}
                        </strong>
                        <span className="admin-tag">External</span>
                      </div>
                      <div className="admin-compose-user-meta">
                        {lookupResult.blockedReason ? (
                          <span className="admin-compose-lookup-err">
                            {lookupResult.blockedReason}
                          </span>
                        ) : (
                          <span>Not registered on Dakbaksho — greeting will use &ldquo;পাঠক&rdquo;.</span>
                        )}
                      </div>
                    </div>
                  )}

                  {!lookupLoading && lookupResult && !lookupResult.found && (
                    <p className="admin-compose-lookup-err" role="status">
                      {lookupResult.error}
                    </p>
                  )}

                  {!lookupLoading && lookupError && (
                    <p className="admin-compose-lookup-err" role="alert">
                      {lookupError}
                    </p>
                  )}
                </div>
              ) : mode === 'list' ? (
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">
                    Addresses (comma or newline, {parsedEmailList.length} valid, max {meta?.batchCap ?? 50})
                  </span>
                  <textarea
                    rows={3}
                    className="admin-input"
                    disabled={sending}
                    placeholder={'alice@gmail.com\nbob@proton.me'}
                    value={emailsText}
                    onChange={(e) => setEmailsText(e.target.value)}
                  />
                </label>
              ) : (
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">
                    Segment (max {meta?.batchCap ?? 50} per send)
                  </span>
                  <select
                    className="admin-input admin-compose-select"
                    disabled={sending}
                    value={segment}
                    onChange={(e) => setSegment(e.target.value as AdminEmailSegment)}
                  >
                    {(Object.keys(SEGMENT_LABELS) as AdminEmailSegment[]).map((key) => (
                      <option key={key} value={key}>
                        {SEGMENT_LABELS[key]} ({meta?.segmentCounts[key] ?? 0})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </section>

            <section className="admin-compose-group" aria-label="Email subject and banner">
              <label className="admin-broadcast-field">
                <span className="admin-mini-label">Subject ({subject.trim().length}/120)</span>
                <input
                  type="text"
                  className="admin-input"
                  maxLength={120}
                  required
                  disabled={sending}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </label>

              <div className="admin-compose-row-2col">
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">Kicker</span>
                  <input
                    type="text"
                    className="admin-input"
                    maxLength={40}
                    disabled={sending}
                    value={kicker}
                    onChange={(e) => setKicker(e.target.value)}
                  />
                </label>
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">Headline</span>
                  <input
                    type="text"
                    className="admin-input"
                    maxLength={80}
                    disabled={sending}
                    value={titleLine}
                    onChange={(e) => setTitleLine(e.target.value)}
                  />
                </label>
              </div>

              <label className="admin-broadcast-field">
                <span className="admin-mini-label">Highlighted Banner</span>
                <input
                  type="text"
                  className="admin-input"
                  maxLength={80}
                  disabled={sending}
                  value={highlightLine}
                  onChange={(e) => setHighlightLine(e.target.value)}
                />
              </label>
            </section>

            <section className="admin-compose-group" aria-label="Message content and button">
              <label className="admin-broadcast-field">
                <span className="admin-mini-label">Message Body (blank line = new paragraph)</span>
                <textarea
                  rows={6}
                  className="admin-input admin-compose-textarea"
                  maxLength={4000}
                  required
                  disabled={sending}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </label>

              <div className="admin-compose-row-2col">
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">Button Label (optional)</span>
                  <input
                    type="text"
                    className="admin-input"
                    maxLength={60}
                    disabled={sending}
                    placeholder="e.g. আপডেট দেখুন →"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                  />
                </label>
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">Button URL</span>
                  <input
                    type="url"
                    className="admin-input"
                    maxLength={300}
                    disabled={sending}
                    placeholder="https://dakbaksho.org"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                  />
                </label>
              </div>
            </section>

            {metaError && (
              <div className="admin-alert" role="alert">
                {metaError}
              </div>
            )}

            {error && (
              <div className="admin-alert" role="alert">
                {error}
              </div>
            )}
          </div>

          <div
            className={`admin-compose-preview${mobilePane === 'compose' ? ' is-mobile-hidden' : ''}`}
          >
            <div className="admin-compose-preview-bar">
              <div className="admin-compose-envelope">
                <div className="admin-compose-env-line">
                  <span className="admin-compose-env-label">From</span>
                  <span className="admin-compose-env-val">Dakbaksho &lt;no-reply@dakbaksho.org&gt;</span>
                </div>
                <div className="admin-compose-env-line">
                  <span className="admin-compose-env-label">To</span>
                  <span className="admin-compose-env-val">
                    {matchedUser
                      ? `${matchedUser.name} <${matchedUser.email}>`
                      : mode === 'single' && lookupResult?.found && lookupResult.kind === 'external'
                        ? lookupResult.email
                        : mode === 'list' && parsedEmailList.length > 0
                          ? `${parsedEmailList.length} address${parsedEmailList.length === 1 ? '' : 'es'}`
                          : mode === 'segment'
                            ? `${SEGMENT_LABELS[segment]} (${estimatedRecipients})`
                            : 'Select a recipient'}
                  </span>
                </div>
                <div className="admin-compose-env-line">
                  <span className="admin-compose-env-label">Subject</span>
                  <span className="admin-compose-env-val is-subject">
                    {subject.trim() || '(no subject)'}
                  </span>
                </div>
              </div>
              <span className="admin-status-pill is-ok admin-nowrap">
                {estimatedRecipients} recipient{estimatedRecipients === 1 ? '' : 's'}
              </span>
            </div>
            <iframe
              ref={iframeRef}
              title="Email template preview"
              className="admin-compose-iframe"
              sandbox="allow-same-origin"
            />
          </div>

          <footer className="admin-compose-foot">
            <Button variant="ghost" size="sm" disabled={sending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={sending || estimatedRecipients === 0 || !singleLookupReady || isOverBudget}
            >
              {sending
                ? 'Sending…'
                : `Review & Send${estimatedRecipients > 0 ? ` (${estimatedRecipients})` : ''}`}
            </Button>
          </footer>
        </form>
      </div>

      {confirmOpen && (
        <div
          className="admin-mail-confirm-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-mail-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !sending) setConfirmOpen(false);
          }}
        >
          <div className="admin-mail-confirm-dialog">
            <header className="admin-mail-confirm-head">
              <div className="admin-mail-confirm-head-copy">
                <h3 id="admin-mail-confirm-title" className="admin-panel-title">
                  Review Before Sending
                </h3>
                <span className="admin-compose-meta-note">
                  Sent via Resend · Strict no-reply
                </span>
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                aria-label="Back to editing"
                disabled={sending}
                onClick={() => setConfirmOpen(false)}
              >
                <CloseIcon className="btn-svg-ico btn-ico-sm" />
              </IconButton>
            </header>

            <div className="admin-mail-confirm-headers">
              <div className="admin-mail-confirm-row">
                <span className="admin-mail-confirm-key">From</span>
                <div className="admin-mail-confirm-val">
                  <strong>Dakbaksho</strong>{' '}
                  <span className="admin-mono admin-compose-meta-note">
                    &lt;no-reply@dakbaksho.org&gt;
                  </span>
                  <span className="admin-tag">No-reply</span>
                </div>
              </div>

              <div className="admin-mail-confirm-row">
                <span className="admin-mail-confirm-key">To</span>
                <div className="admin-mail-confirm-val">
                  {matchedUser ? (
                    <div className="admin-mail-confirm-chip">
                      <strong>{matchedUser.name}</strong>
                      <span className="admin-mono">&lt;{matchedUser.email}&gt;</span>
                      <span className="admin-mono admin-compose-meta-note">
                        {matchedUser.poBoxCode}
                        {matchedUser.handle ? ` · @${matchedUser.handle}` : ''}
                      </span>
                    </div>
                  ) : mode === 'single' && lookupResult?.found && lookupResult.kind === 'external' ? (
                    <div className="admin-mail-confirm-chip">
                      <span className="admin-mono">{lookupResult.email}</span>
                      <span className="admin-tag">External</span>
                    </div>
                  ) : mode === 'single' ? (
                    <div className="admin-mail-confirm-chip">
                      <span className="admin-mono">{singleQuery.trim()}</span>
                    </div>
                  ) : mode === 'list' ? (
                    <div className="admin-mail-confirm-chips">
                      {parsedEmailList.slice(0, 5).map((email) => (
                        <span key={email} className="admin-mail-confirm-chip admin-mono">
                          {email}
                        </span>
                      ))}
                      {parsedEmailList.length > 5 && (
                        <span className="admin-tag">+{parsedEmailList.length - 5} more</span>
                      )}
                    </div>
                  ) : (
                    <div className="admin-mail-confirm-chip">
                      <strong>{SEGMENT_LABELS[segment]}</strong>
                      <span className="admin-tag">
                        {estimatedRecipients} recipient{estimatedRecipients === 1 ? '' : 's'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="admin-mail-confirm-row">
                <span className="admin-mail-confirm-key">Subject</span>
                <div className="admin-mail-confirm-val is-subject">{subject.trim()}</div>
              </div>

              <div className="admin-mail-confirm-row">
                <span className="admin-mail-confirm-key">Details</span>
                <div className="admin-mail-confirm-val admin-mail-confirm-meta">
                  <span className="admin-tag">{activePreset.label}</span>
                  <span>
                    {estimatedRecipients} recipient{estimatedRecipients === 1 ? '' : 's'}
                  </span>
                  <span>
                    Quota after send: <strong>{budgetAfterSend}</strong> left
                  </span>
                </div>
              </div>
            </div>

            <div className="admin-mail-confirm-body-wrap">
              <div className="admin-mail-confirm-sheet">
                <div className="admin-mail-confirm-sheet-top">
                  <span className="admin-mail-confirm-kicker">— {kicker.trim() || activePreset.kicker}</span>
                  <span className="admin-mail-confirm-brand">
                    <img
                      src={LOCAL_PREVIEW_CREST_PATH}
                      alt=""
                      width={14}
                      height={28}
                      className="admin-mail-confirm-crest"
                    />
                    <strong>ডাকবাক্স</strong>
                  </span>
                </div>
                <div className="admin-mail-confirm-title">{titleLine.trim() || activePreset.titleLine}</div>
                <div className="admin-mail-confirm-banner">
                  {highlightLine.trim() || activePreset.highlightLine}
                </div>
                <p className="admin-mail-confirm-greeting">প্রিয় {greetingName},</p>
                {previewParagraphs.map((paragraph, idx) => (
                  <p key={idx} className="admin-mail-confirm-para">
                    {paragraph}
                  </p>
                ))}
                {ctaLabel.trim() && (
                  <div className="admin-mail-confirm-cta-row">
                    <span className="admin-mail-confirm-cta">{ctaLabel.trim()}</span>
                    <span className="admin-mono admin-compose-meta-note">
                      {ctaUrl.trim() || 'https://dakbaksho.org'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {confirmError && (
              <div className="admin-mail-confirm-err" role="alert">
                {confirmError}
              </div>
            )}

            <footer className="admin-mail-confirm-foot">
              <Button
                variant="ghost"
                size="sm"
                disabled={sending}
                onClick={() => setConfirmOpen(false)}
              >
                Back to edit
              </Button>
              <Button
                variant={estimatedRecipients > 1 ? 'danger' : 'primary'}
                size="sm"
                disabled={sending}
                onClick={() => void handleConfirmSend()}
              >
                {sending
                  ? 'Sending…'
                  : `Send now (${estimatedRecipients})`}
              </Button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
