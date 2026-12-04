import bcrypt from 'bcryptjs';
import { closePool, execute, query } from '../config/db.js';
import { env } from '../config/env.js';

const DEMO_PASSWORD = 'Demo@1234';

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

async function createUser(user: {
  email: string;
  password: string;
  role: 'job_seeker' | 'employer';
  firstName: string;
  lastName: string;
  phone?: string;
}): Promise<number> {
  const hash = await bcrypt.hash(user.password, env.bcryptRounds);
  const result = await execute(
    'INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES (?, ?, ?, ?, ?, ?)',
    [user.email, hash, user.role, user.firstName, user.lastName, user.phone ?? null],
  );
  return Number(result.insertId);
}

async function main(): Promise<void> {
  const existing = await query('SELECT COUNT(*) AS total FROM users');
  if (Number(existing[0]?.total ?? 0) > 0) {
    console.log('[seed] users already exist, skipping. Drop the tables to reseed.');
    await closePool();
    return;
  }

  const employerOne = await createUser({
    email: 'employer1@example.com', password: DEMO_PASSWORD, role: 'employer',
    firstName: 'Ada', lastName: 'Obi', phone: '+2348010000001',
  });
  const employerTwo = await createUser({
    email: 'employer2@example.com', password: DEMO_PASSWORD, role: 'employer',
    firstName: 'Bola', lastName: 'Adeyemi', phone: '+2348010000002',
  });

  await execute(
    `INSERT INTO employer_profiles
      (user_id, company_name, company_slug, industry, company_size, website, description, location, is_published)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      employerOne, 'Acme Technologies', 'acme-technologies', 'Information Technology', '50-200',
      'https://acme.example.com', 'Acme builds logistics software for African SMEs.', 'Lagos',
    ],
  );
  await execute(
    `INSERT INTO employer_profiles
      (user_id, company_name, company_slug, industry, company_size, website, description, location, is_published)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      employerTwo, 'Globex Solutions', 'globex-solutions', 'Financial Services', '200-1000',
      'https://globex.example.com', 'Globex provides payments infrastructure and analytics.', 'Abuja',
    ],
  );

  const seekerOne = await createUser({
    email: 'seeker1@example.com', password: DEMO_PASSWORD, role: 'job_seeker',
    firstName: 'Chioma', lastName: 'Eze', phone: '+2348010000003',
  });
  const seekerTwo = await createUser({
    email: 'seeker2@example.com', password: DEMO_PASSWORD, role: 'job_seeker',
    firstName: 'Emeka', lastName: 'Okafor', phone: '+2348010000004',
  });
  const seekerThree = await createUser({
    email: 'seeker3@example.com', password: DEMO_PASSWORD, role: 'job_seeker',
    firstName: 'Fatima', lastName: 'Bello', phone: '+2348010000005',
  });
  const seekerFour = await createUser({
    email: 'seeker4@example.com', password: DEMO_PASSWORD, role: 'job_seeker',
    firstName: 'Tunde', lastName: 'Balogun', phone: '+2348010000006',
  });

  await execute(
    `INSERT INTO job_seeker_profiles (user_id, headline, summary, location, city, country, years_experience, current_title)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [seekerOne, 'Senior Frontend Engineer', 'Frontend engineer with 5 years building React products.', 'Lagos', 'Lagos', 'Nigeria', 5, 'Senior Frontend Engineer'],
  );
  await execute(
    `INSERT INTO job_seeker_profiles (user_id, headline, summary, location, city, country, years_experience, current_title)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [seekerTwo, 'Full Stack Developer', 'Full stack developer focused on Node and React.', 'Lagos', 'Lagos', 'Nigeria', 3, 'Full Stack Developer'],
  );
  await execute(
    `INSERT INTO job_seeker_profiles (user_id, headline, summary, location, city, country, years_experience, current_title)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [seekerThree, 'Product Designer', 'Product designer with a focus on fintech.', 'Abuja', 'Abuja', 'Nigeria', 4, 'Product Designer'],
  );
  await execute(
    `INSERT INTO job_seeker_profiles (user_id, headline, summary, location, city, country, years_experience, current_title)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [seekerFour, 'Data Analyst', 'Data analyst working with SQL and Python.', 'Remote', 'Lagos', 'Nigeria', 2, 'Data Analyst'],
  );

  const skills: Array<[number, string, string]> = [
    [seekerOne, 'React', 'expert'],
    [seekerOne, 'TypeScript', 'advanced'],
    [seekerOne, 'Node.js', 'advanced'],
    [seekerTwo, 'React', 'intermediate'],
    [seekerTwo, 'Node.js', 'advanced'],
    [seekerTwo, 'MySQL', 'intermediate'],
    [seekerThree, 'Figma', 'expert'],
    [seekerThree, 'User Research', 'advanced'],
    [seekerFour, 'SQL', 'advanced'],
    [seekerFour, 'Python', 'intermediate'],
  ];
  for (const [userId, name, level] of skills) {
    await execute('INSERT INTO skills (user_id, name, level) VALUES (?, ?, ?)', [userId, name, level]);
  }

  const experiences: Array<[number, string, string, string]> = [
    [seekerOne, 'Senior Frontend Engineer', 'Paystack', '2021-03-01'],
    [seekerOne, 'Frontend Engineer', 'Andela', '2019-06-01'],
    [seekerTwo, 'Full Stack Developer', 'Flutterwave', '2022-01-01'],
    [seekerThree, 'Product Designer', 'Kuda', '2021-09-01'],
    [seekerFour, 'Data Analyst', 'Interswitch', '2023-04-01'],
  ];
  for (const [userId, title, company, startDate] of experiences) {
    await execute(
      'INSERT INTO experience (user_id, title, company, start_date, currently_employed, achievements) VALUES (?, ?, ?, ?, 1, ?)',
      [userId, title, company, startDate, JSON.stringify([`Delivered ${title} projects on schedule`])],
    );
  }

  const education: Array<[number, string, string, string]> = [
    [seekerOne, 'University of Lagos', 'B.Sc', 'Computer Science'],
    [seekerTwo, 'Obafemi Awolowo University', 'B.Sc', 'Computer Engineering'],
    [seekerThree, 'Ahmadu Bello University', 'B.Sc', 'Design'],
    [seekerFour, 'University of Ibadan', 'B.Sc', 'Statistics'],
  ];
  for (const [userId, institution, degree, field] of education) {
    await execute(
      'INSERT INTO education (user_id, institution, degree, field_of_study, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, institution, degree, field, '2014-09-01', '2018-06-30'],
    );
  }

  const jobs: Array<{
    employerId: number; title: string; type: string; mode: string; location: string; city: string;
    salaryMin: number; salaryMax: number; description: string; requirements: string;
  }> = [
    {
      employerId: employerOne, title: 'Senior React Developer', type: 'full_time', mode: 'remote',
      location: 'Lagos', city: 'Lagos', salaryMin: 300000, salaryMax: 500000,
      description: 'Build and ship our logistics dashboard used by thousands of SMEs.',
      requirements: '5+ years with React and TypeScript. Experience with data-heavy UIs.',
    },
    {
      employerId: employerOne, title: 'Backend Engineer (Node.js)', type: 'full_time', mode: 'hybrid',
      location: 'Lagos', city: 'Lagos', salaryMin: 280000, salaryMax: 450000,
      description: 'Design APIs and services that move parcels across the country.',
      requirements: 'Node.js, Express, MySQL. Familiarity with queues is a plus.',
    },
    {
      employerId: employerOne, title: 'Product Designer', type: 'contract', mode: 'remote',
      location: 'Nigeria', city: 'Lagos', salaryMin: 200000, salaryMax: 350000,
      description: 'Own the design of our merchant-facing web app.',
      requirements: 'Strong Figma portfolio and research practice.',
    },
    {
      employerId: employerTwo, title: 'Full Stack Developer', type: 'full_time', mode: 'hybrid',
      location: 'Abuja', city: 'Abuja', salaryMin: 250000, salaryMax: 400000,
      description: 'Work on payments tooling across the stack.',
      requirements: 'React, Node.js, MySQL. Payments experience is a plus.',
    },
    {
      employerId: employerTwo, title: 'Data Analyst', type: 'full_time', mode: 'onsite',
      location: 'Abuja', city: 'Abuja', salaryMin: 180000, salaryMax: 300000,
      description: 'Turn transaction data into decisions for the risk team.',
      requirements: 'SQL, Python, and a solid grasp of statistics.',
    },
    {
      employerId: employerTwo, title: 'Engineering Intern', type: 'internship', mode: 'onsite',
      location: 'Abuja', city: 'Abuja', salaryMin: 50000, salaryMax: 80000,
      description: 'A 6-month internship with a mentor and a real project.',
      requirements: 'Students or recent graduates in a computing field.',
    },
  ];

  const jobIds: number[] = [];
  for (const job of jobs) {
    const result = await execute(
      `INSERT INTO job_listings
        (employer_id, title, slug, description, requirements, employment_type, work_mode, location, city, country,
         salary_min, salary_max, salary_currency, status, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Nigeria', ?, ?, 'NGN', 'published', NOW())`,
      [
        job.employerId, job.title, slugify(job.title), job.description, job.requirements,
        job.type, job.mode, job.location, job.city, job.salaryMin, job.salaryMax,
      ],
    );
    jobIds.push(Number(result.insertId));
  }

  const applications: Array<{ jobId: number; seekerId: number; status: string; note: string }> = [
    { jobId: jobIds[0], seekerId: seekerOne, status: 'shortlisted', note: 'Strong React background' },
    { jobId: jobIds[0], seekerId: seekerTwo, status: 'under_review', note: 'Good fit, checking references' },
    { jobId: jobIds[1], seekerId: seekerTwo, status: 'submitted', note: 'Application received' },
    { jobId: jobIds[3], seekerId: seekerOne, status: 'hired', note: 'Offer accepted' },
    { jobId: jobIds[4], seekerId: seekerFour, status: 'submitted', note: 'Application received' },
  ];

  for (const application of applications) {
    const result = await execute(
      `INSERT INTO applications (job_id, seeker_id, cover_letter, match_score, status)
       VALUES (?, ?, ?, ?, ?)`,
      [application.jobId, application.seekerId, 'I am excited to apply for this role.', 0.72, application.status],
    );
    const applicationId = Number(result.insertId);
    const historyEntries = ['submitted', application.status];
    for (const status of new Set(historyEntries)) {
      await execute(
        'INSERT INTO application_status_history (application_id, status, note, changed_by) VALUES (?, ?, ?, ?)',
        [applicationId, status, status === 'submitted' ? 'Application received' : application.note, application.seekerId],
      );
    }
  }

  await execute('INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?)', [seekerOne, jobIds[2]]);
  await execute('INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?)', [seekerTwo, jobIds[4]]);

  console.log('[seed] demo data created');
  console.log(`[seed] password for every demo account: ${DEMO_PASSWORD}`);
  await closePool();
}

main().catch(async (error) => {
  console.error('[seed] failed:', error);
  await closePool();
  process.exit(1);
});