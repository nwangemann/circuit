import type { CareerStop, Profile, SkillGroup } from './types.ts';

/**
 * The resume as data. This file is the single source for both the 3D world and the plain HTML
 * resume; nothing else holds resume text. Stops are in order of start date, oldest first.
 */
export const PROFILE: Profile = {
  name: 'Nathan Wangemann',
  title: 'Senior Software Engineer',
  location: 'Salt Lake City, UT',
  summary:
    'Senior Software Engineer and technical leader with 6+ years of experience building and scaling high-traffic e-commerce platforms. Development Lead for a team of 8 engineers, primary architect for a Next.js marketplace, and enterprise AI Guild Lead.',
  facts: [
    { value: '6+', label: 'years building for the web' },
    { value: 'Dev Lead', label: 'for a team of developers' },
    { value: 'Consistent growth', label: 'in technical and team leadership' },
  ],
  links: [
    {
      id: 'github',
      label: 'GitHub',
      text: 'github.com/nwangemann',
      href: 'https://github.com/nwangemann',
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      text: 'linkedin.com/in/nathan-wangemann',
      href: 'https://www.linkedin.com/in/nathan-wangemann',
    },
  ],
};

export const CAREER: readonly CareerStop[] = [
  {
    id: 'origins',
    organisation: 'Utah State University and DevMountain',
    role: 'Student',
    location: 'Logan, UT and Phoenix, AZ',
    start: '2012-09',
    end: '2020-04',
    startOnly: true,
    summary:
      'Associate of Science in Biology and Biochemistry, then a 13-week immersive in full stack web development.',
    growth: 'From science to software: learned to build full stack web applications.',
    highlights: [
      'Associate of Science, Biology / Biochemistry, Utah State University.',
      'DevMountain full stack immersive: React, Node.js, Express, SQL and PostgreSQL.',
    ],
    milestones: [
      { label: 'A.S. Biology', detail: 'Associate of Science from Utah State University.' },
      { label: 'First full stack app', detail: 'Completed the DevMountain 13-week immersive.' },
    ],
    skills: ['JavaScript', 'React', 'Node.js', 'Express.js', 'SQL', 'PostgreSQL'],
    structure: 'schoolhouse',
    floors: 1,
    stage: 0,
  },
  {
    id: 'promineo',
    organisation: 'Promineo Tech Coding Bootcamp',
    role: 'Front End Development Mentor',
    location: 'Phoenix, AZ',
    start: '2020-05',
    end: '2020-09',
    summary: 'Mentored bootcamp students in JavaScript, React, HTML and CSS.',
    growth: 'Learned to teach: explaining fundamentals clearly to people new to code.',
    highlights: [
      'Ran weekly one-on-one sessions and gave structured project feedback.',
      'Developed curriculum pathways from fundamentals to job-ready front end skills.',
    ],
    milestones: [
      { label: 'First mentees', detail: 'Guided students from fundamentals to finished projects.' },
    ],
    skills: ['Mentorship', 'JavaScript', 'React', 'HTML5', 'CSS3'],
    structure: 'tent',
    floors: 1,
    stage: 1,
  },
  {
    id: 'hovrtek',
    organisation: 'Hovrtek',
    role: 'React Native Associate Developer',
    location: 'Portland, OR',
    start: '2020-06',
    end: '2020-11',
    summary: 'Built a cross-platform mobile application with React Native and Node.js.',
    growth: 'First production code: shipped a mobile app backed by cloud services.',
    highlights: [
      'Built a cross-platform mobile application using React Native and Node.js.',
      'Integrated AWS services for backend functionality.',
    ],
    milestones: [
      { label: 'First mobile app', detail: 'Shipped a cross-platform React Native application.' },
    ],
    skills: ['React Native', 'Node.js', 'AWS'],
    structure: 'shack',
    floors: 1,
    stage: 2,
  },
  {
    id: 'busyhuman',
    organisation: 'BusyHuman LLC',
    role: 'Web Developer',
    location: 'Orem, UT',
    start: '2021-05',
    end: '2021-10',
    summary: 'Delivered full stack features on a small, fast-moving product team.',
    growth: 'Went full stack: owned interface, database structure and server logic together.',
    highlights: [
      'Delivered full stack features in Vue.js, Node.js and Firebase.',
      'Covered UI, database structure and server-side logic for multiple internal applications.',
    ],
    milestones: [
      { label: 'Full stack delivery', detail: 'Shipped features end to end across several apps.' },
    ],
    skills: ['Vue.js', 'Node.js', 'Firebase'],
    structure: 'storefront',
    floors: 1,
    stage: 3,
  },
  {
    id: 'extra-space-junior',
    organisation: 'Extra Space Storage',
    role: 'Junior Software Engineer',
    location: 'Cottonwood Heights, UT',
    start: '2021-10',
    end: '2022-07',
    summary: 'Built and optimized UI features for a high-traffic e-commerce website.',
    growth: 'Learned to work at scale: features measured by revenue and reliability.',
    highlights: [
      'Built and optimized UI features using React and Next.js.',
      'Used revenue and analytics data to prioritize feature work.',
      'Supported platform reliability through on-call rotations.',
    ],
    milestones: [
      {
        label: 'High-traffic platform',
        detail: 'Joined a marketplace serving a national audience.',
      },
      { label: 'On-call', detail: 'Took part in the on-call rotation for platform reliability.' },
    ],
    skills: ['React', 'Next.js', 'TypeScript', 'Analytics'],
    structure: 'headquarters',
    floors: 1,
    stage: 4,
  },
  {
    id: 'extra-space-engineer',
    organisation: 'Extra Space Storage',
    role: 'Software Engineer',
    location: 'Cottonwood Heights, UT',
    start: '2022-07',
    end: '2024-01',
    summary: 'Owned feature delivery from scoping through release.',
    growth: 'Took ownership: scoped, designed and released features, and made the platform faster.',
    highlights: [
      'Owned feature delivery from scoping through release, aligned with business priorities and revenue goals.',
      'Designed and documented architecture for new features, balancing delivery speed with maintainability.',
      'Improved Core Web Vitals (CLS, INP, LCP) and page load times, supporting SEO and conversion.',
      'Worked across Product, Design and Analytics to improve digital revenue streams.',
    ],
    milestones: [
      { label: 'Feature ownership', detail: 'Owned features from scoping through release.' },
      { label: 'Core Web Vitals', detail: 'Improved CLS, INP, LCP and page load times.' },
    ],
    skills: ['Architecture', 'Core Web Vitals', 'Performance Optimization', 'Next.js'],
    structure: 'headquarters',
    floors: 2,
    stage: 5,
  },
  {
    id: 'extra-space-lead',
    organisation: 'Extra Space Storage',
    role: 'Senior Software Engineer, Development Lead and AI Guild Lead',
    location: 'Cottonwood Heights, UT',
    start: '2024-01',
    end: null,
    summary:
      'Leads a team of 8 engineers and serves as primary architect for a Next.js storage marketplace.',
    growth:
      'Leads the work: sets technical direction, grows a team, and guides AI adoption for the enterprise.',
    highlights: [
      'Leads a team of 8 engineers delivering marketing initiatives, the A/B testing platform, and performance and stability improvements.',
      'Primary architect: turns stakeholder and product goals into scoped, sequenced engineering work and a steady cadence of releases.',
      'Leads the AI Guild, which governs AI use across the enterprise and advises leadership on safe adoption and risk.',
      'Sets team standards for architecture, code quality and performance, and mentors engineers through code review and collaboration.',
      'Owned the technical outcomes of the Life Storage acquisition integration, with no disruption to core revenue flows.',
      'Runs technical risk analysis for quarterly objectives and drives modernization, CI/CD and observability work.',
    ],
    milestones: [
      { label: 'Team of 8', detail: 'Development Lead for a team of 8 engineers.' },
      {
        label: 'Primary architect',
        detail: 'Architect for the conversion-focused web experience.',
      },
      {
        label: 'Life Storage integration',
        detail: 'Migrated stores, products and data with no disruption to revenue.',
      },
      {
        label: 'AI Guild Lead',
        detail: 'Leads governance and adoption of AI across the enterprise.',
      },
    ],
    skills: [
      'Technical Leadership',
      'System Architecture',
      'AI Governance',
      'A/B Testing',
      'Mentorship',
    ],
    structure: 'headquarters',
    floors: 3,
    stage: 6,
  },
];

