export interface OnlineStatusResponse {
  serverOnline: boolean;
  hasGeminiKey: boolean;
  services: string[];
}

export interface OnlineFetchResult {
  ok: boolean;
  source: string;
  url: string;
  summary: string;
  retrievedAt: string;
  volatility: 'static' | 'volatile';
  bytesTransferred: number;
  error?: string;
}

async function fetchProxyJson<T>(endpoint: string): Promise<{ data: T; bytes: number }> {
  const res = await fetch(endpoint);
  const text = await res.text();
  const bytes = new Blob([text]).size;
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return { data: JSON.parse(text) as T, bytes };
}

export async function checkOnlineStatus(): Promise<OnlineStatusResponse> {
  try {
    const { data } = await fetchProxyJson<OnlineStatusResponse>('/api/online/status');
    return data;
  } catch {
    return { serverOnline: false, hasGeminiKey: false, services: [] };
  }
}

export async function fetchWeatherOnline(city: string): Promise<OnlineFetchResult> {
  try {
    const { data, bytes } = await fetchProxyJson<{
      source: string;
      url: string;
      city: string;
      country: string;
      temperatureC: number | null;
      windKmh: number | null;
      humidity: number | null;
      retrievedAt: string;
    }>(`/api/online/weather?city=${encodeURIComponent(city)}`);

    return {
      ok: true,
      source: data.source,
      url: data.url,
      summary: `الطقس في ${data.city}${data.country ? ` (${data.country})` : ''}: درجة الحرارة ${data.temperatureC}°م، الرطوبة ${data.humidity}%، سرعة الرياح ${data.windKmh} كم/س.`,
      retrievedAt: data.retrievedAt,
      volatility: 'volatile',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'Open-Meteo',
      url: 'https://open-meteo.com/',
      summary: 'تعذر جلب بيانات الطقس للمدينة المطلوبة حالياً.',
      retrievedAt: new Date().toISOString(),
      volatility: 'volatile',
      bytesTransferred: 0,
      error: 'weather_unavailable',
    };
  }
}

export async function fetchCurrencyOnline(
  from: string,
  to: string,
  amount: number
): Promise<OnlineFetchResult> {
  try {
    const { data, bytes } = await fetchProxyJson<{
      source: string;
      url: string;
      from: string;
      to: string;
      amount: number;
      converted: number;
      date: string;
      retrievedAt: string;
    }>(`/api/online/currency?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&amount=${amount}`);

    return {
      ok: true,
      source: data.source,
      url: data.url,
      summary: `تحويل العملة (${data.date}): ${data.amount} ${data.from} يساوي ${data.converted} ${data.to}.`,
      retrievedAt: data.retrievedAt,
      volatility: 'volatile',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'Frankfurter API',
      url: 'https://www.frankfurter.app/',
      summary: 'تعذر جلب سعر الصرف من خدمة Frankfurter (تأكد من رموز العملات القياسية مثل USD, EUR, GBP).',
      retrievedAt: new Date().toISOString(),
      volatility: 'volatile',
      bytesTransferred: 0,
      error: 'currency_unavailable',
    };
  }
}

export async function fetchWikipediaOnline(
  query: string,
  lang: 'ar' | 'en'
): Promise<OnlineFetchResult> {
  try {
    const { data, bytes } = await fetchProxyJson<{
      source: string;
      title: string;
      extract: string;
      url: string;
      retrievedAt: string;
    }>(`/api/online/wikipedia?q=${encodeURIComponent(query)}&lang=${lang}`);

    return {
      ok: Boolean(data.extract),
      source: data.source,
      url: data.url,
      summary: data.extract
        ? `${data.title}: ${data.extract.slice(0, 340)}`
        : 'لم يتم العثور على مقال مطابق في ويكيبيديا.',
      retrievedAt: data.retrievedAt,
      volatility: 'static',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'Wikipedia API',
      url: 'https://wikipedia.org/',
      summary: 'تعذر الوصول إلى خدمة ويكيبيديا حالياً.',
      retrievedAt: new Date().toISOString(),
      volatility: 'static',
      bytesTransferred: 0,
      error: 'wiki_unavailable',
    };
  }
}

