import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FETCH_TIMEOUT_MS = 7000;

async function fetchJsonWithTimeout(url: string, headers: Record<string, string> = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SadaAI-HybridAssistant/2.1',
        ...headers,
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'SadaAI-HybridAssistant/2.1',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function getSafeString(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

const ALLOWED_TTS_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
const ttsAi = process.env.GEMINI_API_KEY?.trim()
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // 1. Server status & key availability (never reveals key value)
  app.get('/api/online/status', (_req, res) => {
    res.json({
      serverOnline: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      services: [
        'Open-Meteo',
        'Frankfurter',
        'Wikipedia API',
        'DuckDuckGo',
        'GitHub API',
        'OpenStreetMap',
        'MyMemory/LibreTranslate',
        'RSS',
      ],
    });
  });

  // 2. Open-Meteo Weather
  app.get('/api/online/weather', async (req, res) => {
    const city = getSafeString(req.query.city, 80) || 'Riyadh';
    try {
      const geo = (await fetchJsonWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=ar&format=json`
      )) as { results?: Array<{ name: string; country?: string; latitude: number; longitude: number }> };

      const loc = geo.results?.[0];
      if (!loc) {
        res.status(404).json({ error: 'City not found' });
        return;
      }

      const weather = (await fetchJsonWithTimeout(
        `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,wind_speed_10m,relative_humidity_2m`
      )) as {
        current?: {
          temperature_2m?: number;
          wind_speed_10m?: number;
          relative_humidity_2m?: number;
        };
      };

      res.json({
        source: 'Open-Meteo',
        url: `https://open-meteo.com/`,
        city: loc.name,
        country: loc.country ?? '',
        temperatureC: weather.current?.temperature_2m ?? null,
        windKmh: weather.current?.wind_speed_10m ?? null,
        humidity: weather.current?.relative_humidity_2m ?? null,
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({ error: 'Weather service unavailable', detail: String(err) });
    }
  });

  // 3. Frankfurter Currency
  app.get('/api/online/currency', async (req, res) => {
    const from = getSafeString(req.query.from, 6).toUpperCase() || 'USD';
    const to = getSafeString(req.query.to, 6).toUpperCase() || 'EUR';
    const amountNum = Number(req.query.amount ?? 1);
    const amount = Number.isFinite(amountNum) && amountNum > 0 ? amountNum : 1;

    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
      res.status(400).json({ error: 'Invalid currency code' });
      return;
    }

    try {
      const data = (await fetchJsonWithTimeout(
        `https://api.frankfurter.app/latest?amount=${amount}&from=${from}&to=${to}`
      )) as { date?: string; rates?: Record<string, number> };

      const converted = data.rates?.[to] ?? null;
      if (converted === null) {
        res.status(404).json({ error: 'Currency pair not supported by Frankfurter' });
        return;
      }

      res.json({
        source: 'Frankfurter API',
        url: 'https://www.frankfurter.app/',
        from,
        to,
        amount,
        converted,
        date: data.date ?? new Date().toISOString().slice(0, 10),
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({ error: 'Currency service unavailable', detail: String(err) });
    }
  });

  // 4. Wikipedia API (Arabic or English)
  app.get('/api/online/wikipedia', async (req, res) => {
    const q = getSafeString(req.query.q, 140);
    const lang = req.query.lang === 'en' ? 'en' : 'ar';
    if (!q) {
      res.status(400).json({ error: 'Query required' });
      return;
    }

    try {
      const searchData = (await fetchJsonWithTimeout(
        `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=&format=json&srlimit=1`
      )) as { query?: { search?: Array<{ title: string }> } };

      const title = searchData.query?.search?.[0]?.title ?? q;
      const summary = (await fetchJsonWithTimeout(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
      )) as { title?: string; extract?: string; content_urls?: { desktop?: { page?: string } } };

      res.json({
        source: `Wikipedia (${lang.toUpperCase()})`,
        title: summary.title ?? title,
        extract: summary.extract ?? '',
        url: summary.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/`,
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({ error: 'Wikipedia search failed', detail: String(err) });
    }
  });

  // 5. DuckDuckGo Instant Answer + Wikipedia fallback
  app.get('/api/online/search', async (req, res) => {
    const q = getSafeString(req.query.q, 160);
    if (!q) {
      res.status(400).json({ error: 'Query required' });
      return;
    }

    try {
      const ddg = (await fetchJsonWithTimeout(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`
      )) as {
        Heading?: string;
        AbstractText?: string;
        AbstractURL?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };

      const snippet =
        ddg.AbstractText ||
        ddg.RelatedTopics?.find((t) => Boolean(t.Text))?.Text ||
        '';

      if (snippet) {
        res.json({
          source: 'DuckDuckGo',
          title: ddg.Heading || q,
          snippet,
          url: ddg.AbstractURL || ddg.RelatedTopics?.[0]?.FirstURL || 'https://duckduckgo.com/',
          retrievedAt: new Date().toISOString(),
        });
        return;
      }

      // Fallback to Wikipedia search for richer Arabic/English summaries
      const lang = /[\u0600-\u06FF]/.test(q) ? 'ar' : 'en';
      const wikiSearch = (await fetchJsonWithTimeout(
        `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=&format=json&srlimit=1`
      )) as { query?: { search?: Array<{ title: string; snippet?: string }> } };

      const first = wikiSearch.query?.search?.[0];
      if (first) {
        const cleanSnippet = (first.snippet ?? '').replace(/<[^>]+>/g, '');
        res.json({
          source: `DuckDuckGo / Wikipedia (${lang.toUpperCase()})`,
          title: first.title,
          snippet: cleanSnippet,
          url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(first.title)}`,
          retrievedAt: new Date().toISOString(),
        });
        return;
      }

      res.json({
        source: 'DuckDuckGo',
        title: q,
        snippet: '',
        url: 'https://duckduckgo.com/',
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({ error: 'Web search failed', detail: String(err) });
    }
  });

  // 6. GitHub Search API
  app.get('/api/online/github', async (req, res) => {
    const q = getSafeString(req.query.q, 100);
    if (!q) {
      res.status(400).json({ error: 'Query required' });
      return;
    }

    try {
      const gh = (await fetchJsonWithTimeout(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&per_page=3`
      )) as {
        items?: Array<{
          full_name: string;
          description: string | null;
          stargazers_count: number;
          html_url: string;
          language: string | null;
        }>;
      };

      res.json({
        source: 'GitHub API',
        items: (gh.items ?? []).map((repo) => ({
          name: repo.full_name,
          description: repo.description ?? '',
          stars: repo.stargazers_count,
          language: repo.language ?? 'Unknown',
          url: repo.html_url,
        })),
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({ error: 'GitHub search failed', detail: String(err) });
    }
  });

  // 7. OpenStreetMap Nominatim
  app.get('/api/online/maps', async (req, res) => {
    const q = getSafeString(req.query.q, 120);
    if (!q) {
      res.status(400).json({ error: 'Place query required' });
      return;
    }

    try {
      const places = (await fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=3`
      )) as Array<{ display_name: string; lat: string; lon: string; type?: string }>;

      res.json({
        source: 'OpenStreetMap',
        places: places.map((p) => ({
          name: p.display_name,
          lat: p.lat,
          lon: p.lon,
          type: p.type ?? 'place',
          url: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=14/${p.lat}/${p.lon}`,
        })),
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({ error: 'Maps lookup failed', detail: String(err) });
    }
  });

  // 8. Translation (LibreTranslate-compatible / MyMemory free tier)
  app.get('/api/online/translate', async (req, res) => {
    const q = getSafeString(req.query.q, 350);
    const source = req.query.source === 'en' ? 'en' : 'ar';
    const target = req.query.target === 'ar' ? 'ar' : 'en';
    if (!q) {
      res.status(400).json({ error: 'Text required' });
      return;
    }

    try {
      const tr = (await fetchJsonWithTimeout(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${source}|${target}`
      )) as { responseData?: { translatedText?: string } };

      res.json({
        source: 'Translation Service (LibreTranslate / MyMemory)',
        translatedText: tr.responseData?.translatedText ?? '',
        from: source,
        to: target,
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({ error: 'Translation unavailable', detail: String(err) });
    }
  });

  // 9. RSS News (fixed allowlisted feeds)
  app.get('/api/online/news', async (req, res) => {
    const lang = req.query.lang === 'en' ? 'en' : 'ar';
    const feedUrl =
      lang === 'en'
        ? 'https://feeds.bbci.co.uk/news/technology/rss.xml'
        : 'https://feeds.bbci.co.uk/arabic/rss.xml';

    try {
      const xml = await fetchTextWithTimeout(feedUrl);
      const itemRegex = /<item>([\s\S]*?)<\/item>/g;
      const items: Array<{ title: string; link: string }> = [];
      let match: RegExpExecArray | null;
      while ((match = itemRegex.exec(xml)) !== null && items.length < 4) {
        const block = match[1];
        const titleMatch = block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/);
        const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
        const title = (titleMatch?.[1] ?? titleMatch?.[2] ?? '').trim();
        const link = (linkMatch?.[1] ?? '').trim();
        if (title) {
          items.push({ title, link });
        }
      }

      res.json({
        source: `RSS (${lang === 'en' ? 'BBC Tech' : 'BBC Arabic'})`,
        url: feedUrl,
        items,
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({ error: 'RSS feed unavailable', detail: String(err) });
    }
  });

  // 10. Optional Server-Side Cloud AI & Google Search Grounding (Gemini 4 Hydrogen)
  app.post('/api/online/google-search', async (req, res) => {
    const query = getSafeString(req.body?.query, 600);
    const lang = req.body?.lang === 'en' ? 'en' : 'ar';
    if (!query) {
      res.status(400).json({ error: 'Search query required' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Google Search Grounding key is not configured on the server.',
        configured: false,
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const systemInstruction =
        lang === 'en'
          ? 'You are SADA, a concise research assistant. Answer clearly in 2-4 sentences using verified live web search results without technical jargon.'
          : 'أنت «صدى»، مساعد بحثي ذكي. أجب باللغة العربية الواضحة والمختصرة في 2-4 جمل استناداً إلى نتائج بحث الويب الموثقة، دون ذكر أي مصطلحات برمجية أو إنجليزية غير ضرورية.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources = chunks
        .map((c) => {
          const web = (c as { web?: { uri?: string; title?: string } }).web;
          if (!web?.uri) return null;
          return {
            title: web.title || 'مصدر ويب موثق',
            url: web.uri,
          };
        })
        .filter((s): s is { title: string; url: string } => Boolean(s))
        .slice(0, 4);

      res.json({
        source: sources[0]?.title ?? 'Google Search Grounding',
        url: sources[0]?.url ?? 'https://www.google.com/',
        sources,
        text: response.text ?? '',
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({
        error: 'Google Search Grounding failed',
        detail: err instanceof Error ? err.message : 'Upstream error',
      });
    }
  });

  app.post('/api/online/cloud-ai', async (req, res) => {
    const prompt = getSafeString(req.body?.prompt, 1200);
    const studyContext = getSafeString(req.body?.context, 2500);
    const lang = req.body?.lang === 'en' ? 'en' : 'ar';
    if (!prompt) {
      res.status(400).json({ error: 'Prompt required' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Cloud AI API key is not configured on the server.',
        configured: false,
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const systemHint =
        lang === 'en'
          ? 'You are SADA, a concise personal and study assistant. Answer clearly in 2-4 sentences.'
          : 'أنت «صدى»، مساعد شخصي وتعليمي ذكي. اشرح بوضوح واختصار في 2-4 جمل باللغة العربية الفصيحة الواضحة دون حشو.';

      const userBlock = studyContext
        ? `User Question: ${prompt}\n\nReference Excerpt:\n${studyContext}`
        : `User Question: ${prompt}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${systemHint}\n\n${userBlock}`,
      });

      res.json({
        source: 'Gemini Flash (Cloud AI)',
        text: response.text ?? '',
        retrievedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({
        error: 'Cloud AI request failed',
        detail: err instanceof Error ? err.message : 'Upstream error',
      });
    }
  });

  // 11. Optional Server-Side Neural TTS (Gemini 3.8 Flash Lite TTS)
  app.post('/api/online/tts', async (req, res) => {
    const rawText = getSafeString(req.body?.text, 600);
    const requestedVoice = getSafeString(req.body?.voiceName, 24);
    const voiceName = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

    if (!rawText) {
      res.status(400).json({ error: 'Text required' });
      return;
    }

    if (!ttsAi) {
      res.status(503).json({ error: 'Neural TTS requires server GEMINI_API_KEY.' });
      return;
    }

    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: rawText,
                speechMetadata: {
                  style: 'Clear, natural, warm Arabic and English personal assistant voice',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'No audio returned from TTS model.' });
        return;
      }

      res.json({
        mimeType: 'audio/wav',
        audioBase64: base64Audio,
        voiceName,
      });
    } catch (err) {
      res.status(502).json({
        error: 'Neural TTS failed',
        detail: err instanceof Error ? err.message : 'Upstream TTS error',
      });
    }
  });

  // Mount Vite middleware in dev, or serve static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SADA AI Hybrid Server listening on http://localhost:${PORT}`);
  });
}

startServer();
