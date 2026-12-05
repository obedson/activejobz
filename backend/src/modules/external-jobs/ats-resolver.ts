export type FreeAtsProvider =
  | 'greenhouse'
  | 'ashby'
  | 'smartrecruiters'
  | 'lever'
  | 'lever_eu'
  | 'workable';

export interface AtsResolution {
  supported: boolean;
  atsProvider: FreeAtsProvider | null;
  toolId: string | null;
  boardToken: string | null;
  domain: string | null;
  upsellRequired: boolean;
  reason: string;
}

const ATS_PATTERNS: Array<{
  hostRegex: RegExp;
  provider: FreeAtsProvider;
  toolId: string;
}> = [
  {
    hostRegex: /^(?:job-boards|boards)\.greenhouse\.io$/i,
    provider: 'greenhouse',
    toolId: 'greenhouse.companies.jobs',
  },
  {
    hostRegex: /^jobs\.ashbyhq\.com$/i,
    provider: 'ashby',
    toolId: 'ashby.companies.jobs',
  },
  {
    hostRegex: /^careers\.smartrecruiters\.com$/i,
    provider: 'smartrecruiters',
    toolId: 'smartrecruiters.company.postings',
  },
  {
    hostRegex: /^jobs\.eu\.lever\.co$/i,
    provider: 'lever_eu',
    toolId: 'lever.eu.postings.list',
  },
  {
    hostRegex: /^jobs\.lever\.co$/i,
    provider: 'lever',
    toolId: 'lever.postings.list',
  },
  {
    hostRegex: /^apply\.workable\.com$/i,
    provider: 'workable',
    toolId: 'workable.account.jobs',
  },
];

export function resolveAtsFromUrl(rawUrl: string): AtsResolution {
  let parsed: URL;
  try {
    const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    parsed = new URL(normalized);
  } catch {
    return {
      supported: false,
      atsProvider: null,
      toolId: null,
      boardToken: null,
      domain: null,
      upsellRequired: false,
      reason: 'Please enter a valid careers page URL starting with https://',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const rule of ATS_PATTERNS) {
    if (rule.hostRegex.test(host)) {
      const token = segments[0];
      if (!token) {
        return {
          supported: false,
          atsProvider: rule.provider,
          toolId: rule.toolId,
          boardToken: null,
          domain: host,
          upsellRequired: false,
          reason: `Detected ${rule.provider}, but the company board slug is missing from the URL path.`,
        };
      }
      return {
        supported: true,
        atsProvider: rule.provider,
        toolId: rule.toolId,
        boardToken: token,
        domain: host,
        upsellRequired: false,
        reason: `Detected free ${rule.provider} ATS board "${token}".`,
      };
    }
  }

  return {
    supported: false,
    atsProvider: null,
    toolId: null,
    boardToken: null,
    domain: host,
    upsellRequired: true,
    reason: `${host} is not on a free supported ATS board (Greenhouse, Ashby, SmartRecruiters, Lever, Workable). Upgrade to Pro or Premium to discover jobs across broader market boards and LinkedIn.`,
  };
}
