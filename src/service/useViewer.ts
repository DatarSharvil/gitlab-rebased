import { onMounted, onUnmounted, type Ref, ref } from 'vue';
import {
  type Application,
  beginAuthorisation,
  failureIn,
  revokeAuthorisation,
  type Viewer,
  whoHolds,
} from './authorisation';
import { authorisationIn, browser, releaseAuthorisation, untilExpiry } from './browser';

export interface SignedIn {
  /** Who the instance answered for the authorisation the browser holds, or nobody. */
  readonly viewer: Ref<Viewer | undefined>;
  /** Whether that is still being asked. Neither state is the answer, and a card that guessed flickers. */
  readonly asking: Ref<boolean>;
  readonly failure: Ref<string | undefined>;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}

/**
 * Being signed in, for whatever renders it. The cookie says what the browser may read with; who
 * that is comes from the instance, because a cookie claiming a username is one anyone can write.
 *
 * Given no application, nobody is signed in and nothing asks: there is no instance to ask, and a
 * cookie left over from a deployment that has since dropped its registration would otherwise send
 * a bearer token at this service's own origin.
 */
export const useViewer = (application: Application | undefined): SignedIn => {
  const viewer = ref<Viewer>();
  const asking = ref(true);
  const failure = ref<string | undefined>();

  let expiry: ReturnType<typeof setTimeout> | undefined;

  const forget = (): void => {
    clearTimeout(expiry);
    viewer.value = undefined;
  };

  const signOut = async (): Promise<void> => {
    const held = authorisationIn(browser().jar);

    forget();
    // Released before the instance is told, so signing out is done here whatever it answers.
    releaseAuthorisation(browser().jar);
    if (held !== undefined && application !== undefined) await revokeAuthorisation(application, held);
  };

  /**
   * The page stops claiming a viewer at the moment the instance stops answering for one. Not a
   * formality: the lifetime is an administrator's setting, and a short one runs out while a page
   * like this is still open.
   */
  const untilItExpires = (expiresAt: number): void => {
    const left = untilExpiry(expiresAt);

    clearTimeout(expiry);
    if (left !== undefined) expiry = setTimeout(signOut, left);
  };

  const signIn = async (): Promise<void> => {
    failure.value = undefined;
    if (application === undefined) return;
    try {
      const where = { origin: location.origin, returnTo: `${location.pathname}${location.search}` };

      location.assign(await beginAuthorisation(application, where, browser()));
    } catch (cause) {
      failure.value = failureIn(cause);
    }
  };

  onMounted(async () => {
    if (application === undefined) {
      asking.value = false;
      return;
    }

    const held = authorisationIn(browser().jar);

    try {
      // Asked of the instance rather than read off the cookie, which also settles whether the
      // authorisation is still one: a token revoked elsewhere is a viewer this page must drop.
      viewer.value = held && (await whoHolds(application, held));
      if (viewer.value !== undefined && held !== undefined) untilItExpires(held.expiresAt);
    } catch {
      releaseAuthorisation(browser().jar);
      forget();
    } finally {
      asking.value = false;
    }
  });

  onUnmounted(() => clearTimeout(expiry));

  return { viewer, asking, failure, signIn, signOut };
};
