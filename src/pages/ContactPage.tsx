import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowUpRight, CheckCircle2, Copy, Mail, Send, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'wouter';
import { z } from 'zod';
import { FormErrorSummary, type FormErrorSummaryItem } from '../components/ui/FormErrorSummary';
import { FormField } from '../components/ui/FormField';
import { LiveStatusRegion } from '../components/ui/LiveStatusRegion';
import { useAppPreferences } from '../context/AppPreferences';
import { useContent } from '../context/Content';
import { InquirySchema } from '../domain/content';
import { publicInquiryConfigured } from '../lib/firebase/config';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { isAcceptingInquiries } from '../lib/availability';

const ContactFormSchema = InquirySchema.omit({ id: true, status: true, createdAt: true }).extend({
  privacyConsent: z.boolean().refine((value) => value, 'Consent is required.'),
});

type ContactFormInput = z.input<typeof ContactFormSchema>;
type ContactFormOutput = z.output<typeof ContactFormSchema>;

export const contactCopy = {
  tr: {
    eyebrow: 'İletişim / yeni bir konuşma', title: 'İyi bir problemle başlayalım.',
    intro: 'Bir rol, ürün fikri, mimari araç veya işbirliği üzerine konuşmak istiyorsanız; bağlamı ve hedefi kısaca yazın. Mesajları doğrudan ben okuyorum.',
    direct: 'Doğrudan e-posta', copy: 'Kopyala', copied: 'Kopyalandı',
    privacyTitle: 'Mesajınız özel kalır.', privacyBody: 'Bilgiler yalnızca talebinize yanıt vermek ve güvenliği sağlamak için kullanılır; pazarlama listesine eklenmez.',
    requiredLegend: 'Zorunlu alanlar',
    name: 'Ad soyad', email: 'E-posta', organization: 'Şirket / ekip (opsiyonel)', type: 'Görüşme türü', budget: 'Bütçe aralığı (opsiyonel)', timeline: 'Zamanlama (opsiyonel)', message: 'Kısaca anlatın',
    consentLabel: 'Gizlilik onayı',
    consent: 'Mesajımın yanıtlanması amacıyla bilgilerimin işlenmesini kabul ediyorum.', submit: 'Mesajı güvenli gönder', sending: 'Gönderiliyor…',
    nameError: 'Adınız en az iki karakter olmalıdır.',
    emailError: 'Geçerli bir e-posta adresi girin.',
    messageError: 'Mesajınız 20 ile 4000 karakter arasında olmalıdır.',
    consentError: 'Devam etmek için gizlilik onayı gereklidir.',
    successTitle: 'Mesaj ulaştı.', successBody: 'Teşekkürler. Bağlamı inceledikten sonra doğrudan e-posta üzerinden dönüş yapacağım.', another: 'Yeni mesaj gönder',
    fallback: 'Güvenli form bu ortamda yapılandırılmadığı için e-posta uygulamanız açılacak.', error: 'Mesaj gönderilemedi. Lütfen doğrudan e-posta adresini kullanın.',
    unavailableTitle: 'Yeni görüşme formu şu anda kapalı.', unavailableBody: 'Ürün desteği, güvenlik bildirimi veya yasal talep için doğrudan e-posta kanalını kullanabilirsiniz.',
  },
  en: {
    eyebrow: 'Contact / a new conversation', title: 'Let’s begin with a good problem.',
    intro: 'If you would like to discuss a role, a product idea, an architecture tool, or a collaboration, share the context and goal briefly. I read every message directly.',
    direct: 'Direct email', copy: 'Copy', copied: 'Copied',
    privacyTitle: 'Your message stays private.', privacyBody: 'The information is used only to respond to your request and keep the service secure; it is not added to a marketing list.',
    requiredLegend: 'Required fields',
    name: 'Full name', email: 'Email', organization: 'Company / team (optional)', type: 'Conversation type', budget: 'Budget band (optional)', timeline: 'Timeline (optional)', message: 'Tell me briefly',
    consentLabel: 'Privacy consent',
    consent: 'I consent to my information being processed for the purpose of responding to this message.', submit: 'Send message securely', sending: 'Sending…',
    nameError: 'Your name must contain at least two characters.',
    emailError: 'Enter a valid email address.',
    messageError: 'Your message must be between 20 and 4,000 characters.',
    consentError: 'Privacy consent is required to continue.',
    successTitle: 'Message received.', successBody: 'Thank you. I will review the context and reply directly by email.', another: 'Send another message',
    fallback: 'The secure form is not configured in this environment, so your email app will open.', error: 'The message could not be sent. Please use the direct email address.',
    unavailableTitle: 'The new-enquiry form is currently closed.', unavailableBody: 'For product support, security reports, or legal requests, you can still use the direct email channel.',
  },
} as const;

