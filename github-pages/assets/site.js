(function () {
    const WORKER_ORIGIN = 'https://filmsammlung-db.luca-mathias.workers.dev';
    const CONTACT_EMAIL = 'filmsammlung@bluewin.ch';
    const PACKAGE_NAME = 'com.filmsammlung.chvklm';
    const LANG_STORAGE_KEY = 'filmsammlung_lang';

    const ICONS = {
        film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="3"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/></svg>',
        invite: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
        status: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>',
        shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
        mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>'
    };

    const SHELL_I18N = {
        'de-CH': {
            menuOpen: 'Menü öffnen',
            menuClose: 'Menü schliessen',
            mainMenuLabel: 'Hauptmenü',
            langGroupLabel: 'Sprache wählen',
            langSection: 'Sprache / Language',
            navSection: 'Navigation',
            legalSection: 'Konto & Rechtliches',
            navHome: 'Start / Übersicht',
            navInvite: 'Einladung öffnen',
            navStatus: 'Cloud-Status prüfen',
            navDelete: 'Konto & Daten löschen',
            navPrivacy: 'Datenschutzerklärung',
            navContact: 'Kontakt & Hilfe',
            footerPackage: 'Paket',
            tmdbAttribution: 'Diese App nutzt die TMDB-API, wird jedoch weder von TMDB unterstützt noch zertifiziert.'
        },
        en: {
            menuOpen: 'Open menu',
            menuClose: 'Close menu',
            mainMenuLabel: 'Main menu',
            langGroupLabel: 'Select language',
            langSection: 'Language / Sprache',
            navSection: 'Navigation',
            legalSection: 'Account & Legal',
            navHome: 'Home / Overview',
            navInvite: 'Open Invite',
            navStatus: 'Check Cloud Status',
            navDelete: 'Delete Account & Data',
            navPrivacy: 'Privacy Policy',
            navContact: 'Contact & Help',
            footerPackage: 'Package',
            tmdbAttribution: 'This app uses the TMDB API but is not endorsed or certified by TMDB.'
        }
    };

    const MENU_ITEMS = [
        { sectionKey: 'navSection' },
        { id: 'home', labelKey: 'navHome', href: '/', icon: ICONS.home },
        { id: 'invite', labelKey: 'navInvite', href: '/invite/', icon: ICONS.invite },
        { id: 'status', labelKey: 'navStatus', href: '/#status', icon: ICONS.status },
        { sectionKey: 'legalSection' },
        { id: 'delete', labelKey: 'navDelete', href: '/delete-account/', icon: ICONS.trash },
        { id: 'privacy', labelKey: 'navPrivacy', href: '/privacy/', icon: ICONS.shield },
        { id: 'contact', labelKey: 'navContact', href: '/#kontakt', icon: ICONS.mail }
    ];

    const langListeners = [];
    let currentLang = detectInitialLang();
    let shellBuilt = false;

    function normalizeLang(raw) {
        const val = String(raw || '').trim().toLowerCase();
        if (val === 'en' || val.startsWith('en-')) return 'en';
        if (val === 'de' || val === 'de-ch' || val.startsWith('de-')) return 'de-CH';
        return '';
    }

    function detectInitialLang() {
        try {
            const params = new URLSearchParams(window.location.search);
            const fromQuery = normalizeLang(params.get('lang'));
            if (fromQuery) {
                try {
                    localStorage.setItem(LANG_STORAGE_KEY, fromQuery);
                } catch (err) {
                    // Ignore storage restrictions
                }
                return fromQuery;
            }
        } catch (err) {
            // Ignore URL parsing errors
        }
        try {
            const saved = normalizeLang(localStorage.getItem(LANG_STORAGE_KEY));
            if (saved) return saved;
        } catch (err) {
            // Ignore storage restrictions
        }
        return 'de-CH';
    }

    // Apply documentElement.lang immediately to avoid flash on data-lang-block pages
    if (document.documentElement) {
        document.documentElement.lang = currentLang;
    }

    function getLang() {
        return currentLang;
    }

    function shellText(key, lang) {
        const code = lang || currentLang;
        const pack = SHELL_I18N[code] || SHELL_I18N['de-CH'];
        return pack[key] || SHELL_I18N['de-CH'][key] || key;
    }

    function formatVars(template, vars) {
        let text = String(template || '');
        if (!vars || typeof vars !== 'object') return text;
        Object.keys(vars).forEach((k) => {
            text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
        });
        return text;
    }

    function t(key, fallback, vars) {
        const pageDict = window.PAGE_I18N || {};
        const langPack = pageDict[currentLang] || {};
        const dePack = pageDict['de-CH'] || {};
        const raw = Object.prototype.hasOwnProperty.call(langPack, key)
            ? langPack[key]
            : (Object.prototype.hasOwnProperty.call(dePack, key) ? dePack[key] : (fallback !== undefined ? fallback : key));
        return formatVars(raw, vars);
    }

    function updateShellTranslations() {
        if (!shellBuilt) return;
        const menuBtn = document.getElementById('site-menu-btn');
        const closeBtn = document.getElementById('site-drawer-close');
        const drawer = document.getElementById('site-drawer');
        const drawerOpen = document.body.classList.contains('drawer-open');

        if (menuBtn) {
            menuBtn.setAttribute('aria-label', shellText(drawerOpen ? 'menuClose' : 'menuOpen'));
        }
        if (closeBtn) {
            closeBtn.setAttribute('aria-label', shellText('menuClose'));
        }
        if (drawer) {
            drawer.setAttribute('aria-label', shellText('mainMenuLabel'));
        }

        document.querySelectorAll('[data-shell-i18n]').forEach((el) => {
            const key = el.getAttribute('data-shell-i18n');
            if (key) el.textContent = shellText(key);
        });

        document.querySelectorAll('.lang-switch').forEach((group) => {
            group.setAttribute('aria-label', shellText('langGroupLabel'));
        });

        document.querySelectorAll('.lang-btn[data-lang-choice]').forEach((btn) => {
            const choice = btn.getAttribute('data-lang-choice');
            const active = choice === currentLang;
            btn.setAttribute('aria-pressed', String(active));
        });
    }

    function applyPageTranslations() {
        if (document.documentElement) {
            document.documentElement.lang = currentLang;
        }
        updateShellTranslations();

        document.querySelectorAll('[data-lang-block]').forEach((el) => {
            const match = el.getAttribute('data-lang-block') === currentLang;
            el.hidden = !match;
        });

        const pageDict = window.PAGE_I18N || {};
        const hasPageDict = Boolean(pageDict['de-CH'] || pageDict.en);

        if (hasPageDict) {
            const title = t('pageTitle', '');
            if (title) {
                document.title = title;
            }
            document.querySelectorAll('[data-i18n]').forEach((el) => {
                const key = el.getAttribute('data-i18n');
                if (key) el.textContent = t(key, el.textContent);
            });
            document.querySelectorAll('[data-i18n-html]').forEach((el) => {
                const key = el.getAttribute('data-i18n-html');
                if (key) el.innerHTML = t(key, el.innerHTML);
            });
            document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
                const key = el.getAttribute('data-i18n-placeholder');
                if (key) el.setAttribute('placeholder', t(key, el.getAttribute('placeholder') || ''));
            });
            document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
                const key = el.getAttribute('data-i18n-aria-label');
                if (key) el.setAttribute('aria-label', t(key, el.getAttribute('aria-label') || ''));
            });
            document.querySelectorAll('[data-i18n-title]').forEach((el) => {
                const key = el.getAttribute('data-i18n-title');
                if (key) el.setAttribute('title', t(key, el.getAttribute('title') || ''));
            });
        }

        langListeners.forEach((cb) => {
            try {
                cb(currentLang);
            } catch (err) {
                // Prevent one listener from breaking others
            }
        });

        try {
            document.dispatchEvent(new CustomEvent('fsite:langchange', { detail: { lang: currentLang } }));
        } catch (err) {
            // Ignore CustomEvent issues
        }
    }

    function setLang(rawLang) {
        const next = normalizeLang(rawLang) || 'de-CH';
        currentLang = next;
        try {
            localStorage.setItem(LANG_STORAGE_KEY, next);
        } catch (err) {
            // Ignore storage restrictions
        }
        applyPageTranslations();
        return next;
    }

    function onLangChange(cb) {
        if (typeof cb === 'function') {
            langListeners.push(cb);
        }
    }

    function sanitizeCode(raw) {
        return String(raw || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    }

    function parseInviteCode(input) {
        const text = String(input || '').trim();
        if (!text) return '';
        try {
            const parsed = new URL(text, 'https://filmsammlung.github.io');
            const qCode = parsed.searchParams.get('code') || parsed.searchParams.get('invite');
            if (qCode) return sanitizeCode(qCode);
            const parts = parsed.pathname.split('/').filter(Boolean);
            const idx = parts.indexOf('invite');
            if (idx >= 0 && parts[idx + 1] && parts[idx + 1].toLowerCase() !== 'index.html') {
                return sanitizeCode(parts[idx + 1]);
            }
        } catch (err) {
            // Fall through to plain code sanitization
        }
        return sanitizeCode(text);
    }

    function getInviteCodeFromLocation() {
        const params = new URLSearchParams(window.location.search);
        const parts = window.location.pathname.split('/').filter(Boolean);
        const idx = parts.indexOf('invite');
        const fromPath = idx >= 0 && parts[idx + 1] && parts[idx + 1].toLowerCase() !== 'index.html'
            ? parts[idx + 1]
            : '';
        return sanitizeCode(params.get('code') || params.get('invite') || fromPath || '');
    }

    async function copyText(text) {
        const value = String(text || '');
        if (!value) return false;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(value);
                return true;
            }
        } catch (err) {
            // Use fallback textarea
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = value;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (err) {
            return false;
        }
    }

    async function checkWorkerHealth() {
        const res = await fetch(WORKER_ORIGIN + '/health', {
            method: 'GET',
            mode: 'cors',
            credentials: 'omit',
            cache: 'no-store'
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok && Boolean(data.ok), status: res.status, data };
    }

    function buildLangToggleMarkup(compact) {
        const deLabel = compact ? 'DE' : 'Deutsch (CH)';
        const enLabel = compact ? 'EN' : 'English';
        return '<div class="lang-switch" role="group" aria-label="' + shellText('langGroupLabel') + '">' +
            '<button type="button" class="lang-btn" data-lang-choice="de-CH" aria-pressed="' + String(currentLang === 'de-CH') + '" title="Deutsch (Schweiz)">' + deLabel + '</button>' +
            '<button type="button" class="lang-btn" data-lang-choice="en" aria-pressed="' + String(currentLang === 'en') + '" title="English">' + enLabel + '</button>' +
        '</div>';
    }

    function buildShell() {
        if (shellBuilt) return;
        const activeId = document.body.getAttribute('data-page') || 'home';
        const header = document.createElement('header');
        header.className = 'site-topbar';
        header.innerHTML =
            '<button type="button" id="site-menu-btn" class="menu-btn" aria-label="' + shellText('menuOpen') + '" aria-expanded="false" aria-controls="site-drawer">' +
                '<span class="menu-bar"></span>' +
                '<span class="menu-bar"></span>' +
                '<span class="menu-bar"></span>' +
            '</button>' +
            '<a class="topbar-brand" href="/">' +
                '<span class="brand-mark">' + ICONS.film + '</span>' +
                '<span>Filmsammlung</span>' +
            '</a>' +
            '<span class="topbar-pill">' + PACKAGE_NAME + '</span>' +
            buildLangToggleMarkup(true);

        const backdrop = document.createElement('div');
        backdrop.id = 'drawer-backdrop';
        backdrop.className = 'drawer-backdrop';
        backdrop.setAttribute('aria-hidden', 'true');

        const drawer = document.createElement('aside');
        drawer.id = 'site-drawer';
        drawer.className = 'site-drawer';
        drawer.setAttribute('aria-label', shellText('mainMenuLabel'));
        drawer.setAttribute('aria-hidden', 'true');

        const navHtml = MENU_ITEMS.map((item) => {
            if (item.sectionKey) {
                return '<div class="drawer-section-label" data-shell-i18n="' + item.sectionKey + '">' + shellText(item.sectionKey) + '</div>';
            }
            const currentAttr = item.id === activeId ? ' aria-current="page"' : '';
            return '<a class="drawer-link" href="' + item.href + '"' + currentAttr + '>' +
                item.icon +
                '<span data-shell-i18n="' + item.labelKey + '">' + shellText(item.labelKey) + '</span>' +
            '</a>';
        }).join('');

        drawer.innerHTML =
            '<div class="drawer-header">' +
                '<div class="drawer-title">' +
                    '<span class="brand-mark">' + ICONS.film + '</span>' +
                    '<span>Filmsammlung</span>' +
                '</div>' +
                '<button type="button" id="site-drawer-close" class="drawer-close" aria-label="' + shellText('menuClose') + '">' +
                    ICONS.close +
                '</button>' +
            '</div>' +
            '<nav class="drawer-nav">' +
                '<div class="drawer-section-label" data-shell-i18n="langSection">' + shellText('langSection') + '</div>' +
                '<div class="drawer-lang">' + buildLangToggleMarkup(false) + '</div>' +
                navHtml +
            '</nav>' +
            '<div class="drawer-footer">' +
                '<div><span data-shell-i18n="footerPackage">' + shellText('footerPackage') + '</span>: <code>' + PACKAGE_NAME + '</code></div>' +
                '<div style="margin-top:4px;"><a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a></div>' +
            '</div>';

        const footer = document.createElement('footer');
        footer.className = 'site-footer';
        footer.innerHTML =
            '<div><a href="https://www.themoviedb.org/" target="_blank" rel="noopener" class="tmdb-badge">TMDB</a>' +
            '<span data-shell-i18n="tmdbAttribution">' + shellText('tmdbAttribution') + '</span></div>';

        document.body.prepend(drawer);
        document.body.prepend(backdrop);
        document.body.prepend(header);
        document.body.appendChild(footer);
        shellBuilt = true;

        const menuBtn = document.getElementById('site-menu-btn');
        const closeBtn = document.getElementById('site-drawer-close');

        function setOpen(open) {
            document.body.classList.toggle('drawer-open', open);
            if (menuBtn) {
                menuBtn.setAttribute('aria-expanded', String(open));
                menuBtn.setAttribute('aria-label', shellText(open ? 'menuClose' : 'menuOpen'));
            }
            drawer.setAttribute('aria-hidden', String(!open));
            backdrop.setAttribute('aria-hidden', String(!open));
            if (open && closeBtn) {
                closeBtn.focus();
            } else if (!open && menuBtn) {
                menuBtn.focus();
            }
        }

        if (menuBtn) {
            menuBtn.addEventListener('click', () => {
                setOpen(!document.body.classList.contains('drawer-open'));
            });
        }
        if (closeBtn) {
            closeBtn.addEventListener('click', () => setOpen(false));
        }
        backdrop.addEventListener('click', () => setOpen(false));

        document.querySelectorAll('.lang-btn[data-lang-choice]').forEach((btn) => {
            btn.addEventListener('click', () => {
                setLang(btn.getAttribute('data-lang-choice'));
            });
        });

        drawer.querySelectorAll('a.drawer-link').forEach((link) => {
            link.addEventListener('click', () => {
                document.body.classList.remove('drawer-open');
                if (menuBtn) {
                    menuBtn.setAttribute('aria-expanded', 'false');
                    menuBtn.setAttribute('aria-label', shellText('menuOpen'));
                }
                drawer.setAttribute('aria-hidden', 'true');
                backdrop.setAttribute('aria-hidden', 'true');
            });
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && document.body.classList.contains('drawer-open')) {
                setOpen(false);
            }
        });

        window.addEventListener('storage', (event) => {
            if (event.key === LANG_STORAGE_KEY && event.newValue) {
                const next = normalizeLang(event.newValue);
                if (next && next !== currentLang) {
                    currentLang = next;
                    applyPageTranslations();
                }
            }
        });

        applyPageTranslations();
    }

    window.FSite = {
        WORKER_ORIGIN,
        CONTACT_EMAIL,
        PACKAGE_NAME,
        LANG_STORAGE_KEY,
        getLang,
        setLang,
        t,
        onLangChange,
        applyPageTranslations,
        sanitizeCode,
        parseInviteCode,
        getInviteCodeFromLocation,
        copyText,
        checkWorkerHealth
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', buildShell);
    } else {
        buildShell();
    }
})();
