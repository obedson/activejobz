import { describe, expect, it } from 'vitest';
import { computeMatch } from '../src/utils/match.js';

describe('computeMatch', () => {
  const job = {
    title: 'Senior TypeScript Engineer',
    description: 'Build scalable web applications using TypeScript, React and Node.js.',
    requirements: '5+ years of experience with TypeScript and React. Experience with REST APIs.',
    location: 'Lagos',
  };

  it('awards a high score when skills, title and location align', () => {
    const result = computeMatch(
      {
        skills: ['TypeScript', 'React', 'Node.js'],
        yearsExperience: 6,
        headline: 'Senior TypeScript Engineer',
        summary: 'I build web applications with React and Node.js.',
        location: 'Lagos',
      },
      job,
    );
    expect(result.score).toBeGreaterThan(0.5);
    expect(result.reasons.skillMatches.map((s) => s.toLowerCase())).toEqual(
      expect.arrayContaining(['typescript', 'react', 'node.js']),
    );
    expect(result.reasons.locationMatch).toBe(true);
    expect(result.reasons.titleSimilarity).toBeGreaterThan(0);
    expect(result.reasons.experienceMatches.length).toBeGreaterThan(0);
  });

  it('returns a low score for an unrelated profile', () => {
    const result = computeMatch(
      { skills: ['Gardening'], yearsExperience: 0, headline: null, summary: null, location: null },
      job,
    );
    expect(result.score).toBeLessThan(0.2);
    expect(result.reasons.skillMatches).toHaveLength(0);
    expect(result.reasons.locationMatch).toBe(false);
  });

  it('never exceeds 1', () => {
    const result = computeMatch(
      {
        skills: ['TypeScript', 'React', 'Node.js', 'REST', 'Web', 'Applications', 'Scalable', 'Experience'],
        yearsExperience: 60,
        headline: 'Senior TypeScript Engineer',
        summary: job.description,
        location: 'lagos',
      },
      job,
    );
    expect(result.score).toBeLessThanOrEqual(1);
  });

  it('is case-insensitive for location', () => {
    const result = computeMatch(
      { skills: [], yearsExperience: null, headline: null, summary: null, location: 'LAGOS' },
      { title: 'Chef', description: 'Cook food', location: 'Lagos' },
    );
    expect(result.reasons.locationMatch).toBe(true);
  });

  it('factors certifications and education into the score', () => {
    const base = {
      skills: ['TypeScript'],
      yearsExperience: 2,
      headline: 'Engineer',
      summary: 'Building web apps.',
      location: null,
    };
    const without = computeMatch(base, job).score;
    const withCreds = computeMatch(
      {
        ...base,
        certifications: ['React', 'REST APIs'],
        education: [{ institution: 'MIT', fieldOfStudy: 'Computer Science', degree: 'B.Sc' }],
      },
      job,
    );
    expect(withCreds.score).toBeGreaterThan(without);
    expect(withCreds.reasons.certificationMatches.length).toBeGreaterThan(0);
  });

  it('ignores short tokens and stopwords when extracting keywords', () => {
    const result = computeMatch(
      { skills: [], yearsExperience: null, headline: 'the and for', summary: 'you will work', location: null },
      { title: 'Chef', description: 'Cook delicious food', location: null },
    );
    expect(result.reasons.keywords).toEqual([]);
  });

  it('uses uploaded cvText when structured profile fields are empty', () => {
    const result = computeMatch(
      {
        skills: [],
        yearsExperience: null,
        headline: null,
        summary: null,
        location: null,
        cvText: 'Senior TypeScript Engineer with 5+ years of experience building React and Node.js web applications.',
      },
      job,
    );
    expect(result.score).toBeGreaterThan(0.4);
    expect(result.reasons.titleSimilarity).toBeGreaterThan(0);
    expect(result.reasons.experienceMatches).toContain('5 years of experience');
    expect(result.reasons.keywords.length).toBeGreaterThan(0);
  });
});