export default function ContactPage() {
  const { locale } = useAppPreferences();
  const { settings } = useContent();
  const t = contactCopy[locale];
  const acceptingInquiries = isAcceptingInquiries(settings.availability);
  const [state, setState] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [copied, setCopied] = useState(false);
  const [errorFocusKey, setErrorFocusKey] = useState(0);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const restoreFormFocusRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);

  const form = useForm<ContactFormInput, unknown, ContactFormOutput>({
    resolver: zodResolver(ContactFormSchema),
    shouldFocusError: false,
    defaultValues: {
      name: '', email: '', organization: '', inquiryType: 'employment', budgetBand: 'not-specified',
      timeline: 'flexible', message: '', locale, privacyConsent: false, website: '',
    },
  });
  const message = String(form.watch('message') ?? '');

  useDocumentMeta({ title: locale === 'tr' ? 'İletişim — Ahmet Cem Karaca' : 'Contact — Ahmet Cem Karaca', description: t.intro, path: '/contact', locale });

  useEffect(() => {
    if (state === 'success') {
      successHeadingRef.current?.focus();
    } else if (state === 'idle' && restoreFormFocusRef.current) {
      restoreFormFocusRef.current = false;
      document.getElementById('contact-name')?.focus();
    }
  }, [state]);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
  }, []);

  const handleSubmit = form.handleSubmit(
    async (values) => {
      if (!acceptingInquiries) return;
      setState('submitting');
      const payload = InquirySchema.parse({ ...values, privacyConsent: true, locale });
      try {
        if (!publicInquiryConfigured) {
          const subject = locale === 'tr' ? `Portfolyo görüşmesi: ${values.inquiryType}` : `Portfolio inquiry: ${values.inquiryType}`;
          const body = `${values.name}\n${values.organization || ''}\n\n${values.message}`;
          window.location.assign(`mailto:${settings.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
          setState('idle');
          return;
        }
        const { submitInquiry } = await import('../lib/firebase/inquiries');
        await submitInquiry(payload);
        setState('success');
        form.reset({ ...form.formState.defaultValues, locale });
      } catch {
        setState('error');
      }
    },
    () => {
      setErrorFocusKey((current) => current + 1);
    },
  );

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(settings.contactEmail);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      window.location.assign(`mailto:${settings.contactEmail}`);
    }
  };

  const nameError = form.formState.errors.name ? t.nameError : undefined;
  const emailError = form.formState.errors.email ? t.emailError : undefined;
  const messageError = form.formState.errors.message ? t.messageError : undefined;
  const consentError = form.formState.errors.privacyConsent ? t.consentError : undefined;

  const errorSummaryItems: FormErrorSummaryItem[] = [
    ...(nameError ? [{ fieldId: 'contact-name', label: t.name, message: nameError }] : []),
    ...(emailError ? [{ fieldId: 'contact-email', label: t.email, message: emailError }] : []),
    ...(messageError ? [{ fieldId: 'contact-message', label: t.message, message: messageError }] : []),
    ...(consentError ? [{ fieldId: 'contact-consent', label: t.consentLabel, message: consentError }] : []),
  ];

  const errorSummaryTitle =
    locale === 'tr'
      ? `${errorSummaryItems.length} alan düzeltilmeli`
      : errorSummaryItems.length === 1
        ? '1 field needs attention'
        : `${errorSummaryItems.length} fields need attention`;

  const typeOptions = [
    ['employment', locale === 'tr' ? 'İş / rol görüşmesi' : 'Role / employment'],
    ['architecture', locale === 'tr' ? 'Mimarlık projesi' : 'Architecture project'],
    ['product', locale === 'tr' ? 'Dijital ürün' : 'Digital product'],
    ['collaboration', locale === 'tr' ? 'İşbirliği' : 'Collaboration'],
    ['speaking', locale === 'tr' ? 'Konuşma / etkinlik' : 'Speaking / event'],
    ['other', locale === 'tr' ? 'Diğer' : 'Other'],
  ];

  return (
    <main id="main-content" tabIndex={-1} className="page contact-page">
      <header className="contact-hero shell"><span className="eyebrow">{t.eyebrow}</span><div><h1>{t.title}</h1><p>{t.intro}</p></div></header>
      <div className="shell contact-layout">
        <aside className="contact-aside">
          {!acceptingInquiries ? <p className="contact-fallback" role="status"><Mail aria-hidden="true" />{locale === 'tr' ? 'Şu anda yeni rol veya proje görüşmesi kabul etmiyorum. Ürün desteği ve yasal talepler için e-posta kanalı açık.' : 'I am not accepting new role or project enquiries right now. Email remains open for product support and legal requests.'}</p> : null}
          <div>
            <span>{t.direct}</span>
            <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}<ArrowUpRight aria-hidden="true" /></a>
            <div className="contact-copy-row">
              <button type="button" onClick={copyEmail}><Copy aria-hidden="true" />{t.copy}</button>
              <LiveStatusRegion className="contact-copy-status">{copied ? t.copied : ''}</LiveStatusRegion>
            </div>
          </div>
          <div className="contact-privacy"><ShieldCheck aria-hidden="true" /><h2>{t.privacyTitle}</h2><p>{t.privacyBody}</p><Link href="/privacy">{locale === 'tr' ? 'Gizlilik politikasını oku' : 'Read the privacy policy'}</Link></div>
          {acceptingInquiries && !publicInquiryConfigured ? <p className="contact-fallback"><Mail aria-hidden="true" />{t.fallback}</p> : null}
        </aside>

        <section className="contact-form-panel">
          {!acceptingInquiries ? (
            <div className="contact-success" role="status">
              <Mail aria-hidden="true" />
              <h2>{t.unavailableTitle}</h2>
              <p>{t.unavailableBody}</p>
              <a className="button button--ghost" href={`mailto:${settings.contactEmail}`}>{t.direct}<ArrowUpRight aria-hidden="true" /></a>
            </div>
          ) : state === 'success' ? (
            <div className="contact-success" role="status">
              <CheckCircle2 aria-hidden="true" />
              <h2 ref={successHeadingRef} tabIndex={-1}>{t.successTitle}</h2>
              <p>{t.successBody}</p>
              <button
                type="button"
                className="button button--ghost"
                onClick={() => {
                  restoreFormFocusRef.current = true;
                  setState('idle');
                }}
              >
                {t.another}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <FormErrorSummary
                id="contact-error-summary"
                title={errorSummaryTitle}
                errors={errorSummaryItems}
                focusKey={errorFocusKey}
              />
              <p className="form-required-note">
                <span className="form-field__required" aria-hidden="true">*</span> {t.requiredLegend}
              </p>
              <div className="form-grid">
                <FormField id="contact-name" label={t.name} required error={nameError}>
                  {(controlProps) => <input {...controlProps} {...form.register('name')} autoComplete="name" />}
                </FormField>
                <FormField id="contact-email" label={t.email} required error={emailError}>
                  {(controlProps) => <input {...controlProps} {...form.register('email')} type="email" autoComplete="email" />}
                </FormField>
                <FormField id="contact-organization" label={t.organization} className="form-grid__wide">
                  {(controlProps) => <input {...controlProps} {...form.register('organization')} autoComplete="organization" />}
                </FormField>
                <FormField id="contact-type" label={t.type}>
                  {(controlProps) => (
                    <select {...controlProps} {...form.register('inquiryType')}>
                      {typeOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  )}
                </FormField>
                <FormField id="contact-budget" label={t.budget}>
                  {(controlProps) => (
                    <select {...controlProps} {...form.register('budgetBand')}>
                      <option value="not-specified">—</option>
                      <option value="under-5k">&lt; €5k</option>
                      <option value="5k-15k">€5k—15k</option>
                      <option value="15k-50k">€15k—50k</option>
                      <option value="over-50k">€50k+</option>
                    </select>
                  )}
                </FormField>
                <FormField id="contact-timeline" label={t.timeline}>
                  {(controlProps) => (
                    <select {...controlProps} {...form.register('timeline')}>
                      <option value="not-specified">—</option>
                      <option value="as-soon-as-possible">{locale === 'tr' ? 'Mümkün olan en kısa sürede' : 'As soon as possible'}</option>
                      <option value="one-to-three-months">{locale === 'tr' ? '1—3 ay' : '1—3 months'}</option>
                      <option value="flexible">{locale === 'tr' ? 'Esnek' : 'Flexible'}</option>
                    </select>
                  )}
                </FormField>
                <FormField
                  id="contact-message"
                  label={t.message}
                  required
                  className="form-grid__wide"
                  hint={`${message.length} / 4000`}
                  hintId="contact-message-count"
                  hintClassName="form-counter"
                  error={messageError}
                >
                  {(controlProps) => <textarea {...controlProps} {...form.register('message')} rows={8} maxLength={4000} />}
                </FormField>
              </div>
              <label className="honeypot" aria-hidden="true"><span>Website</span><input {...form.register('website')} tabIndex={-1} autoComplete="off" /></label>
              <FormField
                id="contact-consent"
                label={t.consent}
                required
                layout="checkbox"
                error={consentError}
              >
                {(controlProps) => <input type="checkbox" {...controlProps} {...form.register('privacyConsent')} />}
              </FormField>
              {state === 'error' ? <p className="form-error" role="alert">{t.error}</p> : null}
              <button type="submit" className="button button--primary contact-submit" disabled={state === 'submitting'}>{state === 'submitting' ? t.sending : t.submit}<Send aria-hidden="true" /></button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
