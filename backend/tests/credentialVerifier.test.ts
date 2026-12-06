import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  containsCredentialStatement,
  isAllowedCredentialUrl,
  parseCredentialFromHtml,
  verifyCredentialUrl,
} from '../src/utils/credentialVerifier.js';

describe('isAllowedCredentialUrl', () => {
  it('allows known credential hosts over https', () => {
    expect(isAllowedCredentialUrl('https://www.credly.com/badges/abc')).toBe(true);
    expect(isAllowedCredentialUrl('https://coursera.org/verify/XYZ')).toBe(true);
    expect(isAllowedCredentialUrl('https://www.udemy.com/certificate/UC-123')).toBe(true);
    expect(isAllowedCredentialUrl('https://www.youracclaim.com/badges/abc')).toBe(true);
  });

  it('rejects unknown hosts and non-http protocols', () => {
    expect(isAllowedCredentialUrl('https://evil.example.com/badge')).toBe(false);
    expect(isAllowedCredentialUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedCredentialUrl('not a url')).toBe(false);
  });
});

describe('containsCredentialStatement', () => {
  it('recognises issuer phrasing for a single credential', () => {
    expect(containsCredentialStatement('CKAD: Certified Kubernetes Application Developer was issued by The Linux Foundation to Ada.')).toBe(true);
    expect(containsCredentialStatement('Completion Certificate for Connect and Protect: Networks and Network Security')).toBe(true);
    expect(containsCredentialStatement('This certificate verifies my successful completion of Google Data Analytics on Coursera')).toBe(true);
  });

  it('rejects platform marketing copy', () => {
    expect(containsCredentialStatement('Credly')).toBe(false);
    expect(containsCredentialStatement('Coursera | Online Courses & Credentials From Top Educators. Join for Free | Coursera')).toBe(false);
    expect(
      containsCredentialStatement(
        'Learn online and earn valuable credentials from top universities like Yale, Michigan, Stanford. Transform your career with degrees, certificates, Specializations, & MOOCs.',
      ),
    ).toBe(false);
  });
});

describe('parseCredentialFromHtml', () => {
  it('extracts a credential from JSON-LD', () => {
    const html = `
      <html><head>
        <script type="application/ld+json">
        {
          "@type": "EducationalOccupationalCredential",
          "name": "AWS Certified Solutions Architect",
          "issuer": { "name": "Amazon Web Services" },
          "dateCreated": "2024-05-01",
          "validThrough": "2027-05-01",
          "identifier": "AWS-12345"
        }
        </script>
      </head><body></body></html>`;
    const result = parseCredentialFromHtml(html, 'https://www.credly.com/badges/abc');
    expect(result.name).toContain('AWS Certified');
    expect(result.issuingOrganization).toBe('Amazon Web Services');
    expect(result.issueDate).toBe('2024-05-01');
    expect(result.expirationDate).toBe('2027-05-01');
    expect(result.credentialId).toBe('AWS-12345');
    expect(result.source).toBe('credly');
    expect(result.verificationStatus).toBe('verified');
    expect(result.evidence).toBe('structured');
  });

  it('falls back to OpenGraph meta tags', () => {
    const html = `
      <html><head>
        <meta property="og:title" content="Google Data Analytics Professional Certificate" />
        <meta property="og:site_name" content="Coursera" />
      </head><body></body></html>`;
    const result = parseCredentialFromHtml(html, 'https://www.coursera.org/verify/XYZ');
    expect(result.name).toContain('Google Data Analytics');
    expect(result.issuingOrganization).toBe('Coursera');
    expect(result.source).toBe('coursera');
    expect(result.evidence).toBe('issuer-statement');
  });

  it('still returns a credential when only a title is present', () => {
    const html = '<html><head><title>My Certificate | Udemy</title></head><body></body></html>';
    const result = parseCredentialFromHtml(html, 'https://www.udemy.com/certificate/UC-1');
    expect(result.name).toContain('My Certificate');
    expect(result.issuingOrganization).toBe('udemy');
    expect(result.evidence).toBe('issuer-statement');
  });

  it('splits a Credly "was issued by" title into badge and issuer', () => {
    const html = `
      <html><head>
        <title>CKAD: Certified Kubernetes Application Developer - Credly</title>
        <meta property="og:title" content="CKAD: Certified Kubernetes Application Developer was issued by The Linux Foundation to Benjamin Muschko." />
        <meta property="og:site_name" content="Credly" />
      </head></html>`;
    const result = parseCredentialFromHtml(html, 'https://www.credly.com/badges/98ba0895-b669-47d5-8206-50b7223940e3');
    expect(result.name).toBe('CKAD: Certified Kubernetes Application Developer');
    expect(result.issuingOrganization).toBe('The Linux Foundation');
    expect(result.evidence).toBe('issuer-statement');
  });

  it('marks a platform shell as weak evidence', () => {
    const html = '<html><head><title>Credly</title><meta property="og:site_name" content="Credly" /></head><body></body></html>';
    const result = parseCredentialFromHtml(html, 'https://www.credly.com/badges/does-not-exist');
    expect(result.evidence).toBe('weak');
  });
});

