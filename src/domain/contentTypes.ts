export const SUPPORTED_LOCALES = ['tr', 'en'] as const;
export const CONTENT_STATUSES = ['draft', 'published', 'archived'] as const;
export const PROJECT_DISCIPLINES = ['architecture', 'software', 'hybrid', 'research'] as const;
export const PROJECT_FORMATS = ['case-study', 'product', 'experiment', 'academic', 'game'] as const;
export const MAX_CONTENT_DOCUMENT_BYTES = 750 * 1024;
export const MAX_PUBLIC_CONTENT_BUNDLE_BYTES = 2 * 1024 * 1024;

export type Locale = (typeof SUPPORTED_LOCALES)[number];
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export type ProjectDiscipline = (typeof PROJECT_DISCIPLINES)[number];
export type ProjectFormat = (typeof PROJECT_FORMATS)[number];

export interface LocalizedText {
  tr: string;
  en: string;
}

export type CoverVisualVariant =
  | 'architectural-grid'
  | 'code-canvas'
  | 'editorial-collage'
  | 'product-orbit'
  | 'signal-field'
  | 'spatial-gradient';

export interface CoverVisual {
  slug: string;
  palette: string[];
  visualVariant: CoverVisualVariant;
  alt: LocalizedText;
}

export type MediaKind = 'image' | 'video' | 'audio' | 'document' | 'embed';
export type MediaRole = 'cover' | 'gallery' | 'diagram' | 'demo' | 'thumbnail' | 'download';
export type MediaAssetState = 'planned' | 'ready';

export interface Media {
  id: string;
  kind: MediaKind;
  role: MediaRole;
  assetState: MediaAssetState;
  src?: string;
  poster?: string;
  alt: LocalizedText;
  caption?: LocalizedText;
  width?: number;
  height?: number;
  mimeType?: string;
}

export type ContentLinkKind =
  | 'live'
  | 'source'
  | 'article'
  | 'download'
  | 'updates'
  | 'privacy'
  | 'terms'
  | 'safety'
  | 'social'
  | 'contact';

export interface ContentLink {
  kind: ContentLinkKind;
  label: LocalizedText;
  href: string;
  newTab: boolean;
}

export interface ContentMetric {
  id: string;
  label: LocalizedText;
  value: LocalizedText;
  context?: LocalizedText;
  evidenceUrl?: string;
  verified: boolean;
}

export interface TextContentBlock {
  id: string;
  type: 'text';
  eyebrow?: LocalizedText;
  heading: LocalizedText;
  body: LocalizedText;
}

export interface FactsContentBlock {
  id: string;
  type: 'facts';
  heading: LocalizedText;
  items: Array<{
    label: LocalizedText;
    value: LocalizedText;
  }>;
}

export interface MediaContentBlock {
  id: string;
  type: 'media';
  heading?: LocalizedText;
  media: Media;
}

export interface GalleryContentBlock {
  id: string;
  type: 'gallery';
  heading?: LocalizedText;
  items: Media[];
}

export interface QuoteContentBlock {
  id: string;
  type: 'quote';
  quote: LocalizedText;
  attribution?: LocalizedText;
}

export type CodeBlockLanguage =
  | 'typescript'
  | 'javascript'
  | 'python'
  | 'dart'
  | 'json'
  | 'bash'
  | 'text';

export interface CodeContentBlock {
  id: string;
  type: 'code';
  language: CodeBlockLanguage;
  code: string;
  caption?: LocalizedText;
}

export type CalloutTone = 'note' | 'decision' | 'constraint' | 'outcome';

export interface CalloutContentBlock {
  id: string;
  type: 'callout';
  tone: CalloutTone;
  heading: LocalizedText;
  body: LocalizedText;
}

export type ContentBlock =
  | TextContentBlock
  | FactsContentBlock
  | MediaContentBlock
  | GalleryContentBlock
  | QuoteContentBlock
  | CodeContentBlock
  | CalloutContentBlock;

export interface ContentSeo {
  title: LocalizedText;
  description: LocalizedText;
  noIndex: boolean;
}

export type ProjectReleaseStage =
  | 'concept'
  | 'prototype'
  | 'pre-alpha'
  | 'in-development'
  | 'feature-complete'
  | 'beta'
  | 'release-candidate'
  | 'stable'
  | 'live'
  | 'maintained'
  | 'archived';

export interface PortfolioProject {
  slug: string;
  status: ContentStatus;
  discipline: ProjectDiscipline;
  format: ProjectFormat;
  order: number;
  featured: boolean;
  title: LocalizedText;
  dek: LocalizedText;
  year?: number;
  context?: LocalizedText;
  location?: LocalizedText;
  releaseStage?: ProjectReleaseStage;
  technologies: string[];
  topics: string[];
  cover: CoverVisual;
  media: Media[];
  links: ContentLink[];
  metrics: ContentMetric[];
  blocks: ContentBlock[];
  relatedSlugs: string[];
  seo: ContentSeo;
}

export type JournalEntryType = 'journal' | 'lab-note' | 'release-note';

export interface JournalEntry {
  slug: string;
  entryType: JournalEntryType;
  status: ContentStatus;
  order: number;
  title: LocalizedText;
  excerpt: LocalizedText;
  topics: string[];
  cover: CoverVisual;
  blocks: ContentBlock[];
  linkedProjectSlugs: string[];
  publishedAt?: string;
  seo: ContentSeo;
}

export type SiteAvailability = 'open-to-inquiries' | 'limited' | 'unavailable';

export interface SiteSettings {
  siteName: LocalizedText;
  ownerName: LocalizedText;
  headline: LocalizedText;
  introduction: LocalizedText;
  location: LocalizedText;
  contactEmail: string;
  canonicalUrl: string;
  defaultLocale: Locale;
  supportedLocales: Locale[];
  availability: SiteAvailability;
  socialLinks: ContentLink[];
  palette: {
    background: string;
    foreground: string;
    accent: string;
  };
  footerNote: LocalizedText;
  defaultSeo: ContentSeo;
}

export type InquiryType =
  | 'employment'
  | 'architecture'
  | 'product'
  | 'collaboration'
  | 'speaking'
  | 'other';

export type InquiryBudgetBand =
  | 'not-specified'
  | 'under-5k'
  | '5k-15k'
  | '15k-50k'
  | 'over-50k';

export type InquiryTimeline =
  | 'not-specified'
  | 'as-soon-as-possible'
  | 'one-to-three-months'
  | 'flexible';

export type InquiryStatus = 'new' | 'in-review' | 'replied' | 'archived';

export interface Inquiry {
  id?: string;
  name: string;
  email: string;
  organization?: string;
  inquiryType: InquiryType;
  budgetBand?: InquiryBudgetBand;
  timeline?: InquiryTimeline;
  message: string;
  locale: Locale;
  privacyConsent: true;
  website?: '';
  status: InquiryStatus;
  createdAt?: string;
}

export interface ContentBundle {
  settings: SiteSettings;
  projects: PortfolioProject[];
  journal: JournalEntry[];
}

export type JournalRouteBase = 'lab' | 'journal';

export const journalRouteBase = (
  entry: Pick<JournalEntry, 'entryType'>,
): JournalRouteBase => (entry.entryType === 'lab-note' ? 'lab' : 'journal');

export const journalEntryPath = (
  entry: Pick<JournalEntry, 'entryType' | 'slug'>,
): `/${JournalRouteBase}/${string}` => `/${journalRouteBase(entry)}/${entry.slug}`;
