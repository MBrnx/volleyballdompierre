// =====================================================================
// script.js — Volleyball Dompierre-sur-Helpe
// =====================================================================

// --- Google Sheets ---
const SHEET_ID = "1wtpLYneJyQFe4-o90XLFzhWs2oXaWi6vhUMq55__d6o";
const CACHE_TTL_MS = 5 * 60 * 1000; // cache des feuilles : 5 minutes

// --- Google Analytics + consentement ---
const GA_ID = "G-7SFZM9TDFM";
const CONSENT_DAYS = 180; // ~6 mois (recommandation CNIL)

// ── Utilitaires de sécurité / format ──────────────────────────────────
function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// N'accepte que http(s), les chemins absolus ou le dossier images/
function safeUrl(url) {
    const s = String(url || "").trim();
    return /^(https?:\/\/|\/|images\/)/i.test(s) ? s : "";
}

function parseFrenchDate(str) {
    if (!str) return null;
    const s = String(str).trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const d = new Date(s + "T00:00:00");
        return isNaN(d) ? null : d;
    }
    if (s.includes("/")) {
        const [day, month, year] = s.split("/").map(n => parseInt(n, 10));
        if (!day || !month || !year) return null;
        const d = new Date(year, month - 1, day);
        return isNaN(d) ? null : d;
    }
    const d = new Date(s);
    return isNaN(d) ? null : d;
}

// Tri par date (dir = 1 croissant, -1 décroissant). Dates invalides en fin de liste.
function sortByDate(rows, dir = 1) {
    return rows.slice().sort((a, b) => {
        const da = parseFrenchDate(a.date);
        const db = parseFrenchDate(b.date);
        if (!da && !db) return 0;
        if (!da) return 1;
        if (!db) return -1;
        return (da - db) * dir;
    });
}

function makeLinksClickable(text) {
    // 1) on échappe tout le texte, 2) on transforme les URL en liens
    const safe = escapeHtml(text || "");
    return safe.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, url => {
        return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });
}

// ── Google Analytics + bandeau de consentement ────────────────────────
function loadGA() {
    if (window.__gaLoaded) return;
    window.__gaLoaded = true;

    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.appendChild(s);

    window.dataLayer = window.dataLayer || [];
    function gtag() { dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag("js", new Date());
    gtag("config", GA_ID);
}

function setCookieConsent(value) {
    const expires = new Date();
    expires.setDate(expires.getDate() + CONSENT_DAYS);
    document.cookie = `cookie_consent=${value};expires=${expires.toUTCString()};path=/;SameSite=Lax`;
}

function getCookieConsent() {
    return document.cookie.split("; ").find(r => r.startsWith("cookie_consent="))?.split("=")[1];
}

function createConsentBanner() {
    const banner = document.createElement("div");
    banner.id = "cookie-banner";
    banner.innerHTML = `
        <div id="cookie-banner-inner">
            <p>
                🍪 Ce site utilise Google Analytics pour mesurer l'audience.
                Les données collectées sont pseudonymisées et ne sont utilisées qu'à des fins statistiques.
                <a href="/mentions-legales.html">En savoir plus</a>
            </p>
            <div id="cookie-banner-btns">
                <button id="cookie-accept" class="btn btn-success btn-sm">Accepter</button>
                <button id="cookie-refuse" class="btn btn-outline-secondary btn-sm">Refuser</button>
            </div>
        </div>
    `;

    Object.assign(banner.style, {
        position: "fixed", bottom: "0", left: "0", right: "0",
        background: "#fff", borderTop: "1px solid #dee2e6",
        boxShadow: "0 -4px 16px rgba(0,0,0,.10)", zIndex: "9998",
        padding: "1rem 1.5rem", fontFamily: "Arial, sans-serif", fontSize: "0.9rem"
    });

    const inner = banner.querySelector("#cookie-banner-inner");
    Object.assign(inner.style, {
        maxWidth: "900px", margin: "0 auto", display: "flex", alignItems: "center",
        justifyContent: "space-between", gap: "1rem", flexWrap: "wrap"
    });
    Object.assign(banner.querySelector("p").style, { margin: "0", flex: "1" });
    Object.assign(banner.querySelector("#cookie-banner-btns").style, { display: "flex", gap: ".5rem", flexShrink: "0" });

    document.body.appendChild(banner);

    document.getElementById("cookie-accept").addEventListener("click", () => {
        setCookieConsent("accepted");
        banner.remove();
        loadGA();
    });
    document.getElementById("cookie-refuse").addEventListener("click", () => {
        setCookieConsent("refused");
        banner.remove();
    });
}

(function initConsent() {
    const consent = getCookieConsent();
    if (consent === "accepted") {
        loadGA();
    } else if (!consent) {
        if (document.body) createConsentBanner();
        else document.addEventListener("DOMContentLoaded", createConsentBanner);
    }
})();

// ── Chargement des données Google Sheets (avec cache de session) ──────
async function loadData(sheetName) {
    const cacheKey = `vbd:${SHEET_ID}:${sheetName}`;

    try {
        const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
        if (cached && Date.now() - cached.t < CACHE_TTL_MS) return cached.d;
    } catch (_) { /* sessionStorage indisponible : on ignore */ }

    const url = `https://opensheet.elk.sh/${SHEET_ID}/${sheetName}`;
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data)) return [];
        try { sessionStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), d: data })); } catch (_) {}
        return data;
    } catch (e) {
        console.error(`Impossible de charger la feuille ${sheetName}:`, e);
        return [];
    }
}