export async function fetchWebSearchOnline(query: string): Promise<OnlineFetchResult> {
  try {
    const { data, bytes } = await fetchProxyJson<{
      source: string;
      title: string;
      snippet: string;
      url: string;
      retrievedAt: string;
    }>(`/api/online/search?q=${encodeURIComponent(query)}`);

    return {
      ok: Boolean(data.snippet),
      source: data.source,
      url: data.url,
      summary: data.snippet
        ? `${data.title}: ${data.snippet.slice(0, 340)}`
        : `لم أجد ملخصاً فورياً لـ "${query}" عبر البحث السريع.`,
      retrievedAt: data.retrievedAt,
      volatility: 'static',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'DuckDuckGo',
      url: 'https://duckduckgo.com/',
      summary: 'تعذر الاتصال بمحرك البحث حالياً.',
      retrievedAt: new Date().toISOString(),
      volatility: 'static',
      bytesTransferred: 0,
      error: 'search_unavailable',
    };
  }
}

export async function fetchGithubOnline(query: string): Promise<OnlineFetchResult> {
  try {
    const { data, bytes } = await fetchProxyJson<{
      source: string;
      items: Array<{ name: string; description: string; stars: number; language: string; url: string }>;
      retrievedAt: string;
    }>(`/api/online/github?q=${encodeURIComponent(query)}`);

    if (data.items.length === 0) {
      return {
        ok: false,
        source: data.source,
        url: 'https://github.com/',
        summary: 'لم أجد مستودعات مطابقة على GitHub.',
        retrievedAt: data.retrievedAt,
        volatility: 'static',
        bytesTransferred: bytes,
      };
    }

    const top = data.items[0];
    const summary = data.items
      .map((r) => `${r.name} (${r.stars}★ - ${r.language}): ${r.description.slice(0, 90)}`)
      .join(' | ');

    return {
      ok: true,
      source: data.source,
      url: top.url,
      summary,
      retrievedAt: data.retrievedAt,
      volatility: 'static',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'GitHub API',
      url: 'https://github.com/',
      summary: 'تعذر البحث في GitHub حالياً.',
      retrievedAt: new Date().toISOString(),
      volatility: 'static',
      bytesTransferred: 0,
      error: 'github_unavailable',
    };
  }
}

export async function fetchMapsOnline(place: string): Promise<OnlineFetchResult> {
  try {
    const { data, bytes } = await fetchProxyJson<{
      source: string;
      places: Array<{ name: string; lat: string; lon: string; url: string }>;
      retrievedAt: string;
    }>(`/api/online/maps?q=${encodeURIComponent(place)}`);

    const p = data.places[0];
    if (!p) {
      return {
        ok: false,
        source: data.source,
        url: 'https://www.openstreetmap.org/',
        summary: `لم أجد موقعاً مطابقاً لـ "${place}" على الخريطة.`,
        retrievedAt: data.retrievedAt,
        volatility: 'static',
        bytesTransferred: bytes,
      };
    }

    return {
      ok: true,
      source: data.source,
      url: p.url,
      summary: `الموقع على OpenStreetMap: ${p.name} (إحداثيات: ${Number(p.lat).toFixed(4)}, ${Number(p.lon).toFixed(4)}).`,
      retrievedAt: data.retrievedAt,
      volatility: 'static',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'OpenStreetMap',
      url: 'https://www.openstreetmap.org/',
      summary: 'تعذر الوصول إلى خدمة الخرائط حالياً.',
      retrievedAt: new Date().toISOString(),
      volatility: 'static',
      bytesTransferred: 0,
      error: 'maps_unavailable',
    };
  }
}

export async function fetchTranslationOnline(
  text: string,
  source: 'ar' | 'en',
  target: 'ar' | 'en'
): Promise<OnlineFetchResult> {
  try {
    const { data, bytes } = await fetchProxyJson<{
      source: string;
      translatedText: string;
      retrievedAt: string;
    }>(
      `/api/online/translate?q=${encodeURIComponent(text)}&source=${source}&target=${target}`
    );

    return {
      ok: Boolean(data.translatedText),
      source: data.source,
      url: 'https://libretranslate.com/',
      summary: data.translatedText
        ? `الترجمة: ${data.translatedText}`
        : 'تعذر إتمام الترجمة.',
      retrievedAt: data.retrievedAt,
      volatility: 'static',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'LibreTranslate / MyMemory',
      url: 'https://libretranslate.com/',
      summary: 'تعذر الاتصال بخدمة الترجمة حالياً.',
      retrievedAt: new Date().toISOString(),
      volatility: 'static',
      bytesTransferred: 0,
      error: 'translate_unavailable',
    };
  }
}

