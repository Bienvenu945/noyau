import express, { type Request, type Response } from "express";
import { noyau } from "./src/noyau/index.js";

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const APP_NAME = process.env.APP_NAME?.trim() || noyau.name;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    package: noyau.name,
    version: noyau.version,
  });
});

app.get("/api/noyau", (_req: Request, res: Response) => {
  res.json({
    appName: APP_NAME,
    name: noyau.name,
    version: noyau.version,
    description: noyau.description,
    wave: noyau.wave,
    nextWave: noyau.nextWave,
    modules: noyau.modules,
  });
});

app.all("/api/v1", (_req: Request, res: Response) => {
  res.status(501).json({
    error: "Not yet migrated",
    detail: "Les routes /api/v1 sont prévues en V0.6 — API.",
  });
});

app.all("/api/v1/*", (_req: Request, res: Response) => {
  res.status(501).json({
    error: "Not yet migrated",
    detail: "Les routes /api/v1 sont prévues en V0.6 — API.",
  });
});

app.get("/", (_req: Request, res: Response) => {
  const modulesHtml = noyau.modules
    .map(
      (mod) => `
      <li>
        <code>noyau.${escapeHtml(mod.name)}</code> — ${escapeHtml(mod.description)}
      </li>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(APP_NAME)} — ${escapeHtml(noyau.version)}</title>
    <meta name="description" content="${escapeHtml(noyau.description)}" />
    <meta property="og:title" content="${escapeHtml(APP_NAME)}" />
    <meta property="og:description" content="${escapeHtml(noyau.description)}" />
    <style>
      body {
        font-family: system-ui, -apple-system, sans-serif;
        max-width: 720px;
        margin: 3rem auto;
        padding: 0 1.25rem;
        line-height: 1.5;
        color: #18181b;
        background: #fafafa;
      }
      h1 { margin-bottom: 0.25rem; }
      .meta { color: #52525b; margin-top: 0; }
      section {
        background: #fff;
        border: 1px solid #e4e4e7;
        border-radius: 6px;
        padding: 1rem 1.25rem;
        margin-top: 1.25rem;
      }
      h2 { font-size: 1rem; margin-top: 0; }
      ul { padding-left: 1.25rem; margin-bottom: 0; }
      li { margin-bottom: 0.5rem; }
      li:last-child { margin-bottom: 0; }
      code {
        background: #f4f4f5;
        padding: 0.12rem 0.35rem;
        border-radius: 4px;
        font-size: 0.92em;
      }
      a { color: #2563eb; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(APP_NAME)}</h1>
    <p class="meta">${escapeHtml(noyau.description)} · v${escapeHtml(noyau.version)} · ${escapeHtml(noyau.wave)}</p>

    <section>
      <h2>Modules du paquet</h2>
      <ul>${modulesHtml}
      </ul>
    </section>

    <section>
      <h2>Points d'accès</h2>
      <ul>
        <li><a href="/api/health"><code>GET /api/health</code></a> — Vérification du serveur</li>
        <li><a href="/api/noyau"><code>GET /api/noyau</code></a> — Métadonnées et structure du noyau</li>
        <li><code>/api/v1/*</code> — Non implémenté (501, prévu en V0.6)</li>
      </ul>
    </section>

    <section>
      <h2>Prochaine étape (feuille de route)</h2>
      <p style="margin-bottom:0">${escapeHtml(noyau.nextWave)}</p>
    </section>
  </body>
</html>`;

  res.status(200).type("html").send(html);
});

app.listen(PORT, HOST, () => {
  console.log(`${APP_NAME} v${noyau.version} listening on http://${HOST}:${PORT}`);
});
