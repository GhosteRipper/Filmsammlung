# Filmsammlung — Web App & GitHub Pages

[![GitHub Pages](https://github.com/Filmsammlung/filmsammlung.github.io/actions/workflows/pages.yml/badge.svg)](https://filmsammlung.github.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

This repository powers **Filmsammlung** on GitHub Pages (`https://filmsammlung.github.io`). It hosts the web application version of Filmsammlung, group invite landing pages, privacy policies, account deletion self-service tools, and digital asset links for Android App Links.

---

## What's Included

- **`/app/`** — The fully functional web version of Filmsammlung (`https://filmsammlung.github.io/app/`), featuring Cloud Sync, TMDB integration, Excel imports/exports, and offline support via Service Workers.
- **`/invite/`** — Group invite landing pages that handle incoming invite links (`https://filmsammlung.github.io/invite/...`), letting users join groups instantly in the web app or via Android app deep links (`filmsammlung://join`).
- **`/privacy/`** — Bilingual (`de-CH` / `en`) GDPR-compliant privacy policy detailing AES-GCM encryption and data handling.
- **`/delete-account/`** — Self-service portal to permanently remove cloud accounts and stored data.
- **`/.well-known/assetlinks.json`** — Digital Asset Links configuration verifying ownership for Android App Links (`com.filmsammlung.chvklm`).
- **`/.nojekyll`** — Disables Jekyll processing for clean static file hosting.

---

## Hosting & Deployment

This site is automatically deployed via **GitHub Pages** from the `main` branch. Any changes pushed here go live instantly at `https://filmsammlung.github.io`.
