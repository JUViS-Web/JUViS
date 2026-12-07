# JUVIS Native iOS – Pager / Live Activity

This folder is the first native iOS implementation scaffold for the JUVIS Pager. It is separate from the existing GitHub Pages PWA and does not change the live web app.

## Included
- SwiftUI iOS app target
- WidgetKit Live Activity extension
- ActivityKit state model
- Interactive "JA" / "NEIN" buttons using App Intents
- App Intent calls the existing authenticated Supabase RPC `juvis_respond_pager_alarm`

## Build
Requires a Mac with Xcode 16 or newer and XcodeGen:
1. Install XcodeGen (`brew install xcodegen`).
2. In this directory run `xcodegen generate`.
3. Open `JUVISNative.xcodeproj` in Xcode.
4. Set a real Apple Developer Team and unique Bundle IDs.
5. Enable the App Groups capability for both targets and use the same group identifier in both entitlements and `JUVISAppGroup` in `Shared/PagerConfiguration.swift`.
6. Sign both targets and build to a physical iPhone.

## Important integration work still required
- Native sign-in / secure token hand-off from Supabase Auth into the App Group. The App Intent deliberately reads a short-lived access token from the shared container; no credentials are hard-coded.
- Start/update/end ActivityKit activities from the authenticated native app when Pager alarm data changes.
- APNs push-to-start / push updates for alarms arriving while the app is not running. The existing browser Web Push service cannot start an iOS Live Activity.
- Apple Developer signing, App Groups, Push Notifications and Live Activities configuration.
- Real-device testing and App Store distribution review.

The iOS extension can display interactive buttons only after an activity has been started. This scaffold is not yet a signed, installable iPhone app and is not an emergency-service paging replacement.
