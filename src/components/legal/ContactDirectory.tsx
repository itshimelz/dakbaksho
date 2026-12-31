'use client';

import { useState } from 'react';
import { CheckIcon, CopyIcon } from '@/components/icons/PostalIcons';

export interface ContactChannel {
  id: string;
  kicker: string;
  title: string;
  email: string;
  description: string;
  subjectHint: string;
}

export function ContactDirectory({ channels }: { channels: readonly ContactChannel[] }) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  async function handleCopy(channel: ContactChannel) {
    try {
      await navigator.clipboard.writeText(channel.email);
      setCopiedId(channel.id);
      setAnnouncement(`Copied ${channel.email} to clipboard.`);
    } catch {
      setAnnouncement(`Copy manually: ${channel.email}`);
    }
    window.setTimeout(() => {
      setCopiedId((current) => (current === channel.id ? null : current));
    }, 2000);
  }

  return (
    <>
      <div className="legal-channel-grid">
        {channels.map((channel) => {
          const isCopied = copiedId === channel.id;
          const mailtoHref = `mailto:${channel.email}?subject=${encodeURIComponent(channel.subjectHint)}`;
          return (
            <article key={channel.id} className="legal-channel-card" aria-labelledby={`channel-${channel.id}`}>
              <div>
                <p className="legal-channel-kicker">{channel.kicker}</p>
                <h3 id={`channel-${channel.id}`} className="legal-channel-title">
                  {channel.title}
                </h3>
                <p className="legal-channel-desc">{channel.description}</p>
                <p className="legal-channel-addr">{channel.email}</p>
              </div>
              <div className="legal-channel-actions">
                <a href={mailtoHref} className="legal-channel-btn is-primary">
                  Write email
                </a>
                <button
                  type="button"
                  className={`legal-channel-btn${isCopied ? ' is-copied' : ''}`}
                  aria-label={`Copy ${channel.email}`}
                  onClick={() => void handleCopy(channel)}
                >
                  {isCopied ? (
                    <CheckIcon className="btn-svg-ico btn-ico-xs" />
                  ) : (
                    <CopyIcon className="btn-svg-ico btn-ico-xs" />
                  )}
                  <span>{isCopied ? 'Copied' : 'Copy address'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <div className="legal-live-region" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </>
  );
}
