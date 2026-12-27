# AGENTS.md — Dakbaksho (The 1886 Postal Desk)

Dakbaksho is a hybrid web + Android app:
- **Web / API (`src/`)**: Next.js 15, React 19, Drizzle ORM, Better Auth, Zod, deployed on Cloudflare Workers via OpenNext.
- **Android (`android/`, `org.dakbaksho.app`)**: Native Kotlin + Jetpack Compose shell hosting a warm WebView (`compileSdk = 36`, `minSdk = 24`, `targetSdk = 36`), migrating screens natively over Phases 0–4 using **MVVM + Clean Architecture** with lightweight manual DI (no Hilt).

---

## Android Package Architecture

Root package: `android/app/src/main/java/org/dakbaksho/app/`

```text
org/dakbaksho/app/
├── MainActivity.kt                  # Thin Android host: WebView lifecycle, ActivityResultLaunchers,
│                                    #   FCM receiver, AppUpdater, system bars, effect collection
├── DakbakshoBridge.kt               # @JavascriptInterface bridge & notification channel setup
├── DakbakshoMessagingService.kt     # Firebase Cloud Messaging service
├── AppUpdater.kt                    # In-app APK update checker/installer
│
├── di/
│   └── AppContainer.kt              # Manual DI graph (applicationContext-scoped; no Hilt)
│
├── core/
│   ├── theme/
│   │   └── DakbakshoTheme.kt        # Archival light / Gaslamp dark palette & typography
│   ├── ui/
│   │   ├── ArchivalBottomSheet.kt   # Shared bottom sheet container
│   │   ├── ArchivalChrome.kt        # Top bar, bottom nav bar, progress bar, popovers
│   │   ├── ArchivalIcons.kt         # Vector/archival icon definitions
│   │   ├── ArchivalSheets.kt        # Confirm, Picker, Postcard, ImageShare sheets
│   │   └── DakbakshoPreviews.kt     # Compose @Preview helpers
│   ├── network/
│   │   └── DakbakshoApiClient.kt    # HttpURLConnection client + ApiResponse (ETag, 304, headers)
│   ├── local/
│   │   └── ShellCachePrefs.kt       # SharedPreferences ("dakbaksho_shell_cache") persistence
│   └── model/
│       └── PostalModels.kt          # Wire DTOs, DakbakshoJson, and DeskTab enum
│
├── domain/                          # Pure Kotlin ONLY — zero Android SDK imports
│   ├── model/                       # (Planned as feature phases land) pure domain models
│   ├── repository/
│   │   ├── ShellStateRepository.kt  # Shell chrome & notices StateFlow contract
│   │   └── SyncRepository.kt        # /api/sync contract returning sealed SyncResult
│   └── usecase/                     # (Planned as feature phases land) feature use cases
│
├── data/
│   ├── remote/
│   │   └── SyncApi.kt               # /api/sync client (If-None-Match ETag + beforeSentAt/limit)
│   ├── mapper/                      # (Planned as feature phases land) wire DTO <-> domain mappers
│   └── repository/
│       ├── ShellStateRepositoryImpl.kt  # MutableStateFlow + ShellCachePrefs backing store
│       └── SyncRepositoryImpl.kt        # Adapts SyncApi responses to sealed SyncResult
│
└── feature/
    ├── shell/
    │   ├── ShellUiState.kt          # ShellUiState, ActiveNativeSheet, ShellEffect
    │   ├── ShellViewModel.kt        # State holder, intent handlers, factory(AppContainer)
    │   └── DakbakshoShellScreen.kt  # Stateless previewable DakbakshoShellContent composable
    ├── transit/                     # (Planned — Phase 1)
    ├── contacts/                    # (Planned — Phase 1)
    ├── letterbox/                   # (Planned — Phase 2)
    ├── profile/                     # (Planned — Phase 3)
    ├── settings/                    # (Planned — Phase 3)
    └── collection/                  # (Planned — Phase 3; Keepsakes/stamps/collection)
```

