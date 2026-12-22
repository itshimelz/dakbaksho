'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { getInitials } from '@/lib/postal/transit';
import { POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';
import {
  buildContactStatsMap,
  formatRelativeDays,
  lookupContactStats,
} from '@/lib/postal/profile-utils';
import { CheckIcon, CloseIcon, CopyIcon } from '@/components/icons/PostalIcons';
import { ModalSheet } from '@/components/ui/ModalSheet';
import type {
  DeskContact,
  DeskContactRequest,
  DeskOutgoingContactRequest,
  DeskUser,
} from '@/types/desk';
import type { LetterRecord } from '@/types/postal';

type ContactSortMode = 'recent' | 'letters' | 'alpha';

interface ContactLocalMeta {
  pinned?: boolean;
  note?: string;
}

type FriendAvatarTone = 'crimson' | 'pine' | 'indigo' | 'ochre';

const FRIEND_AVATAR_TONES: readonly FriendAvatarTone[] = ['crimson', 'pine', 'indigo', 'ochre'];

function getFriendAvatarTone(seed: string): FriendAvatarTone {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FRIEND_AVATAR_TONES[hash % FRIEND_AVATAR_TONES.length];
}

export const ContactsView = React.memo(function ContactsView({
  user,
  letters,
  contacts,
  contactRequests = [],
  outgoingContactRequests = [],
  onRespondContactRequest,
  onSendContactRequestByAddress,
  onCancelContactRequest,
  onViewContactLetters,
  onDeleteContact,
  onComposeToContact,
  onOpenProfile,
  onToast,
}: {
  user: DeskUser | null;
  letters: LetterRecord[];
  contacts: DeskContact[];
  contactRequests?: DeskContactRequest[];
  outgoingContactRequests?: DeskOutgoingContactRequest[];
  onRespondContactRequest?: (requestId: string, action: 'accept' | 'decline') => Promise<void> | void;
  onSendContactRequestByAddress?: (address: string) => Promise<string | null>;
  onCancelContactRequest?: (requestId: string) => Promise<void> | void;
  onViewContactLetters?: (contact: DeskContact) => void;
  onDeleteContact: (contact: DeskContact) => void;
  onComposeToContact: (contact: DeskContact) => void;
  onOpenProfile: () => void;
  onToast: (msg: string) => void;
}) {
  const [contactSearch, setContactSearch] = useState('');
  const [contactSort, setContactSort] = useState<ContactSortMode>('recent');
  const [contactMeta, setContactMeta] = useState<Record<string, ContactLocalMeta>>({});
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [copiedFriendAddr, setCopiedFriendAddr] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [requestAddress, setRequestAddress] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [newContactError, setNewContactError] = useState<string | null>(null);

  const contactMetaStorageKey = user ? `dakbaksho_contact_meta_v1:${user.poBox}` : null;

  useEffect(() => {
    if (!contactMetaStorageKey || typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(contactMetaStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, ContactLocalMeta>;
        if (parsed && typeof parsed === 'object') setContactMeta(parsed);
      }
    } catch {}
  }, [contactMetaStorageKey]);

  const updateContactMeta = useCallback(
    (key: string, patch: Partial<ContactLocalMeta>) => {
      setContactMeta((prev) => {
        const next = {
          ...prev,
          [key]: { ...prev[key], ...patch },
        };
        if (contactMetaStorageKey && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(contactMetaStorageKey, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
    },
    [contactMetaStorageKey]
  );

  const contactStatsMap = useMemo(() => buildContactStatsMap(letters), [letters]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    const base = !q
      ? contacts
      : contacts.filter((c) => {
          const cityName = getCityById(c.city).name.toLowerCase();
          const key = (c.poBoxCode || c.poBox).trim().toLowerCase();
          const noteText = (contactMeta[key]?.note || '').toLowerCase();
          return (
            c.name.toLowerCase().includes(q) ||
            c.poBox.toLowerCase().includes(q) ||
            (c.poBoxCode || '').toLowerCase().includes(q) ||
            (c.postalAddress || '').toLowerCase().includes(q) ||
            cityName.includes(q) ||
            noteText.includes(q)
          );
        });
    return [...base].sort((a, b) => {
      const aKey = (a.poBoxCode || a.poBox).trim().toLowerCase();
      const bKey = (b.poBoxCode || b.poBox).trim().toLowerCase();
      const aPinned = contactMeta[aKey]?.pinned ? 1 : 0;
      const bPinned = contactMeta[bKey]?.pinned ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      const aStats = lookupContactStats(contactStatsMap, a);
      const bStats = lookupContactStats(contactStatsMap, b);
      if (contactSort === 'letters') {
        return bStats.total - aStats.total || a.name.localeCompare(b.name);
      }
      if (contactSort === 'alpha') {
        return a.name.localeCompare(b.name);
      }
      return bStats.lastAtMs - aStats.lastAtMs || bStats.total - aStats.total || a.name.localeCompare(b.name);
    });
  }, [contacts, contactSearch, contactSort, contactMeta, contactStatsMap]);

  async function handleCopyFriendAddress(addr: string) {
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedFriendAddr(addr);
      onToast(`Copied ${addr}`);
      window.setTimeout(() => {
        setCopiedFriendAddr((cur) => (cur === addr ? null : cur));
      }, 1500);
    } catch {
      onToast(`Address: ${addr}`);
    }
  }

  if (!user) {
    return (
      <div className="profile-shell">
        <div className="registry-card profile-panel-card">
          <div className="registry-inner">
            <div className="profile-empty-state">
              <div className="profile-empty-title">Sign in to view your Contacts</div>
              <p className="profile-empty-desc">
                Keep a private address book of mutual correspondents, manage incoming requests, and pin your favorite pen pals.
              </p>
              <button
                type="button"
                className="icon-btn btn-crimson compact-chip-btn"
                onClick={onOpenProfile}
              >
                Sign in or register
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="contactsSection" className="profile-shell">
      <div className="registry-card profile-panel-card">
        <div className="registry-inner">
          <div className="contact-requests-box">
            <div className="section-heading profile-section-head">
              <div>
                <span>Contact requests</span>
                <span className="word-count profile-head-count">
                  {contactRequests.length > 0 || outgoingContactRequests.length > 0
                    ? `${contactRequests.length} incoming · ${outgoingContactRequests.length} sent`
                    : 'None pending'}
                </span>
              </div>
              <button
                type="button"
                className="icon-btn btn-crimson compact-chip-btn"
                onClick={() => {
                  setNewContactError(null);
                  setAddModalOpen(true);
                }}
              >
                Send request
              </button>
            </div>

            {contactRequests.length === 0 && outgoingContactRequests.length === 0 ? (
              <p className="profile-requests-empty">
                Incoming and sent requests appear here. People are added to Contacts below only after both sides approve.
              </p>
            ) : (
              <div className="friend-request-list">
                {onRespondContactRequest &&
                  contactRequests.map((req) => (
                    <div key={req.requestId} className="friend-request-card">
                      <div
                        className={`friend-avatar tone-${getFriendAvatarTone(`${req.requesterName}-${req.requesterAddress}`)}`}
                        aria-hidden="true"
                      >
                        {getInitials(req.requesterName)}
                      </div>
                      <div className="friend-card-info">
                        <div className="friend-name-row">
                          <span className="friend-name">{req.requesterName}</span>
                          <span className="req-direction-tag incoming">Incoming</span>
                        </div>
                        <div className="friend-meta">
                          <span>{getCityById(req.requesterCity).name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="contact-row-pobox">
                            {req.requesterAddress.includes('@') ? 'Handle' : 'PO Box'}: {req.requesterAddress}
                          </span>
                        </div>
                      </div>
                      <div className="contact-row-actions">
                        <button
                          type="button"
                          className="icon-btn btn-crimson compact-chip-btn"
                          onClick={() => void onRespondContactRequest(req.requestId, 'accept')}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="icon-btn compact-chip-btn"
                          onClick={() => void onRespondContactRequest(req.requestId, 'decline')}
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}

                {onCancelContactRequest &&
                  outgoingContactRequests.map((req) => (
                    <div key={req.requestId} className="friend-request-card">
                      <div
                        className={`friend-avatar tone-${getFriendAvatarTone(`${req.targetName}-${req.targetAddress}`)}`}
                        aria-hidden="true"
                      >
                        {getInitials(req.targetName)}
                      </div>
                      <div className="friend-card-info">
                        <div className="friend-name-row">
                          <span className="friend-name">{req.targetName}</span>
                          <span className="req-direction-tag outgoing">Sent · Pending</span>
                        </div>
                        <div className="friend-meta">
                          <span>{getCityById(req.targetCity).name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="contact-row-pobox">
                            {req.targetAddress.includes('@') ? 'Handle' : 'PO Box'}: {req.targetAddress}
                          </span>
                        </div>
                      </div>
                      <div className="contact-row-actions">
                        <button
                          type="button"
                          className="icon-btn compact-chip-btn"
                          onClick={() => void onCancelContactRequest(req.requestId)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="profile-subpage-header">
            <div>
              <h2 className="profile-subpage-title">Address Book</h2>
              <p className="profile-subpage-sub">
                {contacts.length} mutual {contacts.length === 1 ? 'correspondent' : 'correspondents'} · Pin favorites or keep private notes
              </p>
            </div>
          </div>

          {contacts.length > 0 && (
            <div className="contacts-toolbar-row">
              <div className="address-book-search">
                <input
                  type="search"
                  className="panel-input"
                  aria-label="Search contacts"
                  placeholder="Search contacts by name, city, address, or note..."
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                />
              </div>
              <div className="contacts-sort-group" role="group" aria-label="Sort contacts">
                {(['recent', 'letters', 'alpha'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`contacts-sort-btn${contactSort === mode ? ' active' : ''}`}
                    aria-pressed={contactSort === mode}
                    onClick={() => setContactSort(mode)}
                  >
                    {mode === 'recent' ? 'Recent' : mode === 'letters' ? 'Most mail' : 'A–Z'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {contacts.length === 0 ? (
            <div className="profile-empty-state">
              <div className="profile-empty-title">No contacts yet</div>
              <p className="profile-empty-desc">
                Send a contact request using a PO Box or handle, or accept one from a notice.
              </p>
              <button
                type="button"
                className="icon-btn btn-crimson compact-chip-btn"
                onClick={() => {
                  setNewContactError(null);
                  setAddModalOpen(true);
                }}
              >
                Send request
              </button>
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="profile-empty-state">
              <div className="profile-empty-title">No matching contacts</div>
              <p className="profile-empty-desc">No contacts match &ldquo;{contactSearch.trim()}&rdquo;.</p>
              <button
                type="button"
                className="icon-btn compact-chip-btn"
                onClick={() => setContactSearch('')}
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="friend-grid">
              {filteredContacts.map((c) => {
                const cCity = getCityById(c.city);
                const cKey = (c.poBoxCode || c.poBox).trim().toLowerCase();
                const cStats = lookupContactStats(contactStatsMap, c);
                const meta = contactMeta[cKey];
                const isPinned = Boolean(meta?.pinned);
                const isEditingNote = editingNoteKey === cKey;
                const tone = getFriendAvatarTone(`${c.name}-${c.poBox}`);
                const isCopied = copiedFriendAddr === c.poBox;
                return (
                  <article
                    key={`${c.name}-${c.city}-${c.poBox}`}
                    className={`friend-card${isPinned ? ' is-pinned' : ''}`}
                  >
                    <div className="friend-card-top">
                      <div className={`friend-avatar tone-${tone}`} aria-hidden="true">
                        {getInitials(c.name)}
                      </div>
                      <div className="friend-card-info">
                        <div className="friend-name">{c.name}</div>
                        <div className="friend-meta">
                          <span>{cCity.name}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {cStats.total > 0
                              ? `${cStats.sent} sent · ${cStats.received} rec.`
                              : 'Connected'}
                          </span>
                        </div>
                        {cStats.lastAtMs > 0 && (
                          <div className="friend-stats-subline">
                            Last letter {formatRelativeDays(cStats.lastAtMs)}
                          </div>
                        )}
                      </div>
                      <div className="friend-card-head-actions">
                        <button
                          type="button"
                          className={`contact-pin-btn${isPinned ? ' active' : ''}`}
                          aria-pressed={isPinned}
                          title={isPinned ? 'Unpin correspondent' : 'Pin correspondent to top'}
                          onClick={() => updateContactMeta(cKey, { pinned: !isPinned })}
                        >
                          {isPinned ? 'Pinned' : 'Pin'}
                        </button>
                        <button
                          type="button"
                          className="icon-btn contact-remove-btn"
                          aria-label={`Remove ${c.name}`}
                          onClick={() => onDeleteContact(c)}
                        >
                          <CloseIcon className="btn-svg-ico btn-ico-xs" />
                        </button>
                      </div>
                    </div>

                    <div className="friend-note-row">
                      {isEditingNote ? (
                        <form
                          className="friend-note-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            updateContactMeta(cKey, { note: noteDraft.trim() });
                            setEditingNoteKey(null);
                          }}
                        >
                          <input
                            type="text"
                            className="friend-note-input"
                            maxLength={120}
                            placeholder="Private note about this pen pal..."
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                          />
                          <button type="submit" className="icon-btn compact-chip-btn">
                            Save
                          </button>
                        </form>
                      ) : (
                        <div className="friend-note-display">
                          <span>{meta?.note ? meta.note : 'No private note yet'}</span>
                          <button
                            type="button"
                            className="friend-note-edit-trigger"
                            onClick={() => {
                              setEditingNoteKey(cKey);
                              setNoteDraft(meta?.note || '');
                            }}
                          >
                            {meta?.note ? 'Edit note' : '+ Note'}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="friend-card-footer">
                      {c.poBox ? (
                        <button
                          type="button"
                          className="friend-addr-chip"
                          aria-label={`Copy ${c.name}'s postal address`}
                          onClick={() => void handleCopyFriendAddress(c.poBox)}
                        >
                          <span className="friend-addr-text">
                            {isCopied
                              ? 'Copied!'
                              : `${c.poBox.includes('@') ? 'Handle' : 'PO Box'}: ${c.poBox}`}
                          </span>
                          {isCopied ? (
                            <CheckIcon className="pobox-copy-ico" />
                          ) : (
                            <CopyIcon className="pobox-copy-ico" />
                          )}
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="friend-footer-actions">
                        {onViewContactLetters && cStats.received > 0 && (
                          <button
                            type="button"
                            className="icon-btn compact-chip-btn"
                            onClick={() => onViewContactLetters(c)}
                          >
                            Letters
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn btn-crimson friend-write-btn"
                          onClick={() => onComposeToContact(c)}
                        >
                          Write Letter
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ModalSheet
        open={addModalOpen}
        onClose={() => {
          if (!requestBusy) setAddModalOpen(false);
        }}
        title="Send contact request"
        subtitle={`Enter a PO Box or @${POSTAL_EMAIL_DOMAIN} handle. They will receive a notice and must accept before you are added to each other's Contacts.`}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="icon-btn"
              disabled={requestBusy}
              onClick={() => setAddModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="addFriendModalForm"
              className="icon-btn btn-crimson"
              disabled={requestBusy}
            >
              {requestBusy ? 'Sending...' : 'Send request'}
            </button>
          </>
        }
      >
        <form
          id="addFriendModalForm"
          className="modal-sheet-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const addr = requestAddress.trim();
            if (!addr) {
              setNewContactError(`Enter a valid PO Box code or @${POSTAL_EMAIL_DOMAIN} handle.`);
              return;
            }
            if (!onSendContactRequestByAddress) return;
            setNewContactError(null);
            setRequestBusy(true);
            try {
              const err = await onSendContactRequestByAddress(addr);
              if (err) {
                setNewContactError(err);
                return;
              }
              setRequestAddress('');
              setAddModalOpen(false);
            } finally {
              setRequestBusy(false);
            }
          }}
        >
          <div>
            <label htmlFor="addContactPoBox" className="field-caption">
              PO Box or @{POSTAL_EMAIL_DOMAIN}
            </label>
            <input
              id="addContactPoBox"
              className="panel-input"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={requestBusy}
              placeholder={`BD-1000-8842A or name@${POSTAL_EMAIL_DOMAIN}`}
              value={requestAddress}
              aria-invalid={Boolean(newContactError)}
              aria-describedby={newContactError ? 'addContactError' : undefined}
              onChange={(e) => {
                setRequestAddress(e.target.value);
                if (newContactError) setNewContactError(null);
              }}
            />
          </div>
          {newContactError && (
            <div id="addContactError" className="addr-resolve-pill tone-err" role="alert">
              {newContactError}
            </div>
          )}
        </form>
      </ModalSheet>
    </div>
  );
});
