import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";

// build.format "file" => mêmes URLs qu'avant (/equipe.html, /equipes/SeniorA.html…) : pas de perte de référencement
export default defineConfig({
  site: "https://volleyballdompierre.fr",
  build: { format: "file" },
  integrations: [sitemap()],
  vite: { plugins: [tailwindcss()] },
});
