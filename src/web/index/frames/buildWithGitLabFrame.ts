import type { FrameCopyText } from './frameCopy';

export const buildWithGitLabCopy = (): FrameCopyText => ({
  headline: [{ figure: 'GitLab began with a commit.', dim: true }, ' Now millions of people build together.'],
  body: [['You’re part of how it keeps growing.']],
});
