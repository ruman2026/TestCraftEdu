import { describe, expect, it } from 'vitest';
import { isValidCode, isValidSlug, slugify } from './slug';
import { moveBefore, moveSibling, orderedIds } from './reorder';
import { effectiveStatus, isVisibleToStudents } from './visibility';

describe('slugify', () => {
  it('makes lower-case hyphenated ASCII', () => {
    expect(slugify('Higher Mathematics')).toBe('higher-mathematics');
    expect(slugify('  Projectile  Motion! ')).toBe('projectile-motion');
    expect(slugify('Acid & Base')).toBe('acid-and-base');
    expect(slugify('Café')).toBe('cafe');
  });
  it('returns empty when nothing usable remains (Bengali-only input), and results always validate', () => {
    expect(slugify('পদার্থবিজ্ঞান')).toBe('');
    for (const s of ['1st Paper', 'ICT', 'a--b', '---x---'])
      expect(isValidSlug(slugify(s))).toBe(true);
  });
  it('validates codes like the database check', () => {
    expect(isValidCode('NCTB_2013')).toBe(true);
    expect(['phy', 'A', 'HAS SPACE', 'X'.repeat(25)].some(isValidCode)).toBe(false);
  });
});

describe('reorder', () => {
  const list = [1, 2, 3, 4].map((n) => ({ id: `n${n}`, sortOrder: n }));
  it('moves up and down and renumbers 1..n', () => {
    expect(orderedIds(moveSibling(list, 'n3', -1))).toEqual(['n1', 'n3', 'n2', 'n4']);
    expect(moveSibling(list, 'n3', -1).map((n) => n.sortOrder)).toEqual([1, 2, 3, 4]);
    expect(orderedIds(moveSibling(list, 'n1', 1))).toEqual(['n2', 'n1', 'n3', 'n4']);
  });
  it('is a no-op at the ends and for unknown ids', () => {
    expect(orderedIds(moveSibling(list, 'n1', -1))).toEqual(['n1', 'n2', 'n3', 'n4']);
    expect(orderedIds(moveSibling(list, 'n4', 1))).toEqual(['n1', 'n2', 'n3', 'n4']);
    expect(orderedIds(moveSibling(list, 'zz', 1))).toEqual(['n1', 'n2', 'n3', 'n4']);
  });
  it('drops a dragged node before its target', () => {
    expect(orderedIds(moveBefore(list, 'n4', 'n2'))).toEqual(['n1', 'n4', 'n2', 'n3']);
    expect(orderedIds(moveBefore(list, 'n1', 'n1'))).toEqual(['n1', 'n2', 'n3', 'n4']);
  });
  it('does not mutate its input', () => {
    const copy = JSON.stringify(list);
    moveSibling(list, 'n2', 1);
    moveBefore(list, 'n4', 'n1');
    expect(JSON.stringify(list)).toBe(copy);
  });
});

describe('effective visibility (no cascading writes)', () => {
  it('the most restrictive status in the chain wins', () => {
    expect(effectiveStatus(['ACTIVE', 'ACTIVE'])).toBe('ACTIVE');
    expect(effectiveStatus(['ACTIVE', 'HIDDEN', 'ACTIVE'])).toBe('HIDDEN');
    expect(effectiveStatus(['HIDDEN', 'ARCHIVED'])).toBe('ARCHIVED');
  });
  it('un-archiving the parent restores the subtree without touching it', () => {
    const child = 'ACTIVE' as const;
    expect(isVisibleToStudents([child, 'ARCHIVED'])).toBe(false);
    expect(isVisibleToStudents([child, 'ACTIVE'])).toBe(true);
  });
});

import { CHILD_KIND, countDescendants, findNode, mapNode, setChildren } from './tree';
import type { AcademicNodeDTO } from '@/dto/admin/academic';

const node = (id: string, children: AcademicNodeDTO[] = []): AcademicNodeDTO => ({
  id,
  kind: 'chapter',
  nameBn: id,
  nameEn: id,
  slug: id,
  code: null,
  number: 1,
  status: 'ACTIVE',
  sortOrder: 1,
  questionCount: 0,
  children,
});

describe('tree helpers', () => {
  const tree = [node('a', [node('b', [node('c')]), node('d')])];
  it('finds, maps and counts without mutating', () => {
    expect(findNode(tree, 'c')?.id).toBe('c');
    expect(findNode(tree, 'zz')).toBeNull();
    expect(countDescendants(tree[0]!)).toBe(3);
    const next = mapNode(tree, 'c', (n) => ({ ...n, nameEn: 'X' }));
    expect(findNode(next, 'c')?.nameEn).toBe('X');
    expect(findNode(tree, 'c')?.nameEn).toBe('c');
  });
  it('replaces the children of a parent, or the roots', () => {
    expect(setChildren(tree, 'a', [node('z')])[0]?.children.map((n) => n.id)).toEqual(['z']);
    expect(setChildren(tree, null, [node('r')]).map((n) => n.id)).toEqual(['r']);
  });
  it('the hierarchy is Level > Curriculum > Subject > Paper > Chapter > Topic', () => {
    expect(CHILD_KIND.level).toBe('curriculum');
    expect(CHILD_KIND.chapter).toBe('topic');
    expect(CHILD_KIND.topic).toBeNull();
  });
});
