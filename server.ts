/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

import { ConstantLists } from "./src/domain/constants";
import {
  deleteFavoriteRecord as storageDeleteFavorite,
  ensureStorageInitialized,
  exportFullBackup,
  getStorageInfo,
  patchFavoriteRecord as storagePatchFavorite,
  readAuthorizers as storageReadAuthorizers,
  readClients as storageReadClients,
  readConstants as storageReadConstants,
  readFavorites as storageReadFavorites,
  readOffers as storageReadOffers,
  readPatterns as storageReadPatterns,
  readTemplates as storageReadTemplates,
  resetPatternRecord as storageResetPattern,
  resolveStoragePaths,
  restoreFullBackup,
  sanitizeConstantsPayload,
  savePatternRecord as storageSavePattern,
  sortAuthorizersAlphabetically,
  sortClientsAlphabetically,
  upsertFavoriteRecord as storageUpsertFavorite,
  writeAuthorizers as storageWriteAuthorizers,
  writeClients as storageWriteClients,
  writeConstants as storageWriteConstants,
  writeOffers as storageWriteOffers,
  writeTemplates as storageWriteTemplates,
} from "./src/server/dataStorage";
import { PatternStationType } from "./src/domain/types";

async function startServer() {
  const app = express();
  const PORT = 3000;
  const storagePaths = resolveStoragePaths();
  ensureStorageInitialized(storagePaths);

  // Middlewares
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  const readOffers = () => storageReadOffers(storagePaths);
  const writeOffers = (offers: any[]) => storageWriteOffers(storagePaths, offers);
  const readConstants = (): ConstantLists => storageReadConstants(storagePaths);
  const readTemplates = () => storageReadTemplates(storagePaths);
  const readClients = () => storageReadClients(storagePaths);
  const readAuthorizers = () => storageReadAuthorizers(storagePaths);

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

  // Patch offer metadata (e.g. independent offerName)
  app.patch("/api/offers/:id", (req, res) => {
    const id = req.params.id;
    const body = req.body;
    if (!body || typeof body !== "object") {
      return res.status(400).json({ error: "Nieprawidłowe dane aktualizacji oferty." });
    }

    const offers = readOffers();
    const existingIndex = offers.findIndex((o) => o.id === id);
    if (existingIndex < 0) {
      return res.status(404).json({ error: "Nie znaleziono oferty o podanym ID." });
    }

    const rawName = typeof body.offerName === "string" ? body.offerName.trim() : "";
    if ("offerName" in body && !rawName) {
      return res.status(400).json({ error: "Nazwa oferty nie może być pusta." });
    }

    const updated = {
      ...offers[existingIndex],
      ...(rawName ? { offerName: rawName } : {}),
      updatedAt: new Date().toISOString(),
    };
    offers[existingIndex] = updated;

    const success = writeOffers(offers);
    if (!success) {
      return res.status(500).json({ error: "Nie udało się zapisać nazwy oferty." });
    }

    res.json({ status: "success", offer: updated });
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

    const sanitized = sanitizeConstantsPayload(payload);
    if (!storageWriteConstants(storagePaths, sanitized)) {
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
    if (!storageWriteTemplates(storagePaths, templates)) {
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
    if (!storageWriteTemplates(storagePaths, templates)) {
      return res.status(500).json({ error: "Nie udało się usunąć szablonu." });
    }
    res.json({ status: "deleted", key, templates });
  });

  // Get all clients
  app.get("/api/clients", (req, res) => {
    res.json(readClients());
  });

  // Create or update client record
  app.post("/api/clients", (req, res) => {
    const raw = req.body;
    if (!raw || typeof raw !== "object" || typeof raw.nazwa !== "string" || !raw.nazwa.trim()) {
      return res.status(400).json({ error: "Nazwa firmy klienta jest wymagana." });
    }

    const clients = readClients();
    const incomingId = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : "";
    const record = {
      id: incomingId || `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      nazwa: raw.nazwa.trim(),
      adres: String(raw.adres || "").trim(),
      miejscowosc_kod: String(raw.miejscowosc_kod || "").trim(),
      nip: String(raw.nip || "").trim(),
      osoba_kontaktowa: String(raw.osoba_kontaktowa || "").trim(),
      stanowisko: String(raw.stanowisko || "").trim(),
      telefon: String(raw.telefon || "").trim(),
      email: String(raw.email || "").trim(),
      notatki: String(raw.notatki || "").trim(),
      updatedAt: new Date().toISOString(),
    };

    const existingIndex = clients.findIndex((c) => c.id === record.id);
    if (existingIndex >= 0) {
      clients[existingIndex] = record;
    } else {
      clients.push(record);
    }

    const sorted = sortClientsAlphabetically(clients);
    if (!storageWriteClients(storagePaths, sorted)) {
      return res.status(500).json({ error: "Nie udało się zapisać klienta w bazie." });
    }

    res.json({ status: "success", client: record, clients: sorted });
  });

  // Delete client record
  app.delete("/api/clients/:id", (req, res) => {
    const id = req.params.id;
    const clients = readClients();
    const filtered = clients.filter((c) => c.id !== id);
    if (clients.length === filtered.length) {
      return res.status(404).json({ error: "Nie znaleziono klienta o podanym ID." });
    }
    const sorted = sortClientsAlphabetically(filtered);
    if (!storageWriteClients(storagePaths, sorted)) {
      return res.status(500).json({ error: "Nie udało się usunąć klienta z bazy." });
    }
    res.json({ status: "deleted", id, clients: sorted });
  });

  // Get all authorizers
  app.get("/api/authorizers", (req, res) => {
    res.json(readAuthorizers());
  });

  // Create or update authorizer record
  app.post("/api/authorizers", (req, res) => {
    const raw = req.body;
    if (
      !raw ||
      typeof raw !== "object" ||
      typeof raw.imie_nazwisko !== "string" ||
      !raw.imie_nazwisko.trim()
    ) {
      return res.status(400).json({ error: "Imię i nazwisko osoby autoryzującej jest wymagane." });
    }

    const authorizers = readAuthorizers();
    const incomingId = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : "";
    const record = {
      id: incomingId || `auth-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      imie_nazwisko: raw.imie_nazwisko.trim(),
      stanowisko: String(raw.stanowisko || "").trim(),
      telefon: String(raw.telefon || "").trim(),
      email: String(raw.email || "").trim(),
      notatki: String(raw.notatki || "").trim(),
      updatedAt: new Date().toISOString(),
    };

    const existingIndex = authorizers.findIndex((a) => a.id === record.id);
    if (existingIndex >= 0) {
      authorizers[existingIndex] = record;
    } else {
      authorizers.push(record);
    }

    const sorted = sortAuthorizersAlphabetically(authorizers);
    if (!storageWriteAuthorizers(storagePaths, sorted)) {
      return res.status(500).json({ error: "Nie udało się zapisać osoby autoryzującej w bazie." });
    }

    res.json({ status: "success", authorizer: record, authorizers: sorted });
  });

  // Delete authorizer record
  app.delete("/api/authorizers/:id", (req, res) => {
    const id = req.params.id;
    const authorizers = readAuthorizers();
    const filtered = authorizers.filter((a) => a.id !== id);
    if (authorizers.length === filtered.length) {
      return res.status(404).json({ error: "Nie znaleziono osoby autoryzującej o podanym ID." });
    }
    const sorted = sortAuthorizersAlphabetically(filtered);
    if (!storageWriteAuthorizers(storagePaths, sorted)) {
      return res.status(500).json({ error: "Nie udało się usunąć osoby autoryzującej z bazy." });
    }
    res.json({ status: "deleted", id, authorizers: sorted });
  });

  // Get all favorite station configurations (NZ / BEK)
  app.get("/api/favorites", (req, res) => {
    res.json(storageReadFavorites(storagePaths));
  });

  // Create or update a favorite station configuration
  app.post("/api/favorites", (req, res) => {
    try {
      const result = storageUpsertFavorite(storagePaths, req.body);
      res.json({ status: "success", favorite: result.favorite, favorites: result.favorites });
    } catch (err: any) {
      res.status(400).json({
        error: err?.message || "Nie udało się zapisać ulubionej konfiguracji.",
      });
    }
  });

  // Update, rename, edit config, or toggle default on an existing favorite
  app.patch("/api/favorites/:id", (req, res) => {
    try {
      const result = storagePatchFavorite(storagePaths, req.params.id, req.body);
      if (!result) {
        return res.status(404).json({ error: "Nie znaleziono ulubionej konfiguracji o podanym ID." });
      }
      res.json({ status: "success", favorite: result.favorite, favorites: result.favorites });
    } catch (err: any) {
      res.status(400).json({
        error: err?.message || "Nie udało się zaktualizować ulubionej konfiguracji.",
      });
    }
  });

  // Delete a favorite station configuration
  app.delete("/api/favorites/:id", (req, res) => {
    try {
      const remaining = storageDeleteFavorite(storagePaths, req.params.id);
      if (!remaining) {
        return res.status(404).json({ error: "Nie znaleziono ulubionej konfiguracji o podanym ID." });
      }
      res.json({ status: "deleted", id: req.params.id, favorites: remaining });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || "Nie udało się usunąć ulubionej konfiguracji.",
      });
    }
  });

  // Get central NZ / BEK / ZKSN document & station patterns
  app.get("/api/patterns", (req, res) => {
    res.json(storageReadPatterns(storagePaths));
  });

  // Save a single NZ, BEK, or ZKSN pattern independently
  app.put("/api/patterns/:type", (req, res) => {
    const rawType = String(req.params.type || "").toUpperCase();
    if (rawType !== "NZ" && rawType !== "BEK" && rawType !== "ZKSN") {
      return res.status(400).json({ error: "Obsługiwane typy wzorów to wyłącznie NZ, BEK lub ZKSN." });
    }
    try {
      const patterns = storageSavePattern(storagePaths, rawType as PatternStationType, req.body);
      res.json({ status: "success", pattern: patterns[rawType as PatternStationType], patterns });
    } catch (err: any) {
      res.status(400).json({
        error: err?.message || "Nie udało się zapisać wzoru dokumentu.",
      });
    }
  });

  // Reset a single NZ, BEK, or ZKSN pattern to factory defaults
  app.post("/api/patterns/:type/reset", (req, res) => {
    const rawType = String(req.params.type || "").toUpperCase();
    if (rawType !== "NZ" && rawType !== "BEK" && rawType !== "ZKSN") {
      return res.status(400).json({ error: "Obsługiwane typy wzorów to wyłącznie NZ, BEK lub ZKSN." });
    }
    try {
      const patterns = storageResetPattern(storagePaths, rawType as PatternStationType);
      res.json({ status: "success", pattern: patterns[rawType as PatternStationType], patterns });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || "Nie udało się przywrócić wzoru początkowego.",
      });
    }
  });

  // Storage directory & separated database files metadata
  app.get("/api/storage-info", (req, res) => {
    res.json(getStorageInfo(storagePaths));
  });

  // Export full backup of all separated databases
  app.get("/api/backup", (req, res) => {
    res.json(exportFullBackup(storagePaths));
  });

  // Restore databases from JSON backup
  app.post("/api/backup/restore", (req, res) => {
    const { backup, includeOffers } = req.body || {};
    if (!backup || typeof backup !== "object") {
      return res.status(400).json({ error: "Wymagany obiekt kopii zapasowej (backup)." });
    }
    try {
      const result = restoreFullBackup(storagePaths, backup, {
        includeOffers: includeOffers !== false,
      });
      res.json({
        status: "restored",
        restoredKeys: result.restoredKeys,
        storageInfo: getStorageInfo(storagePaths),
      });
    } catch (err: any) {
      res.status(400).json({
        error: err?.message || "Nie udało się przywrócić kopii zapasowej.",
      });
    }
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
    console.log(`ENCO Data Directory (${storagePaths.envSource}): ${storagePaths.dataDir}`);
    console.log(`  - Słowniki: ${storagePaths.constantsFile}`);
    console.log(`  - Klienci:  ${storagePaths.clientsFile}`);
    console.log(`  - Osoby autoryzujące: ${storagePaths.authorizersFile}`);
    console.log(`  - Ulubione stacje: ${storagePaths.favoritesFile}`);
    console.log(`  - Wzory dokumentu: ${storagePaths.patternsFile}`);
    console.log(`  - Oferty:   ${storagePaths.offersFile}`);
    console.log(`  - Szablony: ${storagePaths.templatesFile}`);
  });
}

startServer().catch((err) => {
  console.error("FATAL: Failed to start backend server:", err);
  process.exit(1);
});
