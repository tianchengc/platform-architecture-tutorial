export const curriculumSlug = 'curriculum';
export const sessionSlug = (number) => `sessions/${number}`;
const lessonKey = (id) => id.replaceAll('.', '-');
export const lessonSlug = (id) => `lessons/${lessonKey(id)}`;
export const lessonPreviewPath = (id) => `lesson-previews/${lessonKey(id)}.png`;
export const groupAnchor = (id) => `group-${id.replaceAll('.', '-')}`;

export function siteHref(base, slug = '', anchor = '') {
  const prefix = base.replace(/\/$/, '');
  return `${prefix}/${slug ? slug + '/' : ''}${anchor ? '#' + anchor : ''}`;
}

export function assetHref(base, path) {
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
