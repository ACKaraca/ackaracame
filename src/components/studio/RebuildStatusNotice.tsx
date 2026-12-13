import type {
  SiteRebuildRequest,
  SiteRebuildStatusResult,
} from '../../lib/firebase/adminRepository';
import { StudioLiveStatus } from './StudioLiveStatus';

export type RebuildStatus =
  | { state: 'idle' }
  | { state: 'requesting'; request: SiteRebuildRequest }
  | {
      state: 'deploying';
      request: SiteRebuildRequest;
      requestId: string;
      revision: number;
      acceptedRevision: number;
      coalesced: boolean;
    }
  | {
      state: 'deployed';
      request: SiteRebuildRequest;
      requestId: string;
      revision: number;
      activeRevision: number;
      deploymentId: string | null;
    }
  | { state: 'failed'; request: SiteRebuildRequest; error: string };

export const RebuildStatusNotice = ({
  status,
  onRetry,
}: {
  status: RebuildStatus;
  onRetry: (request: SiteRebuildRequest) => void;
}) => {
  if (status.state === 'idle') return null;
  if (status.state === 'requesting') {
    return (
      <StudioLiveStatus
        tone="pending"
        icon={<span className="studio-spinner" aria-hidden="true" />}
        eyebrow="Manual · exact revision monitor"
        title="Rebuild isteği gönderiliyor."
        body="Statik site ve SEO için güvenli dağıtım hattı çağrılıyor…"
      />
    );
  }
  if (status.state === 'deploying') {
    return (
      <StudioLiveStatus
        tone="pending"
        icon={<span aria-hidden="true">↗</span>}
        eyebrow="Manual · exact revision monitor"
        title="Rebuild hook’u kabul edildi; dağıtım sonucu bekleniyor."
        body={`${status.coalesced ? 'Değişiklik önceki istekle birleştirildi ve kaybolmadan hook’a ulaştı.' : 'Dağıtım hattı isteği kabul etti.'} Bu bildirim henüz canlı site başarısı değildir. Hedef revizyon: ${status.revision} · Hook revizyonu: ${status.acceptedRevision} · İstek: ${status.requestId}`}
      />
    );
  }
  if (status.state === 'deployed') {
    return (
      <StudioLiveStatus
        tone="success"
        icon={<span aria-hidden="true">✓</span>}
        eyebrow="Manual · exact revision monitor"
        title="Statik dağıtım canlı olarak doğrulandı."
        body={`Revizyon ${status.revision}, aktif yayın revizyonu ${status.activeRevision}.${status.deploymentId ? ` Dağıtım: ${status.deploymentId}` : ''}`}
      />
    );
  }
  return (
    <StudioLiveStatus
      tone="failed"
      assertive
      icon={<span aria-hidden="true">!</span>}
      eyebrow="Manual · exact revision monitor"
      title="Statik site henüz güncellenmedi."
      body={`${status.error} Rebuild isteğini yeniden deneyebilirsiniz; mevcut Firestore içeriği değişmeden korunur.`}
      action={(
        <button type="button" className="studio-button studio-button--danger" onClick={() => onRetry(status.request)}>
          Rebuild’i yeniden dene
        </button>
      )}
    />
  );
};