function htmlResponse(html: string, url: string): Response {
  return {
    ok: true,
    url,
    headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
    text: async () => html,
  } as unknown as Response;
}

describe('verifyCredentialUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects a link that resolves to a platform homepage', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse('<html><head><title>Credly</title></head></html>', 'https://www.credly.com/badges/nope')));
    await expect(verifyCredentialUrl('https://www.credly.com/badges/nope')).resolves.toBeNull();
  });

  it('rejects a fabricated Coursera link that falls back to marketing copy', async () => {
    const html = `
      <html><head>
        <title>Coursera | Online Courses &amp; Credentials From Top Educators. Join for Free | Coursera</title>
        <meta property="og:title" content="Coursera | Online Courses &amp; Credentials From Top Educators. Join for Free | Coursera" />
        <meta property="og:description" content="Learn online and earn valuable credentials from top universities. Degrees, certificates, Specializations." />
      </head></html>`;
    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html, 'https://www.coursera.org/verify/BOGUS')));
    await expect(verifyCredentialUrl('https://www.coursera.org/verify/BOGUS')).resolves.toBeNull();
  });

  it('verifies a Coursera completion certificate page', async () => {
    const html = `
      <html><head>
        <title>Coursera | Online Courses &amp; Credentials From Top Educators. Join for Free | Coursera</title>
        <meta property="og:title" content="Completion Certificate for Connect and Protect: Networks and Network Security" />
        <meta property="og:description" content="This certificate verifies my successful completion of Google's Connect and Protect on Coursera" />
        <meta property="og:site_name" content="Coursera" />
      </head></html>`;
    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html, 'https://www.coursera.org/verify/UVHVXU885QDX')));
    const credential = await verifyCredentialUrl('https://www.coursera.org/verify/UVHVXU885QDX');
    expect(credential).not.toBeNull();
    expect(credential?.source).toBe('coursera');
    expect(credential?.name).toContain('Connect and Protect');
    expect(credential?.evidence).toBe('issuer-statement');
  });

  it('verifies a Credly badge page that states who issued it', async () => {
    const html = `
      <html><head>
        <title>CKAD: Certified Kubernetes Application Developer - Credly</title>
        <meta property="og:title" content="CKAD: Certified Kubernetes Application Developer was issued by The Linux Foundation to Benjamin Muschko." />
        <meta property="og:site_name" content="Credly" />
      </head></html>`;
    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html, 'https://www.credly.com/badges/98ba0895-b669-47d5-8206-50b7223940e3')));
    const credential = await verifyCredentialUrl('https://www.credly.com/badges/98ba0895-b669-47d5-8206-50b7223940e3');
    expect(credential).not.toBeNull();
    expect(credential?.source).toBe('credly');
    expect(credential?.issuingOrganization).toBe('The Linux Foundation');
    expect(credential?.evidence).toBe('issuer-statement');
  });

  it('never fetches a disallowed host', async () => {
    const fetchMock = vi.fn(async () => htmlResponse('<html></html>', 'https://evil.example.com/x'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(verifyCredentialUrl('https://evil.example.com/x')).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});