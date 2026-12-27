export const curriculumSlug = 'curriculum';
export const sessionSlug = (number) => `sessions/${number}`;
export const lessonSlug = (id) => `lessons/${id.replaceAll('.', '-')}`;
export const groupAnchor = (id) => `group-${id.replaceAll('.', '-')}`;

export function siteHref(base, slug = '', anchor = '') {
  const prefix = base.replace(/\/$/, '');
  return `${prefix}/${slug ? slug + '/' : ''}${anchor ? '#' + anchor : ''}`;
}

export function assetHref(base, path) {
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
