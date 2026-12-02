import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Columns3,
  Eye,
  EyeOff,
  Map as MapIcon,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { sanitizeSlug } from '../../domain/content';
import {
  CEFR_LEVELS,
  KANBAN_STATUSES,
  LEARNING_SKILLS,
  type CefrLevel,
  type KanbanStatus,
  type LearningItem,
  type LearningSkill,
} from '../../domain/learning';
import { SKILL_LABELS } from './LearningDashboard';

const STATUS_LABELS: Record<KanbanStatus, string> = {
  backlog: 'Planlandı',
  'in-progress': 'Çalışılıyor',
  review: 'Tekrar (SRS)',
  mastered: 'Tamamlandı',
};

interface LearningKanbanProps {
  trackSlug: string;
  items: readonly LearningItem[];
  selectedItemId: string | null;
  isOwner: boolean;
  onSelectItem: (item: LearningItem) => void;
  onLaunchTrainer: (item: LearningItem) => void;
  onSaveItem?: (item: LearningItem) => Promise<void>;
  onDeleteItem?: (itemId: string) => Promise<void>;
}

export const LearningKanban = ({
  trackSlug,
  items,
  selectedItemId,
  isOwner,
  onSelectItem,
  onLaunchTrainer,
  onSaveItem,
  onDeleteItem,
}: LearningKanbanProps) => {
  const [viewMode, setViewMode] = useState<'kanban' | 'roadmap'>('kanban');
  const [levelFilter, setLevelFilter] = useState<CefrLevel | 'ALL'>('ALL');
  const [skillFilter, setSkillFilter] = useState<LearningSkill | 'ALL'>('ALL');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newLevel, setNewLevel] = useState<CefrLevel>('A1');
  const [newSkill, setNewSkill] = useState<LearningSkill>('grammar');
  const [newGrammar, setNewGrammar] = useState('');
  const [newVocab, setNewVocab] = useState('');
  const [newMinutes, setNewMinutes] = useState(45);

  const filtered = items.filter((item) => {
    if (levelFilter !== 'ALL' && item.level !== levelFilter) return false;
    if (skillFilter !== 'ALL' && item.skill !== skillFilter) return false;
    return true;
  });

  const handleMoveStatus = async (item: LearningItem, status: KanbanStatus) => {
    if (!onSaveItem || item.status === status) return;
    await onSaveItem({
      ...item,
      status,
      masteryScore: status === 'mastered' ? Math.max(85, item.masteryScore) : item.masteryScore,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleCreateItem = async (event: FormEvent) => {
    event.preventDefault();
    if (!onSaveItem || !newTitle.trim()) return;
    const id = `${trackSlug}-${sanitizeSlug(newTitle).slice(0, 36) || 'modul'}-${Date.now().toString(36)}`;
    const created: LearningItem = {
      id,
      trackSlug,
      level: newLevel,
      unit: 1,
      order: items.length + 1,
      skill: newSkill,
      status: 'backlog',
      title: newTitle.trim(),
      summary: newSummary.trim() || `${newLevel} seviyesi kişisel çalışma modülü.`,
      grammarTargets: newGrammar
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      vocabTargets: newVocab
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      estimatedMinutes: newMinutes,
      masteryScore: 0,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      isPublic: true,
      updatedAt: new Date().toISOString(),
    };
    await onSaveItem(created);
    setNewTitle('');
    setNewSummary('');
    setNewGrammar('');
    setNewVocab('');
    setShowAddForm(false);
  };

  const renderCard = (item: LearningItem) => {
    const isSelected = item.id === selectedItemId;
    return (
      <article
        key={item.id}
        className={`learning-task-card${isSelected ? ' is-selected' : ''}`}
        draggable={isOwner}
        onDragStart={() => setDraggedId(item.id)}
        onDragEnd={() => setDraggedId(null)}
        onClick={() => onSelectItem(item)}
      >
        <div className="learning-task-card__meta">
          <span className="learning-pill learning-pill--accent" style={{ padding: '0.15rem 0.45rem' }}>
            {item.level} · Ü{item.unit}
          </span>
          <span className="learning-pill" style={{ padding: '0.15rem 0.45rem' }}>
            {SKILL_LABELS[item.skill]}
          </span>
          <span className="learning-pill learning-pill--signal" style={{ padding: '0.15rem 0.45rem' }}>
            %{item.masteryScore}
          </span>
        </div>

        <h4>{item.title}</h4>
        <p>{item.summary}</p>

        {item.turkishTrapNote ? (
          <div className="learning-notice" style={{ padding: '0.5rem 0.65rem', fontSize: '0.78rem' }}>
            <strong>TR Tuzak Notu:</strong> {item.turkishTrapNote}
          </div>
        ) : null}

        <div className="learning-task-card__actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="learning-btn learning-btn--primary learning-btn--sm"
            onClick={() => onLaunchTrainer(item)}
          >
            <Sparkles size={13} /> {isOwner ? 'Çalış / AI Aç' : 'Detayı Gör'}
          </button>

          {isOwner && onSaveItem ? (
            <>
              <select
                className="learning-select"
                style={{ width: 'auto', padding: '0.25rem 0.5rem', fontSize: '0.78rem' }}
                aria-label={`${item.title} durumu`}
                value={item.status}
                onChange={(e) => handleMoveStatus(item, e.target.value as KanbanStatus)}
              >
                {KANBAN_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="learning-btn learning-btn--sm"
                title={item.isPublic ? 'Ziyaretçilere açık' : 'Yalnızca sahip görür'}
                onClick={() => onSaveItem({ ...item, isPublic: !item.isPublic })}
              >
                {item.isPublic ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>

              {onDeleteItem ? (
                <button
                  type="button"
                  className="learning-btn learning-btn--sm learning-btn--danger"
                  aria-label="Modülü sil"
                  onClick={() => onDeleteItem(item.id)}
                >
                  <Trash2 size={13} />
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </article>
    );
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="learning-filters">
        <div className="learning-filter-group">
          <button
            type="button"
            className={`learning-chip${levelFilter === 'ALL' ? ' is-active' : ''}`}
            onClick={() => setLevelFilter('ALL')}
          >
            Tümü ({items.length})
          </button>
          {CEFR_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`learning-chip${levelFilter === lvl ? ' is-active' : ''}`}
              onClick={() => setLevelFilter(lvl)}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="learning-filter-group">
          <select
            className="learning-select"
            style={{ width: 'auto' }}
            aria-label="Beceri filtresi"
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value as LearningSkill | 'ALL')}
          >
            <option value="ALL">Tüm Beceriler</option>
            {LEARNING_SKILLS.map((sk) => (
              <option key={sk} value={sk}>
                {SKILL_LABELS[sk]}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`learning-btn learning-btn--sm${viewMode === 'kanban' ? ' learning-btn--primary' : ''}`}
            onClick={() => setViewMode('kanban')}
          >
            <Columns3 size={14} /> Kanban
          </button>
          <button
            type="button"
            className={`learning-btn learning-btn--sm${viewMode === 'roadmap' ? ' learning-btn--primary' : ''}`}
            onClick={() => setViewMode('roadmap')}
          >
            <MapIcon size={14} /> Yol Haritası
          </button>

          {isOwner && onSaveItem ? (
            <button
              type="button"
              className="learning-btn learning-btn--sm"
              onClick={() => setShowAddForm((open) => !open)}
            >
              <Plus size={14} /> Yeni Kart
            </button>
          ) : null}
        </div>
      </div>

      {isOwner && showAddForm ? (
        <form className="learning-panel" onSubmit={handleCreateItem} style={{ display: 'grid', gap: '0.85rem' }}>
          <h3 style={{ margin: 0 }}>Yeni Öğrenme Kartı Ekle</h3>
          <div className="learning-grid-3">
            <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.84rem' }}>
              <span>Başlık</span>
              <input
                className="learning-input"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Örn. B2 Konjunktiv I Alıştırmaları"
              />
            </label>
            <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.84rem' }}>
              <span>CEFR Seviyesi</span>
              <select
                className="learning-select"
                value={newLevel}
                onChange={(e) => setNewLevel(e.target.value as CefrLevel)}
              >
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.84rem' }}>
              <span>Beceri</span>
              <select
                className="learning-select"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value as LearningSkill)}
              >
                {LEARNING_SKILLS.map((sk) => (
                  <option key={sk} value={sk}>
                    {SKILL_LABELS[sk]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.84rem' }}>
            <span>Özet</span>
            <input
              className="learning-input"
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Modülde nelerin öğrenileceği..."
            />
          </label>
          <div className="learning-grid-3">
            <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.84rem' }}>
              <span>Gramer Hedefleri (virgülle)</span>
              <input
                className="learning-input"
                value={newGrammar}
                onChange={(e) => setNewGrammar(e.target.value)}
                placeholder="Konjunktiv I, Indirekte Rede"
              />
            </label>
            <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.84rem' }}>
              <span>Kelime Hedefleri (virgülle)</span>
              <input
                className="learning-input"
                value={newVocab}
                onChange={(e) => setNewVocab(e.target.value)}
                placeholder="betonen, behaupten"
              />
            </label>
            <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.84rem' }}>
              <span>Tahmini Süre (dk)</span>
              <input
                type="number"
                min={5}
                max={600}
                className="learning-input"
                value={newMinutes}
                onChange={(e) => setNewMinutes(Number(e.target.value) || 45)}
              />
            </label>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
            <button type="button" className="learning-btn learning-btn--sm" onClick={() => setShowAddForm(false)}>
              Vazgeç
            </button>
            <button type="submit" className="learning-btn learning-btn--primary learning-btn--sm">
              Kartı Kaydet
            </button>
          </div>
        </form>
      ) : null}

      {viewMode === 'kanban' ? (
        <div className="learning-kanban">
          {KANBAN_STATUSES.map((status) => {
            const columnItems = filtered.filter((item) => item.status === status);
            return (
              <section
                key={status}
                className="learning-kanban-col"
                aria-label={STATUS_LABELS[status]}
                onDragOver={(e) => {
                  if (isOwner) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!isOwner || !draggedId) return;
                  const dropped = items.find((i) => i.id === draggedId);
                  if (dropped) void handleMoveStatus(dropped, status);
                  setDraggedId(null);
                }}
              >
                <div className="learning-kanban-col__head">
                  <span>{STATUS_LABELS[status]}</span>
                  <span>{columnItems.length}</span>
                </div>
                {columnItems.length ? (
                  columnItems.map(renderCard)
                ) : (
                  <p style={{ fontSize: '0.82rem', color: 'var(--ink-faint)', margin: '0.5rem 0' }}>
                    Bu sütunda kart yok.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="learning-roadmap">
          {CEFR_LEVELS.map((level) => {
            const levelItems = filtered.filter((item) => item.level === level);
            if (!levelItems.length) return null;
            return (
              <section key={level} className="learning-roadmap-level">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <h3 style={{ margin: 0 }}>
                    {level} Yol Haritası <ArrowRight size={16} style={{ verticalAlign: 'middle' }} />{' '}
                    {levelItems.filter((i) => i.status === 'mastered').length}/{levelItems.length} Tamamlandı
                  </h3>
                </div>
                <div className="learning-roadmap-nodes">{levelItems.map(renderCard)}</div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
