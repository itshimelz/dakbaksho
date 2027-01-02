'use client';

import { useEffect, useMemo, useState } from 'react';
import { CloseIcon } from '@/components/icons/PostalIcons';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Button, IconButton } from '@/components/ui/primitives';
import type { AdminEmailSegment, EmailAdminSnapshot } from '@/lib/email/controls';
import {
  ADMIN_EMAIL_TEMPLATE_PRESETS,
  EMAIL_PILLAR_BOX_URL,
  buildAdminCustomEmail,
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
  const confirm = useConfirm();
  const initialPreset = ADMIN_EMAIL_TEMPLATE_PRESETS[0];
  const [templateId, setTemplateId] = useState<AdminEmailTemplateId>(initialPreset.id);
  const [mode, setMode] = useState<'single' | 'list' | 'segment'>('single');
  const [singleQuery, setSingleQuery] = useState('');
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
  const [meta, setMeta] = useState<QuotaMeta | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewCrestDataUrl, setPreviewCrestDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    let active = true;
    void fetch('/api/admin/email/send', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: QuotaMeta | null) => {
        if (active && data) setMeta(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, sending, onClose]);

  useEffect(() => {
    if (!open || previewCrestDataUrl) return;
    let active = true;
    void fetch('/assets/images/pillar-postbox-email.png')
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (active && typeof reader.result === 'string') {
            setPreviewCrestDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, previewCrestDataUrl]);

  const parsedListCount = useMemo(() => {
    const tokens = emailsText
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes('@'));
    return Math.min(meta?.batchCap ?? 50, new Set(tokens).size);
  }, [emailsText, meta?.batchCap]);

  const estimatedRecipients = useMemo(() => {
    if (mode === 'single') return singleQuery.trim() ? 1 : 0;
    if (mode === 'list') return parsedListCount;
    return meta?.segmentCounts[segment] ?? 0;
  }, [mode, singleQuery, parsedListCount, meta, segment]);

  const previewHtml = useMemo(() => {
    const html = buildAdminCustomEmail({
      templateId,
      subject,
      kicker,
      titleLine,
      highlightLine,
      greetingName: 'পাঠক',
      body,
      ctaLabel,
      ctaUrl,
    }).html;
    return previewCrestDataUrl
      ? html.replaceAll(EMAIL_PILLAR_BOX_URL, previewCrestDataUrl)
      : html;
  }, [
    templateId,
    subject,
    kicker,
    titleLine,
    highlightLine,
    body,
    ctaLabel,
    ctaUrl,
    previewCrestDataUrl,
  ]);

  if (!open) return null;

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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (estimatedRecipients <= 0) {
      setError('Add at least one valid recipient before sending.');
      return;
    }
    if (subject.trim().length < 3 || body.trim().length < 5) {
      setError('Enter both a subject (3+ chars) and message body (5+ chars).');
      return;
    }

    const ok = await confirm({
      title: `Send email to ${estimatedRecipients} recipient${estimatedRecipients === 1 ? '' : 's'}?`,
      message: `Subject: "${subject.trim()}". This sends immediately as no-reply mail from Dakbaksho and counts toward today's Resend quota.`,
      confirmLabel: 'Send email',
      tone: estimatedRecipients > 1 ? 'danger' : 'primary',
    });
    if (!ok) return;

    setSending(true);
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
        setError(data?.error || 'Could not send email.');
        return;
      }
      const skipNote = data.skippedCount ? ` (${data.skippedCount} skipped)` : '';
      onSent(
        data.snapshot,
        `Sent ${data.sentCount} email${data.sentCount === 1 ? '' : 's'}${skipNote}.`
      );
      onClose();
    } catch {
      setError('Network error while sending email.');
    } finally {
      setSending(false);
    }
  };

  const liveRemaining = meta?.remainingToday ?? remainingToday;
  const liveBatchBudget = meta?.batchBudget ?? Math.max(0, liveRemaining - 20);

  return (
    <div
      className="admin-compose-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-email-compose-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !sending) onClose();
      }}
    >
      <div className="admin-compose-dialog">
        <header className="admin-compose-head">
          <div>
            <h2 id="admin-email-compose-title" className="admin-panel-title">
              Compose On-Demand Email
            </h2>
            <p className="admin-page-subtitle">
              Remaining today: {liveRemaining} · Batch budget (reserving {meta?.authReserveBuffer ?? 20}{' '}
              for auth): {liveBatchBudget}
            </p>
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

        <form className="admin-compose-body" onSubmit={handleSend}>
          <div
            className={`admin-compose-editor${mobilePane === 'preview' ? ' is-mobile-hidden' : ''}`}
          >
            <div className="admin-compose-section">
              <span className="admin-mini-label">Template</span>
              <div className="admin-broadcast-templates">
                {ADMIN_EMAIL_TEMPLATE_PRESETS.map((preset) => (
                  <Button
                    key={preset.id}
                    variant={templateId === preset.id ? 'primary' : 'outline'}
                    size="xs"
                    disabled={sending}
                    onClick={() => applyPreset(preset.id)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="admin-compose-section">
              <span className="admin-mini-label">Recipients</span>
              <div className="admin-broadcast-templates">
                <Button
                  variant={mode === 'single' ? 'primary' : 'outline'}
                  size="xs"
                  disabled={sending}
                  onClick={() => setMode('single')}
                >
                  Single user
                </Button>
                <Button
                  variant={mode === 'list' ? 'primary' : 'outline'}
                  size="xs"
                  disabled={sending}
                  onClick={() => setMode('list')}
                >
                  Email list
                </Button>
                <Button
                  variant={mode === 'segment' ? 'primary' : 'outline'}
                  size="xs"
                  disabled={sending}
                  onClick={() => setMode('segment')}
                >
                  Segment (max {meta?.batchCap ?? 50})
                </Button>
              </div>

              {mode === 'single' ? (
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">User email, PO Box, or @handle</span>
                  <input
                    type="text"
                    className="admin-input"
                    disabled={sending}
                    placeholder="reader@gmail.com or BD-1209-CD5G6"
                    value={singleQuery}
                    onChange={(e) => setSingleQuery(e.target.value)}
                  />
                </label>
              ) : mode === 'list' ? (
                <label className="admin-broadcast-field">
                  <span className="admin-mini-label">
                    Addresses (comma or newline, {parsedListCount} valid)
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
                  <span className="admin-mini-label">Segment (capped at {meta?.batchCap ?? 50})</span>
                  <select
                    className="admin-input"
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
            </div>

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

            <div className="admin-broadcast-row-2col">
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
              <span className="admin-mini-label">Highlighted Banner Line</span>
              <input
                type="text"
                className="admin-input"
                maxLength={80}
                disabled={sending}
                value={highlightLine}
                onChange={(e) => setHighlightLine(e.target.value)}
              />
            </label>

            <label className="admin-broadcast-field">
              <span className="admin-mini-label">
                Message Body (blank line = new paragraph)
              </span>
              <textarea
                rows={5}
                className="admin-input"
                maxLength={4000}
                required
                disabled={sending}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>

            <div className="admin-broadcast-row-2col">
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
              <span className="admin-mini-label">Live Template Preview (no-reply)</span>
              <span className="admin-status-pill is-ok">
                {estimatedRecipients} recipient{estimatedRecipients === 1 ? '' : 's'}
              </span>
            </div>
            <iframe
              title="Email template preview"
              className="admin-compose-iframe"
              sandbox=""
              srcDoc={previewHtml}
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
              disabled={sending || estimatedRecipients === 0}
            >
              {sending
                ? 'Sending…'
                : `Send to ${estimatedRecipients} recipient${estimatedRecipients === 1 ? '' : 's'}`}
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