### Layer Boundaries
- **`domain/`**: Pure Kotlin interfaces, models, and use cases. **Never import `android.*` or `androidx.*`.**
- **`data/`**: Implements `domain/repository` interfaces, owns remote APIs (`data/remote/`), DTO-to-domain mappers (`data/mapper/`), and coordinates local storage (`core/local/`).
- **`core/`**: Shared cross-feature primitives (theme, archival UI components, network/local infrastructure, wire DTOs).
- **`di/`**: `AppContainer` constructs and wires singletons from `applicationContext`. Keep DI manual and explicit; do not introduce Hilt/KSP unless approved.
- **`feature/<name>/`**: Each feature owns its `*UiState`, `*Effect`, `*ViewModel`, and stateless `*Screen`/`*Content` composable.
- **`MainActivity.kt`**: Only Android platform/SDK concerns (WebView, cookies, permissions, splash screen, system bars, file chooser, `AppUpdater`, FCM receiver). All UI state and navigation decisions live in `ShellViewModel`.

### Shell & WebView Performance Invariants
Do not regress these when touching `MainActivity.kt` or `feature/shell/`:
- Keep the `WebView` pre-created before `setContent` with `MATCH_PARENT` layout params so it **never resizes**.
- Render native top/bottom bars as GPU overlay chrome (`AnimatedVisibility` over the fixed `webContent` slot), never inside a layout container that shrinks the `WebView`.
- Hydrate cached chrome from `ShellCachePrefs` on frame 0.
- Dismiss the splash screen on `onPageCommitVisible`, first bridge chrome sync, or failsafe/watchdog timeout.
- Sync status/navigation bar contrast dynamically with Gaslamp theme and chrome visibility.
- Do not reintroduce deprecated WebView APIs such as `databaseEnabled`.

---

## Unidirectional MVVM Data Flow

```mermaid
flowchart LR
    UI["Compose Screen\n(stateless *Content)"]
    Host["MainActivity / Host\n(Android SDK & WebView)"]
    VM["*ViewModel\n(StateFlow<*UiState> +\nChannel<*Effect>)"]
    Domain["Domain\n(UseCase / Repository interfaces)"]
    Data["Data\n(*RepositoryImpl, *Api, mapper)"]
    Net["DakbakshoApiClient /\nShellCachePrefs"]

    UI -- "event callbacks" --> VM
    VM -- "StateFlow<*UiState>\ncollectAsStateWithLifecycle()" --> UI
    VM -- "Channel(BUFFERED)\nreceiveAsFlow()" --> Host
    Host -- "bridge / lifecycle / back intents" --> VM
    VM -- "suspend calls & Flow" --> Domain
    Domain -. "implemented by" .-> Data
    Data --> Net
```

- **State flows down**: `ViewModel` exposes immutable `StateFlow<*UiState>`, updated via `.update { ... }`. Compose reads it with `collectAsStateWithLifecycle()`.
- **Events flow up**: Stateless composables invoke plain callbacks; `ViewModel` owns state transitions and delegates platform work outward.
- **One-shot effects**: Imperative/navigation actions are sent through a `Channel<*Effect>(Channel.BUFFERED)` exposed via `receiveAsFlow()` and collected once in a lifecycle-aware coroutine (`repeatOnLifecycle(Lifecycle.State.STARTED)`).

---

## Mandatory Kotlin & Compose Rules

Follow the repo's installed Kotlin and Compose skills strictly on every Android change:

1. **API design (`kotlin-api-design`)**
   - Give every function, helper, and type one clear owner; avoid ownerless convenience wrappers.
   - Map every caller-visible outcome of a sealed result explicitly—never hide subtypes behind a catch-all `else`.
   - Keep shared/domain code semantic; isolate Android SDK, platform APIs, and `SharedPreferences`/WebView details behind interfaces at the leaves.

