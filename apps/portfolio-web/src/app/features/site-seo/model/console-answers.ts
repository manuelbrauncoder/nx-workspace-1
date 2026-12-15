import { Portfolio } from './portfolio';
import { ConsoleCommandSettings } from './seo';

// What the console answers to the built-in commands, from the portfolio content. English only,
// like the rest of the console.

/** The anchor of the contact section on the start page. */
export const contactUrl = (siteUrl: string) => `${siteUrl.replace(/\/$/, '')}/?ref=console#contact`;

/** Name and role, followed by the facts of the about section. */
export function whoamiAnswer({ hero, about }: Portfolio): string {
  if (!hero) return 'nobody (yet)';
  const lines = [hero.name, `${hero.roleAccent.en} ${hero.role.en}`.trim()];
  const facts = about?.facts.en ?? [];
  if (facts.length) {
    lines.push('', ...facts.map((fact) => `- ${fact}`));
  }
  return lines.join('\n');
}

/** A folder name of a project title: "Nx Workspace" becomes `nx-workspace/`. */
const folderOf = (title: string) =>
  `${
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project'
  }/`;

/** The published projects like `ls -l`, with their stack and links. */
export function lsAnswer({ projects }: Portfolio): string {
  const items = (projects?.items ?? []).filter((project) => project.published);
  if (!items.length) return 'total 0';
  const width = Math.max(...items.map(({ title }) => folderOf(title).length));
  const lines = [`total ${items.length}`];
  for (const project of items) {
    lines.push(`drwxr-xr-x  ${folderOf(project.title).padEnd(width)}  ${project.stack.join(', ')}`);
    if (project.githubUrl) lines.push(`            code: ${project.githubUrl}`);
    if (project.testUrl) lines.push(`            live: ${project.testUrl}`);
  }
  return lines.join('\n');
}

/** Each skill set with the names of its skills. */
export function skillsAnswer({ skills }: Portfolio): string {
  const sets = skills?.sets ?? [];
  if (!sets.length) return 'still learning';
  return sets
    .map((set) => `${set.title.en}\n  ${set.skills.map(({ name }) => name.en).join(', ')}`)
    .join('\n');
}

/** The direct ways of contact and the form. */
export function contactAnswer({ settings }: Portfolio, siteUrl: string): string {
  const lines = settings
    ? [
        `email     ${settings.email}`,
        `github    ${settings.profiles.github}`,
        `linkedin  ${settings.profiles.linkedin}`,
      ]
    : [];
  lines.push(`form      ${contactUrl(siteUrl)}`);
  return lines.join('\n');
}

/** A `sudo` without a password prompt, for anyone thinking about hiring. */
export function hireAnswer(siteUrl: string): string {
  return [
    '[sudo] password for recruiter: ********',
    'Permission granted. Let’s talk:',
    contactUrl(siteUrl),
  ].join('\n');
}

/** The answer of an own command, its link below it. */
export function commandAnswer(command: ConsoleCommandSettings): string {
  return command.url ? `${command.output}\n→ ${command.url}` : command.output;
}
