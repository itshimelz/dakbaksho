'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import '@/app/styles/profile-craft.css';
import { getCityById } from '@/lib/constants/cities';
import { getInitials } from '@/lib/postal/transit';
import {
  buildContactStatsMap,
  formatRelativeDays,
  lookupContactStats,
} from '@/lib/postal/profile-utils';
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
} from '@/components/icons/PostalIcons';
import { AddContactModal } from '@/components/contacts/AddContactModal';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  TextInput,
  type SegmentedOption,
} from '@/components/ui/primitives';
import type {
  DeskContact,
  DeskContactRequest,
  DeskOutgoingContactRequest,
  DeskUser,
} from '@/types/desk';
import type { LetterRecord } from '@/types/postal';

type ContactTab = 'contacts' | 'requests' | 'sent';
type ContactSortMode = 'recent' | 'letters' | 'alpha';

interface ContactLocalMeta {
  pinned?: boolean;
  note?: string;
}

type FriendAvatarTone = 'crimson' | 'pine' | 'indigo' | 'ochre';

const FRIEND_AVATAR_TONES: readonly FriendAvatarTone[] = ['crimson', 'pine', 'indigo', 'ochre'];

const SORT_OPTIONS: ReadonlyArray<{ value: ContactSortMode; label: string }> = [
  { value: 'recent', label: 'Recent' },
  { value: 'letters', label: 'Most mail' },
  { value: 'alpha', label: 'A–Z' },
];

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
  const [activeTab, setActiveTab] = useState<ContactTab>('contacts');
  const [contactSearch, setContactSearch] = useState('');
  const [contactSort, setContactSort] = useState<ContactSortMode>('recent');
  const [contactMeta, setContactMeta] = useState<Record<string, ContactLocalMeta>>({});
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [copiedFriendAddr, setCopiedFriendAddr] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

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

  const tabOptions = useMemo<ReadonlyArray<SegmentedOption<ContactTab>>>(
    () => [
      { value: 'contacts', label: 'Contacts', count: contacts.length },
      { value: 'requests', label: 'Requests', count: contactRequests.length },
      { value: 'sent', label: 'Sent', count: outgoingContactRequests.length },
    ],
    [contacts.length, contactRequests.length, outgoingContactRequests.length]
  );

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
        <Card padding="md" className="profile-panel-card">
          <EmptyState
            title="Sign in to view your Contacts"
            description="Keep a private list of mutual correspondents, manage incoming requests, and pin your favorite pen pals."
            action={
              <Button variant="primary" size="sm" onClick={onOpenProfile}>
                Sign in or register
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div id="contactsSection" className="profile-shell contacts-page-shell">
      <header className="contacts-subpage-bar">
        <Button
          variant="secondary"
          size="sm"
          className="subpage-back-btn"
          aria-label="Back to Profile"
          leftIcon={<ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />}
          onClick={onOpenProfile}
        >
          <span className="subpage-back-label">Profile</span>
        </Button>

        <div className="contacts-subpage-heading">
          <h1 className="contacts-subpage-title">Contacts</h1>
          <span className="contacts-subpage-meta">
            {contactRequests.length > 0
              ? `${contacts.length} mutual · ${contactRequests.length} incoming`
              : `${contacts.length} mutual`}
          </span>
        </div>

        <Button
          variant="primary"
          size="sm"
          className="contacts-add-btn"
          onClick={() => setAddModalOpen(true)}
        >
          Add Contact
        </Button>
      </header>

      <section className="contacts-ledger" aria-label="Contacts directory">
        <div className="contacts-toolbar-bar">
          <div className="contacts-underline-tabs" role="tablist" aria-label="Contacts sections">
            {tabOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={activeTab === opt.value}
                className={`contacts-underline-tab${activeTab === opt.value ? ' is-active' : ''}`}
                onClick={() => setActiveTab(opt.value)}
              >
                <span>{opt.label}</span>
                <span className="contacts-tab-count">{opt.count}</span>
              </button>
            ))}
          </div>

          {activeTab === 'contacts' && contacts.length > 0 && (
            <div className="contacts-inline-controls">
              <div className="contacts-compact-search-wrap">
                <input
                  type="search"
                  className="contacts-compact-search"
                  aria-label="Search contacts"
                  placeholder="Search contacts..."
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                />
                {contactSearch.trim().length > 0 && (
                  <button
                    type="button"
                    className="contacts-compact-clear"
                    aria-label="Clear search"
                    onClick={() => setContactSearch('')}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="contacts-compact-sort" role="group" aria-label="Sort contacts">
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`contacts-sort-btn${contactSort === opt.value ? ' is-active' : ''}`}
                    aria-pressed={contactSort === opt.value}
                    onClick={() => setContactSort(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {activeTab === 'contacts' && (
          <div className="contacts-tab-panel" role="region" aria-label="Mutual contacts">

            {contacts.length === 0 ? (
              <EmptyState
                title="No contacts yet"
                description="Send a request with someone's PO Box or @dakbaksho.org handle. Once both sides accept, they appear here."
                action={
                  <Button variant="primary" size="sm" onClick={() => setAddModalOpen(true)}>
                    Add Contact
                  </Button>
                }
              />
            ) : filteredContacts.length === 0 ? (
              <EmptyState
                title="No matching contacts"
                description={`No contacts match "${contactSearch.trim()}".`}
                action={
                  <Button variant="secondary" size="sm" onClick={() => setContactSearch('')}>
                    Clear search
                  </Button>
                }
              />
            ) : (
              <div className="contact-list" role="list">
                {filteredContacts.map((c) => {
                  const cCity = getCityById(c.city);
                  const cKey = (c.poBoxCode || c.poBox).trim().toLowerCase();
                  const cStats = lookupContactStats(contactStatsMap, c);
                  const meta = contactMeta[cKey];
                  const isPinned = Boolean(meta?.pinned);
                  const isExpanded = expandedKey === cKey;
                  const isEditingNote = editingNoteKey === cKey;
                  const tone = getFriendAvatarTone(`${c.name}-${c.poBox}`);
                  const isCopied = copiedFriendAddr === c.poBox;

                  return (
                    <article
                      key={`${c.name}-${c.city}-${c.poBox}`}
                      role="listitem"
                      className={`contact-list-item${isPinned ? ' is-pinned' : ''}${isExpanded ? ' is-expanded' : ''}`}
                    >
                      <div className="contact-list-row">
                        <div className={`friend-avatar contact-row-avatar tone-${tone}`} aria-hidden="true">
                          {getInitials(c.name)}
                        </div>

                        <button
                          type="button"
                          className="contact-row-main"
                          aria-expanded={isExpanded}
                          onClick={() => {
                            setExpandedKey((cur) => (cur === cKey ? null : cKey));
                            if (editingNoteKey === cKey) setEditingNoteKey(null);
                          }}
                        >
                          <div className="contact-row-title-line">
                            <span className="contact-row-name">{c.name}</span>
                            {isPinned && (
                              <Badge tone="accent" size="sm">
                                Pinned
                              </Badge>
                            )}
                          </div>
                          <div className="contact-row-subline">
                            <span>{cCity.name}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {cStats.total > 0
                                ? `${cStats.sent} sent · ${cStats.received} rec.`
                                : 'Connected'}
                            </span>
                            {cStats.lastAtMs > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{formatRelativeDays(cStats.lastAtMs)}</span>
                              </>
                            )}
                          </div>
                          {meta?.note && !isExpanded && (
                            <div className="contact-row-note-preview">{meta.note}</div>
                          )}
                        </button>

                        <div className="contact-row-quick-actions">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => onComposeToContact(c)}
                          >
                            Write
                          </Button>
                          <IconButton
                            variant="ghost"
                            size="sm"
                            aria-label={isExpanded ? `Hide details for ${c.name}` : `More options for ${c.name}`}
                            aria-expanded={isExpanded}
                            onClick={() => {
                              setExpandedKey((cur) => (cur === cKey ? null : cKey));
                              if (editingNoteKey === cKey) setEditingNoteKey(null);
                            }}
                          >
                            <ChevronDownIcon
                              className={`btn-svg-ico btn-ico-xs smooth-chevron${isExpanded ? ' is-open' : ''}`}
                            />
                          </IconButton>
                        </div>
                      </div>

                      <div
                        className={`smooth-collapse${isExpanded ? ' is-open' : ''}`}
                        aria-hidden={!isExpanded}
                      >
                        <div className="smooth-collapse-inner">
                          <div className="contact-row-drawer">
                          <div className="contact-drawer-top">
                            {c.poBox && (
                              <button
                                type="button"
                                className="contact-addr-pill"
                                aria-label={`Copy ${c.name}'s postal address`}
                                onClick={() => void handleCopyFriendAddress(c.poBox)}
                              >
                                <span className="contact-addr-pill-text">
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
                            )}

                            <div className="contact-drawer-actions">
                              {onViewContactLetters && cStats.received > 0 && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => onViewContactLetters(c)}
                                >
                                  Letters
                                </Button>
                              )}
                              <Button
                                variant="secondary"
                                size="sm"
                                active={isPinned}
                                aria-pressed={isPinned}
                                onClick={() => updateContactMeta(cKey, { pinned: !isPinned })}
                              >
                                {isPinned ? 'Unpin' : 'Pin'}
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => onDeleteContact(c)}
                              >
                                Remove
                              </Button>
                            </div>
                          </div>

                          <div className="contact-drawer-note">
                            {isEditingNote ? (
                              <form
                                className="friend-note-form"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  updateContactMeta(cKey, { note: noteDraft.trim() });
                                  setEditingNoteKey(null);
                                }}
                              >
                                <TextInput
                                  type="text"
                                  maxLength={120}
                                  placeholder="Private note about this correspondent..."
                                  value={noteDraft}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                />
                                <Button type="submit" variant="secondary" size="sm">
                                  Save
                                </Button>
                              </form>
                            ) : (
                              <div className="contact-drawer-note-display">
                                <span className="contact-drawer-note-text">
                                  {meta?.note ? meta.note : 'No private note yet'}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setEditingNoteKey(cKey);
                                    setNoteDraft(meta?.note || '');
                                  }}
                                >
                                  {meta?.note ? 'Edit note' : '+ Note'}
                                </Button>
                              </div>
                            )}
                          </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="contacts-tab-panel" role="region" aria-label="Incoming contact requests">
            {contactRequests.length === 0 ? (
              <EmptyState
                title="No incoming requests"
                description="When someone sends you a contact request, it will appear here for you to accept or decline."
              />
            ) : (
              <div className="contact-list" role="list">
                {onRespondContactRequest &&
                  contactRequests.map((req) => (
                    <article key={req.requestId} role="listitem" className="contact-list-item">
                      <div className="contact-list-row contact-request-row">
                        <div
                          className={`friend-avatar contact-row-avatar tone-${getFriendAvatarTone(`${req.requesterName}-${req.requesterAddress}`)}`}
                          aria-hidden="true"
                        >
                          {getInitials(req.requesterName)}
                        </div>
                        <div className="contact-row-main is-static">
                          <div className="contact-row-title-line">
                            <span className="contact-row-name">{req.requesterName}</span>
                            <Badge tone="danger" size="sm">
                              Incoming
                            </Badge>
                          </div>
                          <div className="contact-row-subline">
                            <span>{getCityById(req.requesterCity).name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="contact-row-pobox">{req.requesterAddress}</span>
                          </div>
                        </div>
                        <div className="contact-request-actions">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => void onRespondContactRequest(req.requestId, 'accept')}
                          >
                            Accept
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void onRespondContactRequest(req.requestId, 'decline')}
                          >
                            Decline
                          </Button>
                        </div>
                      </div>
                    </article>
                  ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'sent' && (
          <div className="contacts-tab-panel" role="region" aria-label="Sent contact requests">
            {outgoingContactRequests.length === 0 ? (
              <EmptyState
                title="No sent requests"
                description="Requests you send to other correspondents stay pending here until they accept."
                action={
                  <Button variant="primary" size="sm" onClick={() => setAddModalOpen(true)}>
                    Add Contact
                  </Button>
                }
              />
            ) : (
              <div className="contact-list" role="list">
                {onCancelContactRequest &&
                  outgoingContactRequests.map((req) => (
                    <article key={req.requestId} role="listitem" className="contact-list-item">
                      <div className="contact-list-row contact-request-row">
                        <div
                          className={`friend-avatar contact-row-avatar tone-${getFriendAvatarTone(`${req.targetName}-${req.targetAddress}`)}`}
                          aria-hidden="true"
                        >
                          {getInitials(req.targetName)}
                        </div>
                        <div className="contact-row-main is-static">
                          <div className="contact-row-title-line">
                            <span className="contact-row-name">{req.targetName}</span>
                            <Badge tone="warning" size="sm">
                              Pending
                            </Badge>
                          </div>
                          <div className="contact-row-subline">
                            <span>{getCityById(req.targetCity).name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="contact-row-pobox">{req.targetAddress}</span>
                          </div>
                        </div>
                        <div className="contact-request-actions">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void onCancelContactRequest(req.requestId)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    </article>
                  ))}
              </div>
            )}
          </div>
        )}
      </section>

      <AddContactModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSendContactRequestByAddress={onSendContactRequestByAddress}
      />
    </div>
  );
});
