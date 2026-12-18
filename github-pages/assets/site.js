(function () {
    const WORKER_ORIGIN = 'https://filmsammlung-db.luca-mathias.workers.dev';
    const CONTACT_EMAIL = 'lucamathias44@gmail.com';
    const PACKAGE_NAME = 'com.filmsammlung.chvklm';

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

    const MENU_ITEMS = [
        { section: 'Navigation' },
        { id: 'home', label: 'Start / Übersicht', href: '/', icon: ICONS.home },
        { id: 'invite', label: 'Einladung öffnen', href: '/invite/', icon: ICONS.invite },
        { id: 'status', label: 'Cloud-Status prüfen', href: '/#status', icon: ICONS.status },
        { section: 'Konto & Rechtliches' },
        { id: 'delete', label: 'Konto & Daten löschen', href: '/delete-account/', icon: ICONS.trash },
        { id: 'privacy', label: 'Datenschutzerklärung', href: '/privacy/', icon: ICONS.shield },
        { id: 'contact', label: 'Kontakt & Hilfe', href: '/#kontakt', icon: ICONS.mail }
    ];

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

    function buildShell() {
        const activeId = document.body.getAttribute('data-page') || 'home';
        const header = document.createElement('header');
        header.className = 'site-topbar';
        header.innerHTML =
            '<button type="button" id="site-menu-btn" class="menu-btn" aria-label="Menü öffnen" aria-expanded="false" aria-controls="site-drawer">' +
                '<span class="menu-bar"></span>' +
                '<span class="menu-bar"></span>' +
                '<span class="menu-bar"></span>' +
            '</button>' +
            '<a class="topbar-brand" href="/">' +
                '<span class="brand-mark">' + ICONS.film + '</span>' +
                '<span>Filmsammlung</span>' +
            '</a>' +
            '<span class="topbar-spacer"></span>' +
            '<span class="topbar-pill">' + PACKAGE_NAME + '</span>';

        const backdrop = document.createElement('div');
        backdrop.id = 'drawer-backdrop';
        backdrop.className = 'drawer-backdrop';
        backdrop.setAttribute('aria-hidden', 'true');

        const drawer = document.createElement('aside');
        drawer.id = 'site-drawer';
        drawer.className = 'site-drawer';
        drawer.setAttribute('aria-label', 'Hauptmenü');
        drawer.setAttribute('aria-hidden', 'true');

        const navHtml = MENU_ITEMS.map((item) => {
            if (item.section) {
                return '<div class="drawer-section-label">' + item.section + '</div>';
            }
            const currentAttr = item.id === activeId ? ' aria-current="page"' : '';
            return '<a class="drawer-link" href="' + item.href + '"' + currentAttr + '>' +
                item.icon +
                '<span>' + item.label + '</span>' +
            '</a>';
        }).join('');

        drawer.innerHTML =
            '<div class="drawer-header">' +
                '<div class="drawer-title">' +
                    '<span class="brand-mark">' + ICONS.film + '</span>' +
                    '<span>Filmsammlung</span>' +
                '</div>' +
                '<button type="button" id="site-drawer-close" class="drawer-close" aria-label="Menü schliessen">' +
                    ICONS.close +
                '</button>' +
            '</div>' +
            '<nav class="drawer-nav">' + navHtml + '</nav>' +
            '<div class="drawer-footer">' +
                '<div>Paket: <code>' + PACKAGE_NAME + '</code></div>' +
                '<div style="margin-top:4px;"><a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a></div>' +
            '</div>';

        const footer = document.createElement('footer');
        footer.className = 'site-footer';
        footer.innerHTML =
            '<div><a href="https://www.themoviedb.org/" target="_blank" rel="noopener" class="tmdb-badge">TMDB</a>' +
            'Diese App nutzt die TMDB-API, wird jedoch weder von TMDB unterstützt noch zertifiziert.</div>';

        document.body.prepend(drawer);
        document.body.prepend(backdrop);
        document.body.prepend(header);
        document.body.appendChild(footer);

        const menuBtn = document.getElementById('site-menu-btn');
        const closeBtn = document.getElementById('site-drawer-close');

        function setOpen(open) {
            document.body.classList.toggle('drawer-open', open);
            menuBtn.setAttribute('aria-expanded', String(open));
            menuBtn.setAttribute('aria-label', open ? 'Menü schliessen' : 'Menü öffnen');
            drawer.setAttribute('aria-hidden', String(!open));
            backdrop.setAttribute('aria-hidden', String(!open));
            if (open) {
                closeBtn.focus();
            } else {
                menuBtn.focus();
            }
        }

        menuBtn.addEventListener('click', () => {
            setOpen(!document.body.classList.contains('drawer-open'));
        });
        closeBtn.addEventListener('click', () => setOpen(false));
        backdrop.addEventListener('click', () => setOpen(false));

        drawer.querySelectorAll('a.drawer-link').forEach((link) => {
            link.addEventListener('click', () => {
                document.body.classList.remove('drawer-open');
                menuBtn.setAttribute('aria-expanded', 'false');
                drawer.setAttribute('aria-hidden', 'true');
                backdrop.setAttribute('aria-hidden', 'true');
            });
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && document.body.classList.contains('drawer-open')) {
                setOpen(false);
            }
        });
    }

    window.FSite = {
        WORKER_ORIGIN,
        CONTACT_EMAIL,
        PACKAGE_NAME,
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
