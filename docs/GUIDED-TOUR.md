# Interactive engineering tour

The original cinematic remains unchanged. Enter Workspace (or Skip Intro) opens the localized welcome invitation on the first successful visit. A direct workspace link can also show the invitation after the session endpoint responds. Local storage key `fe-guided-tour-v1` contains only `completed` or `skipped`. Storage denial does not prevent exploration, completion, or replay.

The header help button and Settings → Replay Guided Tour start the same twenty-step walkthrough. `src/ui/tour/steps.ts` defines its bilingual chapters and stable semantic targets. `guided-tour.tsx` handles the spotlight, viewport measurements, target discovery, disclosure opening, progress, keyboard controls and exit. No additional package, environment variable, or migration is required.

## Real components and temporary practice

The workspace keeps the user's current screen mounted, hidden and inert. It renders the existing application components inside a temporary practice surface for the tour. This preserves local form state, research drafts and laboratory settings. Practice navigation does not alter browser history. Finishing or skipping discards the practice components and restores the original scroll position and focus.

Only equipment preview buttons and safe laboratory range controls accept input during the tour. A capture guard blocks other pointer, click, keyboard and submit actions. The optional exercise button focuses the real control. The modal owns that control group for assistive technology. Save, send, project creation, attachment upload, language changes and remote retrieval remain unavailable during practice. Research can read capability and conversation metadata, but the tour never initiates inference. Existing startup widget behavior is unchanged and is not repeated by tour navigation.

The scientific calculations, scenes, adapters, authorization, persistence, public branding and iOS numeric layout rules are preserved. SVG and heading IDs use React identifiers where the retained screen and practice screen could otherwise collide.

## Layout and accessibility

The floating card accounts for visual viewport changes, safe-area insets, dynamic target sizes and narrow phones. Large target highlights show the visible portion above the card. Temporary trailing space lets the last targets scroll into view. Resize, scroll and mutation observers follow dynamically loaded screens. Missing targets leave Next, Previous, Skip and Exit available. Delayed targets can recover without restarting.

Welcome and tour dialogs manage focus, announce their content and progress, and accept Escape. All tour actions have at least 44px targets. Reduced motion removes orbital accents and spatial transitions. The existing silver and graphite signature controls supply the button styling.

## Verification scope

`e2e/guided-tour.spec.ts` covers Arabic and English at 320, 360, 390, 393, 430 and 768px, plus desktop. It exercises the full original 18-second cinematic before welcome, independent exploration, completion, skip, replay, local preference persistence, storage denial, resize, reduced motion, delayed/missing targets, restoration of modified solar inputs, and zero additional non-GET API requests. One authenticated browser fixture exposes save and research controls while isolating the test from registered services. Existing product tests seed the already-chosen exploration preference.

The normal-motion cinematic test records the full introduction and navigation through all twenty steps. Screenshots and WebM recordings are generated under `test-results/`. Chromium runs locally. The existing Linux release workflow also enables the WebKit mobile project, with a disposable PostgreSQL service, fixture AI and gateway disabled. These checks do not establish physical iOS/Android WebView or screen reader certification. No billable AI call is part of tour verification.

WebKit can emit one native `ResizeObserver loop completed with undelivered notifications.` event while React Flow initializes its grid. The suite records this exact notice separately only at the grid step, requires all twenty steps and layout checks to complete, and fails repeated notices or any other error. This follows the browser's [documented deferred resize-delivery behavior](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver#observation_errors). Console errors remain fatal. CI pins Ubuntu 24.04 and retains browser evidence for seven days.
