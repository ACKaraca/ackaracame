import { useState, type FormEvent } from 'react';
import {
  FileText,
  Globe,
  Lock,
  MessageSquare,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { sanitizeSlug } from '../../domain/content';
import {
  CEFR_LEVELS,
  parseImportedMarkdown,
  type CefrLevel,
  type LearningConversation,
  type LearningDocument,
  type LearningItem,
} from '../../domain/learning';

interface LearningVaultProps {
  trackSlug: string;
  documents: readonly LearningDocument[];
  conversations: readonly LearningConversation[];
  isOwner: boolean;
  onSaveDocument?: (doc: LearningDocument) => Promise<void>;
  onDeleteDocument?: (docId: string) => Promise<void>;
  onSaveConversation?: (conv: LearningConversation) => Promise<void>;
  onDeleteConversation?: (convId: string) => Promise<void>;
  onImportItems?: (items: LearningItem[]) => Promise<void>;
}

export const LearningVault = ({
  trackSlug,
  documents,
  conversations,
  isOwner,
  onSaveDocument,
  onDeleteDocument,
  onSaveConversation,
  onDeleteConversation,
  onImportItems,
}: LearningVaultProps) => {
  const [vaultTab, setVaultTab] = useState<'documents' | 'conversations'>('documents');
  const [showNewDoc, setShowNewDoc] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const [docTitle, setDocTitle] = useState('');
  const [docLevel, setDocLevel] = useState<CefrLevel>('A1');
  const [docContent, setDocContent] = useState('');
  const [importText, setImportText] = useState('');
  const [importLevel, setImportLevel] = useState<CefrLevel>('A1');
  const [alsoCreateKanban, setAlsoCreateKanban] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleCreateDoc = async (event: FormEvent) => {
    event.preventDefault();
    if (!onSaveDocument || !docTitle.trim() || !docContent.trim()) return;
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const id = `${sanitizeSlug(docTitle).slice(0, 48) || 'doc'}-${Date.now().toString(36)}`;
      await onSaveDocument({
        id,
        trackSlug,
        title: docTitle.trim(),
        kind: 'note',
        level: docLevel,
        content: docContent.trim(),
        tags: [docLevel.toLowerCase()],
        isPublic: false, // Always private by default
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setDocTitle('');
      setDocContent('');
      setShowNewDoc(false);
    } finally {
      setBusy(false);
    }
  };

  const handleImportMarkdown = async (event: FormEvent) => {
    event.preventDefault();
    if (!onSaveDocument || !importText.trim()) return;
    setBusy(true);
    try {
      const { document, suggestedItems } = parseImportedMarkdown(importText, {
        trackSlug,
        level: importLevel,
      });
      await onSaveDocument(document);
      if (alsoCreateKanban && onImportItems && suggestedItems.length) {
        await onImportItems(suggestedItems);
      }
      setImportText('');
      setShowImport(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="learning-filters">
        <div className="learning-filter-group">
          <button
            type="button"
            className={`learning-chip${vaultTab === 'documents' ? ' is-active' : ''}`}
            onClick={() => setVaultTab('documents')}
          >
            <FileText size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            Dökümanlarım ({documents.length})
          </button>
          <button
            type="button"
            className={`learning-chip${vaultTab === 'conversations' ? ' is-active' : ''}`}
            onClick={() => setVaultTab('conversations')}
          >
            <MessageSquare size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            Konuşmalarım ({conversations.length})
          </button>
        </div>

        {isOwner && vaultTab === 'documents' ? (
          <div className="learning-filter-group">
            <button
              type="button"
              className="learning-btn learning-btn--sm"
              onClick={() => {
                setShowImport((v) => !v);
                setShowNewDoc(false);
              }}
            >
              <Upload size={14} /> Gemini / NotebookLM Notu İçe Aktar
            </button>
            <button
              type="button"
              className="learning-btn learning-btn--primary learning-btn--sm"
              onClick={() => {
                setShowNewDoc((v) => !v);
                setShowImport(false);
              }}
            >
              <Plus size={14} /> Yeni Döküman
            </button>
          </div>
        ) : null}
      </div>

      <div className="learning-notice">
        {isOwner
          ? 'Gizlilik Kuralı: Oluşturulan veya AI ile kaydedilen tüm döküman ve konuşmalar varsayılan olarak GİZLİ (🔒) tutulur. Ziyaretçiler yalnızca 🌐 Herkese Açık olarak işaretlediklerinizi görür.'
          : 'Saltokunur Görünüm: Burada yalnızca yazarın paylaşmayı seçtiği çalışma dökümanları ve konuşma örnekleri listelenir; kişisel notlar gizli tutulur.'}
      </div>

      {isOwner && showNewDoc ? (
        <form className="learning-panel" onSubmit={handleCreateDoc} style={{ display: 'grid', gap: '0.75rem' }}>
          <h3 style={{ margin: 0 }}>Yeni Çalışma Dökümanı (Varsayılan: Gizli)</h3>
          <div className="learning-grid-2">
            <input
              className="learning-input"
              required
              placeholder="Başlık (örn. A1 Artikel Kuralları)"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
            />
            <select
              className="learning-select"
              value={docLevel}
              onChange={(e) => setDocLevel(e.target.value as CefrLevel)}
            >
              {CEFR_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
          <textarea
            className="learning-textarea"
            rows={6}
            required
            placeholder="Almanca notlarınız veya çalışma metniniz..."
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="learning-btn learning-btn--sm" onClick={() => setShowNewDoc(false)}>
              İptal
            </button>
            <button type="submit" className="learning-btn learning-btn--primary learning-btn--sm" disabled={busy}>
              Gizli Olarak Kaydet
            </button>
          </div>
        </form>
      ) : null}

      {isOwner && showImport ? (
        <form className="learning-panel" onSubmit={handleImportMarkdown} style={{ display: 'grid', gap: '0.75rem' }}>
          <h3 style={{ margin: 0 }}>Web Gemini / NotebookLM Notunu İçe Aktar</h3>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
            Daha önce hazırladığınız Markdown veya düz metin çalışma planını buraya yapıştırın; gizli döküman olarak kaydedilir ve başlıklarından otomatik Kanban görevleri üretilebilir.
          </p>
          <select
            className="learning-select"
            style={{ width: 'auto' }}
            value={importLevel}
            onChange={(e) => setImportLevel(e.target.value as CefrLevel)}
          >
            {CEFR_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
          <textarea
            className="learning-textarea"
            rows={7}
            required
            placeholder="# A1 Hafta 1 Planı&#10;- Telaffuz ve alfabe&#10;- der/die/das kuralları..."
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem' }}>
            <input
              type="checkbox"
              checked={alsoCreateKanban}
              onChange={(e) => setAlsoCreateKanban(e.target.checked)}
            />
            <span>Başlık ve maddelerden otomatik Kanban kartları oluştur</span>
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="learning-btn learning-btn--sm" onClick={() => setShowImport(false)}>
              İptal
            </button>
            <button type="submit" className="learning-btn learning-btn--primary learning-btn--sm" disabled={busy}>
              İçe Aktar
            </button>
          </div>
        </form>
      ) : null}

      {vaultTab === 'documents' ? (
        documents.length ? (
          <div style={{ display: 'grid', gap: '1rem' }}>
            {documents.map((doc) => (
              <article key={doc.id} className="learning-panel" style={{ display: 'grid', gap: '0.75rem' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                    <span className="learning-pill learning-pill--accent">{doc.level}</span>
                    <span className="learning-pill">{doc.kind}</span>
                    {typeof doc.score === 'number' ? (
                      <span className="learning-pill learning-pill--signal">Puan: {doc.score}/100</span>
                    ) : null}
                    <span className={`learning-pill ${doc.isPublic ? 'learning-pill--signal' : 'learning-pill--amber'}`}>
                      {doc.isPublic ? <Globe size={12} /> : <Lock size={12} />}
                      {doc.isPublic ? 'Herkese Açık' : 'Gizli'}
                    </span>
                  </div>

                  {isOwner && onSaveDocument ? (
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="learning-btn learning-btn--sm"
                        onClick={() => onSaveDocument({ ...doc, isPublic: !doc.isPublic })}
                      >
                        {doc.isPublic ? 'Gizliye Al' : 'Ziyaretçilere Aç'}
                      </button>
                      {onDeleteDocument ? (
                        <button
                          type="button"
                          className="learning-btn learning-btn--sm learning-btn--danger"
                          aria-label="Dökümanı sil"
                          onClick={() => onDeleteDocument(doc.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <h3 style={{ margin: 0 }}>{doc.title}</h3>
                {doc.prompt ? (
                  <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                    <strong>Görev:</strong> {doc.prompt}
                  </p>
                ) : null}
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'inherit',
                    lineHeight: 1.65,
                    background: 'var(--bg)',
                    padding: '0.9rem',
                    borderRadius: '0.85rem',
                    border: '1px solid var(--line)',
                  }}
                >
                  {doc.content}
                </pre>
                {doc.aiFeedback ? (
                  <div className="learning-notice">
                    <strong>AI Geri Bildirimi:</strong>
                    <p style={{ margin: '0.35rem 0 0', whiteSpace: 'pre-wrap' }}>{doc.aiFeedback}</p>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="learning-panel">
            <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
              {isOwner
                ? 'Henüz kayıtlı döküman yok. Yazma egzersizlerinden veya yukarıdan yeni döküman oluşturabilirsiniz.'
                : 'Henüz ziyaretçilere açık paylaşılmış bir döküman bulunmuyor.'}
            </p>
          </div>
        )
      ) : conversations.length ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {conversations.map((conv) => (
            <article key={conv.id} className="learning-panel" style={{ display: 'grid', gap: '0.75rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                  <span className="learning-pill learning-pill--accent">{conv.level}</span>
                  <span className="learning-pill">{conv.mode}</span>
                  <span className="learning-pill">{conv.providerUsed}</span>
                  {typeof conv.averageScore === 'number' ? (
                    <span className="learning-pill learning-pill--signal">
                      Ortalama: {conv.averageScore}/100
                    </span>
                  ) : null}
                  <span className={`learning-pill ${conv.isPublic ? 'learning-pill--signal' : 'learning-pill--amber'}`}>
                    {conv.isPublic ? <Globe size={12} /> : <Lock size={12} />}
                    {conv.isPublic ? 'Herkese Açık' : 'Gizli'}
                  </span>
                </div>

                {isOwner && onSaveConversation ? (
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="learning-btn learning-btn--sm"
                      onClick={() => onSaveConversation({ ...conv, isPublic: !conv.isPublic })}
                    >
                      {conv.isPublic ? 'Gizliye Al' : 'Ziyaretçilere Aç'}
                    </button>
                    {onDeleteConversation ? (
                      <button
                        type="button"
                        className="learning-btn learning-btn--sm learning-btn--danger"
                        aria-label="Konuşmayı sil"
                        onClick={() => onDeleteConversation(conv.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <h3 style={{ margin: 0 }}>{conv.title}</h3>
              <div style={{ display: 'grid', gap: '0.5rem' }}>
                {conv.turns.map((turn, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.75rem 0.9rem',
                      borderRadius: '0.85rem',
                      border: '1px solid var(--line)',
                      background: turn.role === 'user' ? 'var(--accent-soft)' : 'var(--bg)',
                    }}
                  >
                    <strong style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      {turn.role === 'user' ? 'Ben' : 'AI Koç'}
                      {typeof turn.pronunciationScore === 'number'
                        ? ` · Telaffuz ${turn.pronunciationScore}/100`
                        : ''}
                    </strong>
                    <p style={{ margin: '0.3rem 0 0' }}>{turn.text}</p>
                    {turn.translationTr ? (
                      <small style={{ display: 'block', marginTop: '0.25rem', color: 'var(--ink-soft)' }}>
                        {turn.translationTr}
                      </small>
                    ) : null}
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="learning-panel">
          <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
            {isOwner
              ? 'Henüz kayıtlı konuşma oturumu yok. Konuşma veya AI Koç sekmesinden oturumları gizli olarak kaydedebilirsiniz.'
              : 'Henüz ziyaretçilere açık paylaşılmış bir konuşma kaydı bulunmuyor.'}
          </p>
        </div>
      )}
    </div>
  );
};