const latestRebuildPresentation = (status: SiteRebuildStatusResult) => {
  const revision = status.targetRevision;
  if (status.state === 'idle') {
    return {
      label: 'Idle',
      title: 'Bekleyen otomatik rebuild yok.',
      body: status.activeRevision > 0
        ? `Son doğrulanan canlı revizyon ${status.activeRevision}.`
        : 'Henüz sunucu tarafından istenmiş bir rebuild bulunmuyor.',
      tone: 'pending' as const,
    };
  }
  if (
    status.state === 'hook-failed'
    || status.state === 'deploy-failed'
    || status.queueStatus === 'failed'
    || ['prepare-failed', 'finalize-failed', 'aborted'].includes(status.deploymentStatus)
  ) {
    return {
      label: 'Başarısız',
      title: status.state === 'hook-failed' ? 'Otomatik rebuild hook aşamasında başarısız.' : 'Otomatik dağıtım başarısız.',
      body: `Revizyon ${revision} tamamlanamadı (${status.failureCode ?? status.deploymentStatus}). Firestore içeriği korunuyor; manuel recovery kullanılabilir.`,
      tone: 'failed' as const,
    };
  }
  if (status.state === 'active') {
    return {
      label: 'Canlı',
      title: 'Otomatik rebuild canlı olarak doğrulandı.',
      body: `Hedef revizyon ${revision}; aktif revizyon ${status.activeRevision}.${status.activeDeploymentId ? ` Dağıtım: ${status.activeDeploymentId}` : ''}`,
      tone: 'success' as const,
    };
  }
  if (status.state === 'awaiting-hook' && status.queueStatus === 'queued') {
    return {
      label: 'Kuyrukta',
      title: 'Otomatik rebuild dayanıklı kuyrukta.',
      body: `Revizyon ${revision} sunucu outbox’ında bekliyor; hook henüz kabul edilmedi.`,
      tone: 'pending' as const,
    };
  }
  if (status.state === 'awaiting-hook' || status.state === 'dispatching') {
    return {
      label: 'Hook',
      title: 'Otomatik rebuild hook’a gönderiliyor.',
      body: `Revizyon ${revision} güvenli dağıtım hattına aktarılıyor.`,
      tone: 'pending' as const,
    };
  }
  if (status.deploymentStatus === 'finalizing') {
    return {
      label: 'Deploy',
      title: 'Otomatik deploy etkinleştiriliyor.',
      body: `Revizyon ${revision} build aşamasını geçti; canlı yayın doğrulaması bekleniyor.`,
      tone: 'pending' as const,
    };
  }
  return {
    label: 'Build',
    title: status.deploymentStatus === 'prepared' ? 'Otomatik build hazır.' : 'Otomatik build hazırlanıyor.',
    body: `Revizyon ${revision} için hook kabul edildi; build/deploy hattı izleniyor.`,
    tone: 'pending' as const,
  };
};

export const LatestRebuildStatusNotice = ({
  result,
  loading,
  error,
  onRefresh,
}: {
  result: SiteRebuildStatusResult | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}) => {
  if (!result && loading) {
    return (
      <StudioLiveStatus
        tone="pending"
        icon={<span className="studio-spinner" aria-hidden="true" />}
        title="Sunucu rebuild durumu okunuyor."
        body="Otomatik outbox ve canlı dağıtım revizyonu doğrulanıyor…"
      />
    );
  }
  if (!result) {
    return (
      <StudioLiveStatus
        tone="failed"
        assertive
        icon={<span aria-hidden="true">!</span>}
        title="Otomatik rebuild durumu okunamadı."
        body={`${error || 'Bilinmeyen durum okuma hatası.'} İçerik kaydı bundan etkilenmedi.`}
        action={(
          <button type="button" className="studio-button studio-button--danger" onClick={onRefresh} disabled={loading}>
            Durumu yeniden oku
          </button>
        )}
      />
    );
  }

  const presentation = latestRebuildPresentation(result);
  const assertive = Boolean(error) || presentation.tone === 'failed';
  return (
    <StudioLiveStatus
      tone={error ? 'failed' : presentation.tone}
      assertive={assertive}
      icon={(
        <span aria-hidden="true">
          {presentation.tone === 'success' ? '✓' : presentation.tone === 'failed' || error ? '!' : '↗'}
        </span>
      )}
      eyebrow={`${presentation.label} · automatic outbox`}
      title={presentation.title}
      body={`${presentation.body}${error ? ` Son durum yenilemesi başarısız: ${error}` : ''}`}
      action={(
        <button type="button" className="studio-button studio-button--quiet" onClick={onRefresh} disabled={loading}>
          {loading ? 'Okunuyor…' : 'Durumu yenile'}
        </button>
      )}
    />
  );
};
