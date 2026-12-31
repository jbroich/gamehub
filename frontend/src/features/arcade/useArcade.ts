import { useCallback, useEffect, useRef, useState } from "react";

import {
  createArcadeSocketUrl,
  makeGesture,
  startWalk,
  type ArcadeDetails,
  type ArcadeGesture,
  type ArcadeWalk,
} from "../../api/hub";
import { keepConnected } from "../../api/keepConnected";
import { useLogin } from "../../login/LoginProvider";
import { WalkReporter } from "./WalkReporter";

/**
 * Who is here and who is online elsewhere, as long as the page is open. Being
 * connected is also what makes the player a visitor.
 *
 * @param describeWalk what the others should see, nothing without 3D. Has to be
 * stable.
 */
export function useArcade(describeWalk: () => ArcadeWalk | undefined) {
  const { login, refreshLogin } = useLogin();
  const [arcade, setArcade] = useState<ArcadeDetails>();
  const [isInterrupted, setIsInterrupted] = useState(false);
  // Always the current ones, without connecting again whenever they change.
  const latestLogin = useRef({ login, refreshLogin });
  useEffect(() => {
    latestLogin.current = { login, refreshLogin };
  });
  const reporter = useRef<WalkReporter>(undefined);

  const reportWalk = useCallback(() => {
    reporter.current ??= new WalkReporter(
      () => describeWalk() ?? { x: 0, z: 0, targetX: 0, targetZ: 0 },
      async (walk) => {
        const { login } = latestLogin.current;
        if (login.state === "LOGGED_IN") {
          await startWalk(login.profile.csrf, walk);
        }
      },
    );
    void reporter.current.report();
  }, [describeWalk]);

  const reportGesture = useCallback((gesture: ArcadeGesture) => {
    const { login } = latestLogin.current;
    if (login.state !== "LOGGED_IN") return;
    // Too late for a second attempt, because it would already be over.
    makeGesture(login.profile.csrf, gesture).catch(() => undefined);
  }, []);

  useEffect(
    () =>
      keepConnected<ArcadeDetails>(
        createArcadeSocketUrl(),
        (details, isFirst) => {
          setArcade(details);
          setIsInterrupted(false);
          // The hub may have forgotten it, for example after a restart.
          if (isFirst) reportWalk();
        },
        () => {
          setIsInterrupted(true);
          // The browser does not say whether the login is the reason.
          void latestLogin.current.refreshLogin();
        },
      ),
    [reportWalk],
  );

  return { arcade, isInterrupted, reportWalk, reportGesture };
}
