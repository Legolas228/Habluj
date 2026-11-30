import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useTranslation } from '../hooks/useTranslation';
import { submitLeadCapture } from '../services/leads';
import Input from './ui/Input';
import Button from './ui/Button';
import TurnstileField from './TurnstileField';
import { trackImpact } from '../utils/analytics';

const mapPreferredLanguage = (language) => {
  if (language === 'cz') return 'cz';
  if (language === 'es') return 'es';
  return 'sk';
};

const mapWaitlistSource = (courseType) => {
  if (courseType === 'individual') return 'waitlist_individual';
  if (courseType === 'small_group') return 'waitlist_small_group';
  return 'waitlist_intensive';
};

const INTENSIVE_COURSE_OPTIONS = [
  { value: 'intensive_a1', labelKey: 'waitlist.intensiveCourse.summerA1' },
  { value: 'intensive_a2', labelKey: 'waitlist.intensiveCourse.summerA2' },
  { value: 'intensive_b1', labelKey: 'waitlist.intensiveCourse.summerB1' },
  { value: 'intensive_conversation', labelKey: 'waitlist.intensiveCourse.conversation' },
];

const GROUP_COURSE_OPTIONS = [
  { value: 'group_small', labelKey: 'waitlist.groupCourse.small' },
  { value: 'group_maturita', labelKey: 'waitlist.groupCourse.maturita' },
  { value: 'group_pair', labelKey: 'waitlist.groupCourse.pair' },
  { value: 'group_private', labelKey: 'waitlist.groupCourse.private' },
];

const FieldLabel = ({ children, required = false }) => (
  <span className="text-sm font-medium text-foreground">
    {children}{required && <span className="ml-1 text-destructive" aria-hidden="true">*</span>}
  </span>
);

