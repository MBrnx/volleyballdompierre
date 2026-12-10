// =====================================================================
// script-equipe.js — pages d'équipe (equipes/*.html)
// Nécessite script.js chargé avant (SHEET_ID, escapeHtml, loadData, VBD.openLightbox)
// =====================================================================

document.addEventListener("DOMContentLoaded", async () => {

    const teamElement = document.getElementById("team-name");
    if (!teamElement || !teamElement.dataset.team) return; // pas une page d'équipe

    const team = teamElement.dataset.team.trim();

    // --- Photo d'équipe : lightbox partagée avec script.js ---
    const teamPhoto = document.getElementById("team-photo");
    if (teamPhoto && window.VBD && typeof window.VBD.openLightbox === "function") {
        teamPhoto.style.cursor = "pointer";
        teamPhoto.addEventListener("click", () => window.VBD.openLightbox(teamPhoto.src));
    }

    // --- Joueurs ---
    const players = await loadData("joueurs");
    const teamPlayers = players.filter(p => String(p.equipe || "").trim() === team);

    const list = document.getElementById("players-list");
    if (list) {
        if (teamPlayers.length === 0) {
            list.innerHTML = "<li>Aucun joueur répertorié</li>";
        } else {
            list.innerHTML = teamPlayers.map(p => `
                <li>
                    <strong>${escapeHtml(p.numero || "-")}</strong> — ${escapeHtml(p.nom)} (${escapeHtml(p.poste || "N/C")})
                </li>`).join("");
        }
    }

    // --- Résultats : victoires / défaites ---
    const results = await loadData("resultats");

    let wins = 0;
    let losses = 0;

    results.forEach(r => {
        const left = String(r.equipe || "").trim();
        const right = String(r.adversaire || "").trim();
        if (!r.score || (left !== team && right !== team)) return;

        // Normalisation du score (3-0, 3/0, 3−0, 3 – 0, 3:0…)
        const scoreStr = String(r.score)
            .replace(/[−–—]/g, "-")
            .replace("/", "-")
            .replace(":", "-")
            .replace(/\s+/g, "");

        const score = scoreStr.split("-").map(n => parseInt(n, 10));
        if (score.length !== 2 || isNaN(score[0]) || isNaN(score[1])) return;

        const teamIsLeft = left === team;
        const us = teamIsLeft ? score[0] : score[1];
        const them = teamIsLeft ? score[1] : score[0];

        if (us > them) wins++;
        else if (us < them) losses++;
    });

    const matches = wins + losses;
    const winrate = matches > 0 ? Math.round((wins / matches) * 100) : 0;

    const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    };

    setText("matches", matches);
    setText("wins", wins);
    setText("losses", losses);
    setText("winrate", winrate + "%");

    const coach = (teamPlayers.length > 0 && teamPlayers[0].coach) ? teamPlayers[0].coach : "Non renseigné";
    setText("coach", coach);
});