// ── Classement : onglets actifs ───────────────────────────────────────
function setActiveClassementTab(targetBtn) {
    document.querySelectorAll("[data-classement]").forEach(b => {
        b.classList.remove("active", "btn-success");
        b.classList.add("btn-outline-success");
        b.blur();
    });
    if (targetBtn) {
        targetBtn.classList.remove("btn-outline-success");
        targetBtn.classList.add("active", "btn-success");
    }
}

// =====================================================================
document.addEventListener("DOMContentLoaded", () => {

    const basePath = window.location.pathname.includes("/equipes/") ? "../" : "";

    // --- Navbar ---
    const navbarPlaceholder = document.getElementById("navbar-placeholder");
    if (navbarPlaceholder) {
        fetch(basePath + "navbar.html")
            .then(r => r.text())
            .then(html => {
                navbarPlaceholder.innerHTML = html;

                const navbarCollapse = document.getElementById("navbarNav");
                const navbarToggler = document.querySelector(".navbar-toggler");

                if (navbarCollapse && navbarToggler && typeof bootstrap !== "undefined") {
                    const bsCollapse = bootstrap.Collapse.getOrCreateInstance(navbarCollapse, { toggle: false });

                    document.addEventListener("click", (e) => {
                        if (!navbarCollapse.contains(e.target) && !navbarToggler.contains(e.target)) {
                            if (navbarCollapse.classList.contains("show")) bsCollapse.hide();
                        }
                    });
                    navbarCollapse.addEventListener("hidden.bs.collapse", () => {
                        navbarCollapse.classList.remove("closing");
                    });
                }

                // Lien actif (gère "/" = accueil et les pages d'équipe = "Équipes")
                let path = window.location.pathname;
                if (path === "/" || path === "") path = "/index.html";
                if (path.startsWith("/equipes/")) path = "/equipe.html";

                document.querySelectorAll(".nav-link").forEach(link => {
                    if (new URL(link.href).pathname === path) link.classList.add("active");
                });

                requestAnimationFrame(() => window.scrollTo(0, 0));
            })
            .catch(error => console.error("Erreur de chargement de la navbar:", error));
    }

    // --- Footer ---
    const footerPlaceholder = document.getElementById("footer-placeholder");
    if (footerPlaceholder) {
        fetch(basePath + "footer.html")
            .then(r => r.text())
            .then(html => {
                footerPlaceholder.innerHTML = html;

                const yearEl = document.getElementById("footer-year");
                if (yearEl) yearEl.textContent = new Date().getFullYear();

                const manageBtn = document.getElementById("manage-cookies");
                if (manageBtn) {
                    manageBtn.addEventListener("click", (e) => {
                        e.preventDefault();
                        document.cookie = "cookie_consent=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/;SameSite=Lax";
                        location.reload();
                    });
                }
            })
            .catch(error => console.error("Erreur de chargement du footer:", error));
    }

    // --- Retour en haut ---
    const backToTopButton = document.getElementById("back-to-top");
    const circle = document.querySelector(".progress-ring__circle");

    if (backToTopButton && circle) {
        const radius = circle.r.baseVal.value;
        const circumference = 2 * Math.PI * radius;

        window.addEventListener("scroll", () => {
            const scrollTop = document.documentElement.scrollTop || document.body.scrollTop;
            const scrollHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
            const scrollPercent = scrollHeight > 0 ? scrollTop / scrollHeight : 0;

            circle.style.strokeDashoffset = circumference - scrollPercent * circumference;
            backToTopButton.style.display = scrollTop > 100 ? "flex" : "none";
        });

        backToTopButton.addEventListener("click", () => {
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    }

    // --- Lightbox unique (réutilise celle du HTML si elle existe) ---
    let lightbox = document.getElementById("lightbox");
    if (!lightbox) {
        lightbox = document.createElement("div");
        lightbox.id = "lightbox";
        lightbox.style.cssText = `
            display:none; position:fixed; top:0; left:0; width:100%; height:100%;
            background:rgba(0,0,0,0.85); justify-content:center; align-items:center;
            z-index:9999; cursor:pointer;
        `;
        document.body.appendChild(lightbox);
    }

    let lbImg = document.getElementById("lightbox-img");
    if (!lbImg) {
        lbImg = document.createElement("img");
        lbImg.id = "lightbox-img";
        lbImg.alt = "Agrandissement de l'image";
        lbImg.style.cssText = "max-width:90%; max-height:90%; border-radius:10px;";
        lightbox.appendChild(lbImg);
    }

    lightbox.addEventListener("click", () => { lightbox.style.display = "none"; });

    function openLightbox(src, full = false) {
        lbImg.src = src;
        lbImg.style.maxWidth = full ? "100%" : "90%";
        lbImg.style.maxHeight = full ? "100%" : "90%";
        lightbox.style.background = full ? "rgba(0,0,0,0.95)" : "rgba(0,0,0,0.85)";
        lightbox.style.display = "flex";
    }
    window.VBD = { openLightbox }; // utilisé par script-equipe.js

    function enableLightbox(img) {
        img.style.cursor = "pointer";
        img.addEventListener("click", () => openLightbox(img.src, img.dataset.full === "true"));
    }

    // --- Liens d'équipes (secours si ce ne sont pas de vrais <a>) ---
    document.querySelectorAll(".team-link[data-team]").forEach(link => {
        link.style.cursor = "pointer";
        link.addEventListener("click", () => {
            window.location.href = `equipes/${link.dataset.team}.html`;
        });
    });

    // =================================================================
    // ACTUS
    // =================================================================
    const actusList = document.getElementById("actus-list");
    const NB_PAR_PAGE = 5;
    let actusData = [];
    let nbVisible = NB_PAR_PAGE;

    const btnLoadMore = document.getElementById("load-more");
    const actusInfo = document.getElementById("actus-info");

    function parseImages(imageField) {
        if (!imageField) return [];
        return String(imageField)
            .split(/[,;\n\r]+/)
            .map(i => i.trim())
            .filter(i => i.length > 0)
            .map(i => {
                const parts = i.split("|").map(p => p.trim());
                return { url: safeUrl(parts[0]), full: parts[1] === "full" };
            })
            .filter(i => i.url);
    }

    function createActuCard(author, content, image = null, date = null) {
        if (!actusList) return;

        const card = document.createElement("div");
        card.classList.add("card", "card-actu", "p-3", "mb-3");

        const dateObj = parseFrenchDate(date) || new Date();
        const dateStr = dateObj.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
        const authorHtml = escapeHtml(author);
        const images = parseImages(image);
        const hasText = content && content.trim().length > 0;

        const header = `
            <div class="mb-2">
                <strong>${authorHtml}</strong>
                <small class="text-muted">${escapeHtml(dateStr)}</small>
            </div>`;

        if (images.length === 1 && hasText) {
            card.innerHTML = `
                <div class="actu-row d-flex flex-column flex-md-row align-items-stretch gap-3">
                    <div class="actu-texte flex-grow-1 single-image-text">
                        ${header}
                        <p>${makeLinksClickable(content)}</p>
                    </div>
                    <div class="actu-image-single">
                        <img src="${escapeHtml(images[0].url)}" data-full="${images[0].full}" class="actu-img-fill" alt="Illustration de l'actualité">
                    </div>
                </div>`;
        } else if (images.length === 1) {
            card.innerHTML = `
                <div class="text-center">
                    ${header}
                    <img src="${escapeHtml(images[0].url)}" data-full="${images[0].full}"
                         class="img-fluid rounded" alt="Illustration de l'actualité"
                         style="max-height: 500px; width: auto; max-width: 100%; cursor: pointer;">
                </div>`;
        } else {
            const imagesHTML = images.map(img => `
                <div class="actu-image-wrapper">
                    <img src="${escapeHtml(img.url)}" data-full="${img.full}" class="actu-image img-fluid rounded"
                         alt="Illustration de l'actualité" style="max-width:180px;">
                </div>`).join("");

            card.innerHTML = `
                <div class="actu-row d-flex flex-column gap-3">
                    <div class="actu-texte">
                        ${header}
                        <p>${makeLinksClickable(content)}</p>
                    </div>
                    <div class="actu-images d-flex flex-wrap gap-2">${imagesHTML}</div>
                </div>`;
        }

        actusList.append(card);

        card.querySelectorAll("img").forEach(img => {
            img.onerror = () => {
                const parent = img.closest(".actu-image-wrapper, .actu-image-single");
                (parent || img).style.display = "none";
            };
            enableLightbox(img);
        });
    }

    function afficherActus() {
        if (!actusList) return;
        actusList.innerHTML = "";
        if (actusData.length === 0) {
            actusList.innerHTML = `<p class="text-center text-muted">Aucune actualité pour le moment.</p>`;
            return;
        }
        actusData.slice(0, nbVisible).forEach(a => createActuCard(a.author, a.content, a.image, a.date));
    }

    function updateLoadMoreButton() {
        if (!btnLoadMore || !actusInfo) return;

        const reste = actusData.length - nbVisible;
        if (reste <= 0) {
            btnLoadMore.style.display = "none";
            actusInfo.textContent = actusData.length ? "Vous avez vu toutes les actualités 🎉" : "";
            return;
        }

        const prochain = Math.min(NB_PAR_PAGE, reste);
        btnLoadMore.textContent = reste > NB_PAR_PAGE
            ? `Afficher ${prochain} actus supplémentaires (${reste} restantes)`
            : `Afficher les ${reste} dernières actus`;
        btnLoadMore.style.display = "inline-block";
        actusInfo.textContent = `${nbVisible} actus affichées sur ${actusData.length}`;
    }

    async function loadActus() {
        if (!actusList) return;
        const data = await loadData("actualites");
        actusData = sortByDate(data, -1);
        nbVisible = NB_PAR_PAGE;
        afficherActus();
        updateLoadMoreButton();
    }

    if (btnLoadMore) {
        btnLoadMore.addEventListener("click", () => {
            nbVisible += NB_PAR_PAGE;
            afficherActus();
            updateLoadMoreButton();
        });
    }

    loadActus();

    // =================================================================
    // MATCHS / RÉSULTATS / ÉVÉNEMENTS / CLASSEMENTS
    // =================================================================
    const norm = s => String(s || "").trim().toLowerCase();
    const getDomExt = row => norm(row.lieu).includes("dompierre") ? "domicile" : "extérieur";

    function getFilters() {
        const boxes = Array.from(document.querySelectorAll(".filter-equipe"));
        let equipes = boxes.filter(cb => cb.checked).map(cb => cb.value);
        if (equipes.length === 0) equipes = boxes.map(cb => cb.value); // rien coché = tout afficher

        const lieuRadio = document.querySelector(".filter-lieu:checked");
        return { equipes, lieu: lieuRadio ? lieuRadio.value : "tous" };
    }

    function rowMatchesFilters(row, filters) {
        if (!row.equipe || !row.adversaire) return false;
        const eq = norm(row.equipe);
        const adv = norm(row.adversaire);

        if (!filters.equipes.some(t => norm(t) === eq || norm(t) === adv)) return false;
        if (filters.lieu !== "tous" && filters.lieu !== getDomExt(row)) return false;
        return true;
    }

    // --- Matchs à venir ---
    async function loadMatchsAvenir() {
        const container = document.querySelector("#avenir .list-group");
        if (!container) return;

        const filters = getFilters();
        const data = sortByDate(await loadData("matchs_avenir"), 1)
            .filter(row => rowMatchesFilters(row, filters));

        if (data.length === 0) {
            container.innerHTML = `
                <div class="bg-light p-3 mt-3 border rounded text-center text-muted">Aucun match à venir</div>`;
            return;
        }

        let currentDate = "";
        const html = [];

        data.forEach(row => {
            if (row.date !== currentDate) {
                currentDate = row.date;
                html.push(`
                    <div class="day-separator mt-4 mb-2">
                        <div class="day-line"></div>
                        <h3 class="day-title h5 text-primary">${escapeHtml(currentDate)}</h3>
                        <div class="day-line"></div>
                    </div>`);
            }
            html.push(`
                <div class="match-card border rounded p-3 mb-2">
                    <h4 class="h6 mb-1">${escapeHtml(row.equipe)} – ${escapeHtml(row.adversaire)}</h4>
                    <p class="mb-1 text-muted">
                        ${escapeHtml(row.heure || "")} — <em>${escapeHtml(row.matchs || "")}</em> — ${getDomExt(row)}
                    </p>
                    <small class="text-secondary">${escapeHtml(row.lieu || "")}</small>
                </div>`);
        });

        container.innerHTML = html.join("");
    }

    // --- Résultats ---
    async function loadResultats() {
        const container = document.querySelector("#resultats .list-group");
        if (!container) return;

        const filters = getFilters();
        const data = sortByDate(await loadData("resultats"), -1)
            .filter(row => rowMatchesFilters(row, filters));

        if (data.length === 0) {
            container.innerHTML = `
                <li class="list-group-item text-center text-muted">Aucun résultat disponible</li>`;
            return;
        }

        let currentDate = "";
        const html = [];

        data.forEach(row => {
            if (row.date !== currentDate) {
                currentDate = row.date;
                html.push(`
                    <div class="bg-light p-2 mt-3 border rounded"><strong>${escapeHtml(currentDate)}</strong></div>`);
            }
            html.push(`
                <div class="list-group-item">
                    <h4 class="h5">${escapeHtml(row.equipe)} ${escapeHtml(row.score || "")} ${escapeHtml(row.adversaire)}</h4>
                    <p>${escapeHtml(row.resume || "")}</p>
                    <small class="text-muted">${getDomExt(row)}</small>
                </div>`);
        });

        container.innerHTML = html.join("");
    }

    // --- Événements (à venir en premier, puis passés) ---
    async function loadEvenements() {
        const container = document.querySelector("#evenements .list-group");
        if (!container) return;

        const data = await loadData("evenements");

        if (data.length === 0) {
            container.innerHTML = `
                <li class="list-group-item text-center text-muted">Aucun événement prévu</li>`;
            return;
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const isUpcoming = r => { const d = parseFrenchDate(r.date); return !d || d >= today; };
        const upcoming = sortByDate(data.filter(isUpcoming), 1);
        const past = sortByDate(data.filter(r => !isUpcoming(r)), -1);

        const renderGroup = (rows) => {
            let currentDate = "";
            return rows.map(row => {
                let out = "";
                if (row.date !== currentDate) {
                    currentDate = row.date;
                    out += `<li class="list-group-item bg-light fw-bold">${escapeHtml(currentDate)}</li>`;
                }
                out += `
                    <li class="list-group-item">
                        <strong>${escapeHtml(row.titre || "")}</strong><br>
                        <div class="event-description">
                            ${makeLinksClickable(row.description || "").replace(/\n/g, "<br>")}
                        </div>
                    </li>`;
                return out;
            }).join("");
        };

        let html = "";
        if (upcoming.length) html += renderGroup(upcoming);
        if (past.length) {
            html += `<li class="list-group-item text-center text-muted mt-3">Événements passés</li>`;
            html += renderGroup(past);
        }
        container.innerHTML = html;
    }

    // --- Classement ---
    async function loadClassement(sheetName, isJeunes = false) {
        const container = document.querySelector("#classement .list-group");
        if (!container) return;

        const data = await loadData(sheetName);

        if (data.length === 0) {
            container.innerHTML = `
                <li class="list-group-item text-center text-danger">Pas de données disponibles pour le moment</li>`;
            return;
        }

        data.sort((a, b) => Number(a.Rang) - Number(b.Rang));

        container.innerHTML = data.map(row => {
            const details = isJeunes ? "" : `<br><small class="text-muted">
                ${escapeHtml(row.MJ || 0)} MJ — ${escapeHtml(row.MG || 0)} MG — ${escapeHtml(row.MP || 0)} MP — ${escapeHtml(row.MB || 0)} MB
            </small>`;
            return `
                <li class="list-group-item d-flex justify-content-between align-items-center">
                    <div><strong>${escapeHtml(row.Rang)}. ${escapeHtml(row.Equipe)}</strong>${details}</div>
                    <span class="badge bg-primary rounded-pill">${escapeHtml(row.Pts || 0)} pts</span>
                </li>`;
        }).join("");
    }

    document.querySelectorAll("[data-classement]").forEach(btn => {
        btn.addEventListener("click", () => {
            const isJeunes = Boolean(btn.closest("#classement-tabs-jeunes"));
            setActiveClassementTab(btn);
            loadClassement(btn.dataset.classement, isJeunes);
        });
    });

    // --- Sections (Matchs à venir / Résultats / Événements / Classement) ---
    const btnFiltres = document.getElementById("btn-filtres");
    const zoneFiltres = document.getElementById("zone-filtres");

    function showSection(sectionId, btn) {
        document.querySelectorAll(".section-content").forEach(sec => sec.style.display = "none");
        const targetSec = document.getElementById(sectionId);
        if (targetSec) targetSec.style.display = "block";

        document.querySelectorAll("main button[data-section]").forEach(b => {
            b.classList.remove("btn-success");
            b.classList.add("btn-outline-success");
        });
        if (btn) {
            btn.classList.remove("btn-outline-success");
            btn.classList.add("btn-success");
        }

        const showFilters = sectionId === "avenir" || sectionId === "resultats";
        if (btnFiltres) btnFiltres.style.display = showFilters ? "inline-block" : "none";
        if (!showFilters && zoneFiltres) zoneFiltres.style.display = "none";

        if (sectionId === "classement") {
            loadClassement("Classement_Excellence", false);
            setActiveClassementTab(document.querySelector('#classement-tabs button[data-classement="Classement_Excellence"]'));
        }
    }

    document.querySelectorAll("main button[data-section]").forEach(btn => {
        btn.addEventListener("click", () => showSection(btn.getAttribute("data-section"), btn));
    });

    const hash = window.location.hash.replace("#", "");
    if (hash) {
        const targetBtn = document.querySelector(`main button[data-section="${hash}"]`);
        if (targetBtn) showSection(hash, targetBtn);
    }

    // --- Filtres ---
    document.querySelectorAll(".filter-equipe, .filter-lieu").forEach(input => {
        input.addEventListener("change", () => {
            loadMatchsAvenir();
            loadResultats();
        });
    });

    if (btnFiltres && zoneFiltres) {
        btnFiltres.addEventListener("click", () => {
            zoneFiltres.style.display = zoneFiltres.style.display === "block" ? "none" : "block";
        });
    }

    const resetFiltres = document.getElementById("reset-filtres");
    if (resetFiltres) {
        resetFiltres.addEventListener("click", (e) => {
            e.preventDefault();
            document.querySelectorAll(".filter-equipe").forEach(cb => { cb.checked = false; });
            const lieuTous = document.querySelector('input[name="filter-lieu"][value="tous"]');
            if (lieuTous) lieuTous.checked = true;
            loadMatchsAvenir();
            loadResultats();
        });
    }

    // --- Images des cartes (modal Bootstrap) ---
    document.querySelectorAll(".card-img-top").forEach(img => {
        if (!img.src || img.src.trim() === "") return;
        img.style.cursor = "pointer";
        img.setAttribute("data-bs-toggle", "modal");
        img.setAttribute("data-bs-target", "#imageModal"); 
        img.addEventListener("click", () => {
            const modalImg = document.getElementById("modalImage");
            if (modalImg) modalImg.src = img.src;
        });
    });

    // --- Chargement initial ---
    loadMatchsAvenir();
    loadResultats();
    loadEvenements();
    if (document.getElementById("classement")) {
        loadClassement("Classement_Excellence", false);
        setActiveClassementTab(document.querySelector('#classement-tabs button[data-classement="Classement_Excellence"]'));
    }
});