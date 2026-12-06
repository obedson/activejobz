import { describe, expect, it } from 'vitest';
import { isAllowedCredentialUrl, parseCredentialFromHtml } from '../src/utils/credentialVerifier.js';

describe('isAllowedCredentialUrl', () => {
  it('allows known credential hosts over https', () => {
    expect(isAllowedCredentialUrl('https://www.credly.com/badges/abc')).toBe(true);
    expect(isAllowedCredentialUrl('https://coursera.org/verify/XYZ')).toBe(true);
    expect(isAllowedCredentialUrl('https://www.udemy.com/certificate/UC-123')).toBe(true);
  });

  it('rejects unknown hosts and non-http protocols', () => {
    expect(isAllowedCredentialUrl('https://evil.example.com/badge')).toBe(false);
    expect(isAllowedCredentialUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedCredentialUrl('not a url')).toBe(false);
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
  });

  it('still returns a credential when only a title is present', () => {
    const html = '<html><head><title>My Certificate | Udemy</title></head><body></body></html>';
    const result = parseCredentialFromHtml(html, 'https://www.udemy.com/certificate/UC-1');
    expect(result.name).toContain('My Certificate');
    expect(result.issuingOrganization).toBe('udemy');
  });
});
