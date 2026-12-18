import {
  createId,
  getDefaultDesignForTemplate,
  Resume,
  SectionKey,
  TemplateId,
} from './resumeSchemas';

export function createDefaultResume(
  ownerId: string,
  templateId: TemplateId = 'fresher',
  title = 'Untitled Resume'
): Resume {
  const now = Date.now();
  const isClinical = templateId === 'clinical' || templateId === 'regulatory' || templateId === 'portrait-clinical';
  const isAcademic = templateId === 'academic' || templateId === 'oxford';
  const isTech = ['software', 'vector', 'monolith', 'vertex', 'cobalt', 'portrait-tech'].includes(templateId);
  const isFresher = templateId === 'fresher';

  const sectionOrder: SectionKey[] = isFresher
    ? [
        'personal',
        'summary',
        'education',
        'projects',
        'skills',
        'internships',
        'certifications',
        'achievements',
        'experience',
        'research',
        'publications',
        'languages',
        'references',
        'custom',
      ]
    : isClinical
      ? [
          'personal',
          'summary',
          'certifications',
          'experience',
          'research',
          'skills',
          'education',
          'publications',
          'internships',
          'projects',
          'achievements',
          'languages',
          'references',
          'custom',
        ]
      : isTech
        ? [
            'personal',
            'summary',
            'skills',
            'experience',
            'projects',
            'education',
            'internships',
            'certifications',
            'achievements',
            'research',
            'publications',
            'languages',
            'references',
            'custom',
          ]
        : isAcademic
          ? [
              'personal',
              'summary',
              'education',
              'research',
              'publications',
              'experience',
              'projects',
              'achievements',
              'skills',
              'certifications',
              'internships',
              'languages',
              'references',
              'custom',
            ]
          : [
              'personal',
              'summary',
              'experience',
              'education',
              'projects',
              'skills',
              'certifications',
              'achievements',
              'internships',
              'research',
              'publications',
              'languages',
              'references',
              'custom',
            ];

  const hiddenSections: SectionKey[] = [
    'achievements',
    'languages',
    'publications',
    'research',
    'internships',
    'references',
    'custom',
  ];

  if (isClinical || isAcademic) {
    const filtered = hiddenSections.filter((s) => s !== 'research' && s !== 'publications');
    hiddenSections.splice(0, hiddenSections.length, ...filtered);
  }
  if (isFresher || isTech) {
    const filtered = hiddenSections.filter((s) => s !== 'internships');
    hiddenSections.splice(0, hiddenSections.length, ...filtered);
  }

  return {
    id: createId('res'),
    ownerId,
    title,
    favourite: false,
    templateId,
    design: getDefaultDesignForTemplate(templateId),
    sectionOrder,
    hiddenSections,
    content: {
      personal: {
        fullName: '',
        headline: '',
        email: '',
        phone: '',
        location: '',
        photoUrl: '',
        links: [],
      },
      summary: '',
      experience: [],
      education: [],
      projects: [],
      skills: [],
      certifications: [],
      achievements: [],
      languages: [],
      publications: [],
      research: [],
      internships: [],
      references: [],
      custom: [],
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function createSampleResume(ownerId: string, templateId: TemplateId = 'fresher'): Resume {
  const isClinical =
    templateId === 'clinical' ||
    templateId === 'regulatory' ||
    templateId === 'academic' ||
    templateId === 'oxford' ||
    templateId === 'portrait-clinical';
  const isExec = [
    'executive',
    'apex',
    'summit',
    'vanguard',
    'meridian',
    'heritage',
    'detailed',
    'chronicle',
    'dossier',
    'portrait-executive',
    'portrait-detailed',
  ].includes(templateId);

  const defaultTitle = isClinical
    ? 'Clinical Research Associate — Sample'
    : isExec
      ? 'Senior Product & Operations Lead — Sample'
      : 'Software Engineer — Sample';

  const base = createDefaultResume(ownerId, templateId, defaultTitle);

  if (isClinical) {
    base.content = {
      personal: {
        fullName: 'Ananya Deshmukh',
        headline: 'Clinical Research Coordinator · ICH-GCP Certified',
        email: 'ananya.deshmukh@example.com',
        phone: '+91 98201 44510',
        location: 'Bengaluru, India',
        links: [{ label: 'LinkedIn', url: 'https://linkedin.com/in/ananya-deshmukh' }],
      },
      summary:
        'Life sciences graduate with 18 months of hands-on Phase II–III oncology trial coordination, electronic data capture (Medidata Rave), and regulatory binder maintenance under ICH-GCP E6(R2) guidelines.',
      certifications: [
        {
          id: createId('cert'),
          name: 'ICH-GCP E6(R2) Good Clinical Practice',
          issuer: 'NIDA Clinical Trials Network',
          date: 'Mar 2026',
        },
        {
          id: createId('cert'),
          name: 'Pharmacovigilance & Regulatory Affairs Fundamentals',
          issuer: 'Cliniminds Institute',
          date: 'Nov 2025',
        },
      ],
      experience: [
        {
          id: createId('exp'),
          role: 'Clinical Research Coordinator',
          org: 'St. Martha Clinical Trials Unit',
          location: 'Bengaluru',
          start: 'Jul 2025',
          end: 'Present',
          current: true,
          bullets: [
            {
              id: createId('bul'),
              text: 'Coordinated screening, informed consent, and visit scheduling for 42 enrolled patients across two Phase III oncology protocols.',
            },
            {
              id: createId('bul'),
              text: 'Entered and reconciled source data in Medidata Rave EDC within 48 hours of patient visits, resolving 115 monitor queries prior to database lock.',
            },
            {
              id: createId('bul'),
              text: 'Maintained Investigator Site Files (ISF), delegation logs, and IRB/IEC ethics submissions with zero major audit findings.',
            },
          ],
        },
      ],
      research: [
        {
          id: createId('res_item'),
          role: 'Graduate Research Assistant',
          org: 'Manipal College of Pharmaceutical Sciences',
          start: 'Jan 2025',
          end: 'Jun 2025',
          bullets: [
            {
              id: createId('bul'),
              text: 'Reviewed 60 retrospective adverse drug reaction reports to categorize causality using the Naranjo algorithm.',
            },
          ],
        },
      ],
      education: [
        {
          id: createId('edu'),
          degree: 'M.Pharm in Clinical Pharmacy Practice',
          school: 'Manipal Academy of Higher Education',
          start: 'Aug 2023',
          end: 'Jun 2025',
          grade: '8.9 CGPA',
          bullets: [],
        },
      ],
      skills: [
        {
          id: createId('sk'),
          group: 'Clinical & Regulatory',
          items: ['ICH-GCP E6(R2)', 'Informed Consent', 'ISF / TMF Management', 'SAE Reporting', 'IRB/IEC Submissions'],
        },
        {
          id: createId('sk'),
          group: 'Systems & Data',
          items: ['Medidata Rave EDC', 'Veeva Vault eTMF', 'REDCap', 'Excel Pivot Tables'],
        },
      ],
      projects: [],
      achievements: [],
      languages: [{ id: createId('lang'), title: 'English (Fluent), Hindi (Native), Marathi (Native)' }],
      publications: [
        {
          id: createId('pub'),
          title: 'Adherence to Electronic Case Report Form Timelines in Multi-Site Oncology Trials',
          subtitle: 'Indian Journal of Pharmacy Practice (Student Review)',
          date: 'May 2025',
        },
      ],
      internships: [],
      references: [],
      custom: [],
    };
    return base;
  }

  if (isExec) {
    base.content = {
      personal: {
        fullName: 'Meera Nair',
        headline: 'Director of Product Operations · B2B FinTech & Platform Strategy',
        email: 'meera.nair@example.com',
        phone: '+44 7700 900412',
        location: 'London, United Kingdom',
        links: [
          { label: 'LinkedIn', url: 'https://linkedin.com/in/meeranair' },
          { label: 'Portfolio', url: 'https://meeranair.dev' },
        ],
      },
      summary:
        'Product and operations leader with 8+ years scaling multi-market B2B payments infrastructure across Europe and APAC. Directed cross-functional squads of 35 engineers and analysts to deliver 99.98% SLA reliability and $14M annual operating efficiency.',
      experience: [
        {
          id: createId('exp'),
          role: 'Director of Product Operations',
          org: 'ClearLedger Financial Technologies',
          location: 'London',
          start: 'Mar 2023',
          end: 'Present',
          current: true,
          bullets: [
            {
              id: createId('bul'),
              text: 'Led quarterly roadmap governance across 5 product lines serving 2,400 enterprise finance teams in the UK and EU.',
            },
            {
              id: createId('bul'),
              text: 'Redesigned enterprise onboarding playbooks with Solutions Engineering, reducing average time-to-live from 46 days to 19 days.',
            },
            {
              id: createId('bul'),
              text: 'Partnered with Compliance and Legal to complete SOC 2 Type II and PSD2 readiness audits ahead of schedule.',
            },
          ],
        },
        {
          id: createId('exp'),
          role: 'Senior Product Manager',
          org: 'Northstar Commerce Systems',
          location: 'London',
          start: 'Jun 2019',
          end: 'Feb 2023',
          bullets: [
            {
              id: createId('bul'),
              text: 'Launched automated multi-currency reconciliation workflows processing £180M in monthly merchant volume.',
            },
            {
              id: createId('bul'),
              text: 'Cut manual finance dispute tickets by 38% over two quarters by introducing self-serve audit logs and webhook alerts.',
            },
          ],
        },
      ],
      education: [
        {
          id: createId('edu'),
          degree: 'M.Sc. in Management & Information Systems',
          school: 'London School of Economics',
          start: 'Sep 2017',
          end: 'Jun 2018',
          grade: 'Distinction',
          bullets: [],
        },
      ],
      projects: [
        {
          id: createId('proj'),
          name: 'SEPA Instant Settlement Migration',
          role: 'Executive Program Lead',
          date: '2024 – 2025',
          bullets: [
            {
              id: createId('bul'),
              text: 'Coordinated 14 banking partners to migrate 420k monthly payouts onto real-time settlement rails with zero downtime.',
            },
          ],
        },
      ],
      skills: [
        {
          id: createId('sk'),
          group: 'Leadership & Strategy',
          items: ['Product Operations', 'OKR Governance', 'Enterprise GTM', 'P&L Modeling', 'Stakeholder Alignment'],
        },
        {
          id: createId('sk'),
          group: 'Analytics & Compliance',
          items: ['SQL', 'Looker', 'SOC 2', 'PSD2', 'Jira Align', 'Tableau'],
        },
      ],
      certifications: [
        {
          id: createId('cert'),
          name: 'Chartered Financial Analyst (CFA) Level I Passed',
          issuer: 'CFA Institute',
          date: '2022',
        },
      ],
      achievements: [],
      languages: [{ id: createId('lang'), title: 'English (Native), Malayalam (Fluent), German (Working)' }],
      publications: [],
      research: [],
      internships: [],
      references: [],
      custom: [],
    };
    return base;
  }

  base.content = {
    personal: {
      fullName: 'Rohan Kulkarni',
      headline: 'Software Engineer · TypeScript, React & Distributed APIs',
      email: 'rohan.kulkarni@example.com',
      phone: '+91 98112 73049',
      location: 'Pune, India',
      links: [
        { label: 'GitHub', url: 'https://github.com/rohankulkarni' },
        { label: 'LinkedIn', url: 'https://linkedin.com/in/rohankulkarni' },
      ],
    },
    summary:
      'Computer Science graduate focused on TypeScript web applications and clean API design. Built production campus tools used by 1,200+ students and completed an engineering internship optimizing PostgreSQL reporting queries.',
    education: [
      {
        id: createId('edu'),
        degree: 'B.Tech in Computer Science and Engineering',
        school: 'College of Engineering Pune (COEP)',
        start: 'Aug 2022',
        end: 'May 2026',
        grade: '8.7 / 10 CGPA',
        bullets: [
          {
            id: createId('bul'),
            text: 'Relevant coursework: Data Structures, Database Management Systems, Operating Systems, Software Engineering.',
          },
        ],
      },
    ],
    projects: [
      {
        id: createId('proj'),
        name: 'CampusLab Queue Manager',
        role: 'Lead Developer',
        date: 'Jan 2026 – Apr 2026',
        link: 'https://github.com/rohankulkarni/campuslab',
        bullets: [
          {
            id: createId('bul'),
            text: 'Built a React, TypeScript, and PostgreSQL lab booking system used by 1,200 students across 6 engineering departments.',
          },
          {
            id: createId('bul'),
            text: 'Added conflict-checking rules and CSV attendance exports, cutting weekly TA scheduling overhead from 4 hours to 30 minutes.',
          },
        ],
      },
      {
        id: createId('proj'),
        name: 'ExpenseSplit CLI & Web Ledger',
        role: 'Solo Project',
        date: 'Sep 2025 – Nov 2025',
        bullets: [
          {
            id: createId('bul'),
            text: 'Implemented a minimum-cash-flow debt simplification algorithm with 34 Vitest unit tests covering multi-currency edge cases.',
          },
        ],
      },
    ],
    internships: [
      {
        id: createId('int'),
        role: 'Software Engineering Intern',
        org: 'FinMetric Analytics',
        location: 'Pune',
        start: 'May 2025',
        end: 'Jul 2025',
        bullets: [
          {
            id: createId('bul'),
            text: 'Indexed high-traffic invoice lookup tables in PostgreSQL, reducing p95 dashboard load latency from 1.8s to 320ms.',
          },
          {
            id: createId('bul'),
            text: 'Shipped 9 responsive React table components and accessibility keyboard navigation fixes across the billing workspace.',
          },
        ],
      },
    ],
    experience:
      templateId === 'fresher'
        ? []
        : [
            {
              id: createId('exp'),
              role: 'Software Engineering Intern',
              org: 'FinMetric Analytics',
              location: 'Pune',
              start: 'May 2025',
              end: 'Jul 2025',
              bullets: [
                {
                  id: createId('bul'),
                  text: 'Indexed high-traffic invoice lookup tables in PostgreSQL, reducing p95 dashboard load latency from 1.8s to 320ms.',
                },
                {
                  id: createId('bul'),
                  text: 'Shipped 9 responsive React table components and accessibility keyboard navigation fixes across the billing workspace.',
                },
              ],
            },
          ],
    skills: [
      {
        id: createId('sk'),
        group: 'Languages',
        items: ['TypeScript', 'JavaScript', 'Python', 'SQL'],
      },
      {
        id: createId('sk'),
        group: 'Frameworks & Tools',
        items: ['React', 'Node.js', 'Express', 'PostgreSQL', 'Tailwind CSS', 'Git', 'Docker'],
      },
    ],
    certifications: [
      {
        id: createId('cert'),
        name: 'AWS Certified Cloud Practitioner',
        issuer: 'Amazon Web Services',
        date: 'Feb 2026',
      },
    ],
    achievements: [],
    languages: [],
    publications: [],
    research: [],
    references: [],
    custom: [],
  };
  return base;
}
