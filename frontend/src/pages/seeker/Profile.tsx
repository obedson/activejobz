import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import ChangePasswordCard from '../../components/ChangePasswordCard';
import ConfirmModal from '../../components/ConfirmModal';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import PageHeader from '../../components/PageHeader';
import Spinner from '../../components/Spinner';
import { api, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { Profile } from '../../lib/types';

type SectionItem = Record<string, unknown>;
type FormState = Record<string, string>;

interface FieldConfig {
  name: string;
  label: string;
  type?: 'text' | 'date' | 'number' | 'select' | 'textarea' | 'url' | 'email';
  required?: boolean;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
}

interface CrudSectionProps {
  title: string;
  icon: string;
  items: SectionItem[];
  renderItem: (item: SectionItem) => React.ReactNode;
  itemLabel: (item: SectionItem) => string;
  emptyLabel: string;
  fields: FieldConfig[];
  toForm: (item: SectionItem) => FormState;
  toPayload: (form: FormState) => Record<string, unknown>;
  basePath: string;
  refresh: () => Promise<void>;
  showVerifyLink?: boolean;
}

function nil(value: string): string | null {
  return value.trim() === '' ? null : value.trim();
}

function CrudSection({
  title,
  icon,
  items,
  renderItem,
  itemLabel,
  emptyLabel,
  fields,
  toForm,
  toPayload,
  basePath,
  refresh,
  showVerifyLink = false,
}: CrudSectionProps) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmItem, setConfirmItem] = useState<SectionItem | null>(null);

  const startAdd = () => {
    setEditingId(null);
    setForm({});
    setError(null);
    setNotice(null);
    setOpen(true);
  };

  const startEdit = (item: SectionItem) => {
    setEditingId(Number(item.id));
    setForm(toForm(item));
    setError(null);
    setNotice(null);
    setOpen(true);
  };

  const cancel = () => {
    setOpen(false);
    setEditingId(null);
    setForm({});
    setError(null);
  };

  const [verifyUrl, setVerifyUrl] = useState('');
  const [verifying, setVerifying] = useState(false);

  const verifyLink = async () => {
    const url = verifyUrl.trim();
    if (!url) {
      setError('Paste a credential or badge link to verify.');
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      const result = await api<{ credential: { name: string; issuingOrganization: string; issueDate: string | null; expirationDate: string | null; credentialId: string | null; credentialUrl: string; source: string; verificationStatus: string } }>(
        '/credentials/verify',
        { method: 'POST', body: { url } },
      );
      const credential = result.credential;
      const mapped: FormState = {
        name: credential.name,
        issuingOrganization: credential.issuingOrganization,
        issueDate: credential.issueDate ?? '',
        expirationDate: credential.expirationDate ?? '',
        credentialId: credential.credentialId ?? '',
        credentialUrl: credential.credentialUrl,
        credentialSource: credential.source,
        verificationStatus: credential.verificationStatus,
      };
      setEditingId(null);
      setForm(mapped);
      setNotice('Credential verified. Review and save.');
      setVerifyUrl('');
    } catch (err) {
      setError(formatApiError(err, 'Could not verify this link'));
    } finally {
      setVerifying(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = toPayload(form);
      if (editingId) {
        await api(`${basePath}/${editingId}`, { method: 'PATCH', body: payload });
        setNotice('Entry updated.');
      } else {
        await api(basePath, { method: 'POST', body: payload });
        setNotice('Entry added.');
      }
      setOpen(false);
      setEditingId(null);
      setForm({});
      await refresh();
    } catch (err) {
      setError(formatApiError(err, 'Could not save entry'));
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    if (!confirmItem) return;
    setBusy(true);
    setError(null);
    try {
      await api(`${basePath}/${confirmItem.id}`, { method: 'DELETE' });
      setConfirmItem(null);
      setNotice('Entry deleted.');
      await refresh();
    } catch (err) {
      setError(formatApiError(err, 'Could not delete entry'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-container text-primary">
            <Icon name={icon} className="text-[19px]" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-on-surface">{title}</h2>
            <p className="text-xs text-on-surface-variant tabular-nums">
              {items.length} entr{items.length === 1 ? 'y' : 'ies'}
            </p>
          </div>
        </div>
        {!open && (
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={startAdd}>
            <Icon name="add" className="text-[16px]" />
            Add entry
          </button>
        )}
      </div>

      {notice && <div className="mt-4"><Alert variant="success">{notice}</Alert></div>}
      {error && <div className="mt-4"><Alert variant="error">{error}</Alert></div>}

      {open ? (
        <form onSubmit={submit} className="mt-4 space-y-4 rounded-xl border border-outline-variant bg-surface-container-low/70 p-4">
          {showVerifyLink && (
            <div className="space-y-2 rounded-lg border border-primary-fixed/60 bg-primary-fixed/10 p-3">
              <label className="label" htmlFor={`${basePath}-verify-url`}>
                Verify a credential or badge link
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id={`${basePath}-verify-url`}
                  className="input flex-1"
                  type="url"
                  placeholder="https://www.credly.com/badges/... or https://coursera.org/verify/..."
                  value={verifyUrl}
                  onChange={(event) => setVerifyUrl(event.target.value)}
                />
                <button
                  type="button"
                  className="btn-secondary shrink-0"
                  onClick={() => void verifyLink()}
                  disabled={verifying}
                >
                  <Icon name="verified" className="text-[16px]" />
                  {verifying ? 'Verifying...' : 'Verify & fill'}
                </button>
              </div>
              <p className="text-xs text-on-surface-variant">
                Paste a public Credly badge or Coursera / Udemy certificate link. We read the badge and prefill the fields for you.
              </p>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {fields.map((field) => (
              <div key={field.name} className={field.type === 'textarea' ? 'sm:col-span-2' : undefined}>
                <label className="label" htmlFor={`${basePath}-${field.name}`}>{field.label}</label>
                {field.type === 'textarea' ? (
                  <textarea
                    id={`${basePath}-${field.name}`}
                    className="input min-h-24"
                    required={field.required}
                    value={form[field.name] ?? ''}
                    placeholder={field.placeholder}
                    onChange={(event) => setForm((prev) => ({ ...prev, [field.name]: event.target.value }))}
                  />
                ) : field.type === 'select' ? (
                  <select
                    id={`${basePath}-${field.name}`}
                    className="input"
                    value={form[field.name] ?? ''}
                    onChange={(event) => setForm((prev) => ({ ...prev, [field.name]: event.target.value }))}
                  >
                    <option value="">Not specified</option>
                    {(field.options ?? []).map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`${basePath}-${field.name}`}
                    className="input"
                    type={field.type ?? 'text'}
                    required={field.required}
                    value={form[field.name] ?? ''}
                    placeholder={field.placeholder}
                    onChange={(event) => setForm((prev) => ({ ...prev, [field.name]: event.target.value }))}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Saving...' : editingId ? 'Update entry' : 'Add entry'}
            </button>
            <button type="button" className="btn-secondary" onClick={cancel}>Cancel</button>
          </div>
        </form>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-on-surface-variant">{emptyLabel}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((item) => {
            const label = itemLabel(item);
            return (
              <li key={String(item.id)} className="rounded-xl border border-outline-variant/80 bg-surface-container-low/40 px-4 py-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">{renderItem(item)}</div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Edit ${label}`}
                      className="btn-secondary px-3 py-1 text-xs"
                      disabled={busy}
                      onClick={() => startEdit(item)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${label}`}
                      className="btn-danger px-3 py-1 text-xs"
                      disabled={busy}
                      onClick={() => setConfirmItem(item)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmModal
        open={confirmItem !== null}
        title={`Delete ${title.toLowerCase()} entry`}
        message={confirmItem ? `Remove "${itemLabel(confirmItem)}"? This cannot be undone.` : ''}
        confirmLabel="Delete"
        busy={busy}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setConfirmItem(null)}
      />
    </section>
  );
}

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

export default function SeekerProfile() {
  usePageTitle('My profile');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [personalError, setPersonalError] = useState<string | null>(null);
  const [personal, setPersonal] = useState<FormState>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ profile: Profile }>('/profile');
      setProfile(data.profile);
      const details = data.profile.profile;
      setPersonal({
        firstName: data.profile.personal.firstName,
        lastName: data.profile.personal.lastName,
        phone: data.profile.personal.phone ?? '',
        headline: details?.headline ?? '',
        summary: details?.summary ?? '',
        location: details?.location ?? '',
        city: details?.city ?? '',
        country: details?.country ?? '',
        postalCode: details?.postalCode ?? '',
        linkedinUrl: details?.linkedinUrl ?? '',
        websiteUrl: details?.websiteUrl ?? '',
        learningPlatform: details?.learningPlatform ?? '',
        learningProfileUrl: details?.learningProfileUrl ?? '',
        yearsExperience: details?.yearsExperience != null ? String(details.yearsExperience) : '',
        currentTitle: details?.currentTitle ?? '',
      });
    } catch (err) {
      setError(formatApiError(err, 'Failed to load profile'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const savePersonal = async (event: FormEvent) => {
    event.preventDefault();
    setSavingPersonal(true);
    setPersonalError(null);
    setNotice(null);
    try {
      const data = await api<{ profile: Profile }>('/profile/personal', {
        method: 'PUT',
        body: {
          firstName: personal.firstName.trim(),
          lastName: personal.lastName.trim(),
          phone: nil(personal.phone),
          headline: nil(personal.headline),
          summary: nil(personal.summary),
          location: nil(personal.location),
          city: nil(personal.city),
          country: nil(personal.country),
          postalCode: nil(personal.postalCode),
          linkedinUrl: nil(personal.linkedinUrl),
          websiteUrl: nil(personal.websiteUrl),
          learningPlatform: nil(personal.learningPlatform),
          learningProfileUrl: nil(personal.learningProfileUrl),
          yearsExperience: personal.yearsExperience ? Number(personal.yearsExperience) : null,
          currentTitle: nil(personal.currentTitle),
        },
      });
      setProfile(data.profile);
      setNotice('Personal information saved.');
    } catch (err) {
      setPersonalError(formatApiError(err, 'Could not save personal information'));
    } finally {
      setSavingPersonal(false);
    }
  };

  if (loading) return <Spinner full />;
  if (error || !profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={error ?? 'Failed to load profile'} onRetry={() => void load()} />
      </div>
    );
  }

  const personalFields: Array<{
    name: string;
    label: string;
    type?: 'text' | 'number' | 'url';
    required?: boolean;
    placeholder?: string;
  }> = [
    { name: 'firstName', label: 'First name', required: true },
    { name: 'lastName', label: 'Last name', required: true },
    { name: 'phone', label: 'Phone', placeholder: '+234 800 000 0000' },
    { name: 'headline', label: 'Professional headline', placeholder: 'Senior Frontend Engineer' },
    { name: 'currentTitle', label: 'Current title' },
    { name: 'location', label: 'State / Region' },
    { name: 'city', label: 'City' },
    { name: 'country', label: 'Country' },
    { name: 'postalCode', label: 'Postal code' },
    { name: 'yearsExperience', label: 'Years of experience', type: 'number' },
    { name: 'linkedinUrl', label: 'LinkedIn URL', type: 'url', placeholder: 'https://linkedin.com/in/...' },
    { name: 'websiteUrl', label: 'Website URL', type: 'url', placeholder: 'https://...' },
    { name: 'learningPlatform', label: 'Learning platform', placeholder: 'Coursera, Udemy, Credly...' },
    { name: 'learningProfileUrl', label: 'Learning profile URL', type: 'url', placeholder: 'https://coursera.org/user/...' },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="My profile"
        subtitle="Build your structured CV once and reuse it for every application."
        actions={
          <Link to="/discover?tab=interests" className="btn-secondary">
            <Icon name="tune" className="text-[18px]" />
            Edit AI job preferences
          </Link>
        }
      />

      {notice && <Alert variant="success">{notice}</Alert>}

      <form onSubmit={savePersonal} className="card p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-container text-primary">
            <Icon name="badge" className="text-[19px]" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-on-surface">Personal information</h2>
            <p className="text-xs text-on-surface-variant">Visible to employers when you apply to a role.</p>
          </div>
        </div>
        {personalError && <div className="mt-4"><Alert variant="error">{personalError}</Alert></div>}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {personalFields.map((field) => (
            <div key={field.name}>
              <label className="label" htmlFor={`personal-${field.name}`}>{field.label}</label>
              <input
                id={`personal-${field.name}`}
                className="input"
                type={field.type ?? 'text'}
                required={field.required}
                min={field.type === 'number' ? 0 : undefined}
                max={field.type === 'number' ? 60 : undefined}
                value={personal[field.name] ?? ''}
                placeholder={field.placeholder}
                onChange={(event) => setPersonal((prev) => ({ ...prev, [field.name]: event.target.value }))}
              />
            </div>
          ))}
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="label" htmlFor="personal-summary">Professional summary</label>
            <textarea
              id="personal-summary"
              className="input min-h-24"
              value={personal.summary ?? ''}
              onChange={(event) => setPersonal((prev) => ({ ...prev, summary: event.target.value }))}
            />
          </div>
        </div>
        <button type="submit" className="btn-primary mt-5" disabled={savingPersonal}>
          {savingPersonal ? 'Saving...' : 'Save personal information'}
        </button>
      </form>

      <div className="space-y-6">
        <CrudSection
          title="Education"
          icon="school"
          items={profile.education}
          basePath="/profile/education"
          refresh={load}
          emptyLabel="No education entries yet."
          itemLabel={(item) => text(item.institution) || 'education'}
          fields={[
            { name: 'institution', label: 'Institution', required: true },
            { name: 'degree', label: 'Degree' },
            { name: 'fieldOfStudy', label: 'Field of study' },
            { name: 'startDate', label: 'Start date', type: 'date' },
            { name: 'endDate', label: 'End date', type: 'date' },
            { name: 'currentlyEnrolled', label: 'Status', type: 'select', options: [
              { value: 'true', label: 'Currently enrolled' },
              { value: 'false', label: 'Completed' },
            ] },
            { name: 'gpa', label: 'GPA / Grade' },
            { name: 'description', label: 'Description', type: 'textarea' },
          ]}
          toForm={(item) => ({
            institution: text(item.institution),
            degree: text(item.degree),
            fieldOfStudy: text(item.field_of_study),
            startDate: text(item.start_date),
            endDate: text(item.end_date),
            currentlyEnrolled: item.currently_enrolled ? 'true' : 'false',
            gpa: text(item.gpa),
            description: text(item.description),
          })}
          toPayload={(form) => ({
            institution: form.institution,
            degree: nil(form.degree),
            fieldOfStudy: nil(form.fieldOfStudy),
            startDate: nil(form.startDate),
            endDate: nil(form.endDate),
            currentlyEnrolled: form.currentlyEnrolled === 'true',
            gpa: nil(form.gpa),
            description: nil(form.description),
          })}
          renderItem={(item) => (
            <div>
              <p className="text-sm font-semibold text-on-surface">{text(item.institution)}</p>
              <p className="text-sm text-on-surface-variant">
                {[text(item.degree), text(item.field_of_study)].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                {[text(item.start_date), text(item.end_date)].filter(Boolean).join(' – ') || 'Dates not set'}
                {item.currently_enrolled ? ' (currently enrolled)' : ''}
              </p>
            </div>
          )}
        />

        <CrudSection
          title="Work experience"
          icon="work"
          items={profile.experience}
          basePath="/profile/experience"
          refresh={load}
          emptyLabel="No work experience entries yet."
          itemLabel={(item) => text(item.title) || 'experience'}
          fields={[
            { name: 'title', label: 'Job title', required: true },
            { name: 'company', label: 'Company' },
            { name: 'location', label: 'Location' },
            { name: 'startDate', label: 'Start date', type: 'date' },
            { name: 'endDate', label: 'End date', type: 'date' },
            { name: 'currentlyEmployed', label: 'Status', type: 'select', options: [
              { value: 'true', label: 'Currently employed' },
              { value: 'false', label: 'Past role' },
            ] },
            { name: 'description', label: 'Description', type: 'textarea' },
            { name: 'achievements', label: 'Key achievements (one per line)', type: 'textarea' },
          ]}
          toForm={(item) => ({
            title: text(item.title),
            company: text(item.company),
            location: text(item.location),
            startDate: text(item.start_date),
            endDate: text(item.end_date),
            currentlyEmployed: item.currently_employed ? 'true' : 'false',
            description: text(item.description),
            achievements: Array.isArray(item.achievements) ? item.achievements.map(text).join('\n') : '',
          })}
          toPayload={(form) => ({
            title: form.title,
            company: nil(form.company),
            location: nil(form.location),
            startDate: nil(form.startDate),
            endDate: nil(form.endDate),
            currentlyEmployed: form.currentlyEmployed === 'true',
            description: nil(form.description),
            achievements: (form.achievements ?? '').split('\n').map((line) => line.trim()).filter(Boolean),
          })}
          renderItem={(item) => (
            <div>
              <p className="text-sm font-semibold text-on-surface">{text(item.title)}</p>
              <p className="text-sm text-on-surface-variant">
                {[text(item.company), text(item.location)].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                {[text(item.start_date), text(item.end_date)].filter(Boolean).join(' – ') || 'Dates not set'}
                {item.currently_employed ? ' (current)' : ''}
              </p>
              {Array.isArray(item.achievements) && item.achievements.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs text-on-surface-variant">
                  {item.achievements.slice(0, 3).map((line, index) => (
                    <li key={index}>{text(line)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        />

        <CrudSection
          title="Skills"
          icon="psychology"
          items={profile.skills}
          basePath="/profile/skills"
          refresh={load}
          emptyLabel="No skills added yet."
          itemLabel={(item) => text(item.name) || 'skill'}
          fields={[
            { name: 'name', label: 'Skill', required: true },
            { name: 'level', label: 'Level', type: 'select', options: [
              { value: 'beginner', label: 'Beginner' },
              { value: 'intermediate', label: 'Intermediate' },
              { value: 'advanced', label: 'Advanced' },
              { value: 'expert', label: 'Expert' },
            ] },
            { name: 'category', label: 'Category' },
            { name: 'yearsExperience', label: 'Years of experience', type: 'number' },
            { name: 'context', label: 'Context', placeholder: 'Where you used it' },
          ]}
          toForm={(item) => ({
            name: text(item.name),
            level: text(item.level),
            category: text(item.category),
            yearsExperience: item.years_experience != null ? text(item.years_experience) : '',
            context: text(item.context),
          })}
          toPayload={(form) => ({
            name: form.name,
            level: nil(form.level),
            category: nil(form.category),
            yearsExperience: form.yearsExperience ? Number(form.yearsExperience) : null,
            context: nil(form.context),
          })}
          renderItem={(item) => (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-on-surface">{text(item.name)}</span>
              {item.level ? <span className="badge bg-primary-fixed text-on-primary-fixed-variant">{text(item.level)}</span> : null}
              {item.years_experience != null && (
                <span className="text-xs text-on-surface-variant tabular-nums">{text(item.years_experience)} yrs</span>
              )}
            </div>
          )}
        />

        <CrudSection
          title="Certifications"
          icon="workspace_premium"
          items={profile.certifications}
          basePath="/profile/certifications"
          refresh={load}
          emptyLabel="No certifications added yet."
          itemLabel={(item) => text(item.name) || 'certification'}
          fields={[
            { name: 'name', label: 'Certification', required: true },
            { name: 'issuingOrganization', label: 'Issuing organization' },
            { name: 'issueDate', label: 'Issue date', type: 'date' },
            { name: 'expirationDate', label: 'Expiration date', type: 'date' },
            { name: 'credentialId', label: 'Credential ID' },
            { name: 'credentialUrl', label: 'Credential URL', type: 'url', placeholder: 'https://...' },
          ]}
          toForm={(item) => ({
            name: text(item.name),
            issuingOrganization: text(item.issuing_organization),
            issueDate: text(item.issue_date),
            expirationDate: text(item.expiration_date),
            credentialId: text(item.credential_id),
            credentialUrl: text(item.credential_url),
            credentialSource: text(item.credential_source),
            verificationStatus: text(item.verification_status),
          })}
          toPayload={(form) => ({
            name: form.name,
            issuingOrganization: nil(form.issuingOrganization),
            issueDate: nil(form.issueDate),
            expirationDate: nil(form.expirationDate),
            credentialId: nil(form.credentialId),
            credentialUrl: nil(form.credentialUrl),
            credentialSource: nil(form.credentialSource),
            verificationStatus: nil(form.verificationStatus),
          })}
          showVerifyLink
          renderItem={(item) => (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-on-surface">{text(item.name)}</p>
                {item.verification_status === 'verified' && (
                  <span className="badge bg-tertiary-fixed/50 text-on-tertiary-fixed-variant">Verified</span>
                )}
              </div>
              <p className="text-sm text-on-surface-variant">
                {[text(item.issuing_organization), text(item.issue_date)].filter(Boolean).join(' · ')}
              </p>
            </div>
          )}
        />

        <CrudSection
          title="Referees"
          icon="contacts"
          items={profile.referees}
          basePath="/profile/referees"
          refresh={load}
          emptyLabel="No referees added yet."
          itemLabel={(item) => text(item.name) || 'referee'}
          fields={[
            { name: 'name', label: 'Name', required: true },
            { name: 'title', label: 'Job title' },
            { name: 'company', label: 'Company' },
            { name: 'email', label: 'Email', type: 'email' },
            { name: 'phone', label: 'Phone' },
            { name: 'relationship', label: 'Relationship' },
          ]}
          toForm={(item) => ({
            name: text(item.name),
            title: text(item.title),
            company: text(item.company),
            email: text(item.email),
            phone: text(item.phone),
            relationship: text(item.relationship),
          })}
          toPayload={(form) => ({
            name: form.name,
            title: nil(form.title),
            company: nil(form.company),
            email: nil(form.email),
            phone: nil(form.phone),
            relationship: nil(form.relationship),
          })}
          renderItem={(item) => (
            <div>
              <p className="text-sm font-semibold text-on-surface">{text(item.name)}</p>
              <p className="text-sm text-on-surface-variant">
                {[text(item.title), text(item.company)].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-0.5 break-all text-xs text-on-surface-variant">
                {[text(item.email), text(item.phone)].filter(Boolean).join(' · ')}
              </p>
            </div>
          )}
        />

        <ChangePasswordCard />
      </div>

      <p className="text-xs text-on-surface-variant">
        Want a tailored CV or cover letter?{' '}
        <Link to="/jobs" className="font-semibold text-primary hover:text-on-primary-fixed-variant">Open a job</Link> and use the AI tools on the apply panel.
      </p>
    </div>
  );
}
