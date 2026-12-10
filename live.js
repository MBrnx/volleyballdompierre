/**
 * live.js — Dynamic score fetching & YouTube live streams
 * Volleyball Dompierre-sur-Helpe
 */

// 1. DÉFINITION DES ÉQUIPES ET DÉDUCTIONS DES CLÉS WORKER
const CHANNELS = [
    { id: "UC5s-uZuZifwvuuVujHY6ePQ", name: "Sénior A",           key: "senior-a", url: "https://www.youtube.com/@VolleyBallDompierresurHelpeA" },
    { id: "UC2ZTwbLwwcxfIThKBoJGc7g", name: "Sénior B",           key: "senior-b", url: "https://www.youtube.com/@VolleyBallDompierresurHelpeB" },
    { id: "UCRk46QoaBZQPx38D1YX5UVA", name: "Sénior C",           key: "senior-c", url: "https://www.youtube.com/@VolleyBallDompierresurHelpeC" },
    { id: "UCYG_J9PXD-oR5vzEMb8SW6g", name: "Sénior D",           key: "senior-d", url: "https://www.youtube.com/@VolleyBallDompierresurHelpeD" },
    { id: "UCfSWqmK7M_fRx67tOPLq7XQ", name: "Sénior Féminines A", key: "femmes-a", url: "https://www.youtube.com/@VolleyBallDompierresurHelpeFeA" },
    { id: "UCYj7-P4c4AvRp4p0WgSmuhA", name: "Sénior Féminines B", key: "femmes-b", url: "https://www.youtube.com/@VolleyBallDompierresurHelpeFeB" }
];

// Pour la production (désactiver les vidéos de test) :
const FALLBACK_TEST_LIVES = [];

const WORKER_URL = "https://ytb-vbd.wild-rice-d0a1.workers.dev";

function escHtml(v) {
    return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function resetOverlay() {
    const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    set("score-home", "0");
    set("score-away", "0");
    set("away-name", "Adversaire");
    set("set-info", "Set 1");
    set("sets-score", "(0 - 0)");
}

// Variables globales (AUCUNE ÉQUIPE SÉLECTIONNÉE PAR DÉFAUT)
let currentVideoId = null;
let currentMatchKey = null; 

// 2. UTILITAIRES
function embedUrl(videoId) {
    return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&rel=0&enablejsapi=1&fs=0`;
}

// 3. GÉNÉRATION DE LA GRILLE DES CHAÎNES
function buildChannelLinks() {
    const grid = document.getElementById("channels-grid");
    if (!grid) return;

    grid.innerHTML = "";
    CHANNELS.forEach(ch => {
        const a = document.createElement("a");
        a.href = ch.url;
        a.target = "_blank";
        a.rel = "noopener";
        a.className = "channel-link";
        a.innerHTML = `
            <svg class="yt-icon" width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8z" fill="#FF0000"/>
                <path d="M9.7 15.5l6.3-3.5-6.3-3.5v7z" fill="#fff"/>
            </svg>
            ${ch.name}
        `;
        grid.appendChild(a);
    });
}

// 4. CHARGEMENT ET BASCULEMENT DE FLUX EN DIRECT
function loadMain(videoId, teamName, channelId) {
    currentVideoId = videoId;

    // Résolution précise de la clé KV
    const foundChannel = CHANNELS.find(c => c.id === channelId);
    if (foundChannel) {
        currentMatchKey = foundChannel.key;
    } else {
        const matchByName = CHANNELS.find(c => c.name.toLowerCase() === teamName.toLowerCase());
        currentMatchKey = matchByName ? matchByName.key : null;
    }

    const mainPlayer = document.getElementById("main-player");
    const mainTeamName = document.getElementById("main-team-name");

    if (mainPlayer) {
        mainPlayer.src = embedUrl(videoId);
    }
    if (mainTeamName) {
        mainTeamName.textContent = teamName;
    }

    // Mise à jour visuelle des vignettes
    document.querySelectorAll(".thumb-card").forEach(card => {
        card.classList.toggle("active", card.dataset.videoId === videoId);
    });

    resetOverlay();

    // Interrogation immédiate du Worker si une clé est valide
    if (currentMatchKey) {
        fetchLiveScore();
    }
}

// 5. AFFICHAGE DES VIGNETTES MULTI-LIVES
function buildThumbs(lives) {
    const container = document.getElementById("thumbs-container");
    if (!container) return;

    container.innerHTML = "";

    lives.forEach(live => {
        const card = document.createElement("div");
        card.className = "thumb-card" + (live.videoId === currentVideoId ? " active" : "");
        card.dataset.videoId = live.videoId;

        const defaultThumb = `https://img.youtube.com/vi/${encodeURIComponent(live.videoId)}/hqdefault.jpg`;
        const svgFallback = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='90' viewBox='0 0 120 90'><rect width='100%' height='100%' fill='%23222'/><text x='50%' y='50%' fill='%23fff' font-size='12' text-anchor='middle' dy='.3em'>LIVE VBD</text></svg>";

        card.innerHTML = `
            <div class="thumb-img-wrap">
                <img src="${defaultThumb}" onerror="this.onerror=null; this.src='${svgFallback}';" alt="Live ${escHtml(live.teamName)}" loading="lazy">
                <div class="thumb-play-icon">▶</div>
                <div class="thumb-en-cours">EN COURS</div>
            </div>
            <div class="thumb-label" style="padding: 6px; font-size: 0.85rem; text-align: center;">
                <span>${escHtml(live.teamName)}</span>
            </div>
        `;

        card.addEventListener("click", () => loadMain(live.videoId, live.teamName, live.channelId));
        container.appendChild(card);
    });
}

