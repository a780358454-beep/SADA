import { useMemo, useState } from 'react';
import {
  Database,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Layers,
  Loader2,
  Plus,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  KnowledgeTopic,
  LearnedCommandRule,
  PersonalMemoryFact,
  PlatformConfig,
  StudyDocument,
  VectorChunk,
  WorkingContext,
} from '../types/assistant';
import { TOOL_API_REGISTRY } from '../data/seedData';
import { formatPageRangeLabel, searchKnowledgeHybrid } from '../lib/localRag';

interface KnowledgeMemoryViewProps {
  config: PlatformConfig;
  topics: KnowledgeTopic[];
  documents: StudyDocument[];
  vectorChunks: VectorChunk[];
  personalMemory: PersonalMemoryFact[];
  learnedRules: LearnedCommandRule[];
  context: WorkingContext;
  onAddTopic: (topic: Omit<KnowledgeTopic, 'id' | 'createdAt'>) => string;
  onDeleteTopic: (topicId: string) => void;
  onImportDocumentFile: (
    file: File,
    topicId: string | null,
    folder: StudyDocument['folder'],
    subject: string
  ) => Promise<{ ok: boolean; message: string }>;
  onAddDocument: (doc: Omit<StudyDocument, 'id' | 'updatedAt'>) => void;
  onDeleteDocument: (id: string) => void;
  onAddPersonalFact: (fact: Omit<PersonalMemoryFact, 'id' | 'createdAt'>) => void;
  onTogglePersonalFact: (id: string) => void;
  onDeletePersonalFact: (id: string) => void;
  onAddLearnedRule: (rule: Omit<LearnedCommandRule, 'id' | 'createdAt'>) => void;
  onDeleteLearnedRule: (id: string) => void;
  onToggleTool: (toolName: string) => void;
}