2. **Concurrency & Flow (`kotlin-concurrency-and-flow`)**
   - Give all async work an explicit coroutine owner and lifecycle cancellation boundary.
   - Prefer `suspend` APIs when the caller already owns cancellation, result, and failure; do not wrap them in stored scopes, `launch`, or callbacks for convenience.
   - Never use unstructured launches, raw `Thread`/`Executor` additions, `runBlocking`, or `init { launch { ... } }`.
   - Model durable UI data with `StateFlow`.
   - Model one-consumer imperative/navigation effects with `Channel(Channel.BUFFERED)` exposed via `receiveAsFlow()`—do **not** use replay-0 `SharedFlow` where event loss can occur.

3. **Control flow (`kotlin-control-flow`)**
   - Use subject `when (value)` when every branch classifies the same value; keep subjectless `when` or `if`/`else` for unrelated booleans.
   - Use guard conditions (`is Subtype if predicate -> ...`) on subject `when` branches when refining a case with a branch-local predicate, ordered before the unguarded branch.
   - Match closed `sealed` types, `enum`s, and `Boolean`s exhaustively **without `else`** so the compiler enforces coverage and preserves smart casts (e.g., `is SyncResult.Error -> ...` reading payload properties directly). Retain `else` only for genuinely open server/platform inputs or deliberate fallbacks.
   - Use early returns to strip invalid or nullable inputs before the main path.

4. **Compose state & effects (`compose-state-and-effects`)**
   - Keep every piece of state at the lowest responsible owner (local UI state, hoisted state, plain UI state holder, or `ViewModel`).
   - Separate screen wiring from rendering: keep a **stateless, previewable `*Content` composable** taking immutable state + event callbacks, independent of `ViewModel` or runtime objects.
   - Collect Flows in Compose with `collectAsStateWithLifecycle()`.
   - Pick effect APIs (`LaunchedEffect`, `DisposableEffect`, `SideEffect`) matching the work's lifetime and key them on the semantic input that should restart or dispose the effect.

---

## Hybrid WebView Migration Roadmap

- **Phase 0 (current foundation)**: Refactor shell into `di/`, `core/local/`, `domain/`, `data/`, and `feature/shell/` with `AppContainer`, `ShellStateRepository`, ETag + cursor-paginated `SyncApi`/`SyncRepository`, `ShellViewModel`, `DakbakshoShellContent`, and a thin `MainActivity`. Zero visual changes.
- **Phase 1**: Native **Transit** and **Contacts** screens backed by `SyncRepository` and feature repositories/use cases.
- **Phase 2**: Native paginated **Letterbox** and **Keepsakes** using `/api/sync` `beforeSentAt`/`limit` cursor pagination and `If-None-Match` ETag (`304`) revalidation.
- **Phase 3**: Native **Profile**, **Settings**, and **Collection**.
- **Phase 4**: Native **Rituals** and **Reader** integrated with the E2EE bridge. **Writing Desk** and **Route Atlas** stay in the warm WebView until last.

---

## Repo Guardrails

- **No comments in TypeScript sources**: `scripts/lint-comments.mjs` fails on disallowed comments across `src/**/*.{ts,tsx}` (excluding `.d.ts`) and root config files (`drizzle.config.ts`, `next.config.ts`, `open-next.config.ts`). Remove redundant comments, encode rules in types/APIs, or prefix genuine external constraints with `// EXTERNAL:`. Run `npm run lint:comments` (also included in `npm run lint`).
- **Gradle builds via `gradle-run` wrapper only**: Always execute Android builds/checks through the `gradle-run` skill wrapper (`gradle_run.py create` → `run` → `finish`). Each invocation must be a standalone command (no chaining with `&&`/`;`, pipes, variable prefixes, or direct `./gradlew` fallback). Never inspect or dump full build logs.
- **Web verification**: `npm run lint`, `npm run typecheck`, `npm test`.
- **Git, deploys & secrets**: Never commit, push, stash, reset, merge, force-push, or deploy without Rahat's explicit OK. Never print, move, edit, or commit secrets or keystores (`android/keystore.properties`, `.env*`, `.dev.vars`, `google-services.json`, tokens). Do not copy release APKs into `public/downloads/` unless asked.
