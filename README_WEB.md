# Filmsammlung — Web App & GitHub Pages

[![GitHub Pages](https://github.com/Filmsammlung/filmsammlung.github.io/actions/workflows/pages.yml/badge.svg)](https://filmsammlung.github.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Welcome to the official web repository for **Filmsammlung** (`https://filmsammlung.github.io`). This repository powers the GitHub Pages site, providing web access (`/app/`), group invite routing (`/invite/`), privacy policy (`/privacy/`), account self-service deletion (`/delete-account/`), and digital asset links for Android App Links (`/.well-known/assetlinks.json`).

---

## Directory Structure

- **`/app/`** — The fully functional web-based version of Filmsammlung (`https://filmsammlung.github.io/app/`), featuring full Cloud Sync, Excel import/export, TMDB integration, and responsive design.
- **`/invite/`** — Group invite landing pages supporting both direct web app launch (`/app/?code=...`) and app deep linking (`filmsammlung://join?code=...`).
- **`/privacy/`** — Bilingual (`de-CH` / `en`) GDPR-compliant privacy policy detailing AES-GCM encryption and data handling.
- **`/delete-account/`** — Instant self-service account and data deletion portal.
- **`/.well-known/assetlinks.json`** — Digital Asset Links configuration verifying ownership for Android App Links (`com.filmsammlung.chvklm`).
- **`/.nojekyll`** — Disables Jekyll processing for clean static file delivery.

---

## Hosting & Deployment

This site is hosted via **GitHub Pages** directly from the main branch. Any updates pushed to `app/`, `invite/`, `privacy/`, `delete-account/`, or root HTML files automatically publish live within seconds.

---

## Security & Privacy

- **End-to-End Encryption:** All cloud data synced between the Android app and web app is encrypted client-side.
- **Zero-Knowledge Architecture:** The Cloudflare D1 backend (`filmsammlung-db`) stores only encrypted blobs and group metadata.
- **Open Source:** Built with privacy and transparency in mind.
