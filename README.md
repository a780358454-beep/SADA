# SADA-AI (صدى الذكي)

المساعد الشخصي الصوتي الهجين ثنائي اللغة (العربية / الإنجليزية) — يجمع بين المحادثة الفورية، قاعدة المعرفة المصنفة حسب المواضيع (RAG الهجين)، البحث عبر الإنترنت، إدارة المهام، والأمان البيومتري.

## هيكلة المستودع

- **`/web-simulator`**: نسخة الويب التفاعلية الكاملة (React + Vite + Express + `pdfjs-dist` + `mammoth` + Google Search Grounding + لوحة التشخيص والأداء).
- **`/android-app`**: مشروع Android الأصلي بلغة **Kotlin** و**Jetpack Compose** مع:
  - محرك استخراج نصوص PDF وصفحاتها (`PdfExtractor.kt`)
  - قاعدة بيانات SQLite FTS5 ومواضيع المعرفة وتعدد المحادثات وسجل التشخيص (`SadaDatabase.kt`)
  - محرك التوجيه الرباعي الصارم ومحرك الأوامر السريعة (`OrchestratorEngine.kt`, `ToolRouter.kt`)
  - بوابة الأمان البيومتري وبصمة المالك (`BiometricGate.kt`)
  - التعرف والنطق الصوتي العربي (`VoiceEngine.kt`)
- **`/.github/workflows/build-apk.yml`**: مسار GitHub Actions لبناء `app-debug.apk` تلقائياً عند الدفع إلى `main`.

## تشغيل نسخة الويب محلياً

```bash
cd web-simulator
npm install
npm run dev
```

## بناء تطبيق Android

يتم البناء تلقائياً عبر GitHub Actions (`Build SADA Android APK`) ويمكن تحميل ملف `sada-ai-debug-apk` من تبويب **Actions**، أو محلياً داخل `android-app`:

```bash
cd android-app
gradle assembleDebug
```
