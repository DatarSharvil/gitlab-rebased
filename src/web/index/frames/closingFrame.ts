interface ClosingFrameCopy {
  thanks: string;
  signOff: string;
}

export const closingFrameCopy = (gitlabYear: string, username: string): ClosingFrameCopy => ({
  thanks: `Thanks for being an amazing contributor. Here's to an even more impactful ${Number.parseInt(gitlabYear, 10) + 1}!`,
  signOff: `GitLab Rebased ${gitlabYear} • @${username}`,
});

export const linkedInShareUrl = (pageHref: string, gitlabYear: string): string =>
  `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageHref)}&title=${encodeURIComponent(`My GitLab Rebased ${gitlabYear}`)}`;
