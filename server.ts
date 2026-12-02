/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

import { DEFAULT_CONSTANT_LISTS, ConstantLists } from "./src/domain/constants";

async function startServer() {
  const app = express();
  const PORT = 3000;
  const DATA_DIR = process.cwd();
  const OFFERS_FILE = path.join(DATA_DIR, "offers.json");
  const CONSTANTS_FILE = path.join(DATA_DIR, "constants.json");
  const TEMPLATES_FILE = path.join(DATA_DIR, "templates.json");

  // Middlewares
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Helper: Safe JSON file read/write
  function readJsonFile<T>(filePath: string, fallback: T): T {
    try {
      if (!fs.existsSync(filePath)) {
        return fallback;
      }
      const data = fs.readFileSync(filePath, "utf-8");
      if (!data.trim()) {
        return fallback;
      }
      return JSON.parse(data) as T;
    } catch (error) {
      console.error(`Error reading ${path.basename(filePath)}, returning fallback:`, error);
      return fallback;
    }
  }

  function writeJsonFile(filePath: string, payload: unknown): boolean {
    try {
      fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), "utf-8");
      return true;
    } catch (error) {
      console.error(`Error writing ${path.basename(filePath)}:`, error);
      return false;
    }
  }

  function readOffers(): any[] {
    const parsed = readJsonFile<unknown>(OFFERS_FILE, []);
    return Array.isArray(parsed) ? parsed : [];
  }

  function writeOffers(offers: any[]): boolean {
    return writeJsonFile(OFFERS_FILE, offers);
  }

  function readConstants(): ConstantLists {
    const stored = readJsonFile<Partial<ConstantLists>>(CONSTANTS_FILE, {});
    return {
      ...DEFAULT_CONSTANT_LISTS,
      ...(stored && typeof stored === "object" ? stored : {}),
    };
  }

  function readTemplates(): Record<string, any> {
    const stored = readJsonFile<Record<string, any>>(TEMPLATES_FILE, {});
    return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  }

  // Lazy initialized Gemini Client
  let aiInstance: GoogleGenAI | null = null;
  function getGemini(): GoogleGenAI {
    if (!aiInstance) {
      const key = process.env.GEMINI_API_KEY;
      if (!key) {
        throw new Error("GEMINI_API_KEY environment variable is required but missing");
      }
      aiInstance = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    }
    return aiInstance;
  }

  // --- API ENDPOINTS ---

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // Get all offers
  app.get("/api/offers", (req, res) => {
    const offers = readOffers();
    res.json(offers);
  });

  // Get single offer by ID
  app.get("/api/offers/:id", (req, res) => {
    const offers = readOffers();
    const offer = offers.find((o) => o.id === req.params.id);
    if (!offer) {
      return res.status(404).json({ error: "Nie znaleziono oferty o podanym ID." });
    }
    res.json(offer);
  });

  // Create or Update offer
  app.post("/api/offers", (req, res) => {
    const newOffer = req.body;
    if (!newOffer || typeof newOffer !== "object" || typeof newOffer.id !== "string" || !newOffer.id.trim()) {
      return res.status(400).json({ error: "Błędne dane oferty. Wymagane poprawne ID." });
    }

    const offers = readOffers();
    const existingIndex = offers.findIndex((o) => o.id === newOffer.id);

    if (existingIndex >= 0) {
      offers[existingIndex] = { ...offers[existingIndex], ...newOffer };
    } else {
      offers.unshift(newOffer);
    }

    const success = writeOffers(offers);
    if (!success) {
      return res.status(500).json({ error: "Nie udało się zapisać oferty w bazie danych." });
    }

    res.json({ status: "success", offer: newOffer });
  });

  // Delete offer
  app.delete("/api/offers/:id", (req, res) => {
    const id = req.params.id;
    const offers = readOffers();
    const filteredOffers = offers.filter((o) => o.id !== id);

    if (offers.length === filteredOffers.length) {
      return res.status(404).json({ error: "Nie znaleziono oferty o podanym ID." });
    }

    const success = writeOffers(filteredOffers);
    if (!success) {
      return res.status(500).json({ error: "Nie udało się skasować oferty z bazy danych." });
    }

    res.json({ status: "deleted", id });
  });

  // Get ENCO dictionaries / constant lists
  app.get("/api/constants", (req, res) => {
    res.json(readConstants());
  });

  // Save ENCO dictionaries / constant lists
  app.put("/api/constants", (req, res) => {
    const payload = req.body;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return res.status(400).json({ error: "Nieprawidłowy format słowników ENCO." });
    }

    const sanitized: ConstantLists = { ...DEFAULT_CONSTANT_LISTS };
    for (const key of Object.keys(DEFAULT_CONSTANT_LISTS) as Array<keyof ConstantLists>) {
      if (Array.isArray(payload[key])) {
        sanitized[key] = payload[key]
          .filter((item: unknown): item is string => typeof item === "string")
          .map((item: string) => item.trim())
          .filter(Boolean);
      }
    }

    if (!writeJsonFile(CONSTANTS_FILE, sanitized)) {
      return res.status(500).json({ error: "Nie udało się zapisać słowników ENCO." });
    }
    res.json(sanitized);
  });

  // Get saved ENCO offer templates
  app.get("/api/templates", (req, res) => {
    res.json(readTemplates());
  });

  // Save or update ENCO offer template by key
  app.put("/api/templates", (req, res) => {
    const { key, template } = req.body || {};
    if (typeof key !== "string" || !key.trim() || !template || typeof template !== "object") {
      return res.status(400).json({ error: "Wymagana nazwa szablonu oraz jego dane." });
    }
    const templates = readTemplates();
    templates[key.trim()] = template;
    if (!writeJsonFile(TEMPLATES_FILE, templates)) {
      return res.status(500).json({ error: "Nie udało się zapisać szablonu na serwerze." });
    }
    res.json({ status: "success", templates });
  });

  // Delete template by key
  app.delete("/api/templates/:key", (req, res) => {
    const key = req.params.key;
    const templates = readTemplates();
    if (!(key in templates)) {
      return res.status(404).json({ error: "Nie znaleziono szablonu." });
    }
    delete templates[key];
    if (!writeJsonFile(TEMPLATES_FILE, templates)) {
      return res.status(500).json({ error: "Nie udało się usunąć szablonu." });
    }
    res.json({ status: "deleted", key, templates });
  });

  // Optimize text using Gemini AI
  app.post("/api/gemini/enhance", async (req, res) => {
    const { text, context } = req.body || {};
    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Brak tekstu do ulepszenia." });
    }

    try {
      const ai = getGemini();
      const systemPrompt = `Jesteś doświadczonym inżynierem elektroenergetykiem i ekspertem technicznym w firmie ENCO Sp. z o.o., specjalizującym się w stacjach transformatorowych NZ/BEK oraz osprzęcie średniego i niskiego napięcia.
Twoim jedynym zadaniem jest zredagowanie, ulepszenie stylistyczne i techniczne opisu podanego przez użytkownika.
Spraw, by tekst brzmiał profesjonalnie, czytelnie, oficjalnie i precyzyjnie technicznie. Zachowaj formę zwięzłych punktów, jeśli wejściem były punkty.
NIGDY nie zmieniaj ani nie usuwaj podanych danych liczbowych, wymiarów (np. metrów, milimetrów, ton, parametrów elektrycznych kV, A, kA, REI itp.), ale sformatuj je pięknie dla polskiego klienta energetycznego.
Zwróć TYLKO zredagowany tekst, bez żadnych zdań wstępnych typu 'Oto poprawiona wersja', bez komentarzy i wyjaśnień.`;

      const contents = `Przekształć poniższy opis na profesjonalną prozę techniczną oferty handlowej stacji transformatorowych ENCO:
"${text.trim()}"
${typeof context === "string" && context.trim() ? `Lokalizacja tego pola w ofercie: ${context.trim()}` : ""}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction: systemPrompt,
        },
      });

      const enhancedText = (response.text || "").trim();
      if (!enhancedText) {
        return res.status(502).json({ error: "Model AI nie zwrócił treści." });
      }
      res.json({ enhancedText });
    } catch (error: any) {
      const message = error?.message || "Nie udało się połączyć z usługą AI.";
      const isMissingKey = message.includes("GEMINI_API_KEY");
      res.status(isMissingKey ? 503 : 500).json({
        error: isMissingKey
          ? "Brak skonfigurowanego klucza GEMINI_API_KEY w Settings > Secrets."
          : `Błąd usługi AI: ${message}`,
      });
    }
  });

  // Catch non-existent /api routes before Vite middleware takes over
  app.use("/api/*", (req, res) => {
    res.status(404).json({ error: `Nie znaleziono ścieżki API: ${req.originalUrl}` });
  });

  // Global API error handler ensuring JSON responses instead of HTML error pages
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path && req.path.startsWith("/api")) {
      console.error("API Error caught:", err);
      const statusCode = err.status || err.statusCode || 500;
      return res.status(statusCode).json({
        error: err.message || "Wystąpił błąd serwera podczas przetwarzania żądania API."
      });
    }
    next(err);
  });

  // --- VITE DEV / PRODUCTION STATIC HANDLING ---
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode with Vite Middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode serving built files...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server runs as container ingress on port ${PORT}`);
    console.log(`Offers active Database file: ${OFFERS_FILE}`);
  });
}

startServer().catch((err) => {
  console.error("FATAL: Failed to start backend server:", err);
  process.exit(1);
});
