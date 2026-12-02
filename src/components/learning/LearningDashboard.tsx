import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CopyPlus,
  Flame,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
  Target,
  Trophy,
} from 'lucide-react';
import {
  AI_PROVIDERS,
  CEFR_LEVELS,
  CLAUDE_TEXT_MODELS,
  EXPLANATION_STYLES,
  GEMINI_TEXT_MODELS,
  LEARNING_SKILLS,
  localDateKey,
  type AiProvider,
  type AiProviderStatus,
  type CefrLevel,
  type ExplanationStyle,
  type LearningItem,
  type LearningSkill,
  type LearningStudySession,
  type LearningTrack,
  type TrackAnalytics,
} from '../../domain/learning';

export const SKILL_LABELS: Record<LearningSkill, string> = {
  reading: 'Okuma (Lesen)',
  writing: 'Yazma (Schreiben)',
  listening: 'Dinleme (Hören)',
  speaking: 'Konuşma (Sprechen)',
  grammar: 'Gramer',
  vocab: 'Kelime (SRS)',
  exam: 'Goethe / TestDaF',
};

const EXPLANATION_LABELS: Record<ExplanationStyle, string> = {
  'detailed-tr': 'Sıfırdan Detaylı Türkçe',
  'gradual-de': 'Kademeli (A2+ Almanca Ağırlıklı)',
  'immersion-de': 'Tam Almanca (Akademik)',
};

interface LearningDashboardProps {
  track: Omit<LearningTrack, 'aiProvider' | 'geminiModel' | 'claudeModel' | 'hybridSpeakingMode'> &
    Partial<Pick<LearningTrack, 'aiProvider' | 'geminiModel' | 'claudeModel' | 'hybridSpeakingMode'>>;
  analytics: TrackAnalytics;
  items: readonly LearningItem[];
  sessions: readonly LearningStudySession[];
  isOwner: boolean;
  aiStatus: AiProviderStatus | null;
  availableTracks?: readonly LearningTrack[];
  onUpdateTrack?: (patch: Partial<LearningTrack>) => Promise<void>;
  onLogSession?: (input: {
    minutes: number;
    skill: LearningSkill;
    completedBlockId?: string;
    note?: string;
  }) => Promise<void>;
  onOpenCloneModal?: () => void;
  onSelectTrack?: (slug: string) => void;
  onStartItemPractice: (item: LearningItem) => void;
}

