import { TemplateId } from '../../types/resume';
import { CORE_TEMPLATE_DEFINITIONS } from './templateDefinitionsCore';
import { PHOTO_TEMPLATE_DEFINITIONS } from './templateDefinitionsPhoto';
import { TemplateTokenDefinition } from './templateTypes';

export * from './templateTypes';

export const TEMPLATE_DEFINITIONS = {
  ...CORE_TEMPLATE_DEFINITIONS,
  ...PHOTO_TEMPLATE_DEFINITIONS,
} as Record<TemplateId, TemplateTokenDefinition>;

export const ALL_TEMPLATE_IDS: TemplateId[] = Object.keys(TEMPLATE_DEFINITIONS) as TemplateId[];

export const PRO_TEMPLATE_IDS = new Set<TemplateId>([
  'apex',
  'summit',
  'vanguard',
  'meridian',
  'heritage',
  'dossier',
  'studio',
  'kinetic',
  'portrait-executive',
  'portrait-banner',
  'portrait-editorial',
  'portrait-creative',
  'portrait-academic',
  'portrait-sidebar-right',
]);

export function isProTemplate(id: TemplateId): boolean {
  return PRO_TEMPLATE_IDS.has(id);
}

export function isAtsFirstTemplate(id: TemplateId): boolean {
  const def = TEMPLATE_DEFINITIONS[id];
  return Boolean(def && def.layout === 'single' && !def.hasPhoto);
}

export const FEATURED_LANDING_TEMPLATE_IDS: TemplateId[] = [
  'minimal',
  'fresher',
  'executive',
  'aurora',
  'portrait-sidebar-left',
  'academic',
];
