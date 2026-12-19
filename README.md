# Filmsammlung — Android App Repository

[![Android CI](https://github.com/GhosteRipper/Filmsammlung/actions/workflows/build-release-aab.yml/badge.svg)](https://github.com/GhosteRipper/Filmsammlung/actions/workflows/build-release-aab.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Filmsammlung** (`com.filmsammlung.chvklm`) is a feature-rich, offline-first Android movie collection manager built with **Kotlin** and **Jetpack Compose**. It helps you organize your physical (Blu-ray, DVD) and digital movie library, track age ratings (FSK), fetch rich metadata and trigger warnings via The Movie Database (TMDB) and DoesTheDogDie (DTDD), and sync your collection securely across devices using end-to-end encrypted Cloudflare D1 cloud sync and group sharing.

---

## Key Features

- **Jetpack Compose UI:** Modern Material Design 3 interface supporting dynamic color and edge-to-edge layouts.
- **TMDB & DTDD Integration:** Automatic fetching of movie summaries, posters, release dates, and content/trigger warnings (`de-CH` / `en`).
- **Cloud & Group Sync:** Secure end-to-end encrypted cloud storage backed by Cloudflare Workers and D1, supporting group sharing with custom roles (`owner`, `co_head`, `editor`, `viewer`).
- **App Links & Deep Linking:** Seamless group invite handling via `https://filmsammlung.github.io/invite/...` and custom `filmsammlung://join` intents.
- **Barcode & QR Scanner:** Native Android camera barcode scanning for EAN/UPC lookup and quick cataloging.
- **Excel & JSON Exports:** Robust import and export options supporting `.xlsx`, `.csv`, and encrypted `.json` backups.
- **Widgets:** Home screen widgets for quick collection stats and random movie picks.
- **Privacy First:** No telemetry, optional zero-knowledge encrypted cloud sync, and fully self-service account deletion.

---

## Tech Stack

- **Language:** Kotlin
- **UI Toolkit:** Jetpack Compose (Material 3)
- **Architecture:** MVVM with Coroutines & StateFlow
- **Networking:** Ktor / Retrofit
- **Backend:** Cloudflare Workers + D1 Database (`filmsammlung-db`)

---

## Getting Started & Building

### 1. Local Debug Build (Anyone)
Anyone can clone and build a debug APK locally without signing secrets:
```bash
git clone https://github.com/GhosteRipper/Filmsammlung.git
cd Filmsammlung
./gradlew assembleDebug
```
The resulting debug APK will be at `app/build/outputs/apk/debug/app-debug.apk`.

### 2. Release AAB Workflow (Repository Owner / Maintainers Only)
Triggering the `build-release-aab` GitHub Actions workflow requires the repository signing secrets (`UPLOAD_KEYSTORE_BASE64`, `UPLOAD_STORE_PASSWORD`, `UPLOAD_KEY_ALIAS`, `UPLOAD_KEY_PASSWORD`) configured in **Settings -> Secrets and variables -> Actions**. Only repository owners and maintainers with access to those secrets can generate signed production AABs for Google Play.

---

## License & Credits

Distributed under the MIT License. See `LICENSE` for details. Movie metadata and images provided by [TMDB](https://www.themoviedb.org/).
