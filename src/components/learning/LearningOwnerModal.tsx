import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { LoginPanel, MfaPanel, MisconfiguredPanel, StudioLoading } from '../studio/StudioAuth';
import { useAdminAuth } from '../../context/AdminAuth';
import {
  LEARNING_SKILLS,
  createClonedTrackDraft,
  type LearningItem,
  type LearningSkill,
  type LearningTrack,
} from '../../domain/learning';
import { SKILL_LABELS } from './LearningDashboard';

interface OwnerAuthModalProps {
  open: boolean;
  onClose: () => void;
}

export const OwnerAuthModal = ({ open, onClose }: OwnerAuthModalProps) => {
  const auth = useAdminAuth();
  if (!open) return null;

  return (
    <div className="learning-modal-backdrop" role="dialog" aria-modal="true" aria-label="Sahip Girişi">
      <div className="learning-modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>Sahip Yetkilendirmesi (TOTP MFA)</strong>
          <button type="button" className="learning-btn learning-btn--sm" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        {auth.status === 'misconfigured' ? <MisconfiguredPanel /> : null}
        {auth.status === 'loading' ? <StudioLoading /> : null}
        {auth.status === 'signed-out' ? (
          <LoginPanel error={auth.error} onLogin={auth.login} onClearError={auth.clearError} />
        ) : null}
        {auth.status === 'mfa-required' ? (
          <MfaPanel
            label={auth.mfaLabel}
            error={auth.error}
            onVerify={auth.verifyMfa}
            onCancel={auth.cancelMfa}
            onClearError={auth.clearError}
          />
        ) : null}
        {auth.status === 'authenticated' ? (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <p className="learning-notice">
              Doğrulanmış sahip oturumu aktif: <strong>{auth.user?.email}</strong>
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" className="learning-btn learning-btn--danger learning-btn--sm" onClick={auth.logout}>
                Çıkış Yap
              </button>
              <button type="button" className="learning-btn learning-btn--primary learning-btn--sm" onClick={onClose}>
                Çalışmaya Dön
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

interface CloneTrackModalProps {
  open: boolean;
  sourceTrack: LearningTrack;
  sourceItems: readonly LearningItem[];
  onClose: () => void;
  onClone: (track: LearningTrack, items: LearningItem[]) => Promise<void>;
}

export const CloneTrackModal = ({
  open,
  sourceTrack,
  sourceItems,
  onClose,
  onClone,
}: CloneTrackModalProps) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('');
  const [targetDate, setTargetDate] = useState('2027-06-30');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(90);
  const [copyItems, setCopyItems] = useState(false);
  const [selectedSkills, setSelectedSkills] = useState<LearningSkill[]>([...sourceTrack.enabledSkills]);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const toggleSkill = (skill: LearningSkill) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill],
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      const draft = createClonedTrackDraft(sourceTrack, sourceItems, {
        title,
        subtitle: subtitle || `${title} kişisel öğrenme yolculuğu ve takip panosu.`,
        targetLanguage: targetLanguage || title,
        targetDate,
        dailyGoalMinutes,
        copyItems,
        enabledSkills: selectedSkills.length ? selectedSkills : ['reading', 'writing', 'grammar'],
      });
      await onClone(draft.track, draft.items);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="learning-modal-backdrop" role="dialog" aria-modal="true" aria-label="Öğrenme Alanını Kopyala">
      <form className="learning-modal" onSubmit={handleSubmit}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Bu Sistemi Yeni Konuya Kopyala</h3>
          <button type="button" className="learning-btn learning-btn--sm" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.86rem' }}>
          <span>Yeni Alan Başlığı</span>
          <input
            className="learning-input"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Örn. İspanyolca A1-B2 veya Rust Sistem Programlama"
          />
        </label>

        <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.86rem' }}>
          <span>Hedef Konu / Dil</span>
          <input
            className="learning-input"
            required
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            placeholder="Örn. Español / Rust"
          />
        </label>

        <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.86rem' }}>
          <span>Açıklama</span>
          <input
            className="learning-input"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Kısa hedef açıklaması..."
          />
        </label>

        <div className="learning-grid-2">
          <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.86rem' }}>
            <span>Hedef Tarih</span>
            <input
              type="date"
              className="learning-input"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </label>
          <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.86rem' }}>
            <span>Günlük Hedef (dk)</span>
            <input
              type="number"
              min={15}
              max={720}
              className="learning-input"
              value={dailyGoalMinutes}
              onChange={(e) => setDailyGoalMinutes(Number(e.target.value) || 60)}
            />
          </label>
        </div>

        <div style={{ display: 'grid', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.86rem' }}>Etkin Beceriler</span>
          <div className="learning-filter-group">
            {LEARNING_SKILLS.map((sk) => (
              <button
                key={sk}
                type="button"
                className={`learning-chip${selectedSkills.includes(sk) ? ' is-active' : ''}`}
                onClick={() => toggleSkill(sk)}
              >
                {SKILL_LABELS[sk]}
              </button>
            ))}
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem' }}>
          <input
            type="checkbox"
            checked={copyItems}
            onChange={(e) => setCopyItems(e.target.checked)}
          />
          <span>Mevcut Kanban müfredat şablonunu da kopyala (sıfırlanmış ilerleme ile)</span>
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" className="learning-btn learning-btn--sm" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="learning-btn learning-btn--primary learning-btn--sm" disabled={submitting}>
            {submitting ? 'Oluşturuluyor…' : 'Yeni Alanı Oluştur'}
          </button>
        </div>
      </form>
    </div>
  );
};
