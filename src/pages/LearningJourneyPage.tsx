import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowLeft,
  BookMarked,
  Columns3,
  FolderLock,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Link, useLocation } from 'wouter';
import {
  DEFAULT_GERMAN_ITEMS,
  DEFAULT_GERMAN_TRACK,
  DEFAULT_GERMAN_VOCAB_STARTER,
} from '../data/germanCurriculum';
import {
  computeTrackAnalytics,
  localDateKey,
  type AiProviderStatus,
  type LearningConversation,
  type LearningDocument,
  type LearningItem,
  type LearningSkill,
  type LearningStudySession,
  type LearningTrack,
  type LearningVocabCard,
} from '../domain/learning';
import { AdminAuthProvider, useAdminAuth } from '../context/AdminAuth';
import { useAppPreferences } from '../context/AppPreferences';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { useLocaleHref } from '../hooks/useLocaleHref';
import {
  deleteLearningConversation,
  deleteLearningDocument,
  deleteLearningItem,
  fetchLearningAiStatus,
  fetchPublicLearningTrack,
  loadOwnerLearningBundle,
  saveLearningConversation,
  saveLearningDocument,
  saveLearningItem,
  saveLearningStudySession,
  saveLearningTrack,
  saveLearningVocabCard,
  seedTrackBundleToFirestore,
} from '../lib/firebase/learningRepository';
import { LearningDashboard } from '../components/learning/LearningDashboard';
import { LearningKanban } from '../components/learning/LearningKanban';
import { CloneTrackModal, OwnerAuthModal } from '../components/learning/LearningOwnerModal';
import { LearningTrainerKit } from '../components/learning/LearningTrainerKit';
import { LearningVault } from '../components/learning/LearningVault';
import '../styles/learning.css';

type MainTab = 'dashboard' | 'kanban' | 'trainer' | 'vault';

interface WorkspaceProps {
  slug: string;
  isOwner: boolean;
  authModalOpen: boolean;
  onOpenAuthModal: () => void;
  onCloseAuthModal: () => void;
  enableLiveSync: boolean;
}