export const LearningDashboard = ({
  track,
  analytics,
  items,
  sessions,
  isOwner,
  aiStatus,
  availableTracks = [],
  onUpdateTrack,
  onLogSession,
  onOpenCloneModal,
  onSelectTrack,
  onStartItemPractice,
}: LearningDashboardProps) => {
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [activeBlockId, setActiveBlockId] = useState<string>('');
  const [sessionSkill, setSessionSkill] = useState<LearningSkill>('grammar');
  const [manualMinutes, setManualMinutes] = useState(45);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const today = localDateKey();
  const completedBlocksToday = new Set(
    sessions.filter((s) => s.date === today && s.completedBlockId).map((s) => s.completedBlockId),
  );

  const recommendedItem =
    items.find((item) => item.status === 'in-progress') ||
    items.find((item) => item.status === 'review') ||
    items.find((item) => item.status === 'backlog');

  const handleStopAndSaveTimer = async () => {
    setTimerRunning(false);
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
    setElapsedSeconds(0);
    if (!onLogSession) return;
    setSaving(true);
    try {
      await onLogSession({
        minutes,
        skill: sessionSkill,
        completedBlockId: activeBlockId || undefined,
        note: 'Kronometreli çalışma oturumu',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleManualLog = async (blockId?: string, presetMinutes?: number) => {
    if (!onLogSession) return;
    setSaving(true);
    try {
      await onLogSession({
        minutes: presetMinutes ?? manualMinutes,
        skill: sessionSkill,
        completedBlockId: blockId,
        note: blockId ? 'Günlük blok tamamlandı' : 'Manuel çalışma kaydı',
      });
    } finally {
      setSaving(false);
    }
  };

  const formatTimer = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  };

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      {/* Top KPI Cards */}
      <div className="learning-stats-grid">
        <article className="learning-stat-card">
          <span className="learning-stat-card__label">Aktif Seviye & Hedef</span>
          <div className="learning-stat-card__value">
            {track.currentLevel} → {track.targetLevel}
          </div>
          <div className="learning-stat-card__hint">
            <Target size={14} style={{ verticalAlign: 'middle' }} /> Hedef tarih: {track.targetDate} (
            <strong>{analytics.daysRemaining} gün</strong> kaldı)
          </div>
        </article>

        <article className="learning-stat-card">
          <span className="learning-stat-card__label">Müfredat Ustalığı</span>
          <div className="learning-stat-card__value">%{analytics.overallMasteryPercent}</div>
          <div className="learning-progress-bar" aria-label="Genel ustalık">
            <span style={{ width: `${analytics.overallMasteryPercent}%` }} />
          </div>
          <div className="learning-stat-card__hint">
            {analytics.statusCounts.mastered}/{items.length} modül tamamlandı
          </div>
        </article>

        <article className="learning-stat-card">
          <span className="learning-stat-card__label">Bugünkü Tempo</span>
          <div className="learning-stat-card__value">
            {analytics.todayMinutes} / {track.dailyGoalMinutes} dk
          </div>
          <div className="learning-progress-bar" aria-label="Günlük hedef">
            <span style={{ width: `${analytics.todayGoalPercent}%` }} />
          </div>
          <div className="learning-stat-card__hint">
            Toplam: {Math.round(analytics.totalMinutes / 60)} saat ({analytics.dueVocabCount} kelime tekrarı hazır)
          </div>
        </article>

        <article className="learning-stat-card">
          <span className="learning-stat-card__label">Seri & XP</span>
          <div className="learning-stat-card__value" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <span>
              <Flame size={22} color="var(--amber)" style={{ verticalAlign: 'middle' }} /> {track.streakDays}g
            </span>
            <span>
              <Trophy size={20} color="var(--signal)" style={{ verticalAlign: 'middle' }} /> {track.xp} XP
            </span>
          </div>
          <div className="learning-stat-card__hint">
            {analytics.dueItemsCount > 0
              ? `${analytics.dueItemsCount} Kanban modülü tekrar bekliyor`
              : 'Tüm tekrarlar güncel'}
          </div>
        </article>
      </div>

      {/* CEFR A1 -> C1 Roadmap Progress Strip */}
      <section className="learning-panel" aria-labelledby="cefr-strip-title">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <span className="eyebrow">Goethe / TestDaF / DSH Rotası</span>
            <h2 id="cefr-strip-title" style={{ margin: '0.2rem 0 0', fontSize: '1.35rem' }}>
              A1&apos;den C1&apos;e Seviye İlerlemesi
            </h2>
          </div>
          {recommendedItem ? (
            <button
              type="button"
              className="learning-btn learning-btn--primary learning-btn--sm"
              onClick={() => onStartItemPractice(recommendedItem)}
            >
              <Sparkles size={15} />
              Sıradaki Modül: {recommendedItem.level} · {recommendedItem.title}
            </button>
          ) : null}
        </div>

        <div className="learning-cefr-strip">
          {CEFR_LEVELS.map((level) => {
            const data = analytics.byLevel[level];
            const isCurrent = track.currentLevel === level;
            return (
              <div key={level} className={`learning-cefr-card${isCurrent ? ' is-current' : ''}`}>
                <div className="learning-cefr-card__head">
                  <span>{level}</span>
                  <span className="learning-pill">{data.avgMastery}%</span>
                </div>
                <div className="learning-progress-bar">
                  <span style={{ width: `${data.avgMastery}%` }} />
                </div>
                <small style={{ color: 'var(--ink-soft)' }}>
                  {data.mastered}/{data.total} modül tamam
                </small>
              </div>
            );
          })}
        </div>
      </section>

      {/* Two-Column: Daily Schedule + Skill Breakdown / Owner AI & Track Controls */}
      <div className="learning-grid-2">
        <section className="learning-panel" aria-labelledby="schedule-title">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <div>
              <span className="eyebrow">Yoğun Sprint Programı (11:00 – 20:00)</span>
              <h3 id="schedule-title" style={{ margin: '0.2rem 0 0' }}>
                Günlük Çalışma Blokları
              </h3>
            </div>
            {isOwner ? (
              <span className="learning-pill learning-pill--accent">
                <Clock size={14} /> {formatTimer(elapsedSeconds)}
              </span>
            ) : null}
          </div>

          <div className="learning-schedule-list">
            {track.dailyBlocks.map((block) => {
              const done = completedBlocksToday.has(block.id);
              return (
                <div key={block.id} className="learning-schedule-item">
                  <div style={{ flex: '1 1 16rem' }}>
                    <strong>
                      {done ? <CheckCircle2 size={15} color="var(--signal)" style={{ verticalAlign: 'middle', marginRight: 6 }} /> : null}
                      {block.label} ({block.timeWindow})
                    </strong>
                    <p>{block.focus}</p>
                  </div>
                  {isOwner ? (
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="learning-btn learning-btn--sm"
                        onClick={() => {
                          setActiveBlockId(block.id);
                          setTimerRunning(true);
                        }}
                        disabled={timerRunning}
                      >
                        <Play size={13} /> Başlat
                      </button>
                      <button
                        type="button"
                        className="learning-btn learning-btn--sm learning-btn--signal"
                        onClick={() => handleManualLog(block.id, block.targetMinutes)}
                        disabled={saving}
                      >
                        +{block.targetMinutes} dk
                      </button>
                    </div>
                  ) : (
                    <span className="learning-pill">{block.targetMinutes} dk</span>
                  )}
                </div>
              );
            })}
          </div>

          {isOwner ? (
            <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--line)', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <select
                className="learning-select"
                style={{ width: 'auto', minWidth: '10rem' }}
                aria-label="Çalışma becerisi"
                value={sessionSkill}
                onChange={(e) => setSessionSkill(e.target.value as LearningSkill)}
              >
                {LEARNING_SKILLS.map((sk) => (
                  <option key={sk} value={sk}>
                    {SKILL_LABELS[sk]}
                  </option>
                ))}
              </select>

              {timerRunning ? (
                <button
                  type="button"
                  className="learning-btn learning-btn--danger learning-btn--sm"
                  onClick={handleStopAndSaveTimer}
                  disabled={saving}
                >
                  <Square size={13} /> Durdur & Kaydet
                </button>
              ) : (
                <>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    className="learning-input"
                    style={{ width: '5.5rem' }}
                    aria-label="Dakika"
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(Number(e.target.value) || 30)}
                  />
                  <button
                    type="button"
                    className="learning-btn learning-btn--primary learning-btn--sm"
                    onClick={() => handleManualLog(undefined, manualMinutes)}
                    disabled={saving}
                  >
                    Süre Ekle
                  </button>
                </>
              )}
            </div>
          ) : null}
        </section>

        <section className="learning-panel" aria-labelledby="skills-and-ai-title">
          <span className="eyebrow">Beceriler & Yapılandırma</span>
          <h3 id="skills-and-ai-title" style={{ margin: '0.2rem 0 1rem' }}>
            Beceri Dağılımı {isOwner ? '& AI Sağlayıcı Ayarları' : ''}
          </h3>

          <div style={{ display: 'grid', gap: '0.65rem', marginBottom: isOwner ? '1.35rem' : 0 }}>
            {track.enabledSkills.map((skill) => {
              const info = analytics.bySkill[skill];
              return (
                <div key={skill} style={{ display: 'grid', gap: '0.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span>{SKILL_LABELS[skill]}</span>
                    <span className="learning-pill" style={{ padding: '0.1rem 0.5rem' }}>
                      %{info.avgMastery} ({info.total} modül)
                    </span>
                  </div>
                  <div className="learning-progress-bar">
                    <span style={{ width: `${info.avgMastery}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {isOwner && onUpdateTrack ? (
            <div style={{ paddingTop: '1rem', borderTop: '1px solid var(--line)', display: 'grid', gap: '0.85rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.92rem' }}>
                  <SlidersHorizontal size={15} /> AI & Alan Ayarları
                </strong>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span className={`learning-pill ${aiStatus?.geminiConfigured ? 'learning-pill--signal' : 'learning-pill--amber'}`}>
                    Gemini: {aiStatus?.geminiConfigured ? 'Hazır' : 'Secret Bekliyor'}
                  </span>
                  <span className={`learning-pill ${aiStatus?.claudeConfigured ? 'learning-pill--signal' : 'learning-pill--amber'}`}>
                    Claude: {aiStatus?.claudeConfigured ? 'Hazır' : 'Secret Bekliyor'}
                  </span>
                </div>
              </div>

              <div className="learning-grid-2">
                <label style={{ display: 'grid', gap: '0.3rem', fontSize: '0.82rem' }}>
                  <span>Metin & Koçluk AI Sağlayıcı</span>
                  <select
                    className="learning-select"
                    value={track.aiProvider ?? 'gemini'}
                    onChange={(e) => onUpdateTrack({ aiProvider: e.target.value as AiProvider })}
                  >
                    {AI_PROVIDERS.map((p) => (
                      <option key={p} value={p}>
                        {p === 'gemini' ? 'Google Gemini API' : 'Anthropic Claude API'}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: '0.3rem', fontSize: '0.82rem' }}>
                  <span>Anlatım Stratejisi</span>
                  <select
                    className="learning-select"
                    value={track.explanationStyle}
                    onChange={(e) =>
                      onUpdateTrack({ explanationStyle: e.target.value as ExplanationStyle })
                    }
                  >
                    {EXPLANATION_STYLES.map((style) => (
                      <option key={style} value={style}>
                        {EXPLANATION_LABELS[style]}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: '0.3rem', fontSize: '0.82rem' }}>
                  <span>Gemini Modeli (Ses + Metin)</span>
                  <select
                    className="learning-select"
                    value={track.geminiModel ?? GEMINI_TEXT_MODELS[0]}
                    onChange={(e) => onUpdateTrack({ geminiModel: e.target.value })}
                  >
                    {(aiStatus?.geminiTextModels.length
                      ? aiStatus.geminiTextModels
                      : GEMINI_TEXT_MODELS
                    ).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: '0.3rem', fontSize: '0.82rem' }}>
                  <span>Claude Modeli (Metin & Redaksiyon)</span>
                  <select
                    className="learning-select"
                    value={track.claudeModel ?? CLAUDE_TEXT_MODELS[0]}
                    onChange={(e) => onUpdateTrack({ claudeModel: e.target.value })}
                  >
                    {(aiStatus?.claudeTextModels.length
                      ? aiStatus.claudeTextModels
                      : CLAUDE_TEXT_MODELS
                    ).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: '0.3rem', fontSize: '0.82rem' }}>
                  <span>Aktif Seviyem</span>
                  <select
                    className="learning-select"
                    value={track.currentLevel}
                    onChange={(e) => onUpdateTrack({ currentLevel: e.target.value as CefrLevel })}
                  >
                    {CEFR_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: '0.3rem', fontSize: '0.82rem' }}>
                  <span>Günlük Hedef (dk)</span>
                  <input
                    type="number"
                    min={15}
                    max={720}
                    className="learning-input"
                    value={track.dailyGoalMinutes}
                    onChange={(e) =>
                      onUpdateTrack({
                        dailyGoalMinutes: Math.max(15, Math.min(720, Number(e.target.value) || 60)),
                      })
                    }
                  />
                </label>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={track.hybridSpeakingMode ?? true}
                  onChange={(e) => onUpdateTrack({ hybridSpeakingMode: e.target.checked })}
                />
                <span>
                  Claude seçiliyken konuşmada <strong>Hibrit Mod</strong> (Gemini sesi dinler + telaffuzu ölçer, Claude gramer koçluğu verir)
                </span>
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center', justifyContent: 'space-between' }}>
                {availableTracks.length > 1 && onSelectTrack ? (
                  <select
                    className="learning-select"
                    style={{ width: 'auto' }}
                    aria-label="Öğrenme alanı seç"
                    value={track.slug}
                    onChange={(e) => onSelectTrack(e.target.value)}
                  >
                    {availableTracks.map((t) => (
                      <option key={t.slug} value={t.slug}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span style={{ fontSize: '0.8rem', color: 'var(--ink-soft)' }}>
                    Bu düzeni başka bir konu/dil için kopyalayabilirsiniz.
                  </span>
                )}

                {onOpenCloneModal ? (
                  <button
                    type="button"
                    className="learning-btn learning-btn--sm"
                    onClick={onOpenCloneModal}
                  >
                    <CopyPlus size={14} /> Yeni Konuya Kopyala
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
};
