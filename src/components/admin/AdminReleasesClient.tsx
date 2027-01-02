'use client';

import { useMemo, useState } from 'react';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import {
  evaluateClientUpdateOutcome,
  type AdminReleaseSnapshot,
} from '@/lib/admin/release-types';
import { useAdminReleasesQuery } from '@/lib/admin/use-admin-queries';
import { AdminInfoTip } from './AdminTooltip';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(2)} ${units[idx]}`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminReleasesClient({
  initialSnapshot,
}: {
  initialSnapshot: AdminReleaseSnapshot;
}) {
  const {
    data: snapshot = initialSnapshot,
    isFetching,
    error,
    refetch,
  } = useAdminReleasesQuery({ initialData: initialSnapshot });

  const [testVersionCode, setTestVersionCode] = useState<string>(
    String(Math.max(1, initialSnapshot.effectiveManifest.latestVersionCode - 1))
  );
  const [notesDraft, setNotesDraft] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const parsedTestCode = Math.max(0, Math.floor(Number(testVersionCode) || 0));
  const simOutcome = useMemo(
    () => evaluateClientUpdateOutcome(parsedTestCode, snapshot.effectiveManifest),
    [parsedTestCode, snapshot.effectiveManifest]
  );

  const bumpCommand = useMemo(() => {
    const cleanNotes = notesDraft.trim().replace(/"/g, '\\"');
    return cleanNotes
      ? `npm run release:android -- --bump "${cleanNotes}"`
      : 'npm run release:android -- --bump "Performance and reliability improvements."';
  }, [notesDraft]);

  const manifestMatchesGradle =
    !snapshot.gradleVersion ||
    (snapshot.gradleVersion.versionCode === snapshot.fileManifest.latestVersionCode &&
      snapshot.gradleVersion.versionName === snapshot.fileManifest.latestVersionName);

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {}
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Android Release &amp; APK Inspector</h1>
        </div>
        <div className="admin-head-actions">
          <span
            className={`admin-live-pill status-${snapshot.warnings.length > 0 ? 'degraded' : 'healthy'}`}
          >
            <span className="admin-live-dot" />
            {snapshot.warnings.length > 0
              ? `${snapshot.warnings.length} Warning${snapshot.warnings.length === 1 ? '' : 's'}`
              : 'Synced'}
          </span>
          <span className="admin-updated-at" aria-live="polite">
            {isFetching ? 'Checking…' : `Checked ${formatDateTime(snapshot.checkedAt)}`}
          </span>
          <button
            type="button"
            className={`admin-btn${isFetching ? ' is-fetching' : ''}`}
            disabled={isFetching}
            aria-busy={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshIcon className="admin-btn-ico" />
            <span>{isFetching ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {error instanceof Error && (
        <div className="admin-alert" role="alert">
          {error.message}
        </div>
      )}

      {snapshot.warnings.length > 0 && (
        <div className="admin-warn-box" role="status">
          <p className="admin-warn-title">Release Consistency Checks</p>
          <ul className="admin-warn-list">
            {snapshot.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="admin-kpi-grid" aria-label="Android release summary">
        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Live Version</p>
            <AdminInfoTip
              title="Effective /api/app/version"
              text="The exact version code and name currently returned to Android clients (including any active env overrides)."
            />
          </div>
          <p className="admin-kpi-value">{snapshot.effectiveManifest.latestVersionName}</p>
          <p className="admin-kpi-sub">
            Code {snapshot.effectiveManifest.latestVersionCode}
            {snapshot.envOverridesActive.length > 0 && (
              <span className="admin-health-warn">Env override</span>
            )}
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Min Supported Code</p>
            <AdminInfoTip
              title="Force Update Gate"
              text="Installed apps strictly below this versionCode are shown a mandatory update sheet that cannot be dismissed."
            />
          </div>
          <p className="admin-kpi-value">{snapshot.effectiveManifest.minSupportedVersionCode}</p>
          <p className="admin-kpi-sub">
            {snapshot.effectiveManifest.minSupportedVersionCode >=
            snapshot.effectiveManifest.latestVersionCode
              ? 'All older builds forced'
              : `Forced below code ${snapshot.effectiveManifest.minSupportedVersionCode}`}
          </p>
        </article>

        <article className={`admin-card${snapshot.apk.exists ? '' : ' is-attention'}`}>
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">APK Artifact Size</p>
            <AdminInfoTip
              title="Static Download Bundle"
              text="Measured directly from public/downloads/dakbaksho.apk on disk."
            />
          </div>
          <p className="admin-kpi-value">
            {snapshot.apk.exists ? formatBytes(snapshot.apk.sizeBytes) : 'Missing'}
          </p>
          <p className="admin-kpi-sub">
            {snapshot.apk.exists ? formatDateTime(snapshot.apk.modifiedAt) : 'Not built yet'}
          </p>
        </article>

        <article className={`admin-card${manifestMatchesGradle ? '' : ' is-attention'}`}>
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Gradle vs Manifest</p>
            <AdminInfoTip
              title="Build Alignment"
              text="Compares android/app/build.gradle.kts against public/downloads/android-release.json (when source files are readable)."
            />
          </div>
          <p className="admin-kpi-value">
            {snapshot.gradleVersion
              ? snapshot.gradleVersion.versionName
              : snapshot.fileManifest.latestVersionName}
          </p>
          <p className="admin-kpi-sub">
            {snapshot.gradleVersion ? (
              manifestMatchesGradle ? (
                <span className="admin-health-ok">Aligned (code {snapshot.gradleVersion.versionCode})</span>
              ) : (
                <span className="admin-health-bad">
                  Mismatch (code {snapshot.gradleVersion.versionCode} vs {snapshot.fileManifest.latestVersionCode})
                </span>
              )
            ) : (
              'Source unreadable on edge runtime'
            )}
          </p>
        </article>
      </section>

      <section className="admin-section-grid">
        <article className="admin-card">
          <div className="admin-panel-head">
            <div className="admin-panel-head-copy">
              <h2 className="admin-panel-title">Effective Release Manifest</h2>
              <p className="admin-mod-hint">
                Static files under <code>public/downloads/</code> are read-only on Cloudflare Workers; use env overrides or redeploy to change them.
              </p>
            </div>
            <a
              href={snapshot.effectiveManifest.downloadUrl}
              className="admin-inline-link"
              download="dakbaksho.apk"
            >
              Download APK →
            </a>
          </div>

          <div className="admin-kv-list">
            <div className="admin-kv-row">
              <span className="admin-kv-key">Manifest File</span>
              <span className="admin-kv-val">{snapshot.manifestPath}</span>
            </div>
            <div className="admin-kv-row">
              <span className="admin-kv-key">Manifest Updated</span>
              <span className="admin-kv-val">{formatDateTime(snapshot.manifestModifiedAt)}</span>
            </div>
            <div className="admin-kv-row">
              <span className="admin-kv-key">Download URL</span>
              <span className="admin-kv-val">{snapshot.effectiveManifest.downloadUrl}</span>
            </div>
            <div className="admin-kv-row">
              <span className="admin-kv-key">APK SHA-256</span>
              <span className="admin-kv-val admin-mod-manage-group">
                <span>
                  {snapshot.apk.sha256
                    ? `${snapshot.apk.sha256.slice(0, 12)}…${snapshot.apk.sha256.slice(-8)}`
                    : 'Unavailable'}
                </span>
                {snapshot.apk.sha256 && (
                  <button
                    type="button"
                    className="admin-btn admin-btn-ghost admin-btn-sm"
                    aria-label={copiedKey === 'sha' ? 'APK SHA-256 copied' : 'Copy APK SHA-256'}
                    onClick={() => void copyText('sha', snapshot.apk.sha256!)}
                  >
                    {copiedKey === 'sha' ? 'Copied' : 'Copy'}
                  </button>
                )}
              </span>
            </div>
            <div className="admin-kv-row">
              <span className="admin-kv-key">Env Overrides Active</span>
              <span className="admin-kv-val">
                {snapshot.envOverridesActive.length > 0
                  ? snapshot.envOverridesActive.join(', ')
                  : 'None'}
              </span>
            </div>
          </div>

          <div className="admin-subblock">
            <p className="admin-subblock-title">Published Release Notes</p>
            <p className="admin-release-notes">{snapshot.effectiveManifest.releaseNotes}</p>
          </div>
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <div className="admin-panel-head-copy">
              <h2 className="admin-panel-title">Update Prompt Simulator</h2>
              <p className="admin-mod-hint">
                Preview what <code>AppUpdater</code> shows for any installed Android <code>versionCode</code>.
              </p>
            </div>
          </div>

          <label className="admin-mod-field">
            <span className="admin-mod-label">Installed Client versionCode</span>
            <input
              type="number"
              min={1}
              step={1}
              className="admin-mod-input admin-mono"
              value={testVersionCode}
              onChange={(e) => setTestVersionCode(e.target.value)}
            />
          </label>

          <div
            className={`admin-mod-test-result ${
              simOutcome === 'UP_TO_DATE'
                ? 'is-allow'
                : simOutcome === 'MANDATORY_UPDATE'
                  ? 'is-block'
                  : 'is-quarantine'
            }`}
            aria-live="polite"
          >
            <strong>
              {simOutcome === 'UP_TO_DATE'
                ? `UP TO DATE — Client code ${parsedTestCode} matches or exceeds latest (${snapshot.effectiveManifest.latestVersionCode})`
                : simOutcome === 'MANDATORY_UPDATE'
                  ? `MANDATORY UPDATE — Client code ${parsedTestCode} is below minSupportedVersionCode (${snapshot.effectiveManifest.minSupportedVersionCode}); sheet cannot be dismissed`
                  : `OPTIONAL UPDATE — Client code ${parsedTestCode} is prompted to upgrade to v${snapshot.effectiveManifest.latestVersionName} (code ${snapshot.effectiveManifest.latestVersionCode})`}
            </strong>
          </div>

          <div className="admin-subblock">
            <p className="admin-subblock-title">Next Release Command Builder</p>
            <div className="admin-mod-form">
              <label className="admin-mod-field">
                <span className="admin-mod-label">Draft Release Notes</span>
                <input
                  type="text"
                  className="admin-mod-input"
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Navigation 3 back stack, OkHttp cache, smoother bottom sheets"
                />
              </label>
              <div className="admin-cmd-box">
                <code className="admin-mono">{bumpCommand}</code>
                <button
                  type="button"
                  className="admin-btn admin-btn-sm"
                  aria-label={copiedKey === 'cmd' ? 'Release command copied' : 'Copy release command'}
                  onClick={() => void copyText('cmd', bumpCommand)}
                >
                  {copiedKey === 'cmd' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="admin-mod-hint">
                Running <code>:app:assembleRelease</code> automatically copies the signed APK into <code>public/downloads/dakbaksho.apk</code>.
              </p>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
