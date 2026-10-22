// GitLab's contribution calendar shades 1–9, 10–19, 20–29 and 30 or more contributions apart.
export const contributionLevel = (count: number): number => Math.min(Math.floor(count / 10), 3) + 1;
