/** A calendar month, `YYYY-MM`. */
export type YearMonth = `${number}-${number}`;

/** What stands at a career stop on main street. `floors` grows with seniority. */
export type StructureKind = 'schoolhouse' | 'tent' | 'shack' | 'storefront' | 'headquarters';

/**
 * How far the figure has come at a stop, from first steps to leading a team.
 * The scene draws each stage differently (docs/world.md, "The figure").
 */
export type FigureStage = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface Milestone {
  /** Short label for a milepost, at most about 24 characters. */
  label: string;
  /** One sentence for the panel. */
  detail: string;
}

export interface CareerStop {
  /** Used in links: `#/career/<id>`. Lowercase letters, digits and hyphens. */
  id: string;
  organisation: string;
  role: string;
  location: string;
  start: YearMonth;
  /** `null` while the role is current. */
  end: YearMonth | null;
  /** One line under the role, in plain words. */
  summary: string;
  /** What changed at this stop: the growth step. One short sentence. */
  growth: string;
  highlights: readonly string[];
  milestones: readonly Milestone[];
  skills: readonly string[];
  structure: StructureKind;
  /** Storeys of the structure: 1 for most, 1 to 3 for the headquarters. */
  floors: 1 | 2 | 3;
  stage: FigureStage;
}

export interface ContactLink {
  id: 'github' | 'linkedin';
  label: string;
  /** What is shown, for example `github.com/nwangemann`. */
  text: string;
  href: string;
}

export interface Profile {
  name: string;
  title: string;
  location: string;
  summary: string;
  /** A few headline facts for the home view, each read as "value label". No traffic or revenue figures. */
  facts: readonly { value: string; label: string }[];
  links: readonly ContactLink[];
}

export interface SkillGroup {
  name: string;
  skills: readonly string[];
}

/** One pinned repository, as stored in `pinned.json` by `npm run pinned`. */
export interface PinnedRepo {
  name: string;
  description: string;
  url: string;
  /** A live demo or showcase page, when the repository has one. */
  homepage: string | null;
  language: string | null;
  topics: readonly string[];
}

/** Which small model a project's wagon carries. `generic` is for a repository with no model yet. */
export type DioramaKind =
  'raindrop' | 'elemental' | 'solar' | 'stellar' | 'bubble-box' | 'fore' | 'generic';

export interface Project extends PinnedRepo {
  /** Display name: the repository name unless overridden. */
  title: string;
  diorama: DioramaKind;
  /** Up to four tags for the card. */
  tags: readonly string[];
}
