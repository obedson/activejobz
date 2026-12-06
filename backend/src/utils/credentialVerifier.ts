export interface VerifiedCredential {
  name: string;
  issuingOrganization: string;
  issueDate: string | null;
  expirationDate: string | null;
  credentialId: string | null;
  credentialUrl: string;
  source: string;
  verificationStatus: 'verified' | 'unverified';
  skills: string[];
  evidence: CredentialEvidence;
}

export type CredentialEvidence = 'structured' | 'issuer-statement' | 'weak';

const ALLOWED_HOSTS = new Set([
  'credly.com',
  'www.credly.com',
  'api.credly.com',
  'youracclaim.com',
  'www.youracclaim.com',
  'coursera.org',
  'www.coursera.org',
  'udemy.com',
  'www.udemy.com',
  'linkedin.com',
  'www.linkedin.com',
  'learn.microsoft.com',
  'aws.amazon.com',
  'accredible.com',
  'www.accredible.com',
  'certification.smartrecruiters.com',
  'verify.skillsbase.com',
]);

const FETCH_TIMEOUT_MS = 12_000;

/**
 * Phrasing an issuer uses when a page describes one specific credential.
 * Platform homepages and "404 falls back to marketing" pages do not match,
 * which is what keeps a fabricated link from being reported as verified.
 */
const CREDENTIAL_STATEMENT = /(\bcertificate\b|was issued by|this certificate verifies|certificate of (?:completion|achievement))/i;

export function containsCredentialStatement(value: string): boolean {
  return CREDENTIAL_STATEMENT.test(value);
}

export function isAllowedCredentialUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return ALLOWED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMeta(html: string, keys: string[]): string {
  for (const key of keys) {
    const patterns = [
      new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]+content=["']([^"']*)["']`, 'i'),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${key}["']`, 'i'),
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match?.[1]) return decodeHtml(match[1]);
    }
  }
  return '';
}

function extractJsonLdBlocks(html: string): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];
  const scriptPattern = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptPattern.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim()) as unknown;
      const candidates = Array.isArray(parsed) ? parsed : [parsed];
      for (const candidate of candidates) {
        if (candidate && typeof candidate === 'object') {
          blocks.push(candidate as Record<string, unknown>);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  }
  return blocks;
}

function pick(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object' && '@value' in value) {
    return String((value as { '@value': unknown })['@value']).trim();
  }
  return '';
}

