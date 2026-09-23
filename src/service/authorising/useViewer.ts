import { onMounted, onUnmounted, type Ref, ref } from 'vue';
import { type Application, beginAuthorisation, failureIn, revokeAuthorisation, type Viewer } from './authorisation';
import { authorisationIn, browser, releaseAuthorisation, untilExpiry } from './browser';
import { endSession, sessionHeld } from './session';

export interface SignedIn {
  readonly viewer: Ref<Viewer | undefined>;
  /** Whether that is still being asked. Neither state is the answer, and a card that guessed flickers. */
  readonly asking: Ref<boolean>;
  readonly failure: Ref<string | undefined>;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}

const SECONDS = 1000;

export const useViewer = (application: () => Application | undefined): SignedIn => {
  const viewer = ref<Viewer>();
  const asking = ref(true);
  const failure = ref<string | undefined>();

  let expiry: ReturnType<typeof setTimeout> | undefined;

  const forget = (): void => {
    clearTimeout(expiry);
    viewer.value = undefined;
  };

  const signOut = async (): Promise<void> => {
    const held = authorisationIn(browser().tab);
    const registered = application();

    forget();
    releaseAuthorisation(browser().tab);
    await Promise.all([
      endSession(),
      held === undefined || registered === undefined ? undefined : revokeAuthorisation(registered, held),
    ]);
  };

  const untilItExpires = (expiresAt: number): void => {
    const left = untilExpiry(expiresAt);

    clearTimeout(expiry);
    if (left !== undefined) expiry = setTimeout(signOut, left);
  };

  const signIn = async (): Promise<void> => {
    const registered = application();

    failure.value = undefined;
    if (registered === undefined) return;
    try {
      const where = { origin: location.origin, returnTo: `${location.pathname}${location.search}` };

      location.assign(await beginAuthorisation(registered, where, browser()));
    } catch (cause) {
      failure.value = failureIn(cause);
    }
  };

  onMounted(async () => {
    const registered = application();

    if (registered === undefined) {
      asking.value = false;
      return;
    }

    const held = await sessionHeld();

    if (held === 'nobody') releaseAuthorisation(browser().tab);
    if (typeof held === 'object') {
      viewer.value = held.viewer;
      untilItExpires(Date.now() + held.expiresIn * SECONDS);
    }
    asking.value = false;
  });

  onUnmounted(() => clearTimeout(expiry));

  return { viewer, asking, failure, signIn, signOut };
};
