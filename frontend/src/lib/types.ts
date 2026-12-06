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
export type PlanSlug = 'free' | 'pro' | 'premium';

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
  expires_at?: string | null;
  expiresAt?: string | null;
  applicationCount?: number;
  savedCount?: number;
  applicantCount?: number;
  applicantsByStatus?: Record<string, number>;
}

export interface Application {
  id: number;
  job_id: number;
  seeker_id: number;
  document_id?: number | null;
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
  kind: 'cv' | 'cover_letter' | 'certificate' | 'portfolio' | 'other';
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
    learningPlatform: string | null;
    learningProfileUrl: string | null;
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

export interface SeekerInterests {
  targetRoles: string[];
  skills: string[];
  preferredLocations: string[];
  workModes: WorkMode[];
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  onboardingCompleted: boolean;
  updatedAt: string | null;
}

export interface SubscriptionPlan {
  slug: PlanSlug;
  name: string;
  tagline: string;
  priceKobo: number;
  currency: string;
  maxFollowedCompanies: number | null;
  weeklyMarketSearches: number | null;
  dailyRefreshLimit: number;
  features: string[];
}

export interface UserSubscriptionView {
  planSlug: PlanSlug;
  planName: string;
  status: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelledAt: string | null;
  limits: {
    maxFollowedCompanies: number | null;
    weeklyMarketSearches: number | null;
    dailyRefreshLimit: number;
    userDailyCapMicro: number;
  };
  usage: {
    followedCompanies: number;
    weeklyMarketSearchesUsed: number;
    todayTrackerRefreshes: number;
    todayMarketSearches: number;
    todayEstimatedCostMicro: number;
  };
}

export interface CompanyTracker {
  id: number;
  company_name: string;
  careers_url: string;
  ats_provider: string;
  board_token: string;
  domain: string | null;
  status: string;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface ExternalJob {
  id: number;
  provider: string;
  external_id: string;
  company_name: string;
  title: string;
  location: string | null;
  work_mode: 'remote' | 'hybrid' | 'onsite' | 'unknown';
  employment_type: string | null;
  salary_text: string | null;
  source_url: string;
  tier_required: PlanSlug;
  tags: string[];
  raw_summary: string | null;
  posted_at: string | null;
  fetched_at: string;
  matchedKeywords: string[];
  isExternal: true;
}