export function KnowledgeMemoryView({
  config,
  topics,
  documents,
  vectorChunks,
  personalMemory,
  learnedRules,
  context,
  onAddTopic,
  onDeleteTopic,
  onImportDocumentFile,
  onAddDocument,
  onDeleteDocument,
  onAddPersonalFact,
  onTogglePersonalFact,
  onDeletePersonalFact,
  onAddLearnedRule,
  onDeleteLearnedRule,
  onToggleTool,
}: KnowledgeMemoryViewProps) {
  const [subTab, setSubTab] = useState<'library' | 'memory' | 'tools'>('library');
  const [searchQuery, setSearchQuery] = useState('قواعد البيانات B-Tree');
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>('all');
  const [originFilter, setOriginFilter] = useState<'all' | 'local' | 'web'>('all');

  // Topic Creation
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');

  // Document Import / Manual Add
  const [docTitle, setDocTitle] = useState('');
  const [docSubject, setDocSubject] = useState('الذكاء الاصطناعي');
  const [docTopicId, setDocTopicId] = useState<string>(topics[0]?.id ?? 'topic-general');
  const [docFolder, setDocFolder] = useState<StudyDocument['folder']>('المحاضرات');
  const [docContent, setDocContent] = useState('');
  const [importingFile, setImportingFile] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  // Personal Memory Form
  const [factKey, setFactKey] = useState('');
  const [factValue, setFactValue] = useState('');

  // Learned Shortcut Form
  const [shortcutTrigger, setShortcutTrigger] = useState('');
  const [shortcutApp, setShortcutApp] = useState('الملاحظات');

  const hybridResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchKnowledgeHybrid(searchQuery, vectorChunks, {
      topK: 5,
      useEmbeddings: config.knowledgeMode === 'hybrid_fts5_embeddings',
      topicId: selectedTopicFilter === 'all' ? null : selectedTopicFilter,
    });
  }, [config.knowledgeMode, searchQuery, selectedTopicFilter, vectorChunks]);

  const filteredDocs = documents.filter((d) => {
    if (selectedTopicFilter !== 'all' && d.topicId !== selectedTopicFilter) return false;
    if (originFilter === 'local') return d.sourceType !== 'web_saved';
    if (originFilter === 'web') return d.sourceType === 'web_saved';
    return true;
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingFile(true);
    setImportFeedback(null);
    const res = await onImportDocumentFile(file, docTopicId || null, docFolder, docSubject);
    setImportFeedback(res);
    setImportingFile(false);
  };

  const handleCreateTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicName.trim()) return;
    const createdId = onAddTopic({
      name: newTopicName.trim(),
      description: newTopicDesc.trim() || 'مجلد معرفي مخصص للملفات والملاحظات.',
    });
    setDocTopicId(createdId);
    setSelectedTopicFilter(createdId);
    setNewTopicName('');
    setNewTopicDesc('');
  };

  const handleCreateDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) return;
    const paragraphs = docContent
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const pages = (paragraphs.length > 0 ? paragraphs : [docContent.trim()]).map((p, idx) => ({
      pageNumber: idx + 1,
      heading: `صفحة ${idx + 1}`,
      text: p,
    }));
    onAddDocument({
      title: docTitle.trim(),
      subject: docSubject,
      topicId: docTopicId || undefined,
      folder: docFolder,
      sourceType: 'note',
      language: /[\u0600-\u06FF]/.test(docContent) ? 'mixed' : 'en',
      pages,
    });
    setImportFeedback({
      ok: true,
      message: `تم حفظ «${docTitle.trim()}» وفهرسته (${pages.length} صفحات).`,
    });
    setDocTitle('');
    setDocContent('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#0B1430] border border-blue-500/20 rounded-xl w-fit">
        {(
          [
            { id: 'library', label: 'المواضيع والملفات (PDF/DOCX + RAG)' },
            { id: 'memory', label: 'الذاكرة الشخصية والاختصارات' },
            { id: 'tools', label: 'سجل الأدوات (Tool API)' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              subTab === tab.id
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'library' && (
        <div className="space-y-6">
          {/* Topics Strip + Create New Topic */}
          <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-500/15">
              <div>
                <h2 className="text-base font-bold text-white">المواضيع والمواد الدراسية (Topics)</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  نظّم ملفات PDF وDOCX وملاحظاتك حسب الموضوع، وابحث داخل موضوع محدد أو في المكتبة كلها.
                </p>
              </div>
              <FolderPlus className="w-4 h-4 text-cyan-300" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedTopicFilter('all')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  selectedTopicFilter === 'all'
                    ? 'bg-blue-600 border-blue-400 text-white'
                    : 'bg-[#070E27] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
                }`}
              >
                كل المواضيع ({documents.length})
              </button>
              {topics.map((topic) => {
                const count = documents.filter((d) => d.topicId === topic.id).length;
                const active = selectedTopicFilter === topic.id;
                return (
                  <div
                    key={topic.id}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs ${
                      active
                        ? 'bg-blue-600/25 border-blue-400 text-white'
                        : 'bg-[#070E27] border-blue-500/20 text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedTopicFilter(topic.id)}
                      className="font-semibold"
                    >
                      {topic.name} ({count})
                    </button>
                    {topic.id !== 'topic-general' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedTopicFilter === topic.id) setSelectedTopicFilter('all');
                          onDeleteTopic(topic.id);
                        }}
                        className="text-slate-400 hover:text-rose-400 p-0.5"
                        title="حذف الموضوع"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleCreateTopic} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
              <input
                type="text"
                dir="auto"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                placeholder="اسم الموضوع الجديد (مثال: الفيزياء الحديثة)"
                className="sm:col-span-4 px-3.5 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
              />
              <input
                type="text"
                dir="auto"
                value={newTopicDesc}
                onChange={(e) => setNewTopicDesc(e.target.value)}
                placeholder="وصف مختصر للموضوع (اختياري)"
                className="sm:col-span-6 px-3.5 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                موضوع جديد
              </button>
            </form>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Hybrid Search & Document List */}
            <div className="lg:col-span-7 space-y-6">
              <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      اختبار البحث الهجين (FTS5 + التوسيع الدلالي)
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      يربط الاستعلام العربي بالمصطلحات الإنجليزية ويعرض أرقام الصفحات بدقة.
                    </p>
                  </div>
                  <Search className="w-4 h-4 text-cyan-300" />
                </div>

                <input
                  type="text"
                  dir="auto"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جرّب: قواعد البيانات، أو Deadlock، أو TCP..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#070E27] border border-blue-500/30 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400 bidi-plaintext"
                />

                {hybridResults.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    لا توجد نتائج مطابقة في النطاق المحدد لهذا الاستعلام.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {hybridResults.map((res) => (
                      <div
                        key={res.chunk.id}
                        className="p-3.5 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-white bidi-plaintext" dir="auto">
                            {res.chunk.docTitle} · {formatPageRangeLabel([res.chunk.pageNumber])}
                          </span>
                          <span className="font-mono-tabular text-cyan-300">
                            التطابق: {Math.round(res.combinedScore * 100)}%
                          </span>
                        </div>
                        <p dir="auto" className="text-xs text-slate-300 leading-relaxed bidi-plaintext">
                          {res.chunk.text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-500/15">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-blue-400" />
                    <h3 className="text-base font-semibold text-white">
                      الملفات المفهرسة ({filteredDocs.length})
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-[#070E27] border border-blue-500/20 rounded-lg">
                    {(
                      [
                        { id: 'all', label: 'الكل' },
                        { id: 'local', label: 'محلي' },
                        { id: 'web', label: 'من الويب' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setOriginFilter(f.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                          originFilter === f.id
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-blue-500/15">
                  {filteredDocs.map((doc) => {
                    const topicName =
                      topics.find((t) => t.id === doc.topicId)?.name ?? 'عام';
                    return (
                      <div
                        key={doc.id}
                        className="py-3 flex items-start justify-between gap-4 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="font-semibold text-white bidi-plaintext" dir="auto">
                            {doc.title}
                          </div>
                          <div className="text-slate-400">
                            {topicName} · {doc.folder} · {doc.sourceType.toUpperCase()} ·{' '}
                            {doc.pages.length} صفحات
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteDocument(doc.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg shrink-0"
                          title="حذف المستند"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Real PDF/DOCX File Import & Manual Note Creation */}
            <aside className="lg:col-span-5 bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
                <h3 className="text-base font-semibold text-white">
                  استيراد ملف أو إضافة نص للفهرس
                </h3>
                <FilePlus2 className="w-4 h-4 text-cyan-300" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">الموضوع التابع له</label>
                  <select
                    value={docTopicId}
                    onChange={(e) => setDocTopicId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                  >
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">المجلد</label>
                  <select
                    value={docFolder}
                    onChange={(e) => setDocFolder(e.target.value as StudyDocument['folder'])}
                    className="w-full px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                  >
                    <option value="المحاضرات">المحاضرات</option>
                    <option value="المذاكرة">المذاكرة</option>
                    <option value="ملفات عامة">ملفات عامة</option>
                  </select>
                </div>
              </div>

              <label className="block p-4 rounded-xl border border-dashed border-blue-400/40 bg-[#070E27] text-center cursor-pointer hover:border-cyan-400 transition-colors">
                {importingFile ? (
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    جاري استخراج النص وفهرسة الصفحات...
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-blue-200">
                    اختر ملف PDF / DOCX / TXT للاستخراج الحقيقي للصفحات والفهرسة
                  </span>
                )}
                <input
                  type="file"
                  accept=".txt,.md,.pdf,.docx"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>

              {importFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    importFeedback.ok
                      ? 'bg-emerald-950/50 border-emerald-500/35 text-emerald-200'
                      : 'bg-rose-950/50 border-rose-500/35 text-rose-200'
                  }`}
                >
                  {importFeedback.message}
                </div>
              )}

              <form onSubmit={handleCreateDoc} className="space-y-3 pt-2 border-t border-blue-500/15">
                <div className="text-xs font-semibold text-slate-300">
                  أو أنشئ مستنداً نصياً بصفحات:
                </div>
                <input
                  type="text"
                  dir="auto"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="اسم الملف أو المحاضرة"
                  className="w-full px-3 py-2 text-sm bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                />
                <input
                  type="text"
                  dir="auto"
                  value={docSubject}
                  onChange={(e) => setDocSubject(e.target.value)}
                  placeholder="المادة"
                  className="w-full px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                />
                <textarea
                  rows={5}
                  dir="auto"
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  placeholder="محتوى الصفحات (افصل بين كل صفحة بسطر فارغ لتُفهرس برقم صفحة مستقل)..."
                  className="w-full px-3 py-2 text-sm bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl"
                >
                  حفظ وفهرسة المستند محلياً
                </button>
              </form>
            </aside>
          </div>
        </div>
      )}

      {subTab === 'memory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
              <div>
                <h2 className="text-base font-semibold text-white">
                  الذاكرة الشخصية والتفضيلات
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  سجلات قابلة للمراجعة والتعديل والتعطيل والحذف في أي وقت.
                </p>
              </div>
              <Database className="w-4 h-4 text-cyan-300" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!factKey.trim() || !factValue.trim()) return;
                onAddPersonalFact({
                  key: factKey.trim(),
                  value: factValue.trim(),
                  enabled: true,
                });
                setFactKey('');
                setFactValue('');
              }}
              className="space-y-2.5"
            >
              <input
                type="text"
                dir="auto"
                value={factKey}
                onChange={(e) => setFactKey(e.target.value)}
                placeholder="عنوان التفضيل (مثال: مستوى الشرح المفضل)"
                className="w-full px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  dir="auto"
                  value={factValue}
                  onChange={(e) => setFactValue(e.target.value)}
                  placeholder="القيمة أو التوجيه..."
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  حفظ
                </button>
              </div>
            </form>

            <div className="divide-y divide-blue-500/15">
              {personalMemory.map((fact) => (
                <div key={fact.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className={fact.enabled ? 'text-white' : 'text-slate-500'}>
                    <div className="font-semibold">{fact.key}</div>
                    <div className="mt-0.5 text-slate-300">{fact.value}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onTogglePersonalFact(fact.id)}
                      className={`px-2.5 py-1 rounded-lg font-medium ${
                        fact.enabled
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {fact.enabled ? 'مفعّل' : 'معطل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePersonalFact(fact.id)}
                      className="p-1 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
              <h2 className="text-base font-semibold text-white">
                سياق الجلسة والاختصارات المتعلَّمة
              </h2>
              <Layers className="w-4 h-4 text-cyan-300" />
            </div>

            <dl className="divide-y divide-blue-500/15 text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <dt className="font-semibold text-slate-300">سياق الجلسة النشطة</dt>
                <dd className="text-cyan-300">
                  {context.lastDocTitle
                    ? `${context.lastDocTitle} (صفحة ${context.lastDocPage})`
                    : `${context.turnCount} أدوار`}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <dt className="font-semibold text-slate-300">الفهرس المحلي</dt>
                <dd className="font-mono-tabular text-slate-200">
                  {topics.length} مواضيع · {documents.length} ملفات · {vectorChunks.length} صفحات
                </dd>
              </div>
            </dl>

            <div className="pt-2 border-t border-blue-500/15 space-y-3">
              <div className="text-xs font-semibold text-white">
                الاختصارات الصوتية والنصية السريعة
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!shortcutTrigger.trim()) return;
                  onAddLearnedRule({
                    triggerPhrase: shortcutTrigger.trim(),
                    toolName: 'app.open',
                    parameters: { appName: shortcutApp },
                    enabled: true,
                  });
                  setShortcutTrigger('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={shortcutTrigger}
                  onChange={(e) => setShortcutTrigger(e.target.value)}
                  placeholder="عبارة الأمر (مثال: ابدأ المذاكرة)"
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                />
                <input
                  type="text"
                  value={shortcutApp}
                  onChange={(e) => setShortcutApp(e.target.value)}
                  className="w-28 px-2.5 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                />
                <button
                  type="submit"
                  className="px-3 py-2 text-xs font-semibold bg-blue-600 text-white rounded-xl whitespace-nowrap shrink-0"
                >
                  إضافة
                </button>
              </form>

              <div className="divide-y divide-blue-500/15">
                {learnedRules.map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-white">«{r.triggerPhrase}»</span>{' '}
                      <span className="text-slate-400 font-mono-tabular">
                        → {r.parameters.appName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteLearnedRule(r.id)}
                      className="p-1 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'tools' && (
        <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-500/15">
            <div>
              <h2 className="text-base font-semibold text-white">
                سجل الأدوات المسموحة (Tool API)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                تفعيل أو تعطيل صلاحيات المساعد في تنفيذ الأدوات وقراءة البيانات.
              </p>
            </div>
            <Wrench className="w-4 h-4 text-cyan-300" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TOOL_API_REGISTRY.map((tool) => {
              const enabled = config.enabledTools[tool.name] !== false;
              return (
                <div
                  key={tool.name}
                  className="p-4 rounded-xl border border-blue-500/20 bg-[#070E27] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">{tool.arabicLabel}</div>
                      <div className="text-xs font-mono-tabular text-slate-400 mt-0.5">
                        {tool.name} ·{' '}
                        {tool.riskLevel === 'low_read'
                          ? 'قراءة آمنة'
                          : tool.riskLevel === 'reversible_write'
                            ? 'كتابة قابلة للتراجع'
                            : 'حساس (بصمة)'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleTool(tool.name)}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                        enabled
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {enabled ? 'مفعّل' : 'معطل'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-300">{tool.description}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