export async function fetchNewsOnline(lang: 'ar' | 'en'): Promise<OnlineFetchResult> {
  try {
    const { data, bytes } = await fetchProxyJson<{
      source: string;
      url: string;
      items: Array<{ title: string; link: string }>;
      retrievedAt: string;
    }>(`/api/online/news?lang=${lang}`);

    const summary = data.items.map((it, idx) => `${idx + 1}. ${it.title}`).join(' — ');
    return {
      ok: data.items.length > 0,
      source: data.source,
      url: data.url,
      summary: summary || 'لا توجد عناوين متاحة حالياً.',
      retrievedAt: data.retrievedAt,
      volatility: 'volatile',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'RSS News',
      url: 'https://feeds.bbci.co.uk/',
      summary: 'تعذر جلب خلاصة الأخبار حالياً.',
      retrievedAt: new Date().toISOString(),
      volatility: 'volatile',
      bytesTransferred: 0,
      error: 'news_unavailable',
    };
  }
}

export async function fetchCloudAiOnline(
  prompt: string,
  lang: 'ar' | 'en',
  context?: string
): Promise<OnlineFetchResult> {
  try {
    const res = await fetch('/api/online/cloud-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, lang, context }),
    });
    const text = await res.text();
    const bytes = new Blob([text]).size;
    if (!res.ok) {
      return {
        ok: false,
        source: 'Cloud AI (Gemini)',
        url: '',
        summary: 'مفتاح الذكاء الاصطناعي السحابي غير مهيأ على الخادم، لذا أعتمد على المحركات المحلية والخدمات المجانية.',
        retrievedAt: new Date().toISOString(),
        volatility: 'static',
        bytesTransferred: bytes,
        error: `HTTP ${res.status}`,
      };
    }
    const data = JSON.parse(text) as { source: string; text: string; retrievedAt: string };
    return {
      ok: Boolean(data.text),
      source: data.source,
      url: 'https://ai.google.dev/',
      summary: data.text,
      retrievedAt: data.retrievedAt,
      volatility: 'static',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'Cloud AI',
      url: '',
      summary: 'تعذر الاتصال بخدمة الذكاء السحابي.',
      retrievedAt: new Date().toISOString(),
      volatility: 'static',
      bytesTransferred: 0,
      error: 'cloud_ai_failed',
    };
  }
}

export interface GroundedSearchOutput extends OnlineFetchResult {
  extraSources?: Array<{ title: string; url: string }>;
}

export async function fetchGoogleSearchGrounded(
  query: string,
  lang: 'ar' | 'en'
): Promise<GroundedSearchOutput> {
  try {
    const res = await fetch('/api/online/google-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, lang }),
    });
    const text = await res.text();
    const bytes = new Blob([text]).size;
    if (!res.ok) {
      return {
        ok: false,
        source: 'بحث الإنترنت',
        url: 'https://www.google.com/',
        summary: '',
        retrievedAt: new Date().toISOString(),
        volatility: 'volatile',
        bytesTransferred: bytes,
        error: `HTTP ${res.status}`,
      };
    }
    const data = JSON.parse(text) as {
      source: string;
      url: string;
      sources?: Array<{ title: string; url: string }>;
      text: string;
      retrievedAt: string;
    };
    return {
      ok: Boolean(data.text),
      source: data.source,
      url: data.url,
      extraSources: data.sources ?? [],
      summary: data.text,
      retrievedAt: data.retrievedAt,
      volatility: 'volatile',
      bytesTransferred: bytes,
    };
  } catch {
    return {
      ok: false,
      source: 'بحث الإنترنت',
      url: 'https://www.google.com/',
      summary: '',
      retrievedAt: new Date().toISOString(),
      volatility: 'volatile',
      bytesTransferred: 0,
      error: 'google_search_failed',
    };
  }
}

