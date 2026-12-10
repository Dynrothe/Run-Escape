package io.jere.run_escape;

import org.junit.Test;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public final class RelayPolicyTest {
    private static final String COLLECTOR = "https://collector.example/v1/runs";

    // The policy with no remote address at all: what every invalid address below comes to. The
    // other tests check only connect-src, where the addresses go.
    private static final String SOLO = "default-src 'self' blob: data:;connect-src 'self' blob:;"
            + "img-src 'self' blob: data:;font-src 'self' data:;"
            + "media-src 'self' blob: data:;worker-src 'self' blob:;"
            + "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval';style-src 'self' blob:;"
            + "frame-src 'self';object-src 'none';base-uri 'self';"
            + "form-action 'none';frame-ancestors 'none'";

    private static String connectSrc(RelayPolicy policy) {
        for (String directive : policy.contentSecurityPolicy().split(";")) {
            if (directive.startsWith("connect-src")) return directive;
        }
        throw new AssertionError("no connect-src directive");
    }

    @Test
    public void inlineScriptsNeedTheirOwnNonce() {
        RelayPolicy policy = new RelayPolicy("");
        String csp = policy.contentSecurityPolicy("abc123==");
        assertTrue(csp, csp.contains("script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' 'nonce-abc123==';"));
        assertFalse(csp, csp.contains("unsafe-inline"));
        assertTrue(policy.contentSecurityPolicy().contains("script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval';"));
    }

    @Test
    public void soloNeedsNoRemoteOrigin() {
        assertEquals(SOLO, new RelayPolicy("").contentSecurityPolicy());
    }

    @Test
    public void nothingLoadsFromElsewhere() {
        String csp = new RelayPolicy("wss://relay.example/coop", COLLECTOR, "https://saves.example")
                .contentSecurityPolicy();
        for (String directive : csp.split(";")) {
            if (directive.startsWith("connect-src")) continue;
            assertFalse(directive, directive.contains("https:") || directive.contains("wss:")
                    || directive.contains("*"));
        }
    }

    @Test
    public void letsTheGameReachTheRelay() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example/coop");
        assertEquals("connect-src 'self' blob: https://relay.example wss://relay.example", connectSrc(policy));
    }

    @Test
    public void normalizesDefaultPortsAndHostCase() {
        RelayPolicy policy = new RelayPolicy("wss://Relay.Example:443/coop");
        assertEquals("connect-src 'self' blob: https://relay.example wss://relay.example", connectSrc(policy));
    }

    @Test
    public void keepsAnExplicitRelayPort() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example:8443/coop");
        assertEquals("connect-src 'self' blob: https://relay.example:8443 wss://relay.example:8443", connectSrc(policy));
    }

    @Test
    public void invalidConfigurationFailsClosed() {
        for (String url : new String[]{
                "ws://relay.example/coop", "https://relay.example/coop", "wss:///coop",
                "wss://name@relay.example/coop", "wss://relay.example/coop?key=1",
                "wss://relay.example/coop#fragment", "wss://relay.example:0/coop",
                "wss://relay.example:65536/coop", "garbage", null
        }) {
            assertEquals(String.valueOf(url), SOLO, new RelayPolicy(url).contentSecurityPolicy());
        }
    }

    @Test
    public void supportsIpv6RelayOrigins() {
        RelayPolicy policy = new RelayPolicy("wss://[::1]:8443/coop");
        assertEquals("connect-src 'self' blob: https://[::1]:8443 wss://[::1]:8443", connectSrc(policy));
    }

    @Test
    public void reachesTheCollectorsOneUrl() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example/coop", "https://Collector.Example:443/v1/runs");
        assertEquals("connect-src 'self' blob: https://relay.example wss://relay.example " + COLLECTOR,
                connectSrc(policy));
    }

    @Test
    public void anInvalidCollectorIsLeftOut() {
        for (String url : new String[]{
                "http://collector.example/v1/runs", "https://collector.example/runs",
                "https://collector.example/v1/runs/", "https://collector.example/v1/runs?key=1",
                "https://name@collector.example/v1/runs", "garbage", "", null
        }) {
            assertEquals(String.valueOf(url), SOLO, new RelayPolicy("", url).contentSecurityPolicy());
        }
    }

    @Test
    public void letsTheGameReachTheCloudSaveWorkersV1Alone() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example/coop", COLLECTOR, "https://Saves.Example");
        assertEquals("connect-src 'self' blob: https://relay.example wss://relay.example " + COLLECTOR
                + " https://saves.example/v1/", connectSrc(policy));
    }

    @Test
    public void ignoresACloudSaveUrlThatIsntAnHttpsOrigin() {
        for (String url : new String[]{"http://saves.example", "https://saves.example/v1/save",
                "https://name@saves.example", "https://saves.example?x=1", "not a URL", "", null}) {
            assertEquals(String.valueOf(url), SOLO, new RelayPolicy("", "", url).contentSecurityPolicy());
        }
    }
}