const WaitlistForm = ({
  preferredCourseType = 'intensive',
  preferredIntensiveCourse = 'intensive_a1',
  preferredGroupCourse = 'group_pair',
}) => {
  const { t, language } = useTranslation();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const waitlistSchema = z.object({
    fullName: z.string().trim().min(2, { message: t('waitlist.error') }),
    email: z.string().trim().email({ message: t('waitlist.error') }),
    phone: z.string(),
    message: z.string(),
    courseType: z.enum(['individual', 'intensive', 'small_group']),
    intensiveCourse: z.string(),
    groupCourse: z.string(),
    consentPrivacy: z.boolean().refine((value) => value, { message: t('waitlist.privacyConsent') }),
    consentMarketing: z.boolean(),
  });
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(waitlistSchema),
    defaultValues: {
      fullName: '', email: '', phone: '', message: '',
      courseType: preferredCourseType,
      intensiveCourse: preferredIntensiveCourse,
      groupCourse: preferredGroupCourse,
      consentPrivacy: false,
      consentMarketing: false,
    },
  });
  const courseType = watch('courseType');
  const intensiveCourse = watch('intensiveCourse');
  const groupCourse = watch('groupCourse');

  useEffect(() => {
    setValue('courseType', preferredCourseType || 'intensive');
  }, [preferredCourseType, setValue]);

  useEffect(() => {
    setValue('groupCourse', preferredGroupCourse || 'group_pair');
  }, [preferredGroupCourse, setValue]);

  useEffect(() => {
    setValue('intensiveCourse', preferredIntensiveCourse || 'intensive_a1');
  }, [preferredIntensiveCourse, setValue]);

  useEffect(() => {
    if (courseType !== 'intensive') {
      setValue('intensiveCourse', 'intensive_a1');
    }
    if (courseType !== 'small_group') {
      setValue('groupCourse', 'group_pair');
    }
  }, [courseType, setValue]);

  const onSubmit = async (data) => {
    setError('');

    setStatus('submitting');
    try {
      const source = mapWaitlistSource(data.courseType);
      const selectedCourse = data.courseType === 'individual'
        ? 'individual'
        : data.courseType === 'intensive'
          ? data.intensiveCourse
          : data.groupCourse;
      const courseMeta = `[COURSE:${selectedCourse}]`;
      const combinedNotes = [courseMeta, data.message.trim()].filter(Boolean).join('\n').trim();

      await submitLeadCapture({
        full_name: data.fullName.trim(),
        email: data.email.trim().toLowerCase(),
        phone: data.phone.trim(),
        preferred_language: mapPreferredLanguage(language),
        source,
        notes: combinedNotes,
        consent_privacy: data.consentPrivacy,
        consent_marketing: data.consentMarketing,
        consent_version: 'v1',
        turnstile_token: turnstileToken,
      });

      setStatus('success');
      trackImpact(data.courseType === 'small_group' ? 'group_course_signup' : 'lead_submit', {
        lead_type: data.courseType,
        location: 'course_waitlist',
      });
      reset({
        fullName: '', email: '', phone: '', message: '',
        courseType: preferredCourseType,
        intensiveCourse: preferredIntensiveCourse,
        groupCourse: preferredGroupCourse,
        consentPrivacy: false,
        consentMarketing: false,
      });
    } catch (submitError) {
      setStatus('error');
      setError(submitError?.message || t('waitlist.error'));
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-soft border border-border p-6">
      <h3 className="text-xl font-headlines font-bold text-foreground mb-2">{t('waitlist.title')}</h3>
      {courseType === 'individual' && (
        <div className="mb-4 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">
          <p className="font-semibold">{t('waitlist.availabilityNotice')}</p>
          <p className="mt-1 text-muted-foreground">{t('waitlist.availabilityDetails')}.</p>
        </div>
      )}
      <p className="text-muted-foreground text-sm mb-6">{t('waitlist.subtitle')}</p>
      <TurnstileField onToken={setTurnstileToken} />

      {status === 'success' && (
        <div className="mb-4 p-3 rounded-lg bg-success/10 border border-success/20 text-success text-sm">
          {t('waitlist.success')}
        </div>
      )}

      {status === 'error' && (
        <div className="mb-4 p-3 rounded-lg bg-error/10 border border-error/20 text-error text-sm" role="alert">
          {error || t('waitlist.error')}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit, () => {
        setStatus('error');
        setError(t('waitlist.error'));
      })} className="space-y-4" noValidate>
        <div className="space-y-2">
          <label><FieldLabel required>{t('waitlist.courseLabel')}</FieldLabel></label>
          <select
            className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register('courseType')}
            aria-invalid={Boolean(errors.courseType)}
            required
          >
            <option value="individual">{t('waitlist.course.individual')}</option>
            <option value="intensive">{t('waitlist.course.intensive')}</option>
            <option value="small_group">{t('waitlist.course.smallGroup')}</option>
          </select>
        </div>

        {courseType === 'intensive' && (
          <div className="space-y-2">
            <label><FieldLabel required>{t('waitlist.intensiveCourseLabel')}</FieldLabel></label>
            <select
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              {...register('intensiveCourse')}
              aria-invalid={Boolean(errors.intensiveCourse)}
              required
            >
              {INTENSIVE_COURSE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{t(option.labelKey)}</option>
              ))}
            </select>
          </div>
        )}

        {courseType === 'small_group' && (
          <div className="space-y-2">
            <label><FieldLabel required>{t('waitlist.groupCourseLabel')}</FieldLabel></label>
            <select
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              {...register('groupCourse')}
              aria-invalid={Boolean(errors.groupCourse)}
              required
            >
              {GROUP_COURSE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{t(option.labelKey)}</option>
              ))}
            </select>
          </div>
        )}

        <Input
          type="text"
          label={t('waitlist.nameLabel')}
          placeholder={t('waitlist.namePlaceholder')}
          error={errors.fullName?.message}
          {...register('fullName')}
          required
          autoComplete="name"
          aria-label={t('waitlist.namePlaceholder')}
        />

        <Input
          type="email"
          label={t('waitlist.emailLabel')}
          placeholder={t('waitlist.emailPlaceholder')}
          error={errors.email?.message}
          {...register('email')}
          required
          autoComplete="email"
          inputMode="email"
          aria-label={t('waitlist.emailPlaceholder')}
        />

        <Input
          type="tel"
          label={t('waitlist.phoneLabel')}
          placeholder={t('waitlist.phonePlaceholder')}
          {...register('phone')}
          autoComplete="tel"
          inputMode="tel"
          aria-label={t('waitlist.phonePlaceholder')}
        />

        <div className="space-y-2">
          <label htmlFor="waitlist-message"><FieldLabel>{t('waitlist.messageLabel')}</FieldLabel></label>
          <textarea
            id="waitlist-message"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-24"
            placeholder={t('waitlist.messagePlaceholder')}
            {...register('message')}
            aria-label={t('waitlist.messagePlaceholder')}
          />
        </div>

        <label htmlFor="waitlist-privacy" className="flex items-start gap-2 text-sm text-muted-foreground">
          <input
            id="waitlist-privacy"
            type="checkbox"
            {...register('consentPrivacy')}
            required
            className="mt-0.5 h-4 w-4 rounded border border-primary/60 bg-white accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label={t('waitlist.privacyConsent')}
          />
          <span>{t('waitlist.privacyConsent')} <span className="text-destructive" aria-hidden="true">*</span></span>
        </label>
        {errors.consentPrivacy && <p className="text-sm text-destructive" role="alert">{errors.consentPrivacy.message}</p>}

        <label htmlFor="waitlist-marketing" className="flex items-start gap-2 text-sm text-muted-foreground">
          <input
            id="waitlist-marketing"
            type="checkbox"
            {...register('consentMarketing')}
            className="mt-0.5 h-4 w-4 rounded border border-primary/60 bg-white accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label={t('waitlist.marketingConsent')}
          />
          <span>{t('waitlist.marketingConsent')}</span>
        </label>

        <Button type="submit" disabled={status === 'submitting'} fullWidth>
          {status === 'submitting' ? t('waitlist.submitting') : t('waitlist.submit')}
        </Button>
      </form>
    </div>
  );
};

export default WaitlistForm;
