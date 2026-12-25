package dev.gamehub.architecture.fixture.beta;

import dev.gamehub.architecture.fixture.alpha.internal.AlphaInternal;

public class BetaService {

    private final AlphaInternal forbidden = new AlphaInternal();

    public AlphaInternal forbidden() {
        return forbidden;
    }
}