async function checkAllLives() {
    // Vérification de sécurité au cas où la variable ne serait pas déclarée
    const fallbackList = (typeof FALLBACK_TEST_LIVES !== "undefined") ? FALLBACK_TEST_LIVES : [];

    try {
        const res = await fetch(WORKER_URL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        let rawLives = data.lives || [];

        // Injection des vidéos de test uniquement si la liste de fallback contient des éléments
        if (rawLives.length === 0 && fallbackList.length > 0) {
            rawLives = fallbackList;
        }

        return rawLives.map(live => {
            const channelMatch = CHANNELS.find(c => c.id === live.channelId);
            return {
                videoId: live.videoId,
                channelId: live.channelId,
                teamName: channelMatch ? channelMatch.name : (live.channelName || "Équipe Dompierre")
            };
        });

    } catch (e) {
        console.warn("Aucun live détecté ou Worker indisponible. Passage sur le mode secours.", e);

        return fallbackList.map(live => {
            const channelMatch = CHANNELS.find(c => c.id === live.channelId);
            return {
                videoId: live.videoId,
                channelId: live.channelId,
                teamName: channelMatch ? channelMatch.name : "Équipe Dompierre (Test)"
            };
        });
    }
}

// 7. GESTION DU OVERLAY SCORE SÉCURISÉ
function updateOverlay(data) {
    if (!data || typeof data !== 'object') return;

    const scoreHomeEl = document.getElementById("score-home");
    const scoreAwayEl = document.getElementById("score-away");
    const awayNameEl  = document.getElementById("away-name");
    const setInfoEl   = document.getElementById("set-info");
    const setsScoreEl = document.getElementById("sets-score");

    if (scoreHomeEl && Number.isInteger(data.homeScore)) {
        scoreHomeEl.textContent = data.homeScore;
    }
    if (scoreAwayEl && Number.isInteger(data.awayScore)) {
        scoreAwayEl.textContent = data.awayScore;
    }
    if (awayNameEl && data.awayName) {
        awayNameEl.textContent = data.awayName;
    }
    if (setInfoEl && data.currentSet !== undefined) {
        setInfoEl.textContent = `Set ${data.currentSet}`;
    }
    if (setsScoreEl && data.setsSummary) {
        setsScoreEl.textContent = `(${data.setsSummary})`;
    }
}

async function fetchLiveScore() {
    if (!currentMatchKey) return; // Bloque toute requête infondée

    try {
        const response = await fetch(`${WORKER_URL}/score?match=${currentMatchKey}`);
        if (!response.ok) return;

        const data = await response.json();
        if (!data || typeof data !== "object" || Object.keys(data).length === 0) {
            resetOverlay();
        } else {
            updateOverlay(data);
        }
    } catch (error) {
        // Silencieux pour préserver la vidéo
    }
}

// Fonctions de gestion du plein écran hybride (PC / Android / iOS)
function enableCssFullscreen(container) {
    container.classList.add("live-fullscreen-active");
    document.body.classList.add("no-scroll");
}

function disableCssFullscreen(container) {
    container.classList.remove("live-fullscreen-active");
    document.body.classList.remove("no-scroll");
}

function toggleFullscreen(container) {
    const isNativeFs = document.fullscreenElement || document.webkitFullscreenElement;
    const isCssFs = container.classList.contains("live-fullscreen-active");

    if (!isNativeFs && !isCssFs) {
        if (container.requestFullscreen) {
            container.requestFullscreen().catch(() => enableCssFullscreen(container));
        } else if (container.webkitRequestFullscreen) {
            container.webkitRequestFullscreen();
        } else {
            enableCssFullscreen(container);
        }
    } else {
        if (document.exitFullscreen && isNativeFs) {
            document.exitFullscreen().catch(() => disableCssFullscreen(container));
        } else if (document.webkitExitFullscreen && isNativeFs) {
            document.webkitExitFullscreen();
        }
        disableCssFullscreen(container);
    }
}

// 8. INITIALISATION GLOBALE DU MODULE
async function initLiveModule() {
    buildChannelLinks();

    const videoContainer = document.getElementById("video-container");
    const fullscreenBtn  = document.getElementById("fullscreen-btn");

    if (fullscreenBtn && videoContainer) {
        fullscreenBtn.addEventListener("click", () => {
            toggleFullscreen(videoContainer);
        });

        // Réinitialisation si la sortie du plein écran se fait par un geste système
        document.addEventListener("fullscreenchange", () => {
            if (!document.fullscreenElement) disableCssFullscreen(videoContainer);
        });
        document.addEventListener("webkitfullscreenchange", () => {
            if (!document.webkitDisplayingFullscreen && !document.webkitFullscreenElement) {
                disableCssFullscreen(videoContainer);
            }
        });
    }

    const lives = await checkAllLives();

    const loader = document.getElementById("live-loading");
    if (loader) loader.style.display = "none";

    if (lives.length === 0) {
        const noLiveSec = document.getElementById("no-live-section");
        if (noLiveSec) noLiveSec.style.display = "block";
        return;
    }

    const liveSec = document.getElementById("live-section");
    if (liveSec) liveSec.style.display = "block";

    const countLabel = document.getElementById("live-count-label");
    if (countLabel) {
        countLabel.textContent = lives.length === 1
            ? "1 équipe en direct"
            : `${lives.length} équipes en direct simultanément`;
    }

    // Chargement dynamique (définit la vraie clé d'équipe)
    loadMain(lives[0].videoId, lives[0].teamName, lives[0].channelId);

    if (lives.length > 1) {
        buildThumbs(lives);
        const thumbsContainer = document.getElementById("thumbs-container");
        if (thumbsContainer) thumbsContainer.style.display = "flex";
    }

    // Rafraîchissement automatique (en pause si l'onglet est masqué)
    let pollTimer = null;
    const startPolling = () => { if (!pollTimer) pollTimer = setInterval(fetchLiveScore, 5000); };
    const stopPolling  = () => { clearInterval(pollTimer); pollTimer = null; };

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopPolling();
        else { fetchLiveScore(); startPolling(); }
    });
    startPolling();
    }

// Démarrage sécurisé
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLiveModule);
} else {
    initLiveModule();
}