function normalizeDate(value: string): string | null {
  if (!value) return null;
  const match = value.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parsed.getUTCFullYear()}-${pad(parsed.getUTCMonth() + 1)}-${pad(parsed.getUTCDate())}`;
}

function sourceFromHost(hostname: string): string {
  if (hostname.includes('credly') || hostname.includes('youracclaim')) return 'credly';
  if (hostname.includes('coursera')) return 'coursera';
  if (hostname.includes('udemy')) return 'udemy';
  if (hostname.includes('linkedin')) return 'linkedin';
  if (hostname.includes('microsoft')) return 'microsoft';
  if (hostname.includes('amazon')) return 'aws';
  return hostname.replace(/^www\./, '');
}

export function parseCredentialFromHtml(html: string, url: string): VerifiedCredential {
  const blocks = extractJsonLdBlocks(html);
  let name = '';
  let issuer = '';
  let issueDate: string | null = null;
  let expirationDate: string | null = null;
  let credentialId: string | null = null;
  let jsonLdMatched = false;

  for (const block of blocks) {
    const types = [block['@type'], block.type];
    const typeMatches = types.some(
      (t) => typeof t === 'string' && /Achievement|Credential|Certification|Course|EducationalOccupationalCredential/i.test(t),
    );
    if (!typeMatches && !name) continue;

    jsonLdMatched = true;
    name = name || pick(block.name || block.headline);
    const issuerNode = block.issuer ?? block.provider ?? block.author;
    if (issuerNode && typeof issuerNode === 'object') {
      const issuerRecord = issuerNode as Record<string, unknown>;
      issuer = issuer || pick(issuerRecord.name);
    }
    issueDate = issueDate || normalizeDate(pick(block.dateCreated ?? block.validFrom ?? block.datePublished));
    expirationDate = expirationDate || normalizeDate(pick(block.validThrough ?? block.expires));
    credentialId = credentialId || pick(block.identifier ?? block.credentialId);
  }

  name = name || extractMeta(html, ['og:title', 'twitter:title']);
  issuer = issuer || extractMeta(html, ['og:site_name', 'author', 'twitter:site']);

  // Credly titles read "<badge> was issued by <issuer> to <earner>"; keep the badge and the real issuer.
  const issuedBy = name.match(/^(.+?)\s+was issued by\s+(.+?)(?:\s+to\s+.+)?$/i);
  if (issuedBy) {
    name = issuedBy[1].trim();
    issuer = issuedBy[2].trim();
  }

  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!name && titleTag?.[1]) name = decodeHtml(titleTag[1]).split('|')[0].trim();

  const statementText = [
    titleTag?.[1] ?? '',
    extractMeta(html, ['og:title', 'twitter:title']),
    extractMeta(html, ['og:description', 'description']),
  ].join(' ');
  const hasStatement = containsCredentialStatement(statementText);
  const evidence: CredentialEvidence =
    jsonLdMatched || credentialId || issueDate || expirationDate
      ? 'structured'
      : hasStatement
        ? 'issuer-statement'
        : 'weak';

  const hostname = new URL(url).hostname.toLowerCase();
  return {
    name: name || 'Verified credential',
    issuingOrganization: issuer || sourceFromHost(hostname),
    issueDate,
    expirationDate,
    credentialId: credentialId || null,
    credentialUrl: url,
    source: sourceFromHost(hostname),
    verificationStatus: 'verified',
    skills: [],
    evidence,
  };
}

async function fetchCredlyCredential(url: string): Promise<VerifiedCredential | null> {
  const match = url.match(/credly\.com\/badges\/([A-Za-z0-9-]+)/i);
  if (!match) return null;
  const apiUrl = `https://api.credly.com/v1/badges/${match[1]}`;
  const response = await fetch(apiUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as Record<string, unknown>;
  const name = pick(data.name) || 'Verified credential';
  const issuerNode = data.issuer;
  const issuerName =
    issuerNode && typeof issuerNode === 'object'
      ? pick((issuerNode as Record<string, unknown>).name)
      : '';
  const issuer = issuerName || pick(data.organization) || 'Credly';
  return {
    name,
    issuingOrganization: issuer,
    issueDate: normalizeDate(pick(data.issued_at ?? data.created_at ?? data.issue_date)),
    expirationDate: normalizeDate(pick(data.expires_at ?? data.expiration_date)),
    credentialId: pick(data.id ?? data.badge_id) || match[1],
    credentialUrl: url,
    source: 'credly',
    verificationStatus: 'verified',
    skills: Array.isArray(data.skills)
      ? (data.skills as unknown[]).map((skill) => pick(skill)).filter(Boolean).slice(0, 20)
      : [],
    evidence: 'structured',
  };
}

/**
 * Returns null when the link cannot be shown to describe one specific credential.
 * Platform homepages, redirect-to-marketing pages and unparseable responses are
 * rejected rather than recorded as a verification.
 */
export async function verifyCredentialUrl(rawUrl: string): Promise<VerifiedCredential | null> {
  const trimmed = rawUrl.trim();
  if (!isAllowedCredentialUrl(trimmed)) return null;

  try {
    if (/api\.credly\.com|credly\.com\/badges\//i.test(trimmed)) {
      try {
        const credly = await fetchCredlyCredential(trimmed);
        if (credly) return credly;
      } catch {
        // The badge API is rate-limited or unavailable; fall back to the public page.
      }
    }

    const response = await fetch(trimmed, {
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/json',
        'User-Agent': 'ActiveJobzCredentialVerifier/1.0 (+https://activejobz.onrender.com)',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') ?? '';
    const finalUrl = response.url || trimmed;

    if (contentType.includes('application/json')) {
      const data = (await response.json()) as Record<string, unknown>;
      const credential = parseCredentialFromHtml(
        `<script type="application/ld+json">${JSON.stringify(data)}</script>`,
        finalUrl,
      );
      return credential.evidence === 'weak' ? null : credential;
    }

    const html = await response.text();
    const credential = parseCredentialFromHtml(html, finalUrl);
    return credential.evidence === 'weak' ? null : credential;
  } catch {
    return null;
  }
}