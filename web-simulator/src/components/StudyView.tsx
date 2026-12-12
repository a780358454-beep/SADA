import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Plus,
} from 'lucide-react';
import {
  StudyDocument,
  StudyPlanItem,
  StudyQuizQuestion,
  StudyWeakness,
} from '../types/assistant';

interface StudyViewProps {
  documents: StudyDocument[];
  quizBank: StudyQuizQuestion[];
  weaknesses: StudyWeakness[];
  studyPlan: StudyPlanItem[];
  onAskStudyTopic: (prompt: string) => void;
  onAnswerQuiz: (quiz: StudyQuizQuestion, selectedIndex: number) => void;
  onResolveWeakness: (id: string) => void;
  onTogglePlanItem: (id: string) => void;
  onAddPlanItem: (item: Omit<StudyPlanItem, 'id' | 'completed'>) => void;
  onScheduleReminderFromPlan: (item: StudyPlanItem) => void;
}

export function StudyView({
  documents,
  quizBank,
  weaknesses,
  studyPlan,
  onAskStudyTopic,
  onAnswerQuiz,
  onResolveWeakness,
  onTogglePlanItem,
  onAddPlanItem,
  onScheduleReminderFromPlan,
}: StudyViewProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>('الكل');
  const [activeQuizIndex, setActiveQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  const [planSubject, setPlanSubject] = useState('قواعد البيانات');
  const [planTopic, setPlanTopic] = useState('');
  const [planDuration, setPlanDuration] = useState(30);

  const studyDocs = documents.filter(
    (d) => d.folder === 'المحاضرات' || d.folder === 'المذاكرة'
  );
  const subjects = ['الكل', ...Array.from(new Set(studyDocs.map((d) => d.subject)))];
  const filteredDocs =
    selectedSubject === 'الكل'
      ? studyDocs
      : studyDocs.filter((d) => d.subject === selectedSubject);

  const filteredQuizzes =
    selectedSubject === 'الكل'
      ? quizBank
      : quizBank.filter((q) => q.subject === selectedSubject);
  const currentQuiz =
    filteredQuizzes[activeQuizIndex % Math.max(1, filteredQuizzes.length)] ?? quizBank[0];

  const completedPlanCount = studyPlan.filter((p) => p.completed).length;

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTopic.trim()) return;
    onAddPlanItem({
      subject: planSubject,
      topic: planTopic.trim(),
      docTitle:
        studyDocs.find((d) => d.subject === planSubject)?.title ??
        studyDocs[0]?.title ??
        'ملاحظات دراسية',
      targetDate: 'اليوم 21:00',
      durationMinutes: planDuration,
    });
    setPlanTopic('');
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-4">
          <div className="text-xs text-slate-400">الكتب والمحاضرات المفهرسة</div>
          <div className="text-2xl font-bold font-mono-tabular text-white mt-1">
            {studyDocs.length}
          </div>
        </div>
        <div className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-4">
          <div className="text-xs text-slate-400">إنجاز خطة المذاكرة</div>
          <div className="text-2xl font-bold font-mono-tabular text-cyan-300 mt-1">
            {completedPlanCount} / {studyPlan.length}
          </div>
        </div>
        <div className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-4">
          <div className="text-xs text-slate-400">نقاط الضعف المسجلة</div>
          <div className="text-2xl font-bold font-mono-tabular text-amber-300 mt-1">
            {weaknesses.length}
          </div>
        </div>
        <div className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-4">
          <div className="text-xs text-slate-400">بنك الاختبارات القصيرة</div>
          <div className="text-2xl font-bold font-mono-tabular text-white mt-1">
            {quizBank.length}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#0B1430] border border-blue-500/20 rounded-xl w-fit">
        {subjects.map((subj) => (
          <button
            key={subj}
            type="button"
            onClick={() => {
              setSelectedSubject(subj);
              setActiveQuizIndex(0);
              setSelectedOption(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              selectedSubject === subj
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {subj}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
            <div>
              <h2 className="text-base font-semibold text-white">
                المواد والمحاضرات (شرح موثق برقم الصفحة)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                كل شرح يربط الإجابة باسم الملف ورقم الصفحة بدقة.
              </p>
            </div>
            <BookOpen className="w-4 h-4 text-cyan-300" />
          </div>

          {filteredDocs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              لا توجد محاضرات في هذا التخصص بعد. أضف ملفاً من تبويب «المعرفة».
            </p>
          ) : (
            <div className="divide-y divide-blue-500/15">
              {filteredDocs.map((doc) => (
                <article key={doc.id} className="py-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white bidi-plaintext" dir="auto">
                      {doc.title}
                    </h3>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {doc.subject} · {doc.sourceType.toUpperCase()} · {doc.pages.length} صفحات
                    </div>
                  </div>

                  <div className="space-y-2">
                    {doc.pages.map((p) => (
                      <div
                        key={p.pageNumber}
                        className="p-3 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">
                            صفحة {p.pageNumber}
                            {p.heading ? ` — ${p.heading}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onAskStudyTopic(`اشرح الصفحة ${p.pageNumber} من ${doc.title}`)
                            }
                            className="text-xs font-semibold text-cyan-300 hover:underline whitespace-nowrap"
                          >
                            اشرح مع صدى
                          </button>
                        </div>
                        <p dir="auto" className="text-xs text-slate-300 leading-relaxed bidi-plaintext">
                          {p.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="lg:col-span-5 space-y-6">
          <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-cyan-300" />
                <h2 className="text-base font-semibold text-white">اختبرني (تقييم فوري)</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveQuizIndex((i) => i + 1);
                  setSelectedOption(null);
                }}
                className="text-xs font-semibold text-cyan-300 hover:underline"
              >
                السؤال التالي
              </button>
            </div>

            {currentQuiz && (
              <div className="space-y-3">
                <div className="text-xs text-slate-400">
                  {currentQuiz.subject} · {currentQuiz.docTitle} · صفحة {currentQuiz.pageNumber}
                </div>
                <p dir="auto" className="text-sm font-semibold text-white bidi-plaintext">
                  {currentQuiz.question}
                </p>

                <div className="space-y-2">
                  {currentQuiz.options.map((opt, idx) => {
                    const isPicked = selectedOption === idx;
                    const isCorrect = currentQuiz.correctIndex === idx;
                    const answered = selectedOption !== null;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedOption(idx);
                          onAnswerQuiz(currentQuiz, idx);
                        }}
                        className={`w-full text-right px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${
                          answered && isCorrect
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 font-semibold'
                            : answered && isPicked && !isCorrect
                              ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                              : 'bg-[#070E27] border-blue-500/20 text-slate-200 hover:border-blue-400/50'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {selectedOption !== null && (
                  <div className="p-3 rounded-xl bg-[#070E27] border border-blue-500/20 text-xs text-slate-300 leading-relaxed">
                    {currentQuiz.explanation}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300" />
                <h3 className="text-base font-semibold text-white">نقاط الضعف المقترحة</h3>
              </div>
              <span className="font-mono-tabular text-xs text-slate-400">{weaknesses.length}</span>
            </div>

            {weaknesses.length === 0 ? (
              <p className="text-xs text-emerald-300 py-4 text-center">
                ممتاز! لا توجد نقاط ضعف غير محلولة حالياً.
              </p>
            ) : (
              <div className="space-y-2.5">
                {weaknesses.map((w) => (
                  <div
                    key={w.id}
                    className="p-3 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{w.topic}</span>
                      <span className="text-amber-300 font-mono-tabular">أخطاء: {w.mistakes}</span>
                    </div>
                    <div className="text-slate-400">
                      {w.docTitle} · صفحة {w.pageNumber}
                    </div>
                    <p className="text-slate-300">{w.recommendedAction}</p>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onAskStudyTopic(`اشرح الصفحة ${w.pageNumber} من ${w.docTitle}`)
                        }
                        className="font-semibold text-cyan-300 hover:underline"
                      >
                        راجع مع صدى
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveWeakness(w.id)}
                        className="font-medium text-emerald-300 hover:underline"
                      >
                        تم الإتقان
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-white pb-3 border-b border-blue-500/15">
              خطة المذاكرة والمتابعة
            </h3>

            <form onSubmit={handleCreatePlan} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={planSubject}
                  onChange={(e) => setPlanSubject(e.target.value)}
                  placeholder="المادة"
                  className="px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                />
                <input
                  type="number"
                  min={10}
                  max={180}
                  value={planDuration}
                  onChange={(e) => setPlanDuration(Number(e.target.value) || 30)}
                  className="px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white font-mono-tabular"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={planTopic}
                  onChange={(e) => setPlanTopic(e.target.value)}
                  placeholder="أضف جلسة مذاكرة جديدة..."
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  إضافة
                </button>
              </div>
            </form>

            <div className="divide-y divide-blue-500/15">
              {studyPlan.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onTogglePlanItem(item.id)}
                    className="flex items-start gap-2 text-right flex-1 min-w-0"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        item.completed ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    />
                    <div className={item.completed ? 'line-through text-slate-500' : 'text-white'}>
                      <div className="font-semibold">{item.topic}</div>
                      <div className="text-slate-400 mt-0.5">
                        {item.subject} · {item.targetDate} · {item.durationMinutes} د
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onScheduleReminderFromPlan(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#13224A] hover:bg-blue-600/30 text-blue-200 rounded-lg whitespace-nowrap shrink-0"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    تذكير
                  </button>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
