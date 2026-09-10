import type { PublishedData } from '../node/published_data';
import { publicMergeRequestFamilies } from './mergeRequestFamilies';

/**
 * What each island on the code page is handed, projected out of the published data.
 *
 * An island's props are serialised into the page, so the fields a page selects here are the fields
 * it publishes. Every projection below is the field list of one reading, and a figure that starts
 * reading another field is a change to this file rather than a silently wider page.
 */

/** The files and diffs a file type is tallied off, read by the diff panel and the language breakdown. */
export const fileTypeSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'fileTypeCounts', 'diffStats');

/** The diffs a directory's impact is summed from. No file type: this one buckets by path instead. */
export const directorySources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'diffStats');

/** The lines a day and a milestone are credited with. */
export const codeTimelineSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'mergedAt', 'milestone', 'totalLinesAdded', 'totalLinesDeleted');
