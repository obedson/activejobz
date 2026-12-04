export type Role = 'job_seeker' | 'employer';

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  phone: string | null;
}

export type JobStatus = 'draft' | 'published' | 'closed' | 'archived';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'internship' | 'temporary';
export type WorkMode = 'remote' | 'hybrid' | 'onsite';
export type ApplicationStatus = 'submitted' | 'under_review' | 'shortlisted' | 'rejected' | 'hired';

export interface Company {
  employer_id: number;
  company_name: string;
  company_slug: string;
  industry?: string | null;
  company_size?: string | null;
  logo_url?: string | null;
  description?: string | null;
  location?: string | null;
  website?: string | null;
  is_published?: number;
  open_jobs?: number;
  jobs?: JobSummary[];
}

export interface JobSummary {
  id: number;
  title: string;
  location?: string | null;
  city?: string | null;
  country?: string | null;
  employment_type?: EmploymentType | null;
  work_mode?: WorkMode | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string;
  published_at?: string | null;
  companyName?: string;
  companySlug?: string;
  logoUrl?: string | null;
  company?: { name: string; slug: string; logoUrl?: string | null } | null;
}

export interface Job extends JobSummary {
  description: string;
  requirements?: string | null;
  responsibilities?: string | null;
  status: JobStatus;
  slug?: string | null;
  applicationCount?: number;
  savedCount?: number;
  applicantCount?: number;
  applicantsByStatus?: Record<string, number>;
}

export interface Application {
  id: number;
  job_id: number;
  seeker_id: number;
  coverLetter?: string | null;
  status: ApplicationStatus;
  matchScore?: number | null;
  matchReasons?: MatchReasons | null;
  appliedAt?: string;
  jobTitle?: string;
  jobLocation?: string;
  companyName?: string;
  companySlug?: string;
  seekerName?: string;
  job?: { id: number; title: string; location?: string | null; company?: { name: string; slug: string } };
  history?: StatusHistoryEntry[];
  seeker?: SeekerSnapshot;
}

export interface MatchReasons {
  skillMatches: string[];
  experienceMatches: string[];
  locationMatch: boolean;
  titleSimilarity: number;
  keywords: string[];
}

export interface StatusHistoryEntry {
  id: number;
  status: string;
  note: string | null;
  created_at: string;
}

export interface SeekerSnapshot {
  id: number;
  name: string;
  email: string;
  profile: Record<string, unknown> | null;
  education: Record<string, unknown>[];
  experience: Record<string, unknown>[];
  skills: Record<string, unknown>[];
  certifications: Record<string, unknown>[];
  documents: Record<string, unknown>[];
}

export interface DocumentItem {
  id: number;
  kind: 'cv' | 'cover_letter' | 'portfolio' | 'other';
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  is_primary_cv: number;
  created_at: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Profile {
  personal: { firstName: string; lastName: string; phone: string | null };
  profile: {
    headline: string | null;
    summary: string | null;
    location: string | null;
    city: string | null;
    country: string | null;
    postalCode: string | null;
    linkedinUrl: string | null;
    websiteUrl: string | null;
    yearsExperience: number | null;
    currentTitle: string | null;
    primaryDocumentId: number | null;
  } | null;
  education: Record<string, unknown>[];
  experience: Record<string, unknown>[];
  skills: Record<string, unknown>[];
  certifications: Record<string, unknown>[];
  referees: Record<string, unknown>[];
}