import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Fingerprint,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AuditLogEntry, ScheduledTask } from '../types/assistant';

interface TasksAuditViewProps {
  tasks: ScheduledTask[];
  auditLog: AuditLogEntry[];
  onAddTask: (task: Omit<ScheduledTask, 'id' | 'createdAt' | 'completed' | 'triggered'>) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onClearAuditLog: () => void;
}

export function TasksAuditView({
  tasks,
  auditLog,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onClearAuditLog,
}: TasksAuditViewProps) {
  const [title, setTitle] = useState('');
  const [taskType, setTaskType] = useState<ScheduledTask['type']>('reminder');
  const [minutesFromNow, setMinutesFromNow] = useState(15);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddTask({
      title: title.trim(),
      type: taskType,
      dueAt: Date.now() + Math.max(1, minutesFromNow) * 60 * 1000,
    });
    setTitle('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-6 bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
          <div>
            <h2 className="text-base font-semibold text-white">
              المهام والتذكيرات وجلسات المذاكرة
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              إدارة المواعيد والتذكيرات الصوتية المجدولة محلياً.
            </p>
          </div>
          <Clock className="w-4 h-4 text-cyan-300" />
        </div>

        <form onSubmit={handleCreate} className="space-y-3 p-4 rounded-xl bg-[#070E27] border border-blue-500/20">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as ScheduledTask['type'])}
              className="px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-xl text-white"
            >
              <option value="reminder">تذكير شخصي</option>
              <option value="study_session">جلسة مذاكرة</option>
              <option value="alarm">منبه محلي</option>
            </select>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 shrink-0">بعد (دقيقة):</span>
              <input
                type="number"
                min={1}
                max={1440}
                value={minutesFromNow}
                onChange={(e) => setMinutesFromNow(Number(e.target.value) || 10)}
                className="w-full px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-xl text-white font-mono-tabular"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              dir="auto"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان المهمة أو التذكير..."
              className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-xl text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              جدولة
            </button>
          </div>
        </form>

        {tasks.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            لا توجد مهام مجدولة حالياً. أنشئ تذكيراً من هنا أو عبر المحادثة.
          </p>
        ) : (
          <div className="divide-y divide-blue-500/15">
            {tasks.map((task) => {
              const minsLeft = Math.max(0, Math.round((task.dueAt - Date.now()) / 60000));
              const typeLabel =
                task.type === 'alarm'
                  ? 'منبه'
                  : task.type === 'study_session'
                    ? 'جلسة مذاكرة'
                    : 'تذكير';
              return (
                <div key={task.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="flex items-start gap-2.5 text-right flex-1 min-w-0"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        task.completed ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    />
                    <div>
                      <div
                        dir="auto"
                        className={`text-sm font-semibold bidi-plaintext ${
                          task.completed ? 'line-through text-slate-500' : 'text-white'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="text-slate-400 mt-0.5 font-mono-tabular">
                        {typeLabel} ·{' '}
                        {task.completed
                          ? 'مكتمل'
                          : task.triggered
                            ? 'تم التنبيه'
                            : `متبقي ${minsLeft} دقيقة`}
                        {task.linkedDocTitle ? ` · ${task.linkedDocTitle}` : ''}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-400 shrink-0"
                    title="حذف المهمة"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="lg:col-span-6 bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
          <div>
            <h2 className="text-base font-semibold text-white">
              سجل التدقيق الأمني وتنفيذ الأدوات
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              يوثق تنفيذ الأدوات والتحقق الأمني بالبصمة دون الاحتفاظ بتسجيل صوتي خام.
            </p>
          </div>
          {auditLog.length > 0 && (
            <button
              type="button"
              onClick={onClearAuditLog}
              className="text-xs text-slate-400 hover:text-white underline"
            >
              مسح السجل
            </button>
          )}
        </div>

        {auditLog.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            سيظهر هنا سجل التحقق الأمني عند تشغيل التذكيرات أو فتح التطبيقات أو الإجراءات الحساسة.
          </p>
        ) : (
          <div className="divide-y divide-blue-500/15">
            {auditLog.map((entry) => (
              <article key={entry.id} className="py-3 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tabular font-semibold text-white">
                    {entry.toolName}
                  </span>
                  <div className="flex items-center gap-2 text-slate-400 font-mono-tabular">
                    <span>{entry.timestamp}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        entry.resultStatus === 'executed'
                          ? 'text-emerald-300 font-semibold'
                          : entry.resultStatus === 'cancelled'
                            ? 'text-amber-300 font-semibold'
                            : 'text-rose-300 font-semibold'
                      }
                    >
                      {entry.resultStatus === 'executed'
                        ? 'منفّذ'
                        : entry.resultStatus === 'cancelled'
                          ? 'ملغى'
                          : 'محظور'}
                    </span>
                  </div>
                </div>
                <div dir="auto" className="text-slate-300 bidi-plaintext">
                  الطلب: {entry.userRequest}
                </div>
                <div className="text-slate-400 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    {entry.biometricVerified ? (
                      <Fingerprint className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    {entry.biometricVerified ? 'تحقق بصمة' : 'تحقق قياسي'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.verificationResult}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