const LearningJourneyWorkspace = ({
  slug,
  isOwner,
  authModalOpen,
  onOpenAuthModal,
  onCloseAuthModal,
  enableLiveSync,
}: WorkspaceProps) => {
  const { locale } = useAppPreferences();
  const localeHref = useLocaleHref();
  const [, navigate] = useLocation();

  const fallbackTrack: LearningTrack = useMemo(
    () =>
      slug === DEFAULT_GERMAN_TRACK.slug
        ? DEFAULT_GERMAN_TRACK
        : {
            ...DEFAULT_GERMAN_TRACK,
            slug,
            title: slug.replace(/-/g, ' '),
            xp: 0,
            streakDays: 0,
          },
    [slug],
  );

  const [track, setTrack] = useState<LearningTrack>(fallbackTrack);
  const [tracks, setTracks] = useState<LearningTrack[]>([fallbackTrack]);
  const [items, setItems] = useState<LearningItem[]>(
    slug === DEFAULT_GERMAN_TRACK.slug ? DEFAULT_GERMAN_ITEMS : [],
  );
  const [documents, setDocuments] = useState<LearningDocument[]>([]);
  const [conversations, setConversations] = useState<LearningConversation[]>([]);
  const [vocabCards, setVocabCards] = useState<LearningVocabCard[]>(
    slug === DEFAULT_GERMAN_TRACK.slug ? DEFAULT_GERMAN_VOCAB_STARTER : [],
  );
  const [sessions, setSessions] = useState<LearningStudySession[]>([]);
  const [aiStatus, setAiStatus] = useState<AiProviderStatus | null>(null);
  const [seededFromDefault, setSeededFromDefault] = useState(false);

  const [mainTab, setMainTab] = useState<MainTab>('dashboard');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    DEFAULT_GERMAN_ITEMS[0]?.id ?? null,
  );
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useDocumentMeta({
    title: `${track.title} — Ahmet Cem Karaca`,
    description: track.subtitle,
    path: slug === DEFAULT_GERMAN_TRACK.slug ? '/journal/almanca-yolculugu' : `/journal/yolculuk/${slug}`,
    locale,
  });

  useEffect(() => {
    if (!enableLiveSync) return undefined;
    let active = true;

    const load = async () => {
      setSyncing(true);
      setSyncError(null);
      try {
        if (isOwner) {
          const [bundle, status] = await Promise.all([
            loadOwnerLearningBundle(slug),
            fetchLearningAiStatus().catch(() => null),
          ]);
          if (!active) return;
          setTrack(bundle.track);
          setTracks(bundle.tracks);
          setItems(bundle.items);
          setDocuments(bundle.documents);
          setConversations(bundle.conversations);
          setVocabCards(bundle.vocabCards);
          setSessions(bundle.sessions);
          setSeededFromDefault(bundle.seededFromDefault);
          setAiStatus(status);
          if (bundle.items.length && !bundle.items.some((i) => i.id === selectedItemId)) {
            setSelectedItemId(bundle.items[0]?.id ?? null);
          }
        } else {
          const projection = await fetchPublicLearningTrack(slug);
          if (!active || !projection) return;
          setTrack({
            ...fallbackTrack,
            ...projection.track,
          });
          setItems(projection.items);
          setDocuments(projection.documents);
          setConversations(projection.conversations);
          if (projection.items.length && !projection.items.some((i) => i.id === selectedItemId)) {
            setSelectedItemId(projection.items[0]?.id ?? null);
          }
        }
      } catch (err) {
        if (!active) return;
        if (isOwner) {
          setSyncError(err instanceof Error ? err.message : 'Veriler yüklenirken hata oluştu.');
        }
      } finally {
        if (active) setSyncing(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [slug, isOwner, enableLiveSync, fallbackTrack, selectedItemId]);

  const analytics = useMemo(
    () => computeTrackAnalytics(track, items, sessions, vocabCards),
    [track, items, sessions, vocabCards],
  );

  const activeItem = useMemo(
    () => items.find((item) => item.id === selectedItemId) ?? items[0] ?? null,
    [items, selectedItemId],
  );

  const ensurePersistedSeed = async () => {
    if (!seededFromDefault) return;
    await seedTrackBundleToFirestore(track, items, vocabCards);
    setSeededFromDefault(false);
  };

  const handleUpdateTrack = async (patch: Partial<LearningTrack>) => {
    await ensurePersistedSeed();
    const updated = await saveLearningTrack({ ...track, ...patch });
    setTrack(updated);
    setTracks((prev) => prev.map((t) => (t.slug === updated.slug ? updated : t)));
  };

  const handleSaveItem = async (nextItem: LearningItem) => {
    await ensurePersistedSeed();
    const saved = await saveLearningItem(nextItem);
    setItems((prev) => {
      const exists = prev.some((i) => i.id === saved.id);
      const next = exists ? prev.map((i) => (i.id === saved.id ? saved : i)) : [...prev, saved];
      return next.sort((a, b) => a.order - b.order);
    });
  };

  const handleDeleteItem = async (itemId: string) => {
    await deleteLearningItem(itemId);
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  };

  const handleSaveDocument = async (docData: LearningDocument) => {
    await ensurePersistedSeed();
    const saved = await saveLearningDocument(docData);
    setDocuments((prev) => {
      const exists = prev.some((d) => d.id === saved.id);
      return exists ? prev.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...prev];
    });
  };

  const handleDeleteDocument = async (docId: string) => {
    await deleteLearningDocument(docId);
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleSaveConversation = async (conv: LearningConversation) => {
    await ensurePersistedSeed();
    const saved = await saveLearningConversation(conv);
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
    });
  };

  const handleDeleteConversation = async (convId: string) => {
    await deleteLearningConversation(convId);
    setConversations((prev) => prev.filter((c) => c.id !== convId));
  };

  const handleSaveVocabCard = async (card: LearningVocabCard) => {
    await ensurePersistedSeed();
    const saved = await saveLearningVocabCard(card);
    setVocabCards((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
    });
  };

  const handleLogSession = async (input: {
    minutes: number;
    skill: LearningSkill;
    completedBlockId?: string;
    note?: string;
    xpOverride?: number;
  }) => {
    await ensurePersistedSeed();
    const today = localDateKey();
    const xpEarned = input.xpOverride ?? Math.max(10, input.minutes);
    const session: LearningStudySession = {
      id: `sess-${Date.now().toString(36)}`,
      trackSlug: track.slug,
      date: today,
      minutes: input.minutes,
      skill: input.skill,
      xpEarned,
      itemId: activeItem?.id,
      completedBlockId: input.completedBlockId,
      note: input.note,
      createdAt: new Date().toISOString(),
    };
    const saved = await saveLearningStudySession(session);
    setSessions((prev) => [saved, ...prev]);

    const yesterday = localDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
    const nextStreak =
      track.lastStudyDate === today
        ? track.streakDays
        : track.lastStudyDate === yesterday
          ? track.streakDays + 1
          : Math.max(1, track.streakDays);

    await handleUpdateTrack({
      xp: track.xp + xpEarned,
      streakDays: nextStreak,
      lastStudyDate: today,
    });
  };

  const handleCloneTrack = async (newTrack: LearningTrack, clonedItems: LearningItem[]) => {
    await seedTrackBundleToFirestore(newTrack, clonedItems, []);
    setTracks((prev) => [...prev, newTrack]);
    navigate(localeHref(`/journal/yolculuk/${newTrack.slug}`));
  };

  return (
    <main id="main-content" tabIndex={-1} className="learning-page shell">
      <header className="learning-hero">
        <div className="learning-hero__top">
          <Link href={localeHref('/journal')} className="learning-btn learning-btn--sm">
            <ArrowLeft size={14} /> Journal&apos;a dön
          </Link>

          <div className="learning-hero__badges">
            <span className="learning-pill learning-pill--accent">
              {track.currentLevel} → {track.targetLevel}
            </span>
            <span className="learning-pill">
              {isOwner ? (
                <>
                  <ShieldCheck size={14} color="var(--signal)" /> Sahip Modu (Düzenlenebilir)
                </>
              ) : (
                <>
                  <Lock size={14} /> Saltokunur Ziyaretçi Görünümü
                </>
              )}
            </span>
            <button
              type="button"
              className="learning-btn learning-btn--sm"
              onClick={onOpenAuthModal}
            >
              {isOwner ? 'Oturum Yönetimi' : 'Sahip Girişi'}
            </button>
          </div>
        </div>

        <div className="learning-hero__main">
          <div>
            <span className="eyebrow">Personal Learning Hub · {track.targetLanguage}</span>
            <h1 className="learning-hero__title">{track.title}</h1>
            <p className="learning-hero__subtitle">{track.subtitle}</p>
          </div>

          <div className="learning-hero__actions">
            <button
              type="button"
              className="learning-btn learning-btn--primary"
              onClick={() => setMainTab('trainer')}
            >
              <Sparkles size={16} /> Multimodal Eğitim Kiti
            </button>
            <button
              type="button"
              className="learning-btn"
              onClick={() => setMainTab('kanban')}
            >
              <Columns3 size={16} /> Kanban & Müfredat
            </button>
          </div>
        </div>
      </header>

      {syncError ? (
        <div className="learning-notice learning-notice--error" role="alert" style={{ marginTop: '1rem' }}>
          {syncError}
        </div>
      ) : null}

      {isOwner && seededFromDefault ? (
        <div className="learning-notice" style={{ marginTop: '1rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <span>
            Başlangıç A1–C1 Almanca müfredatı (30 modül + 12 starter SRS kartı) henüz Firestore&apos;a yazılmadı. İlk düzenlemenizde otomatik kaydedilir veya hemen kaydedebilirsiniz.
          </span>
          <button
            type="button"
            className="learning-btn learning-btn--primary learning-btn--sm"
            disabled={syncing}
            onClick={() => void ensurePersistedSeed()}
          >
            Müfredatı Firestore&apos;a Kaydet
          </button>
        </div>
      ) : null}

      {/* Main Navigation Tabs */}
      <nav className="learning-tabs" aria-label="Öğrenme Merkezi Bölümleri">
        {[
          { id: 'dashboard', label: 'Genel Bakış & Tempo', icon: LayoutDashboard },
          { id: 'kanban', label: `Kanban & Yol Haritası (${items.length})`, icon: Columns3 },
          { id: 'trainer', label: 'Multimodal AI Kiti', icon: BookMarked },
          {
            id: 'vault',
            label: `Döküman & Konuşmalar (${documents.length + conversations.length})`,
            icon: FolderLock,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              className={`learning-tab${mainTab === tab.id ? ' is-active' : ''}`}
              onClick={() => setMainTab(tab.id as MainTab)}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {mainTab === 'dashboard' ? (
        <LearningDashboard
          track={track}
          analytics={analytics}
          items={items}
          sessions={sessions}
          isOwner={isOwner}
          aiStatus={aiStatus}
          availableTracks={tracks}
          onUpdateTrack={isOwner ? handleUpdateTrack : undefined}
          onLogSession={isOwner ? handleLogSession : undefined}
          onOpenCloneModal={isOwner ? () => setCloneModalOpen(true) : undefined}
          onSelectTrack={(targetSlug) =>
            navigate(
              localeHref(
                targetSlug === DEFAULT_GERMAN_TRACK.slug
                  ? '/journal/almanca-yolculugu'
                  : `/journal/yolculuk/${targetSlug}`,
              ),
            )
          }
          onStartItemPractice={(item) => {
            setSelectedItemId(item.id);
            setMainTab('trainer');
          }}
        />
      ) : null}

      {mainTab === 'kanban' ? (
        <LearningKanban
          trackSlug={track.slug}
          items={items}
          selectedItemId={activeItem?.id ?? null}
          isOwner={isOwner}
          onSelectItem={(item) => setSelectedItemId(item.id)}
          onLaunchTrainer={(item) => {
            setSelectedItemId(item.id);
            setMainTab('trainer');
          }}
          onSaveItem={isOwner ? handleSaveItem : undefined}
          onDeleteItem={isOwner ? handleDeleteItem : undefined}
        />
      ) : null}

      {mainTab === 'trainer' ? (
        <LearningTrainerKit
          track={track}
          activeItem={activeItem}
          vocabCards={vocabCards}
          isOwner={isOwner}
          aiStatus={aiStatus}
          onUpdateTrack={isOwner ? handleUpdateTrack : undefined}
          onUpdateItemMastery={
            isOwner
              ? async (item, score) => {
                  const nextMastery = Math.max(item.masteryScore, Math.min(100, Math.round(score)));
                  await handleSaveItem({
                    ...item,
                    masteryScore: nextMastery,
                    status: nextMastery >= 80 ? 'mastered' : 'review',
                  });
                }
              : undefined
          }
          onSaveDocument={isOwner ? handleSaveDocument : undefined}
          onSaveConversation={isOwner ? handleSaveConversation : undefined}
          onSaveVocabCard={isOwner ? handleSaveVocabCard : undefined}
          onRecordPracticeSession={
            isOwner
              ? (skill, minutes, xp) => handleLogSession({ skill, minutes, xpOverride: xp })
              : undefined
          }
        />
      ) : null}

      {mainTab === 'vault' ? (
        <LearningVault
          trackSlug={track.slug}
          documents={documents}
          conversations={conversations}
          isOwner={isOwner}
          onSaveDocument={isOwner ? handleSaveDocument : undefined}
          onDeleteDocument={isOwner ? handleDeleteDocument : undefined}
          onSaveConversation={isOwner ? handleSaveConversation : undefined}
          onDeleteConversation={isOwner ? handleDeleteConversation : undefined}
          onImportItems={
            isOwner
              ? async (importedItems) => {
                  for (const item of importedItems) {
                    await handleSaveItem(item);
                  }
                }
              : undefined
          }
        />
      ) : null}

      {authModalOpen ? <OwnerAuthModal open={authModalOpen} onClose={onCloseAuthModal} /> : null}
      <CloneTrackModal
        open={cloneModalOpen}
        sourceTrack={track}
        sourceItems={items}
        onClose={() => setCloneModalOpen(false)}
        onClone={handleCloneTrack}
      />
    </main>
  );
};

const AuthenticatedLearningWrapper = ({ slug }: { slug: string }) => {
  const auth = useAdminAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const isOwner = auth.status === 'authenticated';

  return (
    <LearningJourneyWorkspace
      slug={slug}
      isOwner={isOwner}
      authModalOpen={authModalOpen && !isOwner}
      onOpenAuthModal={() => setAuthModalOpen(true)}
      onCloseAuthModal={() => setAuthModalOpen(false)}
      enableLiveSync={true}
    />
  );
};

const emptySubscribe = () => () => undefined;

export default function LearningJourneyPage({
  slug = DEFAULT_GERMAN_TRACK.slug,
}: {
  slug?: string;
}) {
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  if (!hydrated) {
    return (
      <LearningJourneyWorkspace
        slug={slug}
        isOwner={false}
        authModalOpen={false}
        onOpenAuthModal={() => undefined}
        onCloseAuthModal={() => undefined}
        enableLiveSync={false}
      />
    );
  }

  return (
    <AdminAuthProvider>
      <AuthenticatedLearningWrapper slug={slug} />
    </AdminAuthProvider>
  );
}
