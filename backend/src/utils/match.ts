export interface MatchProfile {
  skills: string[];
  yearsExperience: number | null;
  headline: string | null;
  summary: string | null;
  location: string | null;
  certifications?: string[];
  education?: Array<{ institution?: string | null; fieldOfStudy?: string | null; degree?: string | null }>;
  cvText?: string | null;
}

export interface MatchJob {
  title: string;
  description: string;
  requirements?: string | null;
  location?: string | null;
}

export interface MatchOutput {
  score: number;
  reasons: {
    skillMatches: string[];
    experienceMatches: string[];
    certificationMatches: string[];
    educationMatches: string[];
    locationMatch: boolean;
    titleSimilarity: number;
    keywords: string[];
  };
}

const STOPWORDS = new Set([
  'and', 'the', 'for', 'with', 'you', 'will', 'your', 'are', 'our', 'from', 'that', 'this',
  'have', 'has', 'been', 'work', 'working', 'team', 'role', 'join', 'plus', 'within', 'into',
  'across', 'about', 'their', 'they', 'them', 'then', 'than', 'when', 'where', 'which', 'while',
  'who', 'whom', 'whose', 'what', 'why', 'how', 'all', 'any', 'can', 'may', 'should', 'would',
  'could', 'must', 'more', 'most', 'other', 'some', 'such', 'only', 'over', 'under', 'after',
  'before', 'being', 'does', 'doing', 'done', 'its', 'not', 'but', 'out', 'off', 'too', 'very',
]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.]/g, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/\.+$/g, ''))
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}


function extractYearsExperienceFromText(text: string): number | null {
  const patterns = [
    /\b(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:[\w/+.-]+\s+){0,3}experience\b/gi,
    /\bexperience\s*[:\-]?\s*(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi,
  ];
  let best: number | null = null;
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const years = Number.parseInt(match[1] ?? '', 10);
      if (Number.isFinite(years) && years > 0 && years <= 45) {
        best = best === null ? years : Math.max(best, years);
      }
    }
  }
  return best;
}

export function computeMatch(profile: MatchProfile, job: MatchJob): MatchOutput {
  const jobText = `${job.title} ${job.description} ${job.requirements ?? ''}`;
  const jobTokens = new Set(tokens(jobText));

  const cvText = profile.cvText?.trim() ?? '';
  const profileText = `${profile.headline ?? ''} ${profile.summary ?? ''} ${profile.skills.join(' ')} ${cvText}`;
  const profileTokens = new Set(tokens(profileText));

  const skillMatches = profile.skills.filter((skill) => jobTokens.has(skill.toLowerCase()));
  const keywords = [...jobTokens].filter((token) => profileTokens.has(token)).slice(0, 8);

  const certificationText = (profile.certifications ?? []).join(' ');
  const certificationTokens = new Set(tokens(certificationText));
  const certificationMatches = [...jobTokens].filter((token) => certificationTokens.has(token)).slice(0, 5);

  const educationTokens = new Set([
    ...(profile.education ?? []).flatMap((entry) =>
      tokens(
        [entry.institution, entry.fieldOfStudy, entry.degree].filter(Boolean).join(' '),
      ),
    ),
  ]);
  const educationMatches = [...jobTokens].filter((token) => educationTokens.has(token)).slice(0, 5);

  const titleWords = new Set(tokens(job.title));
  const headlineWords = new Set(tokens(profile.headline || cvText));
  const overlap = [...titleWords].filter((word) => headlineWords.has(word)).length;
  const titleSimilarity = titleWords.size > 0 ? Math.min(1, overlap / titleWords.size) : 0;

  const locationMatch = Boolean(
    profile.location && job.location && profile.location.toLowerCase() === job.location.toLowerCase(),
  );

  const yearsExperience = profile.yearsExperience ?? (cvText ? extractYearsExperienceFromText(cvText) : null);
  const experienceMatches: string[] = [];
  if (yearsExperience && yearsExperience >= 3) {
    experienceMatches.push(`${yearsExperience} years of experience`);
  }

  const score = clamp01(
    skillMatches.length * 0.1 +
      keywords.length * 0.04 +
      titleSimilarity * 0.2 +
      (locationMatch ? 0.12 : 0) +
      (yearsExperience ? Math.min(0.18, yearsExperience * 0.025) : 0) +
      Math.min(0.12, certificationMatches.length * 0.04) +
      Math.min(0.08, educationMatches.length * 0.03),
  );

  return {
    score: Math.round(score * 1000) / 1000,
    reasons: {
      skillMatches,
      experienceMatches,
      certificationMatches,
      educationMatches,
      locationMatch,
      titleSimilarity: Math.round(titleSimilarity * 100) / 100,
      keywords,
    },
  };
}
