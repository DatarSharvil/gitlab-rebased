import { deepLinkOf } from './deepLink';

const LANDING = '[data-card-landing]';

export const landsOnCard = (to: URL): boolean => deepLinkOf(to.hash, []) === 'card';

export const landOnCard = ({ to, newDocument }: { to: URL; newDocument: Document }): void => {
  if (landsOnCard(to)) newDocument.querySelector(LANDING)?.removeAttribute('hidden');
};

export const handOffLanding = (): void => document.querySelector(LANDING)?.remove();