export const SKILLS: readonly SkillGroup[] = [
  {
    name: 'Leadership',
    skills: [
      'Technical Leadership',
      'System Architecture',
      'Mentorship',
      'Stakeholder Communication',
      'Roadmap Planning',
      'Technical Risk Analysis',
    ],
  },
  {
    name: 'AI',
    skills: [
      'AI Governance',
      'AI Tool Evaluation and Adoption',
      'LLM Integration',
      'AI-Assisted Development Workflows',
      'AI Coding Assistants',
    ],
  },
  {
    name: 'Languages and frameworks',
    skills: [
      'TypeScript',
      'JavaScript (ES6+)',
      'React',
      'Next.js',
      'Node.js',
      'Express.js',
      'React Native',
      'Vue.js',
      'HTML5',
      'CSS3',
      'SCSS',
      'SQL',
    ],
  },
  {
    name: 'Platform and practices',
    skills: [
      'A/B Testing and Experimentation',
      'Core Web Vitals',
      'Performance Optimization',
      'CI/CD',
      'Observability',
      'Code Review',
      'Agile/Scrum',
      'PostgreSQL',
      'Firebase',
      'AWS',
    ],
  },
];

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** `2024-01` → `Jan 2024`. */
export function formatMonth(month: string): string {
  const [year, m] = month.split('-');
  return `${MONTHS[Number(m) - 1] ?? ''} ${year ?? ''}`.trim();
}

/** `Jan 2024 – Present`, `Oct 2021 – Jul 2022`, or `Sep 2012` for a stop shown by its start. */
export function formatRange(stop: Pick<CareerStop, 'start' | 'end' | 'startOnly'>): string {
  if (stop.startOnly) return formatMonth(stop.start);
  return `${formatMonth(stop.start)} – ${stop.end ? formatMonth(stop.end) : 'Present'}`;
}
